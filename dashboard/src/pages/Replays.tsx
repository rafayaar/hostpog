import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MessageCircle, MonitorSmartphone, PlayCircle, Search, Smartphone, Monitor } from 'lucide-react';
import { api, type Session } from '../lib/api';
import { useApp, useAsync } from '../lib/store';
import { countryName, duration, num, shortUrl, timeAgo, visitorName } from '../lib/format';
import { Badge, Button, Card, Empty, Input, PageHeader, Segmented, Select, Skeleton, Toggle } from '../components/ui';
import { VisitorAvatar } from '../components/Avatar';

export function DeviceIcon({ device }: { device?: string | null }) {
  if (device === 'Mobile') return <Smartphone className="size-3.5" />;
  if (device === 'Tablet') return <MonitorSmartphone className="size-3.5" />;
  return <Monitor className="size-3.5" />;
}

export default function Replays() {
  const { project } = useApp();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [recorded, setRecorded] = useState(true);
  const [minDur, setMinDur] = useState('0');
  // In the URL, so the filter is still there after watching a replay and going back.
  const [params, setParams] = useSearchParams();
  const country = params.get('country') || '';
  const countries = useAsync(
    (signal) => api<{ countries: { country: string | null; sessions: number }[] }>(`/api/projects/${project.id}/countries?recorded=${recorded ? 1 : 0}`, { signal }),
    [project.id, recorded],
  );
  const countryOptions = (countries.data?.countries || []).map((c) => ({ value: c.country || 'unknown', label: `${countryName(c.country)} (${num(c.sessions)})` }));
  if (country && !countryOptions.some((o) => o.value === country)) countryOptions.unshift({ value: country, label: countryName(country === 'unknown' ? null : country) });
  const query = `/api/projects/${project.id}/sessions?recorded=${recorded ? 1 : 0}&q=${encodeURIComponent(q)}&minDuration=${minDur}&country=${encodeURIComponent(country)}`;
  const filtered = !!(q || country || minDur !== '0');
  const [extra, setExtra] = useState<Session[]>([]);
  const [more, setMore] = useState(true);
  const { data, loading } = useAsync(async (signal) => {
    setExtra([]);
    setMore(true);
    return api<{ sessions: Session[] }>(query, { signal });
  }, [query]);
  const sessions = [...(data?.sessions || []), ...extra];

  const loadMore = async () => {
    const last = sessions[sessions.length - 1];
    const d = await api<{ sessions: Session[] }>(`${query}&before=${encodeURIComponent(last.started_at)}`);
    setExtra((x) => [...x, ...d.sessions]);
    if (d.sessions.length < 50) setMore(false);
  };

  return (
    <div className="max-w-[1180px] mx-auto px-4 py-5 sm:px-8 sm:py-8">
      <PageHeader title="Session replays" sub="Watch exactly what visitors did: every click, scroll and page." />
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Input icon={<Search className="size-4" />} placeholder="Search by URL, name or email" value={q} onChange={(e) => setQ(e.target.value)} className="w-full sm:w-64" />
        <Select
          label="Country"
          value={country}
          onChange={(v) => setParams(v ? { country: v } : {}, { replace: true })}
          options={[{ value: '', label: 'All countries' }, ...countryOptions]}
          className="w-full sm:w-48"
        />
        <Segmented
          value={minDur}
          onChange={setMinDur}
          options={[
            { value: '0', label: 'Any length' },
            { value: '10', label: '10s+' },
            { value: '60', label: '1m+' },
            { value: '300', label: '5m+' },
          ]}
        />
        <div className="hidden xl:block flex-1" />
        <label className="flex items-center gap-2 text-[13px] text-ink-2">
          <Toggle checked={recorded} onChange={setRecorded} /> Only with recordings
        </label>
      </div>
      <Card className="overflow-hidden">
        <div className="hidden lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1.8fr)_80px_130px_90px] xl:grid-cols-[minmax(0,2fr)_minmax(0,1.8fr)_80px_60px_130px_140px_90px] gap-4 px-5 h-10 items-center text-[12px] font-medium text-muted border-b border-line-2 bg-canvas/50">
          <div>Visitor</div>
          <div>Entry page</div>
          <div>Duration</div>
          <div className="hidden xl:block">Pages</div>
          <div>Country</div>
          <div className="hidden xl:block">Device</div>
          <div className="text-right">Started</div>
        </div>
        {loading && !data ? (
          [...Array(6)].map((_, i) => (
            <div key={i} className="px-5 py-3.5 border-b border-line-2 flex gap-4 items-center">
              <Skeleton className="size-8 rounded-full" />
              <Skeleton className="h-3.5 w-40" />
              <Skeleton className="h-3.5 w-64 ml-8" />
            </div>
          ))
        ) : !sessions.length ? (
          <Empty icon={<PlayCircle className="size-5" />} title={filtered ? 'No sessions match these filters' : 'No sessions yet'}>
            {filtered ? 'Try another country, a shorter length or a different search.' : 'Recordings appear here a few seconds after someone visits a page with the hostpog script. Add it from Install & project.'}
          </Empty>
        ) : (
          sessions.map((s) => (
            <button
              key={s.id}
              onClick={() => nav(`/replays/${s.id}`)}
              className="w-full grid grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,2fr)_minmax(0,1.8fr)_80px_130px_90px] xl:grid-cols-[minmax(0,2fr)_minmax(0,1.8fr)_80px_60px_130px_140px_90px] gap-x-4 px-4 sm:px-5 py-3 items-center text-left border-b border-line-2 last:border-0 hover:bg-canvas/70 transition-colors group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative">
                  <VisitorAvatar p={s} size={32} />
                  <span className="absolute -right-1 -bottom-1 size-4.5 rounded-full bg-panel shadow-card grid place-items-center text-brand opacity-0 group-hover:opacity-100 transition-opacity">
                    <PlayCircle className="size-3.5" />
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="text-[13.5px] font-medium truncate flex items-center gap-1.5">
                    {visitorName(s)}
                    {s.has_chat && (
                      <Badge tone="ok">
                        <MessageCircle className="size-3" /> Chat
                      </Badge>
                    )}
                  </div>
                  <div className="text-[12px] text-muted truncate">{s.person_email && s.person_name ? s.person_email : `${s.event_count} events · ${s.clicks} clicks`}</div>
                  <div className="lg:hidden text-[12px] text-muted truncate mt-0.5">
                    {duration(s.duration)} · {countryName(s.country)} · <span className="font-mono">{shortUrl(s.entry_url) || '/'}</span>
                  </div>
                </div>
              </div>
              <div className="max-lg:hidden font-mono text-[12.5px] text-ink-2 truncate">{shortUrl(s.entry_url) || '/'}</div>
              <div className="max-lg:hidden text-[13px] tnum">{duration(s.duration)}</div>
              <div className="max-xl:hidden text-[13px] tnum">{s.pageviews}</div>
              <div className="max-lg:hidden text-[12.5px] text-ink-2 truncate">{s.country ? countryName(s.country) : <span className="text-faint">Unknown</span>}</div>
              <div className="max-xl:hidden flex items-center gap-1.5 text-[12.5px] text-muted min-w-0">
                <DeviceIcon device={s.device} /> <span className="truncate">{s.browser} · {s.os}</span>
              </div>
              <div className="text-[12.5px] text-muted text-right">{timeAgo(s.started_at)}</div>
            </button>
          ))
        )}
      </Card>
      {sessions.length >= 50 && more && (
        <div className="flex justify-center mt-4">
          <Button onClick={loadMore}>Load more</Button>
        </div>
      )}
    </div>
  );
}
