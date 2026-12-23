// Password / Google sign-in and bearer-token sessions.
import { validateRegistration } from '../shared/registration';
import crypto from 'crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { Context } from './context';
import { firebaseConfig, verifyFirebaseToken } from './firebase';
import { hashPassword, newId, verifyPassword, type StoredUser } from './store';
import { limits } from './limits';

export function tokenKey(token: string){
  const hash = crypto.createHash('sha256');
  hash.update(token);
  return hash.digest('hex');
}

export interface AuthedRequest extends Request {
  user: StoredUser;
  token: string;
}

export function userFromToken(ctx: Context, token?: string): StoredUser | undefined {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return undefined;
  const userId = ctx.store.sessions.userId(tokenKey(token));
  return userId ? ctx.findUser(userId) : undefined;
}

export function revokeSession(ctx: Context, key: string) {
  ctx.store.sessions.remove(key);
  ctx.io.in(`session:${key}`).disconnectSockets(true);
}

export const bearerToken = (req: Request) => req.header('authorization')?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1];

export const requireAuth = (ctx: Context) => (req: Request, res: Response, next: NextFunction) => {
  const token = bearerToken(req);
  const user = userFromToken(ctx, token);
  if (!user) return res.status(401).json({ error: 'unauthorized' });
  Object.assign(req, { user, token });
  next();
};

export const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

// Failed sign-ins per address and account: 8 tries every 10 minutes.
const attempts = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 10 * 60_000;
const MAX_FAILURES = 8;
const throttled = (key: string) => {
  const entry = attempts.get(key);
  return !!entry && entry.resetAt > Date.now() && entry.count >= MAX_FAILURES;
};
const recordFailure = (key: string) => {
  const entry = attempts.get(key);
  if (!entry || entry.resetAt <= Date.now()) attempts.set(key, { count: 1, resetAt: Date.now() + WINDOW_MS });
  else entry.count++;
  if (attempts.size > 5000) for (const [k, v] of attempts) if (v.resetAt <= Date.now()) attempts.delete(k);
};

export function authRouter(ctx: Context) {
  const router = Router();
  const { db, save } = ctx;

  const startSession = (res: Response, user: StoredUser) => {
    const token = crypto.randomBytes(32).toString('hex');
    ctx.store.sessions.create(tokenKey(token), user.id);
    res.json({ token, user: ctx.meUser(user) });
  };

  // New accounts join nothing automatically; they only need to appear in the directory.
  const announce = (user: StoredUser) => {
    db.users.push(user);
    ctx.pushUser(user);
  };

  router.post('/login', (req, res) => {
    const identifier = text(req.body.identifier, 200).toLowerCase();
    const key = `${req.ip}|${identifier}`;
    if (throttled(key)) return res.status(429).json({ error: 'too_many_attempts' });
    const user = db.users.find(
      (u) => u.email.toLowerCase() === identifier || u.mssv?.toLowerCase() === identifier
    );
    if (!user || !verifyPassword(String(req.body.password || ''), user.passwordHash)) {
      recordFailure(key);
      return res.status(401).json({ error: 'bad_credentials' });
    }
    attempts.delete(key);
    startSession(res, user);
  });

  router.post('/register', limits.register, (req, res) => {
    const { values, errors } = validateRegistration(req.body || {});
    const { name, email, mssv, password } = values;
    if (!errors.email && db.users.some((u) => u.email.toLowerCase() === email)) errors.email = 'emailInUse';
    if (!errors.mssv && db.users.some((u) => u.mssv?.toLowerCase() === mssv.toLowerCase())) errors.mssv = 'mssvInUse';
    if (Object.keys(errors).length) return res.status(400).json({ error: 'validation', fields: errors });
    const user: StoredUser = {
      id: newId('user'),
      name,
      email,
      mssv,
      faculty: text(req.body.faculty, 120),
      passwordHash: hashPassword(password),
      preferredStatus: 'online',
      showOnline: true,
      role: 'student',
    };
    announce(user);
    startSession(res, user);
  });

  // The browser signs in with Google through Firebase and sends us the Firebase ID token.
  router.post('/google', async (req, res) => {
    const config = firebaseConfig();
    if (!config) return res.status(404).json({ error: 'google_disabled' });
    let profile;
    try {
      profile = await verifyFirebaseToken(String(req.body.credential || ''), config.projectId);
    } catch {
      return res.status(502).json({ error: 'google_unreachable' });
    }
    if (!profile) return res.status(401).json({ error: 'bad_credentials' });

    let user = db.users.find((u) => u.email.toLowerCase() === profile.email);
    if (!user) {
      user = {
        id: newId('user'),
        name: text(profile.name, 80) || profile.email.split('@')[0],
        email: profile.email,
        avatar: profile.picture,
        preferredStatus: 'online',
        showOnline: true,
        role: 'student',
        emailVerified: true,
      };
      announce(user);
    } else if (!user.emailVerified) {
      // Anyone could have registered this address with a password. Google proves who owns it,
      // so drop that password and its sessions.
      delete user.passwordHash;
      for (const key of ctx.store.sessions.keysForUser(user.id)) revokeSession(ctx, key);
      user.emailVerified = true;
    }
    startSession(res, user);
  });

  router.post('/logout', requireAuth(ctx), (req, res) => {
    const { token } = req as AuthedRequest;
    revokeSession(ctx, tokenKey(token));
    res.json({ ok: true });
  });

  return router;
}
