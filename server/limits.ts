// Fixed-window rate limits. Signed-in routes count per account, so students who
// share one campus IP never use up each other's allowance; only routes that have
// no account yet (registration) fall back to the client address.
import type { NextFunction, Request, Response } from 'express';
import type { AuthedRequest } from './auth';

interface Rule {
  /** Name used in the counter key, so two rules never share a count. */
  name: string;
  windowMs: number;
  max: number;
  /** Who is counted. Returning undefined skips the limit. */
  keyOf: (req: Request) => string | undefined;
}

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
let lastSweep = 0;

function sweep(at: number) {
  if (at - lastSweep < 60_000) return;
  lastSweep = at;
  for (const [key, bucket] of buckets) if (bucket.resetAt <= at) buckets.delete(key);
}

/** Returns the seconds to wait when over the limit, otherwise 0 and counts this request. */
export function hit(key: string, windowMs: number, max: number, at = Date.now()): number {
  sweep(at);
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= at) {
    buckets.set(key, { count: 1, resetAt: at + windowMs });
    return 0;
  }
  if (bucket.count >= max) return Math.max(1, Math.ceil((bucket.resetAt - at) / 1000));
  bucket.count++;
  return 0;
}

export function limit(rule: Rule) {
  return (req: Request, res: Response, next: NextFunction) => {
    const who = rule.keyOf(req);
    if (!who) return next();
    const wait = hit(`${rule.name}|${who}`, rule.windowMs, rule.max);
    if (!wait) return next();
    res.setHeader('Retry-After', String(wait));
    res.status(429).json({ error: 'rate_limited' });
  };
}

const account = (req: Request) => (req as Partial<AuthedRequest>).user?.id;
const address = (req: Request) => req.ip || req.socket.remoteAddress || undefined;

const MINUTE = 60_000;

export const limits = {
  /** Every signed-in request, per account. */
  api: limit({ name: 'api', windowMs: MINUTE, max: 300, keyOf: account }),
  /** Sending messages, per account: about 3 a second, in bursts of 30. */
  send: limit({ name: 'send', windowMs: 10_000, max: 30, keyOf: account }),
  /** File uploads, per account. */
  upload: limit({ name: 'upload', windowMs: 60 * MINUTE, max: 30, keyOf: account }),
  /** New accounts have no identity yet, so count by address, generously for shared campus wifi. */
  register: limit({ name: 'register', windowMs: 60 * MINUTE, max: 60, keyOf: address }),
};

/** For tests. */
export const resetLimits = () => buckets.clear();
