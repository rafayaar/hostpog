import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, Inbox, MonitorSmartphone, Radio, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { useApp, useAsync, useRealtime } from '../lib/store';
import { delta, duration, num, pct } from '../lib/format';
import { Button, Card, CardHeader, CopyButton, PageHeader, Segmented, Skeleton, cx } from '../components/ui';
import { BarList, TimeChart } from '../components/Chart';

function Stat({ label, value, d, invert }: { label: string; value: string; d: number | null; invert?: boolean }) {
  const good = d !== null && (invert ? d < 0 : d > 0);
  return (
    <div className="px-4 sm:px-5 py-3 sm:py-4">
      <div className="text-[12.5px] text-muted">{label}</div>
      <div className="flex items-baseline gap-2 mt-1.5">
        <div className="text-[26px] font-semibold tracking-[-0.02em] tnum">{value}</div>
        {d !== null && d !== 0 && Math.abs(d) >= 0.005 && (
          <span className={cx('inline-flex items-center text-[12px] font-medium', good ? 'text-ok' : 'text-bad')}>
            {d > 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
            {pct(Math.abs(d), 0)}
          </span>
        )}
      </div>
    </div>
  );
}

export default function Overview() {
  const { project, user } = useApp();
  const [days, setDays] = useState('7');
  const { data, loading, reload } = useAsync((signal) => api(`/api/projects/${project.id}/overview?days=${days}`, { signal }), [project.id, days]);
  const [live, setLive] = useState<number | null>(null);
  useRealtime((m) => {
    if (m.projectId !== project.id) return;
    if (m.type === 'visitor.online' || m.type === 'visitor.offline')
      api(`/api/projects/${project.id}/live`).then((d) => setLive(d.visitors.length));
  }, [project.id]);

  const liveCount = live ?? data?.live ?? 0;
  const empty = data && data.current.events === 0 && data.previous.pageviews === 0;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="max-w-[1180px] mx-auto px-4 py-5 sm:px-8 sm:py-8">
      <PageHeader
        title={`${greet}, ${user.name.split(' ')[0]}`}
        sub={`Here's how ${project.name} is doing.`}
        right={
          <Segmented
            value={days}
            onChange={setDays}
            options={[
              { value: '1', label: '24h' },
              { value: '7', label: '7 days' },
              { value: '30', label: '30 days' },
              { value: '90', label: '90 days' },
            ]}
          />
        }
      />

      {empty && <InstallNudge onCheck={reload} />}

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 mb-3 sm:mb-4">
        <Link to="/replays" className="col-span-1">
          <Card className="px-4 sm:px-5 py-4 flex items-center gap-4 hover:shadow-pop transition-shadow h-full">
            <div className={cx('size-10 rounded-xl shrink-0 max-sm:hidden grid place-items-center', liveCount ? 'bg-ok-50 text-ok' : 'bg-line-2 text-muted')}>
              <Radio className="size-5" />
            </div>
            <div>
              <div className="text-[12.5px] text-muted flex items-center gap-1.5">
                {liveCount > 0 && <span className="size-1.5 rounded-full bg-ok live-dot" />} On your site now
              </div>
              <div className="text-[22px] font-semibold tnum leading-tight">{num(liveCount)}</div>
            </div>
          </Card>
        </Link>
        <Link to="/inbox" className="col-span-1">
          <Card className="px-4 sm:px-5 py-4 flex items-center gap-4 hover:shadow-pop transition-shadow h-full">
            <div className={cx('size-10 rounded-xl shrink-0 max-sm:hidden grid place-items-center', data?.conversations.unread ? 'bg-brand-50 text-brand' : 'bg-line-2 text-muted')}>
              <Inbox className="size-5" />
            </div>
            <div>
              <div className="text-[12.5px] text-muted">Open conversations</div>
              <div className="text-[22px] font-semibold tnum leading-tight">
                {num(data?.conversations.open ?? 0)}
                {!!data?.conversations.unread && <span className="text-[13px] font-medium text-brand ml-2">{data.conversations.unread} waiting</span>}
              </div>
            </div>
          </Card>
        </Link>
        <Card className="col-span-2 lg:col-span-1 px-4 sm:px-5 py-4 flex items-center gap-4">
          <div className="size-10 rounded-xl grid place-items-center bg-line-2 text-muted">
            <MonitorSmartphone className="size-5" />
          </div>
          <div className="flex-1">
            <div className="text-[12.5px] text-muted mb-1.5">Devices</div>
            <DeviceSplit rows={data?.devices || []} />
          </div>
        </Card>
      </div>

      <Card className="mb-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 lg:divide-x divide-line-2 border-b border-line-2">
          {loading && !data ? (
            [...Array(5)].map((_, i) => (
              <div key={i} className="px-5 py-4">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-7 w-20 mt-2.5" />
              </div>
            ))
          ) : data ? (
            <>
              <Stat label="Unique visitors" value={num(data.current.visitors)} d={delta(data.current.visitors, data.previous.visitors)} />
              <Stat label="Pageviews" value={num(data.current.pageviews)} d={delta(data.current.pageviews, data.previous.pageviews)} />
              <Stat label="Sessions" value={num(data.current.sessions)} d={delta(data.current.sessions, data.previous.sessions)} />
              <Stat label="Avg. session" value={duration(data.current.avg_duration)} d={delta(data.current.avg_duration, data.previous.avg_duration)} />
              <Stat label="Bounce rate" value={pct(data.current.bounce_rate, 0)} d={delta(data.current.bounce_rate, data.previous.bounce_rate)} invert />
            </>
          ) : null}
        </div>
        <div className="px-3 pt-5 pb-3">
          {data ? (
            <TimeChart
              data={data.series}
              series={[
                { key: 'pageviews', label: 'Pageviews', color: '#e8590c' },
                { key: 'visitors', label: 'Visitors', color: '#1c1a17' },
              ]}
              height={260}
            />
          ) : (
            <Skeleton className="h-[260px] mx-2" />
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader title="Top pages" sub="By pageviews" />
          <BarList rows={data?.pages || []} valueKey="views" labelKey="path" render={(r) => <span className="font-mono text-[12.5px]">{r.path || '/'}</span>} />
        </Card>
        <Card>
          <CardHeader title="Traffic sources" sub="Where sessions came from" />
          <BarList rows={data?.referrers || []} valueKey="sessions" labelKey="source" />
        </Card>
        <Card>
          <CardHeader title="Top custom events" sub={<Link to="/events" className="hover:text-ink">See all events</Link>} />
          <BarList rows={data?.topEvents || []} valueKey="count" labelKey="name" empty="Send events with hostpog.capture()" render={(r) => <span className="font-mono text-[12.5px]">{r.name}</span>} />
          <div className="border-t border-line-2 mt-1" />
          <CardHeader title="Browsers" />
          <BarList rows={data?.browsers || []} valueKey="sessions" labelKey="name" />
        </Card>
      </div>
    </div>
  );
}

function DeviceSplit({ rows }: { rows: { name: string; sessions: number }[] }) {
  const total = rows.reduce((n, r) => n + r.sessions, 0);
  const colors: Record<string, string> = { Desktop: '#1c1a17', Mobile: '#e8590c', Tablet: '#a39e94' };
  if (!total) return <div className="text-[13px] text-faint">No sessions yet</div>;
  return (
    <div>
      <div className="flex h-2 rounded-full overflow-hidden gap-0.5">
        {rows.map((r) => (
          <div key={r.name} style={{ width: `${(r.sessions / total) * 100}%`, background: colors[r.name] || '#ccc' }} />
        ))}
      </div>
      <div className="flex gap-3 mt-1.5 text-[11.5px] text-muted">
        {rows.map((r) => (
          <span key={r.name} className="flex items-center gap-1">
            <span className="size-1.5 rounded-full" style={{ background: colors[r.name] || '#ccc' }} />
            {r.name} {pct(r.sessions / total, 0)}
          </span>
        ))}
      </div>
    </div>
  );
}

function InstallNudge({ onCheck }: { onCheck: () => void }) {
  const { project } = useApp();
  const snippet = `<script src="${location.origin}/hostpog.js" data-key="${project.public_key}" async></script>`;
  return (
    <Card className="mb-4 p-5 flex gap-5 items-start border-l-[3px] border-l-brand">
      <div className="size-10 rounded-xl bg-brand-50 text-brand grid place-items-center shrink-0 max-sm:hidden">
        <Sparkles className="size-5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[15px] font-semibold">Add hostpog to your site to start seeing data</div>
        <div className="text-[13.5px] text-muted mt-1">Paste this before the closing &lt;/body&gt; tag. It turns on analytics, session replay and the chat widget.</div>
        <div className="mt-3 flex items-center gap-2 bg-canvas rounded-lg pl-3 pr-1.5 py-1.5 font-mono text-[12.5px]">
          <code className="flex-1 truncate text-ink-2">{snippet}</code>
          <CopyButton text={snippet} />
        </div>
        <div className="flex gap-2 mt-3">
          <Button size="sm" variant="primary" onClick={onCheck}>
            Check again
          </Button>
        </div>
      </div>
    </Card>
  );
}
