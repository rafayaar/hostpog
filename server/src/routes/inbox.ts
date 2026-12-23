import type { FastifyInstance } from 'fastify';
import { requireUser, userFromRequest } from '../auth.js';
import { one, q } from '../db.js';
import { hub } from '../hub.js';
import { clampStr } from '../util.js';
import { conversationPayload } from './public.js';

type Agent = { id: string; name: string; avatar_url: string | null };

/** Saves an agent's reply (or internal note) and delivers it to the visitor and the rest of the team. */
async function sendAgentMessage(convo: { id: string; person_id: string; project_id: string }, user: Agent, text: string, isNote = false) {
  const msg = await one(
    `insert into messages (conversation_id, sender, user_id, body) values ($1, $2, $3, $4) returning *`,
    [convo.id, isNote ? 'note' : 'agent', user.id, text],
  );
  const full = { ...msg, agent_name: user.name, agent_avatar: user.avatar_url };
  if (!isNote) {
    await q(
      `update conversations set last_message_at = now(), last_message_preview = $2, last_message_sender = 'agent',
              unread_visitor = unread_visitor + 1, unread_agent = 0, agent_last_read_at = now(),
              assignee_id = coalesce(assignee_id, $3)
        where id = $1`,
      [convo.id, text.slice(0, 200), user.id],
    );
    hub.toVisitor(convo.person_id, {
      type: 'message.new',
      message: { id: msg.id, sender: 'agent', body: text, created_at: msg.created_at, agent_name: user.name.split(' ')[0], agent_avatar: user.avatar_url },
    });
  }
  const conversation = await conversationPayload(convo.id);
  hub.toAgents({ type: 'message.new', projectId: convo.project_id, conversation, message: full });
  return full;
}

export default async function inboxRoutes(app: FastifyInstance) {
  app.get('/ws/agent', { websocket: true }, async (socket, req) => {
    const user = await userFromRequest(req);
    if (!user) return socket.close(1008, 'unauthorized');
    const conn = { ws: socket, userId: user.id };
    hub.addAgent(conn);
    socket.on('message', async (raw) => {
      let msg: any;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (msg.type === 'typing' && msg.personId) {
        hub.toVisitor(String(msg.personId), {
          type: 'typing',
          typing: !!msg.typing,
          agent: { name: user.name.split(' ')[0], avatar: user.avatar_url },
        });
        hub.toAgents({ type: 'typing', from: 'agent', userId: user.id, name: user.name, personId: msg.personId, typing: !!msg.typing });
      } else if (msg.type === 'ping') {
        socket.send('{"type":"pong"}');
      }
    });
    socket.on('close', () => hub.removeAgent(conn));
  });

  app.register(async (r) => {
    r.addHook('preHandler', requireUser);

    r.get('/api/projects/:pid/conversations', async (req) => {
      const { pid } = req.params as { pid: string };
      const qs = req.query as any;
      const params: unknown[] = [pid];
      const where = ['c.project_id = $1'];
      if (qs.status && qs.status !== 'all') {
        params.push(qs.status);
        where.push(`c.status = $${params.length}`);
      }
      if (qs.mine === '1') {
        params.push(req.user.id);
        where.push(`c.assignee_id = $${params.length}`);
      }
      if (qs.unassigned === '1') where.push('c.assignee_id is null');
      if (qs.q) {
        params.push(`%${String(qs.q).toLowerCase()}%`);
        where.push(`(lower(coalesce(p.email,'')) like $${params.length} or lower(coalesce(p.name,'')) like $${params.length}
                     or exists (select 1 from messages m where m.conversation_id = c.id and lower(m.body) like $${params.length}))`);
      }
      const rows = await q(
        `select c.*, p.name as person_name, p.email as person_email, p.distinct_id, p.properties as person_properties,
                u.name as assignee_name, u.avatar_url as assignee_avatar
           from conversations c join persons p on p.id = c.person_id left join users u on u.id = c.assignee_id
          where ${where.join(' and ')} order by c.last_message_at desc limit 100`,
        params,
      );
      const counts = await one(
        `select count(*) filter (where status = 'open')::int as open, count(*) filter (where status = 'resolved')::int as resolved,
                count(*) filter (where status = 'open' and assignee_id = $2)::int as mine,
                count(*) filter (where status = 'open' and assignee_id is null)::int as unassigned
           from conversations where project_id = $1`,
        [pid, req.user.id],
      );
      return { conversations: rows.map((c) => ({ ...c, online: hub.isOnline(c.person_id) })), counts };
    });

    r.get('/api/conversations/:id', async (req, reply) => {
      const { id } = req.params as { id: string };
      const conversation = await conversationPayload(id);
      if (!conversation) return reply.code(404).send({ error: 'Not found' });
      const messages = await q(
        `select m.*, u.name as agent_name, u.avatar_url as agent_avatar from messages m
           left join users u on u.id = m.user_id where conversation_id = $1 order by created_at asc limit 1000`,
        [id],
      );
      const session = conversation.session_id
        ? await one(
            `select *, extract(epoch from (last_activity - started_at))::int as duration from sessions where id = $1`,
            [conversation.session_id],
          )
        : null;
      const sessions = await q(
        `select id, started_at, entry_url, pageviews, has_recording, extract(epoch from (last_activity - started_at))::int as duration
           from sessions where person_id = $1 order by started_at desc limit 10`,
        [conversation.person_id],
      );
      const events = await q(
        `select id, name, url, path, properties, ts from events where person_id = $1 and name <> '$click' order by ts desc limit 25`,
        [conversation.person_id],
      );
      return { conversation: { ...conversation, online: hub.isOnline(conversation.person_id) }, messages, session, sessions, events };
    });

    r.post('/api/conversations/:id/messages', async (req, reply) => {
      const { id } = req.params as { id: string };
      const b = req.body as any;
      const text = clampStr(b?.body, 5000)?.trim();
      if (!text) return reply.code(400).send({ error: 'Empty message' });
      const isNote = b.note === true;
      const convo = await one<{ id: string; person_id: string; project_id: string; assignee_id: string | null }>(
        'select id, person_id, project_id, assignee_id from conversations where id = $1',
        [id],
      );
      if (!convo) return reply.code(404).send({ error: 'Not found' });
      return { message: await sendAgentMessage(convo, req.user, text, isNote) };
    });

    // Start the conversation: write to a visitor who hasn't written in, for example after watching their replay.
    // Their latest conversation is reused (and reopened), so they always have one thread.
    r.post('/api/projects/:pid/persons/:id/messages', async (req, reply) => {
      const { pid, id } = req.params as { pid: string; id: string };
      const text = clampStr((req.body as any)?.body, 5000)?.trim();
      if (!text) return reply.code(400).send({ error: 'Empty message' });
      const person = await one<{ id: string }>('select id from persons where id = $1 and project_id = $2', [id, pid]);
      if (!person) return reply.code(404).send({ error: 'Not found' });
      let convo = await one<{ id: string; person_id: string; project_id: string; status: string }>(
        'select id, person_id, project_id, status from conversations where person_id = $1 order by last_message_at desc limit 1',
        [id],
      );
      if (!convo) {
        const session = await one<{ id: string }>('select id from sessions where person_id = $1 order by started_at desc limit 1', [id]);
        convo = await one('insert into conversations (project_id, person_id, session_id) values ($1, $2, $3) returning id, person_id, project_id, status', [
          pid,
          id,
          session?.id ?? null,
        ]);
      } else if (convo.status !== 'open') {
        await q(`update conversations set status = 'open' where id = $1`, [convo.id]);
      }
      const message = await sendAgentMessage(convo!, req.user, text);
      return { message, conversationId: convo!.id, online: hub.isOnline(id) };
    });

    r.patch('/api/conversations/:id', async (req, reply) => {
      const { id } = req.params as { id: string };
      const b = req.body as any;
      const convo = await one<{ project_id: string; person_id: string; status: string }>(
        'select project_id, person_id, status from conversations where id = $1',
        [id],
      );
      if (!convo) return reply.code(404).send({ error: 'Not found' });
      if (b.status && ['open', 'resolved'].includes(b.status) && b.status !== convo.status) {
        await q('update conversations set status = $2 where id = $1', [id, b.status]);
        await q(`insert into messages (conversation_id, sender, user_id, body) values ($1, 'system', $2, $3)`, [
          id,
          req.user.id,
          `${req.user.name} ${b.status === 'resolved' ? 'resolved' : 'reopened'} the conversation`,
        ]);
      }
      if (b.assignee_id !== undefined) {
        await q('update conversations set assignee_id = $2 where id = $1', [id, b.assignee_id || null]);
        const who = b.assignee_id ? await one<{ name: string }>('select name from users where id = $1', [b.assignee_id]) : null;
        await q(`insert into messages (conversation_id, sender, user_id, body) values ($1, 'system', $2, $3)`, [
          id,
          req.user.id,
          who ? `${req.user.name} assigned this to ${who.name}` : `${req.user.name} unassigned the conversation`,
        ]);
      }
      const conversation = await conversationPayload(id);
      hub.toAgents({ type: 'conversation.updated', projectId: convo.project_id, conversation });
      return { conversation };
    });

    r.post('/api/conversations/:id/read', async (req) => {
      const { id } = req.params as { id: string };
      const row = await one<{ person_id: string; project_id: string }>(
        `update conversations set unread_agent = 0, agent_last_read_at = now() where id = $1 returning person_id, project_id`,
        [id],
      );
      if (row) {
        hub.toVisitor(row.person_id, { type: 'agent.read', at: new Date().toISOString() });
        hub.toAgents({ type: 'conversation.read', projectId: row.project_id, conversationId: id, by: 'agent' });
      }
      return { ok: true };
    });
  });
}
