import { countryOf } from '../countries.js';
import type { FastifyInstance } from 'fastify';
import { gzipSync } from 'node:zlib';
import { one, q } from '../db.js';
import { hub } from '../hub.js';
import { pushMessage, pushVisitor } from '../push.js';
import { clampStr, mergeWidget, parseUA, pathOf } from '../util.js';

type Project = { id: string; name: string; widget: any };
const projectCache = new Map<string, { p: Project | null; at: number }>();

export async function projectByKey(key: unknown): Promise<Project | null> {
  if (typeof key !== 'string' || key.length > 64) return null;
  const hit = projectCache.get(key);
  if (hit && Date.now() - hit.at < 30_000) return hit.p;
  const p = await one<Project>('select id, name, widget from projects where public_key = $1', [key]);
  projectCache.set(key, { p, at: Date.now() });
  return p;
}

export function invalidateProjectCache() {
  projectCache.clear();
}

export async function upsertPerson(projectId: string, distinctId: string, data?: { email?: string; name?: string; props?: any }) {
  const email = clampStr(data?.email, 320);
  const name = clampStr(data?.name, 200);
  const props = data?.props && typeof data.props === 'object' ? data.props : {};
  const row = await one<{ id: string; internal: boolean }>(
    `insert into persons (project_id, distinct_id, email, name, properties, internal)
     values ($1, $2, $3, $4, $5, exists (select 1 from users u where lower(u.email) = lower($3)))
     on conflict (project_id, distinct_id) do update set
       last_seen = now(),
       email = coalesce(excluded.email, persons.email),
       name = coalesce(excluded.name, persons.name),
       properties = persons.properties || excluded.properties,
       internal = persons.internal or exists (select 1 from users u where lower(u.email) = lower(coalesce(excluded.email, persons.email)))
     returning id, internal`,
    [projectId, distinctId.slice(0, 200), email, name, props],
  );
  internalCache.set(row!.id, { v: !!row!.internal, at: Date.now() });
  return row!.id;
}

// Someone on the team (marked on their profile, or signed in with a dashboard user's email)
// is never recorded and never sets off a notification.
const internalCache = new Map<string, { v: boolean; at: number }>();
export async function isInternal(personId: string) {
  const hit = internalCache.get(personId);
  if (hit && Date.now() - hit.at < 60_000) return hit.v;
  const row = await one<{ internal: boolean }>('select internal from persons where id = $1', [personId]);
  if (internalCache.size > 20_000) internalCache.clear();
  internalCache.set(personId, { v: !!row?.internal, at: Date.now() });
  return !!row?.internal;
}
export function setInternalCache(personId: string, v: boolean) {
  internalCache.set(personId, { v, at: Date.now() });
}

export async function conversationPayload(id: string) {
  return one(
    `select c.*, p.name as person_name, p.email as person_email, p.distinct_id, p.properties as person_properties,
            u.name as assignee_name, u.avatar_url as assignee_avatar
       from conversations c
       join persons p on p.id = c.person_id
       left join users u on u.id = c.assignee_id
      where c.id = $1`,
    [id],
  );
}

export async function publicAgents() {
  const users = await q<{ id: string; name: string; avatar_url: string | null }>(
    'select id, name, avatar_url from users order by created_at limit 8',
  );
  const online = new Set(hub.onlineAgentIds());
  return users.map((u) => ({ id: u.id, name: u.name.split(' ')[0], avatar: u.avatar_url, online: online.has(u.id) }));
}

export default async function publicRoutes(app: FastifyInstance) {
  // sendBeacon posts text/plain to avoid CORS preflights; parse it as JSON.
  app.addContentTypeParser('text/plain', { parseAs: 'string', bodyLimit: 20 * 1024 * 1024 }, (_req, body, done) => {
    try {
      done(null, JSON.parse(body as string));
    } catch (e) {
      done(e as Error, undefined);
    }
  });

  app.get('/api/public/config', async (req, reply) => {
    const { key, d } = req.query as { key?: string; d?: string };
    const project = await projectByKey(key);
    if (!project) return reply.code(404).send({ error: 'Unknown project key' });
    const [agents, person] = await Promise.all([
      publicAgents(),
      d ? one<{ internal: boolean }>('select internal from persons where project_id = $1 and distinct_id = $2', [project.id, String(d).slice(0, 200)]) : null,
    ]);
    reply.header('cache-control', 'no-store');
    return {
      project: { name: project.name },
      widget: mergeWidget(project.widget),
      agents,
      online: agents.some((a) => a.online),
      internal: !!person?.internal,
    };
  });

  app.post('/api/public/ingest', { bodyLimit: 20 * 1024 * 1024 }, async (req, reply) => {
    const body = req.body as any;
    const project = await projectByKey(body?.key);
    if (!project) return reply.code(404).send({ error: 'Unknown project key' });
    const distinctId = clampStr(body.d, 200);
    const sessionId = clampStr(body.s, 100);
    if (!distinctId || !sessionId) return reply.code(400).send({ error: 'Missing ids' });

    const personId = await upsertPerson(project.id, distinctId, body.person);
    const internal = await isInternal(personId);
    const meta = body.meta || {};
    const timezone = clampStr(meta.tz, 80);
    const ua = parseUA(String(req.headers['user-agent'] || ''));
    const events: any[] = Array.isArray(body.events) ? body.events.slice(0, 1000) : [];
    const rec: any[] = Array.isArray(body.rec) && !internal ? body.rec : [];
    const now = Date.now();
    const times = [...events.map((e) => Number(e.t)), ...rec.map((e) => Number(e.timestamp))].filter((t) => t > 0);
    const firstTs = times.length ? Math.min(...times) : now;
    const lastTs = times.length ? Math.max(...times) : now;

    await q(
      `insert into sessions (id, project_id, person_id, started_at, last_activity, entry_url, last_url, referrer, browser, os, device, screen, timezone, country)
       values ($1, $2, $3, to_timestamp($4 / 1000.0), to_timestamp($5 / 1000.0), $6, $6, $7, $8, $9, $10, $11, $12, $13)
       on conflict (id) do update set
         last_activity = greatest(sessions.last_activity, excluded.last_activity),
         last_url = coalesce(excluded.last_url, sessions.last_url),
         person_id = excluded.person_id`,
      [
        sessionId,
        project.id,
        personId,
        firstTs,
        lastTs,
        clampStr(meta.url, 2000),
        clampStr(meta.referrer, 2000),
        ua.browser,
        ua.os,
        ua.device,
        clampStr(meta.screen, 40),
        timezone,
        countryOf(timezone, req.headers['cf-ipcountry']),
      ],
    );

    if (events.length) {
      const names: string[] = [], urls: (string | null)[] = [], paths: (string | null)[] = [], props: string[] = [], ts: number[] = [];
      let pageviews = 0, clicks = 0;
      for (const e of events) {
        const name = clampStr(e.n, 200);
        if (!name) continue;
        const url = clampStr(e.u, 2000);
        names.push(name);
        urls.push(url);
        paths.push(pathOf(url));
        props.push(JSON.stringify(e.p && typeof e.p === 'object' ? e.p : {}));
        ts.push(Number(e.t) || now);
        if (name === '$pageview') pageviews++;
        if (name === '$click') clicks++;
      }
      await q(
        `insert into events (project_id, session_id, person_id, name, url, path, properties, ts)
         select $1, $2, $3, n, u, pa, pr::jsonb, to_timestamp(t / 1000.0)
           from unnest($4::text[], $5::text[], $6::text[], $7::text[], $8::float8[]) as x(n, u, pa, pr, t)`,
        [project.id, sessionId, personId, names, urls, paths, props, ts],
      );
      await q(
        `update sessions set event_count = event_count + $2, pageviews = pageviews + $3, clicks = clicks + $4 where id = $1`,
        [sessionId, names.length, pageviews, clicks],
      );
      if (pageviews) {
        const lastPv = [...events].reverse().find((e) => e.n === '$pageview');
        if (lastPv) hub.toAgents({ type: 'visitor.page', projectId: project.id, personId, url: lastPv.u, sessionId });
      }
    }

    if (rec.length) {
      const data = gzipSync(Buffer.from(JSON.stringify(rec)));
      await q(
        `insert into recording_chunks (session_id, project_id, first_ts, last_ts, data) values ($1, $2, $3, $4, $5)`,
        [sessionId, project.id, firstTs, lastTs, data],
      );
      await q(`update sessions set has_recording = true, recording_bytes = recording_bytes + $2 where id = $1`, [
        sessionId,
        data.length,
      ]);
    }
    return internal ? { ok: true, internal: true } : { ok: true };
  });

  // Restore the visitor's chat thread.
  app.get('/api/public/conversation', async (req, reply) => {
    const { key, d } = req.query as { key?: string; d?: string };
    const project = await projectByKey(key);
    if (!project || !d) return reply.code(404).send({ error: 'Not found' });
    const person = await one<{ id: string; email: string | null; name: string | null }>(
      'select id, email, name from persons where project_id = $1 and distinct_id = $2',
      [project.id, d],
    );
    if (!person) return { conversation: null, messages: [], person: null };
    const convo = await one(
      `select id, status, unread_visitor, agent_last_read_at from conversations where person_id = $1 order by last_message_at desc limit 1`,
      [person.id],
    );
    const messages = convo
      ? await q(
          `select m.id, m.sender, m.body, m.created_at, u.name as agent_name, u.avatar_url as agent_avatar
             from messages m left join users u on u.id = m.user_id
            where conversation_id = $1 order by created_at asc limit 500`,
          [convo.id],
        )
      : [];
    return { conversation: convo, messages, person: { email: person.email, name: person.name } };
  });

  app.post('/api/public/messages', async (req, reply) => {
    const body = req.body as any;
    const project = await projectByKey(body?.key);
    const text = clampStr(body?.body, 5000)?.trim();
    const distinctId = clampStr(body?.d, 200);
    if (!project || !distinctId) return reply.code(404).send({ error: 'Not found' });
    if (!text) return reply.code(400).send({ error: 'Empty message' });

    const personId = await upsertPerson(project.id, distinctId, body.person);
    const sessionId = clampStr(body.s, 100);
    let convo = await one<{ id: string }>(
      'select id from conversations where person_id = $1 order by last_message_at desc limit 1',
      [personId],
    );
    let isNew = false;
    if (!convo) {
      isNew = true;
      convo = await one<{ id: string }>(
        'insert into conversations (project_id, person_id, session_id) values ($1, $2, $3) returning id',
        [project.id, personId, sessionId],
      );
      // Seed the thread with the widget's welcome message so the inbox shows what the visitor saw.
      const welcome = mergeWidget(project.widget).welcomeMessage;
      if (welcome) {
        await q(
          `insert into messages (conversation_id, sender, body, created_at) values ($1, 'bot', $2, now() - interval '1 second')`,
          [convo!.id, welcome],
        );
      }
    }
    const msg = await one(
      `insert into messages (conversation_id, sender, body, session_id, url) values ($1, 'visitor', $2, $3, $4)
       returning id, sender, body, created_at`,
      [convo!.id, text, sessionId, clampStr(body.url, 2000)],
    );
    await q(
      `update conversations set status = 'open', last_message_at = now(), last_message_preview = $2,
              last_message_sender = 'visitor', unread_agent = unread_agent + 1, session_id = coalesce($3, session_id)
        where id = $1`,
      [convo!.id, text.slice(0, 200), sessionId],
    );
    const conversation = await conversationPayload(convo!.id);
    hub.toAgents({ type: 'message.new', projectId: project.id, conversation, message: msg, isNew });
    if (!(await isInternal(personId))) pushMessage(conversation, text);
    hub.toVisitor(personId, { type: 'message.new', message: msg, echo: true, clientId: body.clientId });
    return { message: msg, conversationId: convo!.id };
  });

  app.post('/api/public/contact', async (req, reply) => {
    const body = req.body as any;
    const project = await projectByKey(body?.key);
    const distinctId = clampStr(body?.d, 200);
    if (!project || !distinctId) return reply.code(404).send({ error: 'Not found' });
    const email = clampStr(body.email, 320)?.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply.code(400).send({ error: 'Invalid email' });
    const personId = await upsertPerson(project.id, distinctId, { email, name: body.name });
    const convo = await one<{ id: string }>(
      'select id from conversations where person_id = $1 order by last_message_at desc limit 1',
      [personId],
    );
    if (convo) {
      await q(`insert into messages (conversation_id, sender, body) values ($1, 'system', $2)`, [
        convo.id,
        `Visitor shared their email: ${email}`,
      ]);
      hub.toAgents({ type: 'conversation.updated', projectId: project.id, conversation: await conversationPayload(convo.id) });
    }
    return { ok: true };
  });

  app.post('/api/public/read', async (req, reply) => {
    const body = req.body as any;
    const project = await projectByKey(body?.key);
    if (!project || !body?.d) return reply.code(404).send({ error: 'Not found' });
    const row = await one<{ id: string }>(
      `update conversations c set unread_visitor = 0, visitor_last_read_at = now()
         from persons p where p.id = c.person_id and p.project_id = $1 and p.distinct_id = $2
       returning c.id`,
      [project.id, String(body.d)],
    );
    if (row) hub.toAgents({ type: 'conversation.read', projectId: project.id, conversationId: row.id, by: 'visitor' });
    return { ok: true };
  });

  app.get('/ws/visitor', { websocket: true }, async (socket, req) => {
    const { key, d, s, url } = req.query as Record<string, string>;
    const project = await projectByKey(key);
    if (!project || !d) return socket.close(1008, 'bad project');
    const personId = await upsertPerson(project.id, d);
    const conn: { ws: typeof socket; projectId: string; personId: string; sessionId?: string; url?: string } = {
      ws: socket,
      projectId: project.id,
      personId,
      sessionId: s,
      url,
    };
    if (!hub.isOnline(personId) && !(await isInternal(personId))) pushVisitor(project.id, personId, url);
    hub.addVisitor(conn);
    socket.send(JSON.stringify({ type: 'agents.presence', online: hub.onlineAgentIds().length > 0 }));

    socket.on('message', async (raw) => {
      let msg: any;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (msg.type === 'typing') {
        hub.toAgents({
          type: 'typing',
          from: 'visitor',
          projectId: project.id,
          personId,
          typing: !!msg.typing,
          preview: clampStr(msg.preview, 500),
        });
      } else if (msg.type === 'page') {
        conn.url = clampStr(msg.url, 2000) || undefined;
        hub.toAgents({ type: 'visitor.page', projectId: project.id, personId, url: conn.url, sessionId: s });
      } else if (msg.type === 'ping') {
        socket.send('{"type":"pong"}');
      }
    });
    socket.on('close', () => hub.removeVisitor(conn));
  });
}
