import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, MousePointerClick, PlayCircle, Radio, Search } from 'lucide-react';
import { api, type EventRow } from '../lib/api';
import { useApp, useAsync } from '../lib/store';
import { eventLabel, num, shortUrl, timeAgo, visitorName } from '../lib/format';
import { Button, Card, CardHeader, Empty, Input, PageHeader, Select, Skeleton, Toggle, cx } from '../components/ui';
import { VisitorAvatar } from '../components/Avatar';
import { TimeChart } from '../components/Chart';
import { EventIcon } from './Replay';

export default function Events() {
  const { project } = useApp();
  const [name, setName] = useState('');
  const [q, setQ] = useState('');
  const [live, setLive] = useState(true);
  const [open, setOpen] = useState<number | null>(null);
  const [older, setOlder] = useState<EventRow[]>([]);
  const names = useAsync((signal) => api<{ names: { name: string; count: number }[] }>(`/api/projects/${project.id}/event-names`, { signal }), [project.id]);
  const list = useAsync(
    (signal) => {
      setOlder([]);
      return api<{ events: EventRow[] }>(`/api/projects/${project.id}/events?name=${encodeURIComponent(name)}&q=${encodeURIComponent(q)}`, { signal });
    },
    [project.id, name, q],
  );
  const trend = useAsync((signal) => api(`/api/projects/${project.id}/trend?name=${encodeURIComponent(name || '$pageview')}&days=14`, { signal }), [project.id, name]);

  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => {
      api<{ events: EventRow[] }>(`/api/projects/${project.id}/events?name=${encodeURIComponent(name)}&q=${encodeURIComponent(q)}`).then((d) => list.setData(d));
    }, 5000);
    return () => clearInterval(t);
  }, [live, project.id, name, q]);

  const events = [...(list.data?.events || []), ...older];

  return (
    <div className="max-w-[1180px] mx-auto px-4 py-5 sm:px-8 sm:py-8">
      <PageHeader
        title="Events"
        sub={
          <>
            Everything visitors do, as it happens. Send your own with <code className="font-mono text-[12.5px] bg-line-2 px-1 py-0.5 rounded">hostpog.capture('name', {'{ … }'})</code>
          </>
        }
      />

      <Card className="mb-4">
        <CardHeader
          title={name ? eventLabel(name) : 'Pageviews'}
          sub="Last 14 days"
          right={
            <div className="flex gap-4 text-right">
              <div>
                <div className="text-[11.5px] text-muted">Total</div>
                <div className="text-[17px] font-semibold tnum">{num(trend.data?.series.reduce((n: number, r: any) => n + r.count, 0) ?? 0)}</div>
              </div>
            </div>
          }
        />
        <div className="px-3 pb-3">{trend.data ? <TimeChart data={trend.data.series} series={[{ key: 'count', label: 'Events', color: '#e8590c' }, { key: 'people', label: 'People', color: '#1c1a17' }]} height={180} /> : <Skeleton className="h-[180px] mx-2" />}</div>
      </Card>

      <div className="flex flex-wrap items-center gap-3 mb-3">
        <Select
          value={name}
          onChange={setName}
          className="w-full sm:w-60"
          options={[{ value: '', label: 'All events' }, ...(names.data?.names || []).map((n) => ({ value: n.name, label: `${eventLabel(n.name)} (${num(n.count)})` }))]}
        />
        <Input icon={<Search className="size-4" />} placeholder="Search URL or properties" value={q} onChange={(e) => setQ(e.target.value)} className="w-full sm:w-72" />
        <div className="hidden sm:block flex-1" />
        <label className="flex items-center gap-2 text-[13px] text-ink-2">
          <Radio className={cx('size-3.5', live ? 'text-ok' : 'text-faint')} /> Live
          <Toggle checked={live} onChange={setLive} />
        </label>
      </div>

      <Card className="overflow-hidden">
        <div className="hidden lg:grid grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_minmax(0,2fr)_110px_24px] gap-4 px-5 h-10 items-center text-[12px] font-medium text-muted border-b border-line-2 bg-canvas/50">
          <div>Event</div>
          <div>Person</div>
          <div>URL</div>
          <div className="text-right">When</div>
          <div />
        </div>
        {list.loading && !list.data ? (
          [...Array(8)].map((_, i) => <Skeleton key={i} className="h-4 m-4" />)
        ) : !events.length ? (
          <Empty icon={<MousePointerClick className="size-5" />} title="No events match">
            Once the script is on your site, pageviews and clicks show up here within seconds.
          </Empty>
        ) : (
          events.map((e) => (
            <div key={e.id} className="border-b border-line-2 last:border-0">
              <button
                onClick={() => setOpen(open === e.id ? null : e.id)}
                className="w-full grid grid-cols-[minmax(0,1fr)_auto_16px] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_minmax(0,2fr)_110px_24px] gap-x-3 lg:gap-4 px-4 sm:px-5 py-2.5 items-center text-left hover:bg-canvas/70"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={cx('size-6 rounded-md grid place-items-center shrink-0', e.name.startsWith('$') ? 'bg-line-2 text-ink-2' : 'bg-brand-100 text-brand-600')}>
                    <EventIcon name={e.name} />
                  </span>
                  <span className="text-[13px] font-medium truncate">{eventLabel(e.name)}</span>
                  {e.name === '$click' && e.properties.text && <span className="text-[12px] text-muted truncate">“{e.properties.text}”</span>}
                </div>
                <div className="max-lg:hidden flex items-center gap-2 min-w-0">
                  <VisitorAvatar p={e} size={20} />
                  <span className="text-[13px] truncate">{visitorName(e)}</span>
                </div>
                <div className="max-lg:hidden font-mono text-[12px] text-ink-2 truncate">{shortUrl(e.url)}</div>
                <div className="text-[12.5px] text-muted text-right" title={new Date(e.ts).toLocaleString()}>
                  {timeAgo(e.ts)}
                </div>
                <ChevronRight className={cx('size-4 text-faint transition-transform', open === e.id && 'rotate-90')} />
                <div className="lg:hidden col-span-full pl-[34px] text-[12px] text-muted truncate">
                  {visitorName(e)} · <span className="font-mono">{shortUrl(e.url)}</span>
                </div>
              </button>
              {open === e.id && (
                <div className="px-4 sm:px-5 pb-4 pt-1 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-4 fade-up">
                  <pre className="bg-canvas rounded-lg p-3 text-[12px] font-mono text-ink-2 overflow-x-auto">{JSON.stringify({ url: e.url, ...e.properties }, null, 2)}</pre>
                  <div className="flex flex-col gap-2">
                    {e.session_id && (
                      <Link to={`/replays/${e.session_id}`}>
                        <Button size="sm" icon={<PlayCircle className="size-3.5" />} className="w-full">
                          Watch replay
                        </Button>
                      </Link>
                    )}
                    {e.person_id && (
                      <Link to={`/people/${e.person_id}`}>
                        <Button size="sm" variant="ghost" className="w-full">
                          View person
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </Card>
      {events.length >= 100 && (
        <div className="flex justify-center mt-4">
          <Button
            onClick={async () => {
              const last = events[events.length - 1];
              const d = await api<{ events: EventRow[] }>(`/api/projects/${project.id}/events?name=${encodeURIComponent(name)}&q=${encodeURIComponent(q)}&before=${last.id}`);
              setOlder((o) => [...o, ...d.events]);
            }}
          >
            Load older
          </Button>
        </div>
      )}
    </div>
  );
}
