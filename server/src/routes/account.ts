import type { FastifyInstance } from 'fastify';
import { COOKIE, hashPassword, newPublicKey, requireUser, setSessionCookie, userFromRequest, verifyPassword } from '../auth.js';
import { one, q } from '../db.js';
import { hub } from '../hub.js';
import { clampStr, defaultWidget, mergeWidget } from '../util.js';
import { invalidateProjectCache } from './public.js';

const isEmail = (v: unknown): v is string => typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export default async function accountRoutes(app: FastifyInstance) {
  app.get('/api/auth/status', async (req) => {
    const count = await one<{ n: number }>('select count(*)::int as n from users');
    const user = await userFromRequest(req);
    return { needsSetup: count!.n === 0, user };
  });

  // First-run setup: creates the owner account and the first project.
  app.post('/api/auth/setup', async (req, reply) => {
    const b = req.body as any;
    const count = await one<{ n: number }>('select count(*)::int as n from users');
    if (count!.n > 0) return reply.code(403).send({ error: 'Setup is already done. Sign in instead.' });
    if (!isEmail(b?.email)) return reply.code(400).send({ error: 'Enter a valid email' });
    if (typeof b.password !== 'string' || b.password.length < 8)
      return reply.code(400).send({ error: 'Password needs at least 8 characters' });
    const user = await one<{ id: string }>(
      `insert into users (email, name, password_hash, role) values ($1, $2, $3, 'owner') returning id`,
      [b.email.toLowerCase().trim(), clampStr(b.name, 100) || 'Owner', await hashPassword(b.password)],
    );
    const widget = { ...defaultWidget, teamName: clampStr(b.projectName, 100) || 'Support' };
    await q(`insert into projects (name, public_key, site_url, widget) values ($1, $2, $3, $4)`, [
      clampStr(b.projectName, 100) || 'My website',
      newPublicKey(),
      clampStr(b.siteUrl, 500),
      widget,
    ]);
    setSessionCookie(req, reply, user!.id);
    return { ok: true };
  });

  app.post('/api/auth/login', async (req, reply) => {
    const b = req.body as any;
    const user = await one<{ id: string; password_hash: string }>(
      'select id, password_hash from users where email = $1',
      [String(b?.email || '').toLowerCase().trim()],
    );
    if (!user || !(await verifyPassword(String(b?.password || ''), user.password_hash)))
      return reply.code(401).send({ error: 'Wrong email or password' });
    setSessionCookie(req, reply, user.id);
    return { ok: true };
  });

  app.post('/api/auth/logout', async (_req, reply) => {
    reply.clearCookie(COOKIE, { path: '/' });
    return { ok: true };
  });

  app.register(async (r) => {
    r.addHook('preHandler', requireUser);

    r.get('/api/me', async (req) => ({ user: req.user }));

    r.patch('/api/me', async (req, reply) => {
      const b = req.body as any;
      if (b.password !== undefined) {
        const row = await one<{ password_hash: string }>('select password_hash from users where id = $1', [req.user.id]);
        if (!(await verifyPassword(String(b.currentPassword || ''), row!.password_hash)))
          return reply.code(400).send({ error: 'Current password is wrong' });
        if (String(b.password).length < 8) return reply.code(400).send({ error: 'Password needs at least 8 characters' });
        await q('update users set password_hash = $2 where id = $1', [req.user.id, await hashPassword(b.password)]);
      }
      await q('update users set name = coalesce($2, name), avatar_url = coalesce($3, avatar_url) where id = $1', [
        req.user.id,
        clampStr(b.name, 100),
        b.avatar_url === '' ? null : clampStr(b.avatar_url, 2000),
      ]);
      if (b.avatar_url === '') await q('update users set avatar_url = null where id = $1', [req.user.id]);
      return { user: await one('select id, email, name, avatar_url, role, created_at from users where id = $1', [req.user.id]) };
    });

    r.get('/api/team', async () => {
      const users = await q('select id, email, name, avatar_url, role, created_at from users order by created_at');
      const online = new Set(hub.onlineAgentIds());
      return { users: users.map((u) => ({ ...u, online: online.has(u.id) })) };
    });

    r.post('/api/team', async (req, reply) => {
      const b = req.body as any;
      if (req.user.role !== 'owner' && req.user.role !== 'admin')
        return reply.code(403).send({ error: 'Only owners and admins can add teammates' });
      if (!isEmail(b?.email)) return reply.code(400).send({ error: 'Enter a valid email' });
      if (typeof b.password !== 'string' || b.password.length < 8)
        return reply.code(400).send({ error: 'Password needs at least 8 characters' });
      const exists = await one('select 1 from users where email = $1', [b.email.toLowerCase()]);
      if (exists) return reply.code(409).send({ error: 'That email is already on the team' });
      const user = await one(
        `insert into users (email, name, password_hash, role) values ($1, $2, $3, $4)
         returning id, email, name, avatar_url, role, created_at`,
        [b.email.toLowerCase().trim(), clampStr(b.name, 100) || b.email.split('@')[0], await hashPassword(b.password), b.role === 'admin' ? 'admin' : 'agent'],
      );
      return { user };
    });

    r.delete('/api/team/:id', async (req, reply) => {
      const { id } = req.params as { id: string };
      if (req.user.role !== 'owner' && req.user.role !== 'admin') return reply.code(403).send({ error: 'Not allowed' });
      if (id === req.user.id) return reply.code(400).send({ error: "You can't remove yourself" });
      const target = await one<{ role: string }>('select role from users where id = $1', [id]);
      if (target?.role === 'owner') return reply.code(400).send({ error: "The owner can't be removed" });
      await q('delete from users where id = $1', [id]);
      return { ok: true };
    });

    r.get('/api/projects', async () => {
      const rows = await q('select id, name, public_key, site_url, widget, created_at from projects order by created_at');
      return { projects: rows.map((p) => ({ ...p, widget: mergeWidget(p.widget) })) };
    });

    r.post('/api/projects', async (req, reply) => {
      const b = req.body as any;
      const name = clampStr(b?.name, 100)?.trim();
      if (!name) return reply.code(400).send({ error: 'Give the project a name' });
      const p = await one(
        `insert into projects (name, public_key, site_url, widget) values ($1, $2, $3, $4)
         returning id, name, public_key, site_url, widget, created_at`,
        [name, newPublicKey(), clampStr(b.siteUrl, 500), { ...defaultWidget, teamName: name }],
      );
      return { project: { ...p, widget: mergeWidget(p.widget) } };
    });

    r.patch('/api/projects/:id', async (req, reply) => {
      const { id } = req.params as { id: string };
      const b = req.body as any;
      const current = await one<{ widget: any }>('select widget from projects where id = $1', [id]);
      if (!current) return reply.code(404).send({ error: 'Not found' });
      const widget = b.widget ? mergeWidget({ ...mergeWidget(current.widget), ...b.widget }) : null;
      const p = await one(
        `update projects set name = coalesce($2, name), site_url = coalesce($3, site_url), widget = coalesce($4, widget)
          where id = $1 returning id, name, public_key, site_url, widget, created_at`,
        [id, clampStr(b.name, 100), clampStr(b.siteUrl, 500), widget],
      );
      invalidateProjectCache();
      return { project: { ...p, widget: mergeWidget(p.widget) } };
    });

    r.delete('/api/projects/:id', async (req, reply) => {
      const { id } = req.params as { id: string };
      const count = await one<{ n: number }>('select count(*)::int as n from projects');
      if (count!.n <= 1) return reply.code(400).send({ error: 'You need at least one project' });
      await q('delete from projects where id = $1', [id]);
      invalidateProjectCache();
      return { ok: true };
    });
  });
}
