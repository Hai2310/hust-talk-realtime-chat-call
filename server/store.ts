// In-memory data persisted to a JSON file (debounced, atomic write).
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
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

export interface Database {
  users: StoredUser[];
  sessions: Record<string, string>; // sha256(token) -> userId
  conversations: StoredConversation[];
  messages: Message[];
  calls: CallRecord[];
  notifications: AppNotification[];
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

export function openStore(dataDir: string) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, 'db.json');
  const db: Database = fs.existsSync(file)
    ? (JSON.parse(fs.readFileSync(file, 'utf8')) as Database)
    : process.env.SEED_DEMO === 'false'
      ? { users: [], sessions: {}, conversations: [], messages: [], calls: [], notifications: [] }
      : buildSeed();

  let timer: NodeJS.Timeout | null = null;
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(db), { mode: 0o600 });
    fs.renameSync(`${file}.tmp`, file);
  };
  /** Call after every mutation. */
  const save = () => {
    timer ??= setTimeout(flush, 250);
  };
  if (!fs.existsSync(file)) flush();

  return { db, save, flush };
}

export type Store = ReturnType<typeof openStore>;
