import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import fstatic from '@fastify/static';
import websocket from '@fastify/websocket';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { ensureSecretKey, migrate, pool, q, waitForDb } from './db.js';
import publicRoutes from './routes/public.js';
import accountRoutes from './routes/account.js';
import storageRoutes from './routes/storage.js';
import { pruneRecordings } from './retention.js';
import analyticsRoutes from './routes/analytics.js';
import inboxRoutes from './routes/inbox.js';
import phoneRoutes from './routes/phone.js';
import { ensurePushKeys } from './push.js';
import { watchSockets } from './hub.js';

const here = dirname(fileURLToPath(import.meta.url));
// Works from src/ (dev) and dist/ (prod): both sit next to ../public.
const publicDir = join(here, '..', 'public');
const appDir = join(publicDir, 'app');

const app = Fastify({
  logger: { level: config.isProd ? 'warn' : 'info' },
  trustProxy: true,
  bodyLimit: 20 * 1024 * 1024,
});

await app.register(cookie);
// The tracker runs on customer sites, so public endpoints accept any origin.
// Dashboard endpoints rely on a same-site cookie, which other origins never send.
await app.register(cors, {
  origin: (origin, cb) => cb(null, true),
  credentials: false,
});
await app.register(websocket, { options: { maxPayload: 1024 * 1024 } });

app.get('/health', async () => {
  await pool.query('select 1');
  return { ok: true };
});

await app.register(publicRoutes);
await app.register(accountRoutes);
await app.register(storageRoutes);
await app.register(analyticsRoutes);
await app.register(inboxRoutes);
await app.register(phoneRoutes);

await app.register(fstatic, {
  root: publicDir,
  prefix: '/',
  index: false,
  setHeaders(reply, path) {
    const res = reply as any;
    const set = (k: string, v: string) => (typeof res.header === 'function' ? res.header(k, v) : res.setHeader(k, v));
    if (path.endsWith('hostpog.js')) {
      set('cache-control', 'public, max-age=300');
      set('access-control-allow-origin', '*');
    } else if (path.includes('/app/assets/')) {
      set('cache-control', 'public, max-age=31536000, immutable');
    } else if (path.endsWith('sw.js')) {
      set('cache-control', 'no-cache');
    }
  },
});


// Single-page dashboard: the root and unknown GETs serve its index.html.
function sendApp(reply: any) {
  if (existsSync(join(appDir, 'index.html'))) {
    reply.header('cache-control', 'no-cache');
    return reply.sendFile('index.html', appDir);
  }
  return reply
    .type('text/html')
    .send('<p style="font-family:system-ui;padding:40px">Dashboard not built. In development open <a href="http://localhost:5173">localhost:5173</a>.</p>');
}
app.get('/', (_req, reply) => sendApp(reply));
app.setNotFoundHandler((req, reply) => {
  if (req.method === 'GET' && !req.url.startsWith('/api') && !req.url.startsWith('/ws')) return sendApp(reply);
  reply.code(404).send({ error: 'Not found' });
});

await waitForDb();
await migrate();
await ensureSecretKey();
await ensurePushKeys();
watchSockets(app.websocketServer.clients);

// Drop recordings past their retention window, once an hour.
const prune = () => pruneRecordings().catch(() => {});
prune();
setInterval(prune, 3600_000).unref();

await app.listen({ port: config.port, host: config.host });
console.log(`\n  hostpog is running on http://localhost:${config.port}\n`);
