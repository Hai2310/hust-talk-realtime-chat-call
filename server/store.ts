// Persistence on SQLite (node:sqlite). Users and conversations are small and read on every request,
// so they stay in memory and are written through; the data that grows without bound
// (messages, calls, notifications, sessions) lives only in indexed tables and is queried on demand.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite';
import type {
  AppNotification,
  CallRecord,
  ConversationMember,
  Message,
  UserStatus,
} from '../src/types';
import { buildSeed } from './seed';

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash?: string;
  /** Ownership proven by Google sign-in. */
  emailVerified?: boolean;
  avatar?: string;
  mssv?: string;
  faculty?: string;
  bio?: string;
  statusMessage?: string;
  preferredStatus: Exclude<UserStatus, 'offline'>;
  showOnline: boolean;
  lastSeen?: string;
  role: 'student' | 'lecturer';
}

export interface StoredMember extends ConversationMember {
  pinned?: boolean;
  muted?: boolean;
}

export interface StoredConversation {
  id: string;
  type: 'direct' | 'group';
  name: string;
  avatar?: string;
  description?: string;
  members: StoredMember[];
  createdAt: string;
  updatedAt: string;
}

/** Everything the app knows; used to seed a new database and to import the old db.json. */
export interface Database {
  users: StoredUser[];
  sessions: Record<string, string>; // sha256(token) -> userId
  conversations: StoredConversation[];
  messages: Message[];
  calls: CallRecord[];
  notifications: AppNotification[];
}

/** The part kept in memory. */
export interface LiveData {
  users: StoredUser[];
  conversations: StoredConversation[];
}

export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
export const now = () => new Date().toISOString();

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  return `${salt.toString('hex')}:${crypto.scryptSync(password, salt, 32).toString('hex')}`;
}

export function verifyPassword(password: string, stored?: string): boolean {
  if (!stored) return false;
  const [salt, hash] = stored.split(':');
  const actual = crypto.scryptSync(password, Buffer.from(salt, 'hex'), 32);
  return crypto.timingSafeEqual(actual, Buffer.from(hash, 'hex'));
}


const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS users_email ON users(email);
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY, data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS messages (
  seq INTEGER PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  conversation_id TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  type TEXT NOT NULL,
  created_at TEXT NOT NULL,
  search_text TEXT NOT NULL,
  data TEXT NOT NULL
);
-- (conversation_id) orders each room by seq; the second index answers unread counts without reading rows.
CREATE INDEX IF NOT EXISTS messages_room ON messages(conversation_id);
CREATE INDEX IF NOT EXISTS messages_unread ON messages(conversation_id, created_at, sender_id, type);
-- How far each member's delivery receipts have been brought up to date.
CREATE TABLE IF NOT EXISTS delivery_marks (
  conversation_id TEXT NOT NULL, user_id TEXT NOT NULL, seq INTEGER NOT NULL,
  PRIMARY KEY (conversation_id, user_id)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS calls (
  id TEXT PRIMARY KEY, created_at TEXT NOT NULL, data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS call_participants (
  call_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, created_at, call_id)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS notifications_user ON notifications(user_id, created_at);
`;

const FTS = `
CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(
  search_text, content='messages', content_rowid='seq', tokenize='trigram'
);
CREATE TRIGGER IF NOT EXISTS messages_ai AFTER INSERT ON messages BEGIN
  INSERT INTO messages_fts(rowid, search_text) VALUES (new.seq, new.search_text);
END;
CREATE TRIGGER IF NOT EXISTS messages_ad AFTER DELETE ON messages BEGIN
  INSERT INTO messages_fts(messages_fts, rowid, search_text) VALUES ('delete', old.seq, old.search_text);
END;
CREATE TRIGGER IF NOT EXISTS messages_au AFTER UPDATE OF search_text ON messages BEGIN
  INSERT INTO messages_fts(messages_fts, rowid, search_text) VALUES ('delete', old.seq, old.search_text);
  INSERT INTO messages_fts(rowid, search_text) VALUES (new.seq, new.search_text);
END;
`;

const searchText = (m: Message) =>
  [m.content, ...(m.attachments?.map((a) => a.name) ?? [])].join('\n').toLowerCase();
const parse = <T>(row: unknown): T => JSON.parse((row as { data: string }).data) as T;
const NOTIFICATIONS_PER_USER = 100;
const CALLS_IN_BOOTSTRAP = 200;

export function openStore(dataDir: string) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, 'hustmess.db');
  const legacy = path.join(dataDir, 'db.json');
  const fresh = !fs.existsSync(file);

  const sql = new DatabaseSync(file);
  sql.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000;');
  sql.exec(SCHEMA);
  sql.exec(FTS);
  try { fs.chmodSync(file, 0o600); } catch { /* best effort */ }

  const statements = new Map<string, StatementSync>();
  const stmt = (query: string) => {
    let s = statements.get(query);
    if (!s) statements.set(query, (s = sql.prepare(query)));
    return s;
  };
  const all = <T>(query: string, ...params: SQLInputValue[]) => stmt(query).all(...params) as T[];
  const get = <T>(query: string, ...params: SQLInputValue[]) => stmt(query).get(...params) as T | undefined;
  const run = (query: string, ...params: SQLInputValue[]) => stmt(query).run(...params);
  const tx = <T>(fn: () => T): T => {
    if (sql.isTransaction) return fn(); // already inside one: join it
    sql.exec('BEGIN');
    try {
      const out = fn();
      sql.exec('COMMIT');
      return out;
    } catch (err) {
      sql.exec('ROLLBACK');
      throw err;
    }
  };

  // ---------- messages ----------
  const insertMessage = (m: Message) =>
    run(
      'INSERT INTO messages (id, conversation_id, sender_id, type, created_at, search_text, data) VALUES (?,?,?,?,?,?,?)',
      m.id, m.conversationId, m.senderId, m.type, m.createdAt, searchText(m), JSON.stringify(m)
    );

  const messages = {
    insert: insertMessage,
    get: (id: string) => {
      const row = get('SELECT data FROM messages WHERE id = ?', id);
      return row ? parse<Message>(row) : undefined;
    },
    /** Persist a message that was changed in place. */
    update: (m: Message) =>
      run('UPDATE messages SET type = ?, search_text = ?, data = ? WHERE id = ?', m.type, searchText(m), JSON.stringify(m), m.id),
    /** `limit` messages ending just before `beforeId` (or the newest ones), oldest first. */
    page: (conversationId: string, limit: number, beforeId?: string) => {
      const anchor = beforeId ? get<{ seq: number }>('SELECT seq FROM messages WHERE id = ? AND conversation_id = ?', beforeId, conversationId) : undefined;
      const rows = anchor
        ? all('SELECT data FROM messages WHERE conversation_id = ? AND seq < ? ORDER BY seq DESC LIMIT ?', conversationId, anchor.seq, limit + 1)
        : all('SELECT data FROM messages WHERE conversation_id = ? ORDER BY seq DESC LIMIT ?', conversationId, limit + 1);
      return { messages: rows.slice(0, limit).reverse().map((r) => parse<Message>(r)), hasMore: rows.length > limit };
    },
    last: (conversationId: string) => {
      const row = get('SELECT data FROM messages WHERE conversation_id = ? ORDER BY seq DESC LIMIT 1', conversationId);
      return row ? parse<Message>(row) : undefined;
    },
    unread: (conversationId: string, userId: string, since: string) =>
      get<{ n: number }>(
        "SELECT COUNT(*) AS n FROM messages WHERE conversation_id = ? AND created_at > ? AND sender_id != ? AND type != 'system'",
        conversationId, since, userId
      )!.n,
    /** A whole room, oldest first. */
    all: (conversationId: string) =>
      all('SELECT data FROM messages WHERE conversation_id = ? ORDER BY seq', conversationId).map((r) => parse<Message>(r)),
    removeConversation: (conversationId: string) =>
      tx(() => {
        run('DELETE FROM messages WHERE conversation_id = ?', conversationId);
        run('DELETE FROM delivery_marks WHERE conversation_id = ?', conversationId);
      }),
    /** Messages added since the last `markSynced` that `userId` has not been recorded as receiving. */
    undelivered: (conversationIds: string[], userId: string) =>
      conversationIds.flatMap((conversationId) =>
        all(
          `SELECT data FROM messages
            WHERE conversation_id = ?
              AND seq > COALESCE((SELECT seq FROM delivery_marks WHERE conversation_id = ? AND user_id = ?), 0)
              AND sender_id != ? AND type NOT IN ('system', 'call')
              AND NOT EXISTS (SELECT 1 FROM json_each(COALESCE(json_extract(data, '$.deliveredTo'), '[]')) WHERE value = ?)`,
          conversationId, conversationId, userId, userId, userId
        ).map((r) => parse<Message>(r))
      ),
    /** Everything now in these conversations has been checked for `userId`. */
    markSynced: (conversationIds: string[], userId: string) => {
      for (const conversationId of conversationIds) {
        run(
          `INSERT INTO delivery_marks (conversation_id, user_id, seq)
             SELECT conversation_id, ?, seq FROM messages WHERE conversation_id = ? ORDER BY seq DESC LIMIT 1
             ON CONFLICT(conversation_id, user_id) DO UPDATE SET seq = excluded.seq WHERE seq != excluded.seq`,
          userId, conversationId
        );
      }
    },
    /** Check the whole history again, for someone who (re)joins a conversation. */
    resetSync: (conversationId: string, userId: string) => run('DELETE FROM delivery_marks WHERE conversation_id = ? AND user_id = ?', conversationId, userId),
    /** Newest first. Three or more characters use the trigram index; shorter ones fall back to LIKE. */
    search: (conversationIds: string[], query: string, limit: number) => {
      const q = query.toLowerCase();
      const ids = JSON.stringify(conversationIds);
      const rows =
        q.length >= 3
          ? all(
              `SELECT m.data FROM messages_fts f JOIN messages m ON m.seq = f.rowid
                WHERE messages_fts MATCH ? AND m.conversation_id IN (SELECT value FROM json_each(?))
                ORDER BY m.seq DESC LIMIT ?`,
              `"${q.replaceAll('"', '""')}"`, ids, limit
            )
          : all(
              `SELECT data FROM messages WHERE conversation_id IN (SELECT value FROM json_each(?))
                AND search_text LIKE ? ESCAPE '\\' ORDER BY seq DESC LIMIT ?`,
              ids, `%${q.replace(/[\\%_]/g, '\\$&')}%`, limit
            );
      return rows.map((r) => parse<Message>(r));
    },
    count: () => get<{ n: number }>('SELECT COUNT(*) AS n FROM messages')!.n,
  };

  // ---------- sessions ----------
  const sessions = {
    userId: (tokenHash: string) => get<{ user_id: string }>('SELECT user_id FROM sessions WHERE token_hash = ?', tokenHash)?.user_id,
    create: (tokenHash: string, userId: string) =>
      run('INSERT OR REPLACE INTO sessions (token_hash, user_id, created_at) VALUES (?,?,?)', tokenHash, userId, now()),
    remove: (tokenHash: string) => run('DELETE FROM sessions WHERE token_hash = ?', tokenHash),
    keysForUser: (userId: string) =>
      all<{ token_hash: string }>('SELECT token_hash FROM sessions WHERE user_id = ?', userId).map((r) => r.token_hash),
  };

  // ---------- calls ----------
  const calls = {
    insert: (c: CallRecord) =>
      tx(() => {
        run('INSERT INTO calls (id, created_at, data) VALUES (?,?,?)', c.id, c.createdAt, JSON.stringify(c));
        for (const userId of new Set(c.participantIds)) run('INSERT OR IGNORE INTO call_participants (call_id, user_id, created_at) VALUES (?,?,?)', c.id, userId, c.createdAt);
      }),
    forUser: (userId: string, limit = CALLS_IN_BOOTSTRAP) =>
      all(
        `SELECT c.data FROM call_participants p JOIN calls c ON c.id = p.call_id
          WHERE p.user_id = ? ORDER BY p.created_at DESC LIMIT ?`,
        userId, limit
      ).map((r) => parse<CallRecord>(r)),
  };

  // ---------- notifications ----------
  const notifications = {
    /** Adds one and keeps only the newest 100 per user. */
    insert: (n: AppNotification) =>
      tx(() => {
        run('INSERT INTO notifications (id, user_id, created_at, data) VALUES (?,?,?,?)', n.id, n.userId, n.createdAt, JSON.stringify(n));
        run(
          `DELETE FROM notifications WHERE user_id = ? AND id NOT IN
             (SELECT id FROM notifications WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?)`,
          n.userId, n.userId, NOTIFICATIONS_PER_USER
        );
      }),
    forUser: (userId: string) =>
      all('SELECT data FROM notifications WHERE user_id = ? ORDER BY created_at DESC, rowid DESC', userId).map((r) => parse<AppNotification>(r)),
    markAllRead: (userId: string) =>
      run("UPDATE notifications SET data = json_set(data, '$.read', json('true')) WHERE user_id = ?", userId),
  };

  // ---------- users and conversations (in memory, written through) ----------
  const live: LiveData = {
    users: all('SELECT data FROM users').map((r) => parse<StoredUser>(r)),
    conversations: all('SELECT data FROM conversations').map((r) => parse<StoredConversation>(r)),
  };
  const written = { users: new Map<string, string>(), conversations: new Map<string, string>() };
  for (const u of live.users) written.users.set(u.id, JSON.stringify(u));
  for (const c of live.conversations) written.conversations.set(c.id, JSON.stringify(c));

  const sync = <T extends { id: string }>(table: 'users' | 'conversations', rows: T[], extra?: (row: T) => string) => {
    const cache = written[table];
    const seen = new Set<string>();
    for (const row of rows) {
      seen.add(row.id);
      const json = JSON.stringify(row);
      if (cache.get(row.id) === json) continue;
      if (table === 'users') run('INSERT INTO users (id, email, data) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET email = excluded.email, data = excluded.data', row.id, extra!(row), json);
      else run('INSERT INTO conversations (id, data) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data = excluded.data', row.id, json);
      cache.set(row.id, json);
    }
    for (const id of [...cache.keys()]) {
      if (seen.has(id)) continue;
      run(`DELETE FROM ${table} WHERE id = ?`, id);
      cache.delete(id);
    }
  };

  let timer: NodeJS.Timeout | null = null;
  let closed = false;
  const flush = () => {
    if (closed) return;
    if (timer) clearTimeout(timer);
    timer = null;
    tx(() => {
      sync('users', live.users, (u) => u.email.toLowerCase());
      sync('conversations', live.conversations);
    });
  };
  /** Call after changing a user or a conversation (messages, sessions, calls and notifications write immediately). */
  const save = () => {
    if (!closed) timer ??= setTimeout(flush, 250);
  };
  const close = () => {
    flush();
    closed = true;
    sql.close();
  };

  // ---------- first run: import db.json, or seed ----------
  const isEmpty = !live.users.length && !live.conversations.length && !messages.count();
  if (isEmpty) {
    const initial: Database | null = fs.existsSync(legacy)
      ? (JSON.parse(fs.readFileSync(legacy, 'utf8')) as Database)
      : fresh && process.env.SEED_DEMO !== 'false'
        ? buildSeed()
        : null;
    if (initial) {
      live.users.push(...initial.users);
      live.conversations.push(...initial.conversations);
      tx(() => {
        for (const [hash, userId] of Object.entries(initial.sessions ?? {})) sessions.create(hash, userId);
        for (const m of initial.messages) insertMessage(m);
        for (const c of [...initial.calls].reverse()) calls.insert(c);
        for (const n of [...initial.notifications].reverse()) notifications.insert(n);
      });
      flush();
      if (fs.existsSync(legacy)) {
        fs.renameSync(legacy, `${legacy}.migrated`);
        console.log(`[HustMess] imported db.json into ${path.basename(file)}`);
      }
    }
  }

  /** Run several writes as one transaction (bulk imports). */
  return { db: live, save, flush, close, batch: tx, messages, sessions, calls, notifications };
}

export type Store = ReturnType<typeof openStore>;
