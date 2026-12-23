import { useCallback, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Eye, Fingerprint, Globe, MessageCircle, MousePointerClick, Sparkles, Trash2 } from 'lucide-react';
import { api, type EventRow, type Session } from '../lib/api';
import { useApp, useAsync } from '../lib/store';
import { countryName, duration, eventLabel, shortUrl, timeAgo, visitorName } from '../lib/format';
import { Badge, Button, Card, Skeleton, cx } from '../components/ui';
import { VisitorAvatar } from '../components/Avatar';
import Player, { markersFromEvents, type PlayerHandle } from '../components/Player';
import { DeviceIcon } from './Replays';
import { MessageVisitor } from '../components/MessageVisitor';

export function EventIcon({ name }: { name: string }) {
  const cls = 'size-3.5';
  if (name === '$pageview') return <Eye className={cls} />;
  if (name === '$click') return <MousePointerClick className={cls} />;
  if (name === '$identify') return <Fingerprint className={cls} />;
  return <Sparkles className={cls} />;
}

export default function Replay() {
  const { id } = useParams();
  const { project } = useApp();
  const nav = useNavigate();
  const meta = useAsync((signal) => api<{ session: Session & { person_properties: any }; events: (EventRow & { t: number })[] }>(`/api/projects/${project.id}/sessions/${id}`, { signal }), [id]);
  const rec = useAsync((signal) => api<{ events: any[] }>(`/api/projects/${project.id}/sessions/${id}/recording`, { signal }), [id]);
  const handle = useRef<PlayerHandle | null>(null);
  const [now, setNow] = useState(0);
  const [filter, setFilter] = useState<'all' | 'pages' | 'custom'>('all');
  const onTime = useCallback((t: number) => setNow(t), []);
  const listRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);

  const events = meta.data?.events || [];
  const markers = useMemo(() => markersFromEvents(events), [events]);
  const shown = events.filter((e) => (filter === 'all' ? true : filter === 'pages' ? e.name === '$pageview' : !e.name.startsWith('$')));
  const s = meta.data?.session;

  return (
    <div className="flex flex-col lg:flex-row lg:h-full">
      <div className="lg:flex-1 min-w-0 flex flex-col p-4 pb-3 lg:p-5 lg:pr-3">
        <div className="flex items-center gap-3 mb-3">
          <Button variant="ghost" size="sm" icon={<ArrowLeft className="size-4" />} onClick={() => (history.state?.idx > 0 ? nav(-1) : nav('/replays'))} className="shrink-0">
            Replays
          </Button>
          {s && (
            <div className="text-[13px] text-muted truncate min-w-0">
              <span className="font-mono text-ink-2">{shortUrl(s.entry_url)}</span> · {new Date(s.started_at).toLocaleString()}
            </div>
          )}
          <div className="flex-1" />
          <Button
            variant="ghost"
            size="sm"
            icon={<Trash2 className="size-3.5" />}
            onClick={async () => {
              if (!confirm('Delete this session and its recording? This cannot be undone.')) return;
              await api(`/api/projects/${project.id}/sessions/${id}`, { method: 'DELETE' });
              nav('/replays');
            }}
          >
            Delete
          </Button>
        </div>
        <div ref={playerRef} className="h-[52dvh] lg:h-auto lg:flex-1 lg:min-h-0 scroll-mt-4">
          {rec.data ? (
            <Player events={rec.data.events} markers={markers} onReady={(h) => (handle.current = h)} onTime={onTime} />
          ) : (
            <Skeleton className="size-full rounded-2xl" />
          )}
        </div>
      </div>

      <aside className="lg:w-[340px] shrink-0 flex flex-col px-4 pb-5 lg:py-5 lg:pr-5 lg:pl-2 gap-3 min-h-0">
        <Card className="p-4">
          {s ? (
            <>
              <Link to={`/people/${s.person_id}`} className="flex items-center gap-3 group">
                <VisitorAvatar p={s} size={40} />
                <div className="min-w-0">
                  <div className="font-semibold text-[14.5px] truncate group-hover:text-brand">{visitorName(s)}</div>
                  <div className="text-[12.5px] text-muted truncate">{s.person_email || 'Anonymous visitor'}</div>
                </div>
              </Link>
              <div className="grid grid-cols-3 gap-2 mt-4">
                {[
                  ['Duration', duration(s.duration)],
                  ['Pages', s.pageviews],
                  ['Clicks', s.clicks],
                ].map(([k, v]) => (
                  <div key={k} className="bg-canvas rounded-lg px-2.5 py-2">
                    <div className="text-[11.5px] text-muted">{k}</div>
                    <div className="text-[14px] font-semibold tnum">{v}</div>
                  </div>
                ))}
              </div>
              <div className="mt-3 space-y-1.5 text-[12.5px] text-ink-2">
                <div className="flex items-center gap-2">
                  <DeviceIcon device={s.device} /> {s.browser} on {s.os} · {s.screen}
                </div>
                <div className="flex items-center gap-2">
                  <Globe className="size-3.5" /> {s.referrer ? new URL(s.referrer).host : 'Direct visit'}
                  {s.country && <span className="text-muted">· {countryName(s.country)}</span>}
                </div>
                {s.has_chat && (
                  <Link to="/inbox" className="flex items-center gap-2 text-ok font-medium">
                    <MessageCircle className="size-3.5" /> Chatted with your team
                  </Link>
                )}
              </div>
              {!s.has_chat && <MessageVisitor personId={s.person_id} name={visitorName(s)} size="sm" className="mt-3 w-full" />}
            </>
          ) : (
            <Skeleton className="h-32" />
          )}
        </Card>

        <Card className="max-lg:max-h-[420px] lg:flex-1 min-h-0 flex flex-col">
          <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
            <div className="text-[13.5px] font-semibold">Activity</div>
            <div className="flex gap-1">
              {(['all', 'pages', 'custom'] as const).map((f) => (
                <button key={f} onClick={() => setFilter(f)} className={cx('h-6 px-2 rounded-md text-[12px] capitalize', filter === f ? 'bg-line-2 text-ink font-medium' : 'text-muted hover:text-ink')}>
                  {f}
                </button>
              ))}
            </div>
          </div>
          <div ref={listRef} className="flex-1 overflow-y-auto scroll-thin px-2 pb-2">
            {shown.map((e, i) => {
              const next = shown[i + 1];
              const active = now >= e.t && (!next || now < next.t);
              return (
                <button
                  key={e.id}
                  onClick={() => {
                    handle.current?.seekTo(e.t);
                    playerRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                  }}
                  className={cx('w-full flex items-start gap-2.5 px-2 py-2 rounded-lg text-left transition-colors', active ? 'bg-brand-50' : 'hover:bg-canvas')}
                >
                  <span className={cx('mt-0.5 size-6 rounded-md grid place-items-center shrink-0', e.name.startsWith('$') ? 'bg-line-2 text-ink-2' : 'bg-brand-100 text-brand-600')}>
                    <EventIcon name={e.name} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium truncate">{eventLabel(e.name)}</span>
                      <span className="text-[11px] text-faint tnum shrink-0">{s ? clockFrom(e.t - new Date(s.started_at).getTime()) : ''}</span>
                    </span>
                    <span className="block text-[12px] text-muted truncate">
                      {e.name === '$click' ? e.properties.text || e.properties.tag : e.name === '$pageview' ? e.path : Object.keys(e.properties || {}).length ? JSON.stringify(e.properties) : shortUrl(e.url)}
                    </span>
                  </span>
                </button>
              );
            })}
            {!shown.length && meta.data && <div className="text-[13px] text-faint px-2 py-6 text-center">Nothing here</div>}
          </div>
        </Card>
        {s && <div className="text-[11.5px] text-faint px-1">Recorded {timeAgo(s.started_at)} · {s.has_recording ? <Badge>Inputs masked</Badge> : 'No recording'}</div>}
      </aside>
    </div>
  );
}

function clockFrom(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
