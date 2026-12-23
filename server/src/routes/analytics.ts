import type { FastifyInstance } from 'fastify';
import { gunzipSync } from 'node:zlib';
import { requireUser } from '../auth.js';
import { one, q } from '../db.js';
import { hub } from '../hub.js';
import { setInternalCache } from './public.js';

const days = (v: unknown, def = 7) => Math.min(Math.max(Number(v) || def, 1), 365);

export default async function analyticsRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireUser);

  // Every /api/projects/:pid route must name a real project.
  app.addHook('preHandler', async (req, reply) => {
    const pid = (req.params as any)?.pid;
    if (!pid) return;
    if (!/^[0-9a-f-]{36}$/i.test(pid)) return reply.code(404).send({ error: 'Project not found' });
    const p = await one('select id from projects where id = $1', [pid]);
    if (!p) return reply.code(404).send({ error: 'Project not found' });
  });

  app.get('/api/projects/:pid/overview', async (req) => {
    const { pid } = req.params as { pid: string };
    const d = days((req.query as any).days);
    const range = `ts > now() - make_interval(days => $2)`;
    const prevRange = `ts <= now() - make_interval(days => $2) and ts > now() - make_interval(days => $2 * 2)`;

    const [cur, prev, sess, prevSess, series, pages, referrers, browsers, devices, convos, topEvents] = await Promise.all([
      one(`select count(*) filter (where name = '$pageview')::int as pageviews,
                  count(distinct person_id) filter (where name = '$pageview')::int as visitors,
                  count(*)::int as events
             from events where project_id = $1 and ${range}`, [pid, d]),
      one(`select count(*) filter (where name = '$pageview')::int as pageviews,
                  count(distinct person_id) filter (where name = '$pageview')::int as visitors
             from events where project_id = $1 and ${prevRange}`, [pid, d]),
      one(`select count(*)::int as sessions,
                  coalesce(avg(extract(epoch from (last_activity - started_at))), 0)::int as avg_duration,
                  coalesce(avg(case when pageviews <= 1 then 1.0 else 0 end), 0)::float as bounce_rate
             from sessions where project_id = $1 and started_at > now() - make_interval(days => $2)`, [pid, d]),
      one(`select count(*)::int as sessions,
                  coalesce(avg(extract(epoch from (last_activity - started_at))), 0)::int as avg_duration,
                  coalesce(avg(case when pageviews <= 1 then 1.0 else 0 end), 0)::float as bounce_rate
             from sessions where project_id = $1 and started_at <= now() - make_interval(days => $2)
              and started_at > now() - make_interval(days => $2 * 2)`, [pid, d]),
      q(`select to_char(day, 'YYYY-MM-DD') as date,
                coalesce(count(e.id) filter (where e.name = '$pageview'), 0)::int as pageviews,
                coalesce(count(distinct e.person_id) filter (where e.name = '$pageview'), 0)::int as visitors
           from generate_series(date_trunc('day', now()) - make_interval(days => $2 - 1), date_trunc('day', now()), interval '1 day') day
           left join events e on e.project_id = $1 and e.ts >= day and e.ts < day + interval '1 day'
          group by day order by day`, [pid, d]),
      q(`select path, count(*)::int as views, count(distinct person_id)::int as visitors
           from events where project_id = $1 and name = '$pageview' and ${range}
          group by path order by views desc limit 8`, [pid, d]),
      q(`select coalesce(nullif(split_part(split_part(referrer, '://', 2), '/', 1), ''), 'Direct') as source, count(*)::int as sessions
           from sessions where project_id = $1 and started_at > now() - make_interval(days => $2)
          group by 1 order by 2 desc limit 8`, [pid, d]),
      q(`select browser as name, count(*)::int as sessions from sessions
          where project_id = $1 and started_at > now() - make_interval(days => $2) group by 1 order by 2 desc limit 6`, [pid, d]),
      q(`select device as name, count(*)::int as sessions from sessions
          where project_id = $1 and started_at > now() - make_interval(days => $2) group by 1 order by 2 desc`, [pid, d]),
      one(`select count(*) filter (where status = 'open')::int as open,
                  count(*) filter (where status = 'open' and unread_agent > 0)::int as unread
             from conversations where project_id = $1`, [pid]),
      q(`select name, count(*)::int as count from events where project_id = $1 and ${range}
            and name not like '$%' group by 1 order by 2 desc limit 6`, [pid, d]),
    ]);

    return {
      current: { ...cur, ...sess },
      previous: { ...prev, ...prevSess },
      series,
      pages,
      referrers,
      browsers,
      devices,
      conversations: convos,
      topEvents,
      live: hub.onlineVisitors(pid).length,
    };
  });

  app.get('/api/projects/:pid/live', async (req) => {
    const { pid } = req.params as { pid: string };
    const online = hub.onlineVisitors(pid);
    if (!online.length) return { visitors: [] };
    const persons = await q(
      `select p.id, p.name, p.email, p.distinct_id,
              (select s.id from sessions s where s.person_id = p.id order by s.last_activity desc limit 1) as session_id,
              (select s.browser || ' · ' || s.os from sessions s where s.person_id = p.id order by s.last_activity desc limit 1) as agent
         from persons p where p.id = any($1::uuid[])`,
      [online.map((o) => o.personId)],
    );
    return { visitors: persons.map((p) => ({ ...p, url: online.find((o) => o.personId === p.id)?.url })) };
  });

  app.get('/api/projects/:pid/sessions', async (req) => {
    const { pid } = req.params as { pid: string };
    const qs = req.query as any;
    const params: unknown[] = [pid];
    const where = ['s.project_id = $1'];
    if (qs.recorded === '1') where.push('s.has_recording');
    if (qs.person) {
      params.push(qs.person);
      where.push(`s.person_id = $${params.length}`);
    }
    if (qs.before) {
      params.push(qs.before);
      where.push(`s.started_at < $${params.length}`);
    }
    if (qs.q) {
      params.push(`%${String(qs.q).toLowerCase()}%`);
      where.push(`(lower(s.entry_url) like $${params.length} or lower(coalesce(p.email, '')) like $${params.length} or lower(coalesce(p.name, '')) like $${params.length})`);
    }
    if (qs.country === 'unknown') where.push('s.country is null');
    else if (qs.country) {
      params.push(String(qs.country));
      where.push(`s.country = $${params.length}`);
    }
    if (qs.minDuration) {
      params.push(Number(qs.minDuration) || 0);
      where.push(`extract(epoch from (s.last_activity - s.started_at)) >= $${params.length}`);
    }
    const rows = await q(
      `select s.*, extract(epoch from (s.last_activity - s.started_at))::int as duration,
              p.name as person_name, p.email as person_email, p.distinct_id,
              exists (select 1 from conversations c where c.session_id = s.id) as has_chat
         from sessions s left join persons p on p.id = s.person_id
        where ${where.join(' and ')}
        order by s.started_at desc limit 50`,
      params,
    );
    return { sessions: rows };
  });

  // Countries to offer in the replay filter, most sessions first. A null country is "unknown".
  app.get('/api/projects/:pid/countries', async (req) => {
    const { pid } = req.params as { pid: string };
    const recorded = (req.query as any).recorded === '1';
    const countries = await q(
      `select country, count(*)::int as sessions from sessions
        where project_id = $1 ${recorded ? 'and has_recording' : ''} group by 1 order by 2 desc, 1`,
      [pid],
    );
    return { countries };
  });

  app.get('/api/projects/:pid/sessions/:sid', async (req, reply) => {
    const { pid, sid } = req.params as { pid: string; sid: string };
    const session = await one(
      `select s.*, extract(epoch from (s.last_activity - s.started_at))::int as duration,
              p.name as person_name, p.email as person_email, p.distinct_id, p.properties as person_properties
         from sessions s left join persons p on p.id = s.person_id where s.id = $1 and s.project_id = $2`,
      [sid, pid],
    );
    if (!session) return reply.code(404).send({ error: 'Session not found' });
    const events = await q(
      `select id, name, url, path, properties, (extract(epoch from ts) * 1000)::bigint as t
         from events where session_id = $1 order by ts asc limit 2000`,
      [sid],
    );
    return { session, events: events.map((e) => ({ ...e, t: Number(e.t) })) };
  });

  app.get('/api/projects/:pid/sessions/:sid/recording', async (req, reply) => {
    const { pid, sid } = req.params as { pid: string; sid: string };
    const chunks = await q<{ data: Buffer }>(
      'select data from recording_chunks where session_id = $1 and project_id = $2 order by first_ts, id',
      [sid, pid],
    );
    const events: any[] = [];
    for (const c of chunks) {
      try {
        events.push(...JSON.parse(gunzipSync(c.data).toString()));
      } catch {}
    }
    events.sort((a, b) => a.timestamp - b.timestamp);
    reply.header('cache-control', 'private, max-age=10');
    return { events };
  });

  app.delete('/api/projects/:pid/sessions/:sid', async (req) => {
    const { pid, sid } = req.params as { pid: string; sid: string };
    await q('delete from sessions where id = $1 and project_id = $2', [sid, pid]);
    await q('delete from events where session_id = $1 and project_id = $2', [sid, pid]);
    return { ok: true };
  });

  app.get('/api/projects/:pid/events', async (req) => {
    const { pid } = req.params as { pid: string };
    const qs = req.query as any;
    const params: unknown[] = [pid];
    const where = ['e.project_id = $1'];
    if (qs.name) {
      params.push(qs.name);
      where.push(`e.name = $${params.length}`);
    }
    if (qs.person) {
      params.push(qs.person);
      where.push(`e.person_id = $${params.length}`);
    }
    if (qs.before) {
      params.push(Number(qs.before));
      where.push(`e.id < $${params.length}`);
    }
    if (qs.q) {
      params.push(`%${String(qs.q).toLowerCase()}%`);
      where.push(`(lower(e.url) like $${params.length} or lower(e.properties::text) like $${params.length})`);
    }
    const rows = await q(
      `select e.id, e.name, e.url, e.path, e.properties, e.ts, e.session_id, e.person_id,
              p.name as person_name, p.email as person_email, p.distinct_id
         from events e left join persons p on p.id = e.person_id
        where ${where.join(' and ')} order by e.id desc limit 100`,
      params,
    );
    return { events: rows };
  });

  app.get('/api/projects/:pid/event-names', async (req) => {
    const { pid } = req.params as { pid: string };
    const rows = await q(
      `select name, count(*)::int as count, max(ts) as last_seen from events
        where project_id = $1 and ts > now() - interval '90 days' group by name order by count desc limit 200`,
      [pid],
    );
    return { names: rows };
  });

  app.get('/api/projects/:pid/trend', async (req) => {
    const { pid } = req.params as { pid: string };
    const qs = req.query as any;
    const d = days(qs.days, 14);
    const rows = await q(
      `select to_char(day, 'YYYY-MM-DD') as date, count(e.id)::int as count, count(distinct e.person_id)::int as people
         from generate_series(date_trunc('day', now()) - make_interval(days => $3 - 1), date_trunc('day', now()), interval '1 day') day
         left join events e on e.project_id = $1 and e.name = $2 and e.ts >= day and e.ts < day + interval '1 day'
        group by day order by day`,
      [pid, String(qs.name || '$pageview'), d],
    );
    return { series: rows };
  });

  app.post('/api/projects/:pid/funnel', async (req, reply) => {
    const { pid } = req.params as { pid: string };
    const b = req.body as { steps: { type: 'event' | 'pageview'; value: string }[]; days?: number; windowHours?: number };
    const steps = (b.steps || []).filter((s) => s && s.value).slice(0, 10);
    if (steps.length < 2) return reply.code(400).send({ error: 'Add at least two steps' });
    const d = days(b.days, 30);
    const windowMs = (Number(b.windowHours) || 24) * 3600_000;

    const names = [...new Set(steps.filter((s) => s.type === 'event').map((s) => s.value))];
    const hasPv = steps.some((s) => s.type === 'pageview');
    if (hasPv) names.push('$pageview');

    const rows = await q<{ person_id: string; name: string; path: string | null; url: string | null; t: string }>(
      `select person_id, name, path, url, (extract(epoch from ts) * 1000)::bigint as t from events
        where project_id = $1 and ts > now() - make_interval(days => $2) and name = any($3::text[]) and person_id is not null
        order by person_id, ts limit 500000`,
      [pid, d, names],
    );

    const matches = (s: (typeof steps)[number], e: (typeof rows)[number]) =>
      s.type === 'event'
        ? e.name === s.value
        : e.name === '$pageview' && ((e.path || '').includes(s.value) || (e.url || '').includes(s.value));

    const counts = steps.map(() => 0);
    const times: number[][] = steps.map(() => []);
    let i = 0;
    while (i < rows.length) {
      const person = rows[i].person_id;
      let j = i;
      while (j < rows.length && rows[j].person_id === person) j++;
      // Find the furthest step this person reached, in order, within the window from step 1.
      let best = 0;
      let bestTimes: number[] = [];
      for (let k = i; k < j; k++) {
        if (!matches(steps[0], rows[k])) continue;
        const start = Number(rows[k].t);
        let step = 1;
        const tms = [start];
        for (let m = k + 1; m < j && step < steps.length; m++) {
          const t = Number(rows[m].t);
          if (t - start > windowMs) break;
          if (matches(steps[step], rows[m])) {
            tms.push(t);
            step++;
          }
        }
        if (step > best) {
          best = step;
          bestTimes = tms;
        }
        if (best === steps.length) break;
      }
      for (let s = 0; s < best; s++) {
        counts[s]++;
        if (s > 0) times[s].push(bestTimes[s] - bestTimes[s - 1]);
      }
      i = j;
    }
    const median = (a: number[]) => (a.length ? a.sort((x, y) => x - y)[Math.floor(a.length / 2)] : null);
    return {
      steps: steps.map((s, idx) => ({
        ...s,
        count: counts[idx],
        conversion: counts[0] ? counts[idx] / counts[0] : 0,
        fromPrevious: idx === 0 ? 1 : counts[idx - 1] ? counts[idx] / counts[idx - 1] : 0,
        medianTimeMs: idx === 0 ? null : median(times[idx]),
      })),
    };
  });

  app.get('/api/projects/:pid/persons', async (req) => {
    const { pid } = req.params as { pid: string };
    const qs = req.query as any;
    const params: unknown[] = [pid];
    const where = ['p.project_id = $1'];
    if (qs.q) {
      params.push(`%${String(qs.q).toLowerCase()}%`);
      where.push(`(lower(coalesce(p.email,'')) like $2 or lower(coalesce(p.name,'')) like $2 or lower(p.distinct_id) like $2)`);
    }
    if (qs.identified === '1') where.push('(p.email is not null or p.name is not null)');
    if (qs.before) {
      params.push(qs.before);
      where.push(`p.last_seen < $${params.length}`);
    }
    const rows = await q(
      `select p.*, (select count(*)::int from sessions s where s.person_id = p.id) as session_count,
              (select s.country from sessions s where s.person_id = p.id order by started_at desc limit 1) as country,
              (select s.browser || ' · ' || s.os from sessions s where s.person_id = p.id order by started_at desc limit 1) as agent
         from persons p where ${where.join(' and ')} order by p.last_seen desc limit 50`,
      params,
    );
    return { persons: rows.map((p) => ({ ...p, online: hub.isOnline(p.id) })) };
  });

  app.get('/api/projects/:pid/persons/:id', async (req, reply) => {
    const { pid, id } = req.params as { pid: string; id: string };
    const person = await one('select * from persons where id = $1 and project_id = $2', [id, pid]);
    if (!person) return reply.code(404).send({ error: 'Not found' });
    const [sessions, events, conversations] = await Promise.all([
      q(`select *, extract(epoch from (last_activity - started_at))::int as duration from sessions where person_id = $1 order by started_at desc limit 30`, [id]),
      q(`select id, name, url, path, properties, ts, session_id from events where person_id = $1 order by ts desc limit 50`, [id]),
      q(`select id, status, last_message_at, last_message_preview from conversations where person_id = $1 order by last_message_at desc`, [id]),
    ]);
    const recorded = await one<{ n: number }>('select count(*)::int as n from sessions where person_id = $1 and has_recording', [id]);
    return { person: { ...person, online: hub.isOnline(id), recordings: recorded!.n }, sessions, events, conversations };
  });

  app.patch('/api/projects/:pid/persons/:id', async (req, reply) => {
    const { pid, id } = req.params as { pid: string; id: string };
    const internal = !!(req.body as any)?.internal;
    const row = await one('update persons set internal = $3 where id = $1 and project_id = $2 returning id', [id, pid, internal]);
    if (!row) return reply.code(404).send({ error: 'Not found' });
    setInternalCache(id, internal);
    // An open page stops (or resumes) recording right away.
    hub.toVisitor(id, { type: 'internal', internal });
    return { ok: true, internal };
  });

  app.delete('/api/projects/:pid/persons/:id/recordings', async (req) => {
    const { pid, id } = req.params as { pid: string; id: string };
    const sessions = await q<{ id: string }>(
      'update sessions set has_recording = false, recording_bytes = 0 where person_id = $1 and project_id = $2 and has_recording returning id',
      [id, pid],
    );
    await q('delete from recording_chunks where session_id = any($1::text[])', [sessions.map((s) => s.id)]);
    return { deleted: sessions.length };
  });
}
