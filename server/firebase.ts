// Verifies Firebase Auth ID tokens with Google's public keys (no service account needed).
import crypto from 'crypto';

const CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

/** The public web config, or undefined when Google sign-in is not set up. */
export function firebaseConfig() {
  const { FIREBASE_API_KEY: apiKey, FIREBASE_PROJECT_ID: projectId, FIREBASE_APP_ID: appId } = process.env;
  if (!apiKey || !projectId) return undefined;
  return { apiKey, projectId, appId, authDomain: process.env.FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com` };
}

let cache: { certs: Record<string, string>; expires: number } | undefined;

async function googleCerts() {
  if (cache && cache.expires > Date.now()) return cache.certs;
  const res = await fetch(CERTS_URL);
  if (!res.ok) throw new Error(`certs ${res.status}`);
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') || '')?.[1] || 3600);
  cache = { certs: (await res.json()) as Record<string, string>, expires: Date.now() + maxAge * 1000 };
  return cache.certs;
}

const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

export interface GoogleProfile {
  email: string;
  name?: string;
  picture?: string;
}

/** Returns the Google profile, or null when the token must be refused. Throws if Google is unreachable. */
export async function verifyFirebaseToken(token: string, projectId: string, certs = googleCerts): Promise<GoogleProfile | null> {
  const [head, body, signature] = token.split('.');
  if (!signature) return null;
  let header, claims;
  try {
    header = decode(head);
    claims = decode(body);
  } catch {
    return null;
  }
  const cert = (await certs())[header?.kid];
  if (header?.alg !== 'RS256' || !cert) return null;
  if (!crypto.verify('RSA-SHA256', Buffer.from(`${head}.${body}`), cert, Buffer.from(signature, 'base64url'))) return null;

  const now = Date.now() / 1000;
  const valid =
    claims.aud === projectId &&
    claims.iss === `https://securetoken.google.com/${projectId}` &&
    typeof claims.sub === 'string' &&
    claims.sub !== '' &&
    claims.exp > now &&
    claims.iat <= now + 60 &&
    claims.email_verified === true &&
    claims.firebase?.sign_in_provider === 'google.com';
  return valid && claims.email ? { email: String(claims.email).toLowerCase(), name: claims.name, picture: claims.picture } : null;
}
