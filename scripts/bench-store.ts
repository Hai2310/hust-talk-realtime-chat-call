// A throwaway SQLite store filled with synthetic data, removed when the process exits.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openStore, type Database } from '../server/store';

export function benchStore(data: Database) {
  process.env.SEED_DEMO = 'false';
  const dir = mkdtempSync(path.join(tmpdir(), 'hustmess-bench-'));
  process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
  const store = openStore(dir);
  store.db.users.push(...data.users);
  store.db.conversations.push(...data.conversations);
  store.batch(() => {
    for (const [hash, userId] of Object.entries(data.sessions)) store.sessions.create(hash, userId);
    for (const message of data.messages) store.messages.insert(message);
  });
  return store;
}
