import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, UserRound } from 'lucide-react';
import { api } from '../lib/api';
import { useApp, useAsync } from '../lib/store';
import { countryName, timeAgo, visitorName } from '../lib/format';
import { Badge, Card, Empty, Input, PageHeader, Segmented, Skeleton } from '../components/ui';
import { VisitorAvatar } from '../components/Avatar';

export default function People() {
  const { project } = useApp();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [who, setWho] = useState<'all' | 'identified'>('all');
  const { data, loading } = useAsync((signal) => api(`/api/projects/${project.id}/persons?q=${encodeURIComponent(q)}&identified=${who === 'identified' ? 1 : 0}`, { signal }), [project.id, q, who]);

  return (
    <div className="max-w-[1180px] mx-auto px-4 py-5 sm:px-8 sm:py-8">
      <PageHeader
        title="People"
        sub={
          <>
            Everyone who visited. Call <code className="font-mono text-[12.5px] bg-line-2 px-1 py-0.5 rounded">hostpog.identify(id, {'{ email, name }'})</code> after login to put names to visitors.
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Input icon={<Search className="size-4" />} placeholder="Search name, email or id" value={q} onChange={(e) => setQ(e.target.value)} className="w-full sm:w-80" />
        <Segmented value={who} onChange={setWho} options={[{ value: 'all', label: 'Everyone' }, { value: 'identified', label: 'Identified' }]} />
      </div>
      <Card className="overflow-hidden">
        <div className="hidden lg:grid grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_100px_140px_120px] gap-4 px-5 h-10 items-center text-[12px] font-medium text-muted border-b border-line-2 bg-canvas/50">
          <div>Person</div>
          <div>Last device</div>
          <div>Sessions</div>
          <div>First seen</div>
          <div className="text-right">Last seen</div>
        </div>
        {loading && !data ? (
          [...Array(6)].map((_, i) => <Skeleton key={i} className="h-5 m-4" />)
        ) : !data?.persons.length ? (
          <Empty icon={<UserRound className="size-5" />} title="No people found" />
        ) : (
          data.persons.map((p: any) => (
            <button key={p.id} onClick={() => nav(`/people/${p.id}`)} className="w-full grid grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_100px_140px_120px] gap-4 px-4 sm:px-5 py-3 items-center text-left border-b border-line-2 last:border-0 hover:bg-canvas/70">
              <div className="flex items-center gap-3 min-w-0">
                <VisitorAvatar p={p} size={32} online={p.online} />
                <div className="min-w-0">
                  <div className="text-[13.5px] font-medium truncate flex items-center gap-2">
                    {visitorName(p)} {p.internal ? <Badge tone="info">Team</Badge> : !p.email && !p.name && <Badge>Anonymous</Badge>}
                  </div>
                  <div className="text-[12px] text-muted truncate">{p.email && p.name ? p.email : p.country ? countryName(p.country) : p.distinct_id.slice(0, 8)}</div>
                </div>
              </div>
              <div className="max-lg:hidden text-[12.5px] text-ink-2 truncate">{p.agent || '—'}</div>
              <div className="max-lg:hidden text-[13px] tnum">{p.session_count}</div>
              <div className="max-lg:hidden text-[12.5px] text-muted">{timeAgo(p.first_seen)}</div>
              <div className="text-[12.5px] text-right">{p.online ? <span className="text-ok font-medium">Online now</span> : <span className="text-muted">{timeAgo(p.last_seen)}</span>}</div>
            </button>
          ))
        )}
      </Card>
    </div>
  );
}
