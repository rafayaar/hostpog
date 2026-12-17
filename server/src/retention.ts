import { config } from './config.js';
import { one, q } from './db.js';

export const MIN_RETENTION_DAYS = 7;
export const MAX_RETENTION_DAYS = 3650;

/** 0 keeps recordings forever. Any other value is at least MIN_RETENTION_DAYS. */
export function clampRetention(days: number) {
  if (!Number.isFinite(days) || days <= 0) return 0;
  return Math.min(MAX_RETENTION_DAYS, Math.max(MIN_RETENTION_DAYS, Math.round(days)));
}

/** The dashboard setting wins; RECORDING_RETENTION_DAYS is the default until someone changes it. */
export async function getRetentionDays() {
  const row = await one<{ value: string }>(`select value from instance_settings where key = 'recording_retention_days'`);
  return clampRetention(row ? Number(row.value) : config.recordingRetentionDays);
}

export async function setRetentionDays(days: number) {
  const v = clampRetention(days);
  await q(
    `insert into instance_settings (key, value) values ('recording_retention_days', $1)
     on conflict (key) do update set value = excluded.value`,
    [String(v)],
  );
  return v;
}

export async function pruneRecordings() {
  const days = await getRetentionDays();
  if (days <= 0) return;
  await q(`delete from recording_chunks where created_at < now() - make_interval(days => $1)`, [days]);
}
