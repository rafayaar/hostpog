import type { FastifyInstance } from 'fastify';
import { requireUser } from '../auth.js';
import { config } from '../config.js';
import { one } from '../db.js';
import { MAX_RETENTION_DAYS, MIN_RETENTION_DAYS, getRetentionDays, pruneRecordings, setRetentionDays } from '../retention.js';

// Typical size of one compressed recording, used until this install has its own numbers.
const DEFAULT_BYTES_PER_SESSION = 250_000;

async function storageInfo() {
  const sizes = await one<{ db: string; rec: string }>(
    `select pg_database_size(current_database())::bigint as db, pg_total_relation_size('recording_chunks')::bigint as rec`,
  );
  const stats = await one<{ avg: string | null; n: number; recent: number; oldest: string | null }>(
    `select (select avg(recording_bytes) from sessions where recording_bytes > 0) as avg,
            (select count(*)::int from sessions where has_recording) as n,
            (select count(*)::int from sessions where has_recording and started_at > now() - interval '7 days') as recent,
            (select min(created_at) from recording_chunks) as oldest`,
  );
  const measured = stats!.n >= 5;
  return {
    retentionDays: await getRetentionDays(),
    minDays: MIN_RETENTION_DAYS,
    maxDays: MAX_RETENTION_DAYS,
    envDefault: config.recordingRetentionDays,
    databaseBytes: Number(sizes!.db),
    recordingBytes: Number(sizes!.rec),
    otherBytes: Math.max(0, Number(sizes!.db) - Number(sizes!.rec)),
    recordedSessions: stats!.n,
    oldestRecording: stats!.oldest,
    bytesPerSession: measured && stats!.avg ? Math.round(Number(stats!.avg)) : DEFAULT_BYTES_PER_SESSION,
    bytesPerSessionMeasured: measured,
    sessionsPerDay: Math.round((stats!.recent / 7) * 10) / 10,
  };
}

export default async function storageRoutes(app: FastifyInstance) {
  app.register(async (r) => {
    r.addHook('preHandler', requireUser);

    r.get('/api/storage', async () => storageInfo());

    r.patch('/api/storage', async (req, reply) => {
      if (req.user.role !== 'owner' && req.user.role !== 'admin') return reply.code(403).send({ error: 'Only owners and admins can change this' });
      const b = req.body as { retentionDays?: number };
      if (typeof b?.retentionDays !== 'number') return reply.code(400).send({ error: 'retentionDays is required' });
      if (b.retentionDays > 0 && b.retentionDays < MIN_RETENTION_DAYS)
        return reply.code(400).send({ error: `Keep recordings for at least ${MIN_RETENTION_DAYS} days` });
      await setRetentionDays(b.retentionDays);
      await pruneRecordings().catch(() => {});
      return storageInfo();
    });
  });
}
