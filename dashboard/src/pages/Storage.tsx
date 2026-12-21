import { useEffect, useState } from 'react';
import { Check, Database, HardDrive, Infinity as InfinityIcon, PlayCircle } from 'lucide-react';
import { api } from '../lib/api';
import { useApp, useAsync } from '../lib/store';
import { num, timeAgo } from '../lib/format';
import { Button, Card, CardHeader, PageHeader, Skeleton, cx } from '../components/ui';

type StorageInfo = {
  retentionDays: number;
  minDays: number;
  maxDays: number;
  databaseBytes: number;
  recordingBytes: number;
  otherBytes: number;
  recordedSessions: number;
  oldestRecording: string | null;
  bytesPerSession: number;
  bytesPerSessionMeasured: boolean;
  sessionsPerDay: number;
};

const PRESETS = [7, 14, 30, 90, 180, 365];

function bytes(n: number) {
  if (n < 1000) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1000;
  let i = 0;
  while (v >= 1000 && i < units.length - 1) (v /= 1000), i++;
  return `${v >= 100 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, '')} ${units[i]}`;
}

export default function Storage() {
  const { user } = useApp();
  const canEdit = user.role === 'owner' || user.role === 'admin';
  const info = useAsync<StorageInfo>((signal) => api('/api/storage', { signal }), []);
  const d = info.data;
  const [days, setDays] = useState<number>(30);
  const [custom, setCustom] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!d) return;
    setDays(d.retentionDays);
    setCustom(d.retentionDays && !PRESETS.includes(d.retentionDays) ? String(d.retentionDays) : '');
  }, [d?.retentionDays]);

  const customNum = Number(custom);
  const customInvalid = custom !== '' && (!Number.isInteger(customNum) || customNum < (d?.minDays ?? 7) || customNum > (d?.maxDays ?? 3650));
  const dirty = d && days !== d.retentionDays;

  async function save() {
    setSaving(true);
    setError('');
    try {
      info.setData(await api<StorageInfo>('/api/storage', { method: 'PATCH', body: { retentionDays: days } }));
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  const perSession = d?.bytesPerSession ?? 250_000;
  const estimate = (perDay: number) => perDay * perSession * days;

  return (
    <div className="max-w-[880px] mx-auto px-4 py-5 sm:px-8 sm:py-8">
      <PageHeader title="Storage" sub="Choose how long session recordings are kept. Older recordings are deleted automatically, so disk use stays predictable." />

      <Card className="mb-4">
        <CardHeader
          title="Keep recordings for"
          sub={`Minimum ${d?.minDays ?? 7} days. Events, chats and people are always kept; only the recordings are deleted.`}
        />
        <div className="px-5 pb-5">
          <div className="flex flex-wrap items-center gap-2">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                disabled={!canEdit}
                onClick={() => (setDays(p), setCustom(''))}
                className={cx(
                  'h-9 px-3.5 rounded-lg text-[13px] font-medium border transition-colors disabled:cursor-not-allowed',
                  days === p && custom === '' ? 'border-brand bg-brand-50 text-brand-600' : 'border-line bg-panel text-ink-2 hover:border-ink/25',
                )}
              >
                {p === 365 ? '1 year' : `${p} days`}
              </button>
            ))}
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={d?.minDays ?? 7}
                placeholder="Custom"
                disabled={!canEdit}
                value={custom}
                onChange={(e) => {
                  setCustom(e.target.value);
                  const n = Number(e.target.value);
                  if (Number.isInteger(n) && n >= (d?.minDays ?? 7) && n <= (d?.maxDays ?? 3650)) setDays(n);
                }}
                className={cx(
                  'h-9 w-24 px-3 rounded-lg text-[13px] font-medium border outline-none transition-colors placeholder:text-faint placeholder:font-normal',
                  customInvalid ? 'border-bad text-bad' : custom !== '' ? 'border-brand bg-brand-50 text-brand-600' : 'border-line bg-panel text-ink-2 hover:border-ink/25 focus:border-brand',
                )}
              />
              <span className="text-[13px] text-muted">days</span>
            </div>
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => (setDays(0), setCustom(''))}
              className={cx(
                'h-9 px-3.5 rounded-lg text-[13px] font-medium border transition-colors inline-flex items-center gap-1.5 disabled:cursor-not-allowed',
                days === 0 ? 'border-brand bg-brand-50 text-brand-600' : 'border-line bg-panel text-ink-2 hover:border-ink/25',
              )}
            >
              <InfinityIcon className="size-3.5" /> Forever
            </button>
          </div>
          {customInvalid && <div className="text-[12.5px] text-bad mt-2">Enter a number from {d?.minDays ?? 7} to {num(d?.maxDays ?? 3650)}.</div>}

          {/* Estimate */}
          <div className="mt-5 rounded-xl bg-canvas border border-line-2 p-4">
            {!d ? (
              <Skeleton className="h-16" />
            ) : days === 0 ? (
              <div className="text-[13.5px] text-ink-2">
                Recordings are never deleted, so disk use keeps growing by about <b className="text-ink">{bytes(perSession * 1000)}</b> for every 1,000 recorded visits.
              </div>
            ) : (
              <>
                <div className="text-[12.5px] text-muted">Estimated space for recordings</div>
                {d.sessionsPerDay > 0 ? (
                  <div className="mt-1">
                    <span className="text-[26px] font-semibold tracking-[-0.02em] text-ink">about {bytes(estimate(d.sessionsPerDay))}</span>
                    <div className="text-[12.5px] text-muted mt-0.5">
                      {days} days × {num(d.sessionsPerDay)} recorded visits a day (your last 7 days) × {bytes(perSession)} per visit
                    </div>
                  </div>
                ) : (
                  <div className="text-[13px] text-ink-2 mt-1">No recordings in the last 7 days yet. Here's what {days} days would take:</div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3">
                  {[100, 1000, 10000].map((n) => (
                    <div key={n} className="rounded-lg bg-panel border border-line-2 px-3 py-2.5">
                      <div className="text-[12px] text-muted">{num(n)} visits a day</div>
                      <div className="text-[15px] font-semibold text-ink mt-0.5">{bytes(estimate(n))}</div>
                    </div>
                  ))}
                </div>
                <div className="text-[12px] text-faint mt-2.5">
                  {d.bytesPerSessionMeasured
                    ? `Based on the average size of your ${num(d.recordedSessions)} recordings.`
                    : 'Based on a typical recording of about 250 KB. The estimate uses your own average once you have a few recordings.'}
                </div>
              </>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 mt-4">
            {error && <span className="text-[12.5px] text-bad">{error}</span>}
            {!canEdit && <span className="text-[12.5px] text-muted">Only owners and admins can change this.</span>}
            {canEdit && (
              <Button variant="primary" disabled={!dirty || customInvalid} loading={saving} onClick={save} icon={saved ? <Check className="size-4" /> : undefined}>
                {saved ? 'Saved' : 'Save'}
              </Button>
            )}
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="Using now" sub="Space taken by hostpog's database on this server." />
        <div className="px-5 pb-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Stat icon={<PlayCircle className="size-4" />} label="Recordings" value={d ? (d.oldestRecording ? bytes(d.recordingBytes) : '0 MB') : null} hint={d ? (d.oldestRecording ? `Oldest: ${timeAgo(d.oldestRecording)}` : 'None yet') : ''} />
          <Stat icon={<Database className="size-4" />} label="Events, chats and people" value={d ? bytes(d.otherBytes) : null} hint="Small, kept forever" />
          <Stat icon={<HardDrive className="size-4" />} label="Database total" value={d ? bytes(d.databaseBytes) : null} hint="Plus about 700 MB for the app itself" />
        </div>
      </Card>
    </div>
  );
}

function Stat({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: string | null; hint: string }) {
  return (
    <div className="rounded-xl border border-line-2 p-4">
      <div className="flex items-center gap-2 text-[12.5px] text-muted">
        <span className="text-faint">{icon}</span>
        {label}
      </div>
      <div className="text-[20px] font-semibold tracking-[-0.02em] text-ink mt-1.5">{value ?? <Skeleton className="h-6 w-20" />}</div>
      <div className="text-[12px] text-faint mt-0.5">{hint}</div>
    </div>
  );
}
