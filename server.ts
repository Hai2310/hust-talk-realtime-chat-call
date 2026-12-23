import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server as SocketIOServer } from 'socket.io';
import { apiRouter } from './server/api';
import { authRouter, bearerToken, userFromToken } from './server/auth';
import { createContext } from './server/context';
import { firebaseConfig } from './server/firebase';
import { setupRealtime } from './server/realtime';
import { openStore } from './server/store';

const root = path.dirname(fileURLToPath(import.meta.url));
// Real environment variables win over the files
dotenv.config({ path: [path.join(root, '.env.local'), path.join(root, '.env')], quiet: true });
const uploadsDir = path.resolve(process.env.UPLOADS_DIR || path.join(root, 'uploads'));
const dataDir = path.resolve(process.env.DATA_DIR || path.join(root, 'data'));
fs.mkdirSync(uploadsDir, { recursive: true });

const app = express();
const server = http.createServer(app);
// Same-origin only: the client is served by this process.
const io = new SocketIOServer(server, { pingInterval: 10000, pingTimeout: 5000 });

const store = openStore(dataDir);
const ctx = createContext(io, store);
setupRealtime(ctx);

app.disable('x-powered-by');
// Behind cloudflared, Nginx or Caddy every request arrives from the proxy on this machine.
// Trusting only loopback makes req.ip the real visitor without letting outsiders forge it.
// Set TRUST_PROXY=false when the server faces the Internet directly.
const trustProxy = process.env.TRUST_PROXY;
app.set('trust proxy', trustProxy === undefined || trustProxy === '' ? 'loopback' : trustProxy === 'false' ? false : trustProxy);
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});
app.use(express.json({ limit: '256kb' }));

// Uploaded files are untrusted: never let them run as a page on this origin.
app.use(
  '/uploads',
  express.static(uploadsDir, {
    setHeaders: (res, file) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      if (!/\.(png|jpe?g|gif|webp|avif|mp4|webm|ogg|mp3|m4a|wav)$/i.test(file)) {
        res.setHeader('Content-Disposition', 'attachment');
      }
    },
  })
);

// STUN by default; add a TURN server for calls across strict NATs.
const iceServers = () => [
  { urls: process.env.STUN_URL || 'stun:stun.l.google.com:19302' },
  ...(process.env.TURN_URL
    ? [{ urls: process.env.TURN_URL.split(',').map((u) => u.trim()), username: process.env.TURN_USERNAME, credential: process.env.TURN_CREDENTIAL }]
    : []),
];

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), timestamp: new Date().toISOString() });
});
app.get('/api/config', (req, res) => {
  // TURN credentials cost money: only signed-in users get them
  const signedIn = !!userFromToken(ctx, bearerToken(req));
  res.json({ iceServers: signedIn ? iceServers() : [], firebase: firebaseConfig(), demo: process.env.SEED_DEMO !== 'false' });
});
app.use('/api/auth', authRouter(ctx));
app.use('/api', apiRouter(ctx, uploadsDir));

async function start() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(root, 'dist')));
    app.get('*', (_req, res) => res.sendFile(path.join(root, 'dist', 'index.html')));
  }
  const port = process.env.PORT || 3000;
  server.listen(port, () => console.log(`[HustMess] http://localhost:${port}`));
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    store.close();
    process.exit(0);
  });
}

start().catch((err) => console.error('[HustMess] start failed', err));
