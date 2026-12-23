import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, MessageSquare, PlayCircle } from 'lucide-react';
import { api } from '../lib/api';
import { useApp, useAsync } from '../lib/store';
import { duration, eventLabel, shortUrl, timeAgo, visitorName } from '../lib/format';
import { Badge, Button, Card, CardHeader, Skeleton, cx } from '../components/ui';
import { VisitorAvatar } from '../components/Avatar';
import { EventIcon } from './Replay';
import { DeviceIcon } from './Replays';
import { MessageVisitor } from '../components/MessageVisitor';

export default function Person() {
  const { id } = useParams();
  const { project } = useApp();
  const { data, reload } = useAsync((signal) => api(`/api/projects/${project.id}/persons/${id}`, { signal }), [id]);
  const [busy, setBusy] = useState(false);
  if (!data) return <div className="max-w-[1180px] mx-auto px-4 py-5 sm:px-8 sm:py-8"><Skeleton className="h-40" /></div>;
  const p = data.person;
  const props = Object.entries(p.properties || {});

  return (
    <div className="max-w-[1180px] mx-auto px-4 py-5 sm:px-8 sm:py-8">
      <Link to="/people">
        <Button variant="ghost" size="sm" icon={<ArrowLeft className="size-4" />} className="mb-4 -ml-2">
          People
        </Button>
      </Link>
      <div className="flex flex-wrap items-center gap-4 mb-6">
        <VisitorAvatar p={p} size={56} online={p.online} />
        <div className="min-w-0 max-sm:basis-[calc(100%-72px)] [overflow-wrap:anywhere]">
          <h1 className="text-[22px] font-semibold tracking-tight break-words flex flex-wrap items-center gap-x-2.5">
            {visitorName(p)}
            {p.internal && <Badge tone="info">Team</Badge>}
          </h1>
          <div className="text-[13.5px] text-muted">
            {p.email || 'Anonymous'} · first seen {timeAgo(p.first_seen)} · {p.online ? <span className="text-ok">online now</span> : `last seen ${timeAgo(p.last_seen)}`}
          </div>
        </div>
        <div className="hidden sm:block flex-1" />
        <Button
          loading={busy}
          icon={<BadgeCheck className="size-4" />}
          onClick={async () => {
            setBusy(true);
            await api(`/api/projects/${project.id}/persons/${p.id}`, { method: 'PATCH', body: { internal: !p.internal } }).finally(() => setBusy(false));
            reload();
          }}
        >
          {p.internal ? 'Not on the team' : 'Mark as team'}
        </Button>
        {data.conversations[0] ? (
          <Link to={`/inbox/${data.conversations[0].id}`}>
            <Button icon={<MessageSquare className="size-4" />}>Open conversation</Button>
          </Link>
        ) : (
          <MessageVisitor personId={p.id} name={visitorName(p)} online={p.online} />
        )}
      </div>
      {p.internal && (
        <Card className="mb-4 px-5 py-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex-1 min-w-60 text-[13.5px]">
            <div className="font-medium">On your team</div>
            <div className="text-muted text-[12.5px] mt-0.5">
              Their visits aren't recorded and don't send notifications. Their clicks and pages still count in analytics.
              {p.email && ' Anyone who signs in with a dashboard user\'s email is marked automatically.'}
            </div>
          </div>
          {p.recordings > 0 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                if (!confirm(`Delete ${p.recordings} earlier recording${p.recordings === 1 ? '' : 's'} of ${visitorName(p)}? This cannot be undone.`)) return;
                await api(`/api/projects/${project.id}/persons/${p.id}/recordings`, { method: 'DELETE' });
                reload();
              }}
            >
              Delete {p.recordings} earlier recording{p.recordings === 1 ? '' : 's'}
            </Button>
          )}
        </Card>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-4 items-start">
        <div className="space-y-4 min-w-0">
          <Card>
            <CardHeader title="Sessions" sub={`${data.sessions.length} most recent`} />
            <div className="px-2 pb-2">
              {data.sessions.map((s: any) => (
                <Link key={s.id} to={`/replays/${s.id}`} className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-canvas">
                  <PlayCircle className={cx('size-4', s.has_recording ? 'text-brand' : 'text-faint')} />
                  <span className="font-mono text-[12.5px] flex-1 truncate">{shortUrl(s.entry_url)}</span>
                  <span className="max-sm:hidden text-[12.5px] text-muted flex items-center gap-1.5">
                    <DeviceIcon device={s.device} /> {s.browser}
                  </span>
                  <span className="text-[12.5px] tnum sm:w-16 text-right">{duration(s.duration)}</span>
                  <span className="text-[12.5px] text-muted sm:w-24 text-right whitespace-nowrap">{timeAgo(s.started_at)}</span>
                </Link>
              ))}
            </div>
          </Card>
          <Card>
            <CardHeader title="Recent events" />
            <div className="px-2 pb-2">
              {data.events.map((e: any) => (
                <div key={e.id} className="flex items-center gap-3 px-3 py-2">
                  <span className={cx('size-6 rounded-md grid place-items-center', e.name.startsWith('$') ? 'bg-line-2 text-ink-2' : 'bg-brand-100 text-brand-600')}>
                    <EventIcon name={e.name} />
                  </span>
                  <span className="text-[13px] font-medium whitespace-nowrap">{eventLabel(e.name)}</span>
                  <span className="font-mono text-[12px] text-muted truncate flex-1">{e.name === '$click' ? e.properties.text : e.path}</span>
                  <span className="text-[12px] text-muted whitespace-nowrap">{timeAgo(e.ts)}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
        <Card>
          <CardHeader title="Properties" />
          <div className="px-5 pb-4 space-y-2.5">
            <Row k="Distinct ID" v={<span className="font-mono text-[12px]">{p.distinct_id}</span>} />
            {p.email && <Row k="Email" v={p.email} />}
            {p.name && <Row k="Name" v={p.name} />}
            {props.map(([k, v]) => (
              <Row key={k} k={k} v={typeof v === 'object' ? JSON.stringify(v) : String(v)} />
            ))}
            {!props.length && <div className="text-[12.5px] text-faint">No custom properties. Pass them in identify().</div>}
          </div>
          {data.conversations.length > 0 && (
            <>
              <div className="border-t border-line-2" />
              <CardHeader title="Conversations" />
              <div className="px-2 pb-2">
                {data.conversations.map((c: any) => (
                  <Link key={c.id} to={`/inbox/${c.id}`} className="block px-3 py-2 rounded-lg hover:bg-canvas">
                    <div className="flex items-center gap-2">
                      <Badge tone={c.status === 'open' ? 'brand' : 'neutral'}>{c.status}</Badge>
                      <span className="text-[12px] text-muted">{timeAgo(c.last_message_at)}</span>
                    </div>
                    <div className="text-[13px] truncate mt-1">{c.last_message_preview}</div>
                  </Link>
                ))}
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 text-[13px]">
      <span className="text-muted shrink-0">{k}</span>
      <span className="truncate text-right">{v}</span>
    </div>
  );
}
