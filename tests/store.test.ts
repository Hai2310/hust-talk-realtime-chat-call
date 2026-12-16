import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { Message } from '../src/types';
import { openStore } from '../server/store';

process.env.SEED_DEMO = 'false';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hustmess-'));
const msg = (n: number, over: Partial<Message> = {}): Message => ({
  id: `m${n}`,
  conversationId: 'c1',
  senderId: 'a',
  type: 'text',
  content: `tin số ${n}`,
  createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString(),
  ...over,
});

test('messages page backwards without gaps and report hasMore', () => {
  const store = openStore(tmp());
  for (let i = 1; i <= 25; i++) store.messages.insert(msg(i));
  const newest = store.messages.page('c1', 10);
  assert.deepEqual(newest.messages.map((m) => m.id), Array.from({ length: 10 }, (_, i) => `m${16 + i}`));
  assert.equal(newest.hasMore, true);
  const older = store.messages.page('c1', 10, 'm16');
  assert.equal(older.messages[0].id, 'm6');
  assert.equal(older.hasMore, true);
  const oldest = store.messages.page('c1', 10, 'm6');
  assert.equal(oldest.messages.length, 5);
  assert.equal(oldest.hasMore, false);
  assert.equal(store.messages.page('other', 10).messages.length, 0);
  store.close();
});

test('unread count ignores own and system messages', () => {
  const store = openStore(tmp());
  store.messages.insert(msg(1));
  store.messages.insert(msg(2, { senderId: 'b' }));
  store.messages.insert(msg(3, { type: 'system', senderId: 'b' }));
  store.messages.insert(msg(4, { type: 'call', senderId: 'b' }));
  const since = msg(0).createdAt;
  assert.equal(store.messages.unread('c1', 'b', since), 1);
  assert.equal(store.messages.unread('c1', 'a', since), 2);
  assert.equal(store.messages.unread('c1', 'a', msg(2).createdAt), 1);
  store.close();
});

test('search finds substrings, accents and attachment names, newest first, only in allowed conversations', () => {
  const store = openStore(tmp());
  store.messages.insert(msg(1, { content: 'Chiều thứ Bảy họp đội ở xưởng C1' }));
  store.messages.insert(msg(2, { content: 'nộp báo cáo', attachments: [{ id: 'x', name: 'Bao_cao_Final.pdf', url: '/uploads/x', size: 1, type: 'file', mimeType: 'application/pdf' }] }));
  store.messages.insert(msg(3, { conversationId: 'secret', content: 'thứ bảy bí mật' }));
  store.messages.insert(msg(4, { content: 'họp đội lần nữa' }));
  assert.deepEqual(store.messages.search(['c1'], 'thứ bảy', 30).map((m) => m.id), ['m1']);
  assert.deepEqual(store.messages.search(['c1'], 'HỌP ĐỘI', 30).map((m) => m.id), ['m4', 'm1']);
  assert.deepEqual(store.messages.search(['c1'], 'bao_cao', 30).map((m) => m.id), ['m2']);
  assert.deepEqual(store.messages.search(['c1'], 'xư', 30).map((m) => m.id), ['m1']);
  assert.equal(store.messages.search(['c1'], '"; DROP TABLE messages; --', 30).length, 0);
  assert.equal(store.messages.count(), 4);
  store.close();
});

test('edits and recalls stay searchable only for what remains', () => {
  const store = openStore(tmp());
  store.messages.insert(msg(1, { content: 'sai chính tả' }));
  const m = store.messages.get('m1')!;
  m.content = 'đúng chính tả';
  store.messages.update(m);
  assert.equal(store.messages.search(['c1'], 'sai chính', 30).length, 0);
  assert.equal(store.messages.search(['c1'], 'đúng chính', 30).length, 1);
  store.close();
});

test('undelivered lists only what a recipient still has to receive', () => {
  const store = openStore(tmp());
  store.messages.insert(msg(1));
  store.messages.insert(msg(2, { deliveredTo: ['b'] }));
  store.messages.insert(msg(3, { type: 'call' }));
  store.messages.insert(msg(4, { senderId: 'b' }));
  assert.deepEqual(store.messages.undelivered(['c1'], 'b').map((m) => m.id), ['m1']);
  assert.deepEqual(store.messages.undelivered(['c1'], 'c').map((m) => m.id), ['m1', 'm2', 'm4']);
  assert.deepEqual(store.messages.undelivered([], 'b'), []);

  // After a sync only newer messages are looked at, until the history is reset.
  store.messages.markSynced(['c1'], 'c');
  store.messages.insert(msg(5));
  assert.deepEqual(store.messages.undelivered(['c1'], 'c').map((m) => m.id), ['m5']);
  store.messages.resetSync('c1', 'c');
  assert.equal(store.messages.undelivered(['c1'], 'c').length, 4);
  store.close();
});

test('sessions, notifications and calls', () => {
  const store = openStore(tmp());
  store.sessions.create('h1', 'u1');
  store.sessions.create('h2', 'u1');
  store.sessions.create('h3', 'u2');
  assert.deepEqual(store.sessions.keysForUser('u1').sort(), ['h1', 'h2']);
  store.sessions.remove('h1');
  assert.equal(store.sessions.userId('h1'), undefined);
  assert.equal(store.sessions.userId('h2'), 'u1');
  assert.equal(store.sessions.userId('h3'), 'u2');
  store.sessions.remove('h2');
  assert.equal(store.sessions.userId('h2'), undefined);

  for (let i = 0; i < 130; i++) {
    store.notifications.insert({ id: `n${i}`, userId: 'u1', type: 'reaction', actorId: 'u2', createdAt: msg(i).createdAt, read: false } as never);
  }
  const list = store.notifications.forUser('u1');
  assert.equal(list.length, 100);
  assert.equal(list[0].id, 'n129');
  store.notifications.markAllRead('u1');
  assert.ok(store.notifications.forUser('u1').every((n) => n.read === true));

  store.calls.insert({ id: 'k1', conversationId: 'c1', callerId: 'u1', participantIds: ['u1', 'u2'], kind: 'audio', status: 'completed', duration: 5, group: false, createdAt: msg(1).createdAt });
  assert.equal(store.calls.forUser('u2').length, 1);
  assert.equal(store.calls.forUser('u3').length, 0);
  store.close();
});

test('users and conversations survive a restart; removed ones stay removed', () => {
  const dir = tmp();
  const a = openStore(dir);
  a.db.users.push({ id: 'u1', name: 'An', email: 'An@x.vn', preferredStatus: 'online', showOnline: true, role: 'student' });
  a.db.conversations.push({ id: 'c1', type: 'group', name: 'Nhóm', members: [{ userId: 'u1', role: 'owner', joinedAt: 'x' }], createdAt: 'x', updatedAt: 'x' });
  a.messages.insert(msg(1));
  a.close();
  const b = openStore(dir);
  assert.equal(b.db.users[0].email, 'An@x.vn');
  assert.equal(b.db.conversations[0].name, 'Nhóm');
  assert.equal(b.messages.get('m1')?.content, 'tin số 1');
  b.db.conversations.length = 0;
  b.close();
  const c = openStore(dir);
  assert.equal(c.db.conversations.length, 0);
  c.close();
});

test('an existing db.json is imported once and kept as a backup', () => {
  const dir = tmp();
  const legacy = {
    users: [{ id: 'u1', name: 'An', email: 'an@x.vn', preferredStatus: 'online', showOnline: true, role: 'student' }],
    sessions: { hash1: 'u1' },
    conversations: [{ id: 'c1', type: 'direct', name: '', members: [], createdAt: 'x', updatedAt: 'x' }],
    messages: [msg(1), msg(2)],
    calls: [],
    notifications: [{ id: 'n1', userId: 'u1', type: 'reaction', actorId: 'u2', createdAt: msg(1).createdAt, read: false }],
  };
  fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify(legacy));
  const store = openStore(dir);
  assert.equal(store.db.users.length, 1);
  assert.equal(store.sessions.userId('hash1'), 'u1');
  assert.equal(store.messages.count(), 2);
  assert.equal(store.notifications.forUser('u1').length, 1);
  assert.ok(fs.existsSync(path.join(dir, 'db.json.migrated')));
  assert.ok(!fs.existsSync(path.join(dir, 'db.json')));
  store.close();
  assert.equal(openStore(dir).messages.count(), 2);
});

test('stays fast with a hundred thousand messages', { timeout: 120_000 }, () => {
  const store = openStore(tmp());
  const N = 100_000;
  const started = performance.now();
  for (let batch = 0; batch < N; batch += 10_000) {
    store.batch(() => { for (let i = batch; i < batch + 10_000; i++) store.messages.insert(msg(i, { conversationId: `c${i % 500}`, content: `nội dung tin nhắn số ${i} về bài tập lớn`, createdAt: new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString() })); });
  }
  const insertMs = performance.now() - started;
  assert.equal(store.messages.count(), N);

  const time = (fn: () => unknown) => {
    const t = performance.now();
    fn();
    return performance.now() - t;
  };
  const pageMs = time(() => store.messages.page('c7', 40));
  const lastMs = time(() => store.messages.last('c7'));
  const unreadMs = time(() => store.messages.unread('c7', 'x', '2026-01-01T00:00:00.000Z'));
  const convs = Array.from({ length: 50 }, (_, i) => `c${i}`);
  const searchMs = time(() => store.messages.search(convs, 'số 123456', 30));
  const pendingMs = time(() => store.messages.undelivered(convs, 'someone'));
  console.log(`  ${N} messages: insert ${(insertMs / 1000).toFixed(1)}s, page ${pageMs.toFixed(1)}ms, last ${lastMs.toFixed(1)}ms, unread ${unreadMs.toFixed(1)}ms, search ${searchMs.toFixed(1)}ms, pending ${pendingMs.toFixed(1)}ms`);
  assert.ok(pageMs < 50 && lastMs < 50 && unreadMs < 50, 'indexed reads stay in milliseconds');
  assert.ok(searchMs < 500);
  store.close();
});
