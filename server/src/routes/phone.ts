import type { FastifyInstance, FastifyRequest } from 'fastify';
import { createHash, randomBytes } from 'node:crypto';
import { requireUser } from '../auth.js';
import { one, q } from '../db.js';
import { hub } from '../hub.js';
import { isPushEndpoint, pushPublicKey, sendPush, unreadChats } from '../push.js';
import { clampStr, pathOf } from '../util.js';

const hash = (key: string) => createHash('sha256').update(key).digest('hex');
const isId = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

// A widget key opens /api/widget for one project and nothing else. Only its hash is stored.
async function widgetKey(req: FastifyRequest) {
  const m = /^Bearer (wk_[\w-]{20,100})$/.exec(req.headers.authorization || '');
  if (!m) return null;
  return one<{ project_id: string; project: string }>(
    `update widget_keys k set last_used_at = now() from projects p
      where p.id = k.project_id and k.key_hash = $1 returning k.project_id, p.name as project`,
    [hash(m[1])],
  );
}

function timeZone(v: unknown) {
  try {
    return new Intl.DateTimeFormat('en', { timeZone: String(v || 'UTC') }).resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
}

export default async function phoneRoutes(app: FastifyInstance) {
  // What the Home Screen widget shows.
  app.get('/api/widget', async (req, reply) => {
    reply.header('cache-control', 'no-store');
    const key = await widgetKey(req);
    if (!key) return reply.code(401).send({ error: 'Unknown widget key' });
    const pid = key.project_id;
    const online = hub.onlineVisitors(pid);
    const [unread, today, chats, visitors] = await Promise.all([
      unreadChats(pid),
      one<{ n: number }>(
        `select count(*)::int as n from sessions
          where project_id = $1 and started_at >= date_trunc('day', now() at time zone $2) at time zone $2`,
        [pid, timeZone((req.query as any)?.tz)],
      ),
      q(
        `select c.id, c.person_id, p.name, p.email, c.last_message_preview as text, c.last_message_at as at
           from conversations c join persons p on p.id = c.person_id
          where c.project_id = $1 and c.status = 'open' and c.unread_agent > 0
          order by c.last_message_at desc limit 5`,
        [pid],
      ),
      q('select id, name, email from persons where id = any($1::uuid[]) order by last_seen desc limit 5', [online.map((o) => o.personId)]),
    ]);
    return {
      project: key.project,
      online: online.length,
      unread,
      today: today!.n,
      chats: chats.map((c) => ({ id: c.id, name: c.name || c.email || 'Visitor', text: c.text || '', at: c.at, online: hub.isOnline(c.person_id) })),
      visitors: visitors.map((v) => ({ name: v.name || v.email || 'Visitor', page: pathOf(online.find((o) => o.personId === v.id)?.url) || '/' })),
    };
  });

  app.register(async (r) => {
    r.addHook('preHandler', requireUser);

    r.get('/api/phone', async (req) => ({
      publicKey: pushPublicKey(),
      devices: await q('select id, endpoint, label, messages, visitors, created_at from push_subscriptions where user_id = $1 order by created_at', [
        req.user.id,
      ]),
      widgetKeys: await q(
        `select k.id, k.created_at, k.last_used_at, p.name as project from widget_keys k join projects p on p.id = k.project_id
          where k.user_id = $1 order by k.created_at`,
        [req.user.id],
      ),
    }));

    r.post('/api/push', async (req, reply) => {
      const b = req.body as any;
      const s = b?.subscription;
      if (!isPushEndpoint(s?.endpoint)) return reply.code(400).send({ error: 'This browser uses a push service hostpog does not know' });
      const p256dh = clampStr(s.keys?.p256dh, 200);
      const auth = clampStr(s.keys?.auth, 100);
      if (!p256dh || !auth) return reply.code(400).send({ error: 'Incomplete subscription' });
      await q(
        `insert into push_subscriptions (user_id, endpoint, p256dh, auth, label) values ($1, $2, $3, $4, $5)
         on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, label = excluded.label`,
        [req.user.id, s.endpoint, p256dh, auth, clampStr(b.label, 60) || 'Device'],
      );
      return { ok: true };
    });

    r.patch('/api/push/:id', async (req, reply) => {
      const { id } = req.params as { id: string };
      const b = req.body as any;
      const flag = (v: unknown) => (typeof v === 'boolean' ? v : null);
      const row = isId(id)
        ? await one(
            `update push_subscriptions set messages = coalesce($3, messages), visitors = coalesce($4, visitors)
              where id = $1 and user_id = $2 returning id`,
            [id, req.user.id, flag(b?.messages), flag(b?.visitors)],
          )
        : null;
      return row ? { ok: true } : reply.code(404).send({ error: 'Not found' });
    });

    r.post('/api/push/:id/test', async (req, reply) => {
      const { id } = req.params as { id: string };
      const s = isId(id) ? await one('select * from push_subscriptions where id = $1 and user_id = $2', [id, req.user.id]) : null;
      if (!s) return reply.code(404).send({ error: 'Not found' });
      const failed = await sendPush(s, {
        title: 'Notifications are on',
        body: 'You will hear from hostpog when a visitor writes.',
        url: '/phone',
        tag: 'test',
        badge: await unreadChats(),
      });
      return failed ? reply.code(502).send({ error: failed }) : { ok: true };
    });

    r.delete('/api/push/:id', async (req) => {
      const { id } = req.params as { id: string };
      if (isId(id)) await q('delete from push_subscriptions where id = $1 and user_id = $2', [id, req.user.id]);
      return { ok: true };
    });

    r.post('/api/widget-keys', async (req, reply) => {
      const pid = String((req.body as any)?.projectId || '');
      if (!isId(pid) || !(await one('select 1 from projects where id = $1', [pid]))) return reply.code(404).send({ error: 'Project not found' });
      const key = 'wk_' + randomBytes(32).toString('base64url');
      await q('insert into widget_keys (user_id, project_id, key_hash) values ($1, $2, $3)', [req.user.id, pid, hash(key)]);
      return { key };
    });

    r.delete('/api/widget-keys/:id', async (req) => {
      const { id } = req.params as { id: string };
      if (isId(id)) await q('delete from widget_keys where id = $1 and user_id = $2', [id, req.user.id]);
      return { ok: true };
    });
  });
}
