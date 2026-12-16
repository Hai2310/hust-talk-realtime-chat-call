import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import express from 'express';
import { Server } from 'socket.io';
import { io } from 'socket.io-client';
import { createContext } from '../server/context';
import { setupRealtime } from '../server/realtime';
import { apiRouter } from '../server/api';
import { authRouter } from '../server/auth';
import { openStore } from '../server/store';

process.env.SEED_DEMO = 'false';

function eventFrom(socket: ReturnType<typeof io>, event: string) {
  return new Promise<{ id?: string }>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timeout: ' + event)), 3000);
    socket.once(event, value => { clearTimeout(timer); resolve(value); });
  });
}

async function fixture(t: import('node:test').TestContext) {
  const app = express();
  const server = createServer(app);
  const sockets = new Server(server);
  const dir = mkdtempSync(path.join(tmpdir(), 'hustmess-it-'));
  const store = openStore(dir);
  const ctx = createContext(sockets, store);
  setupRealtime(ctx);
  app.use(express.json());
  app.use('/api/auth', authRouter(ctx));
  app.use('/api', apiRouter(ctx, '.'));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await sockets.close();
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string');
  const base = 'http://127.0.0.1:' + addr.port;
  async function request(path: string, token = '', body?: object, status = 200, method = body ? 'POST' : 'GET') {
    const res = await fetch(base + '/api/' + path, { method, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal(res.status, status, path);
    return res.json();
  }
  const register = (name: string) => request('auth/register', '', { name, mssv: name, email: name+'@example.test', password: 'demo-1234' });
  const connect = async (token: unknown, ok = true) => {
    const client = io(base, { auth: { token }, reconnection: false, transports: ['websocket'] });
    t.after(() => { client.disconnect(); });
    await eventFrom(client, ok ? 'connect' : 'connect_error');
    return client;
  };
  return { request, register, connect, ctx };
}

test('Logout revokes REST and open sockets for exactly one session', async t => {
  const { register, request, connect } = await fixture(t);
  const { token } = await register('alice');
  const other = await request('auth/login', '', {identifier:'alice', password:'demo-1234'});
  const a = await connect(token), b = await connect(other.token);
  const ended = eventFrom(a, 'disconnect');
  await request('auth/logout', token, {});
  await ended;
  await request('bootstrap', token, undefined, 401);
  await connect(token, false);
  await connect({}, false);
  assert.ok(b.connected);
  await request('bootstrap', other.token);
});

test('Password changes reject a short password and close other sessions', async t => {
  const { register, request, connect } = await fixture(t);
  const { token } = await register('alice');
  const other = await request('auth/login', '', {identifier:'alice', password:'demo-1234'});
  const client = await connect(other.token);
  await request('me/password', token, {current:'demo-1234',next:'1234567'}, 400);
  assert.ok(client.connected);
  const ended = eventFrom(client, 'disconnect');
  await request('me/password', token, {current:'demo-1234',next:'demo-5678'});
  await ended;
  await request('bootstrap', other.token, undefined, 401);
  await request('bootstrap', token);
});

test('History uses the right room, respects membership and removes indexes on last exit', async t => {
  const { register, request, ctx, connect } = await fixture(t);
  const a = await register('alice'), b = await register('bob'), c = await register('chi');
  const group = (await request('conversations/group', a.token, {name:'Study',memberIds:[b.user.id]})).conversation;
  const room = 'conversations/'+group.id;
  const messages = room+'/messages';
  await request(room+'/members',b.token,{userIds:[c.user.id]},403);
  const client = await connect(b.token);
  const received = eventFrom(client, 'message:new');
  const first = (await request(messages,a.token,{content:'hello'})).message;
  assert.equal((await received).id,first.id);
  assert.ok(first.deliveredTo.includes(b.user.id));
  const other = (await request('conversations/direct',a.token,{userId:c.user.id})).conversation;
  const outside = (await request('conversations/'+other.id+'/messages',a.token,{content:'elsewhere'})).message;
  const second = (await request(messages,a.token,{content:'hello',replyToId:outside.id})).message;
  assert.equal(second.replyTo,undefined);
  assert.notEqual(first.id,second.id);
  await request(messages,c.token,undefined,404);
  const page = await request(messages+'?limit=1&before='+second.id,b.token);
  assert.equal(page.messages[0].id,first.id);
  assert.equal(page.hasMore,true);
  await request('messages/'+first.id,a.token,{content:'edited'},200,'PATCH');
  assert.equal(ctx.findMessage(first.id)?.content,'edited');
  await request(room+'/members/'+b.user.id,a.token,undefined,200,'DELETE');
  await request(messages,b.token,undefined,404);
  await request(room+'/members/'+a.user.id,a.token,undefined,200,'DELETE');
  assert.equal(ctx.messagesFor(group.id).length,0);
  assert.equal(ctx.findMessage(first.id),undefined);
  assert.equal(ctx.findMessage(outside.id)?.content,'elsewhere');
});
