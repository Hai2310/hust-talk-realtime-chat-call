import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import express from 'express';
import { hit, limit, resetLimits } from '../server/limits';

test('a window allows max requests, then asks to wait, then opens again', () => {
  resetLimits();
  const t0 = 1_000_000;
  for (let i = 0; i < 3; i++) assert.equal(hit('k', 10_000, 3, t0 + i), 0);
  const wait = hit('k', 10_000, 3, t0 + 100);
  assert.ok(wait >= 1 && wait <= 10);
  assert.equal(hit('other', 10_000, 3, t0 + 100), 0, 'another key is unaffected');
  assert.equal(hit('k', 10_000, 3, t0 + 10_001), 0, 'a new window starts after the old one ends');
});

async function serve(trustProxy: unknown) {
  resetLimits();
  const app = express();
  app.set('trust proxy', trustProxy as never);
  // Signed-in users are identified by a header here, like req.user in the real app
  const asUser = (req: express.Request, _res: express.Response, next: express.NextFunction) => {
    Object.assign(req, { user: { id: req.header('x-user') } });
    next();
  };
  app.post('/send', asUser, limit({ name: 'send', windowMs: 60_000, max: 2, keyOf: (r) => (r as any).user?.id }), (_req, res) => res.json({ ok: true }));
  app.post('/register', limit({ name: 'register', windowMs: 60_000, max: 2, keyOf: (r) => r.ip }), (_req, res) => res.json({ ok: true }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (path: string, headers: Record<string, string> = {}) => fetch(base + path, { method: 'POST', headers });
  return { post, close: () => server.close() };
}

test('limits count per account, so people on the same address do not share an allowance', async (t) => {
  const s = await serve('loopback');
  t.after(s.close);
  assert.equal((await s.post('/send', { 'x-user': 'hai' })).status, 200);
  assert.equal((await s.post('/send', { 'x-user': 'hai' })).status, 200);
  const blocked = await s.post('/send', { 'x-user': 'hai' });
  assert.equal(blocked.status, 429);
  assert.deepEqual(await blocked.json(), { error: 'rate_limited' });
  assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
  // Same IP (this machine), different account: still allowed
  assert.equal((await s.post('/send', { 'x-user': 'trang' })).status, 200);
});

test('behind a trusted proxy each visitor counts separately, and forged headers do not help', async (t) => {
  const s = await serve('loopback');
  t.after(s.close);
  const from = (ip: string) => ({ 'x-forwarded-for': ip });
  assert.equal((await s.post('/register', from('1.1.1.1'))).status, 200);
  assert.equal((await s.post('/register', from('1.1.1.1'))).status, 200);
  assert.equal((await s.post('/register', from('1.1.1.1'))).status, 429);
  assert.equal((await s.post('/register', from('2.2.2.2'))).status, 200, 'another visitor has their own count');
  // The proxy appends the real address last; whatever the visitor put first is ignored
  assert.equal((await s.post('/register', from('9.9.9.9, 1.1.1.1'))).status, 429, 'forged first entry cannot hide 1.1.1.1');
  assert.equal((await s.post('/register', from('3.3.3.3, 2.2.2.2'))).status, 200, 'and cannot borrow a fresh address either');
});

test('without a trusted proxy everyone looks like the same address', async (t) => {
  const s = await serve(false);
  t.after(s.close);
  assert.equal((await s.post('/register', { 'x-forwarded-for': '1.1.1.1' })).status, 200);
  assert.equal((await s.post('/register', { 'x-forwarded-for': '2.2.2.2' })).status, 200);
  assert.equal((await s.post('/register', { 'x-forwarded-for': '3.3.3.3' })).status, 429, 'header is ignored, count is shared');
});
