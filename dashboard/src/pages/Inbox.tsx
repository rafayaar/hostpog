import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  Globe,
  Inbox as InboxIcon,
  Info,
  Mail,
  MessageSquare,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Search,
  StickyNote,
  UserPlus,
  X,
} from 'lucide-react';
import { api, type Conversation, type EventRow, type Message, type Session } from '../lib/api';
import { useApp, useRealtime } from '../lib/store';
import { useExtraWide, useTouch, useWide } from '../lib/useMedia';
import { countryName, duration, eventLabel, shortUrl, timeAgo, visitorName } from '../lib/format';
import { Avatar, VisitorAvatar } from '../components/Avatar';
import { Badge, Button, Empty, Input, Menu, MenuItem, Skeleton, cx } from '../components/ui';
import Player, { markersFromEvents } from '../components/Player';
import { DeviceIcon } from './Replays';
import { EventIcon } from './Replay';

type Filter = 'open' | 'mine' | 'unassigned' | 'resolved';
type Detail = { conversation: Conversation; messages: Message[]; session: Session | null; sessions: Session[]; events: EventRow[] };

export default function Inbox() {
  const { project, user } = useApp();
  const { id } = useParams();
  const nav = useNavigate();
  const wide = useWide();
  const [filter, setFilter] = useState<Filter>('open');
  const [q, setQ] = useState('');
  const [list, setList] = useState<Conversation[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [typing, setTyping] = useState<Record<string, { preview: string | null; at: number }>>({});
  const [pages, setPages] = useState<Record<string, string | undefined>>({});
  const [online, setOnline] = useState<Record<string, boolean>>({});
  const [notifPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'denied');

  const loadList = useCallback(() => {
    const params = new URLSearchParams({ q });
    if (filter === 'resolved') params.set('status', 'resolved');
    else params.set('status', 'open');
    if (filter === 'mine') params.set('mine', '1');
    if (filter === 'unassigned') params.set('unassigned', '1');
    return api<{ conversations: Conversation[]; counts: any }>(`/api/projects/${project.id}/conversations?${params}`).then((d) => {
      setList(d.conversations);
      setCounts(d.counts);
      setOnline((o) => ({ ...Object.fromEntries(d.conversations.map((c) => [c.person_id, !!c.online])), ...o }));
    });
  }, [project.id, filter, q]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  // Open the newest conversation when landing on the inbox. Small screens start on the list.
  useEffect(() => {
    if (wide && !id && list?.length) nav(`/inbox/${list[0].id}`, { replace: true });
  }, [wide, id, list, nav]);

  useRealtime(
    (m) => {
      if (m.projectId && m.projectId !== project.id) return;
      if (m.type === 'message.new' || m.type === 'conversation.updated' || m.type === 'conversation.read' || m.type === 'resync') loadList();
      if (m.type === 'typing' && m.from === 'visitor') {
        setTyping((t) => ({ ...t, [m.personId]: m.typing ? { preview: m.preview, at: Date.now() } : undefined! }));
      }
      if (m.type === 'message.new' && m.message?.sender === 'visitor') setTyping((t) => ({ ...t, [m.conversation.person_id]: undefined! }));
      if (m.type === 'visitor.online') setOnline((o) => ({ ...o, [m.personId]: true }));
      if (m.type === 'visitor.offline') setOnline((o) => ({ ...o, [m.personId]: false }));
      if ((m.type === 'visitor.page' || m.type === 'visitor.online') && m.url) setPages((p) => ({ ...p, [m.personId]: m.url }));
    },
    [project.id, loadList],
  );

  // Typing previews expire if the visitor goes quiet.
  useEffect(() => {
    const t = setInterval(() => {
      setTyping((cur) => {
        const next = { ...cur };
        let changed = false;
        for (const k in next) if (next[k] && Date.now() - next[k].at > 6000) (delete next[k], (changed = true));
        return changed ? next : cur;
      });
    }, 2000);
    return () => clearInterval(t);
  }, []);

  const tabs: { key: Filter; label: string; count?: number }[] = [
    { key: 'open', label: 'Open', count: counts.open },
    { key: 'mine', label: 'Mine', count: counts.mine },
    { key: 'unassigned', label: 'Unassigned', count: counts.unassigned },
    { key: 'resolved', label: 'Resolved' },
  ];

  return (
    <div className="h-full flex bg-panel">
      <div className={cx('w-full lg:w-[320px] shrink-0 lg:border-r border-line flex-col bg-canvas/40', id ? 'hidden lg:flex' : 'flex')}>
        <div className="px-4 pt-5 pb-3">
          <div className="flex items-center justify-between">
            <h1 className="text-[18px] font-semibold tracking-tight">Inbox</h1>
            {notifPerm === 'default' && (
              <button
                onClick={() => nav('/phone')}
                className="flex items-center gap-1 text-[12px] text-muted hover:text-ink"
                title="Get a notification when a visitor writes"
              >
                <Bell className="size-3.5" /> Notify me
              </button>
            )}
          </div>
          <Input icon={<Search className="size-4" />} placeholder="Search messages and people" value={q} onChange={(e) => setQ(e.target.value)} className="mt-3" />
          <div className="flex gap-1 mt-3 -mx-1 px-1 py-0.5 overflow-x-auto no-scrollbar">
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setFilter(t.key)}
                className={cx('h-9 lg:h-7 px-2.5 rounded-md text-[13.5px] lg:text-[12.5px] flex items-center gap-1.5 whitespace-nowrap', filter === t.key ? 'bg-panel shadow-card font-medium text-ink' : 'text-muted hover:text-ink')}
              >
                {t.label}
                {!!t.count && <span className="text-[11px] text-faint tnum">{t.count}</span>}
              </button>
            ))}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto scroll-thin px-2 pb-2">
          {!list ? (
            [...Array(5)].map((_, i) => (
              <div key={i} className="flex gap-3 p-3">
                <Skeleton className="size-9 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-28" />
                  <Skeleton className="h-3 w-44" />
                </div>
              </div>
            ))
          ) : !list.length ? (
            <div className="text-center px-6 py-14">
              <div className="size-10 rounded-xl bg-line-2 text-muted grid place-items-center mx-auto mb-3">
                <InboxIcon className="size-5" />
              </div>
              <div className="text-[14px] font-medium">{filter === 'resolved' ? 'Nothing resolved yet' : 'All caught up'}</div>
              <div className="text-[12.5px] text-muted mt-1">New chats from your site land here in real time.</div>
            </div>
          ) : (
            list.map((c) => {
              const isOn = online[c.person_id] ?? c.online;
              const t = typing[c.person_id];
              const unread = c.unread_agent > 0;
              return (
                <button
                  key={c.id}
                  onClick={() => nav(`/inbox/${c.id}`)}
                  className={cx(
                    'w-full flex gap-3 p-3 rounded-xl text-left transition-colors relative',
                    id === c.id ? 'bg-panel shadow-card' : 'hover:bg-panel/70',
                  )}
                >
                  <VisitorAvatar p={c} size={36} online={isOn} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={cx('flex-1 truncate text-[13.5px]', unread ? 'font-semibold' : 'font-medium')}>{visitorName(c)}</span>
                      <span className="text-[11.5px] text-faint shrink-0">{timeAgo(c.last_message_at, true)}</span>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className={cx('flex-1 truncate text-[12.5px]', t ? 'text-brand italic' : unread ? 'text-ink' : 'text-muted')}>
                        {t ? 'typing…' : (c.last_message_sender === 'agent' ? 'You: ' : '') + (c.last_message_preview || '')}
                      </span>
                      {unread && <span className="min-w-4.5 h-4.5 px-1 rounded-full bg-brand text-white text-[10.5px] font-semibold grid place-items-center tnum">{c.unread_agent}</span>}
                    </div>
                    {(c.assignee_name || (isOn && pages[c.person_id])) && (
                      <div className="flex items-center gap-2 mt-1.5 text-[11.5px] text-faint">
                        {c.assignee_name && (
                          <span className="flex items-center gap-1">
                            <Avatar name={c.assignee_name} src={c.assignee_avatar} size={14} /> {c.assignee_id === user.id ? 'You' : c.assignee_name.split(' ')[0]}
                          </span>
                        )}
                        {isOn && pages[c.person_id] && <span className="truncate font-mono">{shortUrl(pages[c.person_id])}</span>}
                      </div>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {id ? (
        <Thread key={id} id={id} typing={typing} online={online} pages={pages} onChanged={loadList} />
      ) : (
        <div className="flex-1 hidden lg:grid place-items-center">
          <Empty icon={<MessageSquare className="size-5" />} title="No conversation selected">
            When a visitor writes through the chat widget, you'll see their message here along with what they were doing on your site.
          </Empty>
        </div>
      )}
    </div>
  );
}

function Thread({
  id,
  typing,
  online,
  pages,
  onChanged,
}: {
  id: string;
  typing: Record<string, { preview: string | null; at: number }>;
  online: Record<string, boolean>;
  pages: Record<string, string | undefined>;
  onChanged: () => void;
}) {
  const { user, team, send, project } = useApp();
  const nav = useNavigate();
  const extraWide = useExtraWide();
  const touch = useTouch();
  const [showInfo, setShowInfo] = useState(false);
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'reply' | 'note'>('reply');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [agentTyping, setAgentTyping] = useState<Record<string, string>>({});
  const scroller = useRef<HTMLDivElement>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const lastTyping = useRef(0);

  const load = useCallback(() => api<Detail>(`/api/conversations/${id}`).then(setD).catch((e) => setError(e.message)), [id]);
  useEffect(() => {
    load();
    api(`/api/conversations/${id}/read`, { method: 'POST' }).then(onChanged);
  }, [id]);

  useRealtime(
    (m) => {
      if (!d) return;
      if (m.type === 'resync') {
        load();
        if (!document.hidden) api(`/api/conversations/${id}/read`, { method: 'POST' }).then(onChanged);
      }
      if (m.type === 'message.new' && m.conversation?.id === id) {
        setD((cur) => (cur && !cur.messages.some((x) => x.id === m.message.id) ? { ...cur, conversation: { ...cur.conversation, ...m.conversation }, messages: [...cur.messages, m.message] } : cur));
        if (m.message.sender === 'visitor' && !document.hidden) api(`/api/conversations/${id}/read`, { method: 'POST' });
      }
      if (m.type === 'conversation.updated' && m.conversation?.id === id) {
        load();
      }
      if (m.type === 'conversation.read' && m.conversationId === id && m.by === 'visitor') {
        setD((cur) => (cur ? { ...cur, conversation: { ...cur.conversation, visitor_last_read_at: new Date().toISOString() } } : cur));
      }
      if (m.type === 'typing' && m.from === 'agent' && m.userId !== user.id && m.personId === d.conversation.person_id) {
        setAgentTyping((t) => {
          const n = { ...t };
          if (m.typing) n[m.userId] = m.name;
          else delete n[m.userId];
          return n;
        });
      }
    },
    [id, d?.conversation.person_id],
  );

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [d?.messages.length, typing[d?.conversation.person_id || '']?.preview]);

  const back = (
    <button onClick={() => nav('/inbox')} aria-label="Back to all chats" className="lg:hidden size-10 -ml-2.5 -mr-1.5 shrink-0 grid place-items-center rounded-lg text-ink-2 hover:bg-hover">
      <ArrowLeft className="size-5" />
    </button>
  );
  if (error || !d)
    return (
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="lg:hidden h-14 shrink-0 flex items-center px-4 border-b border-line">{back}</div>
        <div className="flex-1 grid place-items-center text-muted">{error}</div>
      </div>
    );

  const c = d.conversation;
  const isOn = online[c.person_id] ?? c.online;
  const visitorTyping = typing[c.person_id];
  const name = visitorName(c);
  const lastAgentIdx = d.messages.map((m) => m.sender).lastIndexOf('agent');
  const seenByVisitor = c.visitor_last_read_at && lastAgentIdx >= 0 && new Date(c.visitor_last_read_at) >= new Date(d.messages[lastAgentIdx].created_at);

  const submit = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const { message } = await api(`/api/conversations/${id}/messages`, { body: { body, note: mode === 'note' } });
      setD((cur) => (cur && !cur.messages.some((x) => x.id === message.id) ? { ...cur, messages: [...cur.messages, message] } : cur));
      setText('');
      send({ type: 'typing', personId: c.person_id, typing: false });
      onChanged();
    } finally {
      setSending(false);
      ta.current?.focus();
    }
  };

  const patch = async (body: any) => {
    await api(`/api/conversations/${id}`, { method: 'PATCH', body });
    load();
    onChanged();
  };

  return (
    <>
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="h-14 lg:h-16 shrink-0 flex items-center gap-2 sm:gap-3 px-4 lg:px-5 border-b border-line">
          {back}
          <VisitorAvatar p={c} size={36} online={isOn} />
          <div className="min-w-0 flex-1">
            <div className="text-[14.5px] font-semibold truncate">{name}</div>
            <div className="text-[12px] text-muted truncate">
              {isOn ? (
                <span className="text-ok">
                  Online{pages[c.person_id] && <span className="text-muted"> · on <span className="font-mono">{shortUrl(pages[c.person_id])}</span></span>}
                </span>
              ) : (
                `Last seen ${timeAgo(c.last_message_at)}`
              )}
            </div>
          </div>
          <Menu
            align="right"
            trigger={() => (
              <Button size="sm" variant="ghost" aria-label={c.assignee_name ? `Assigned to ${c.assignee_name}. Change` : 'Assign'} className="max-sm:!h-9 max-sm:!px-2" icon={c.assignee_name ? <Avatar name={c.assignee_name} src={c.assignee_avatar} size={18} /> : <UserPlus className="size-3.5" />}>
                <span className="max-sm:hidden">{c.assignee_name ? (c.assignee_id === user.id ? 'You' : c.assignee_name) : 'Assign'}</span>
              </Button>
            )}
          >
            {(close) => (
              <>
                {team.map((t) => (
                  <MenuItem key={t.id} active={c.assignee_id === t.id} icon={<Avatar name={t.name} src={t.avatar_url} size={18} />} onClick={() => (close(), patch({ assignee_id: t.id }))}>
                    {t.id === user.id ? `${t.name} (you)` : t.name}
                  </MenuItem>
                ))}
                {c.assignee_id && (
                  <>
                    <div className="h-px bg-line-2 my-1" />
                    <MenuItem onClick={() => (close(), patch({ assignee_id: null }))}>Unassign</MenuItem>
                  </>
                )}
              </>
            )}
          </Menu>
          {c.status === 'open' ? (
            <Button size="sm" variant="dark" className="max-sm:!h-9" icon={<CheckCircle2 className="size-3.5" />} onClick={() => patch({ status: 'resolved' })}>
              Resolve
            </Button>
          ) : (
            <Button size="sm" className="max-sm:!h-9" icon={<RotateCcw className="size-3.5" />} onClick={() => patch({ status: 'open' })}>
              Reopen
            </Button>
          )}
          {!extraWide && (
            <button onClick={() => setShowInfo(true)} aria-label="Visitor details and replay" className="size-9 -mr-2 shrink-0 grid place-items-center rounded-lg text-muted hover:bg-hover hover:text-ink">
              <Info className="size-5" />
            </button>
          )}
        </div>

        <div ref={scroller} className="flex-1 overflow-y-auto scroll-thin px-4 sm:px-6 py-5 bg-canvas/40">
          <div className="max-w-[720px] mx-auto">
            {d.messages.map((m, i) => {
              const prev = d.messages[i - 1];
              const showDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();
              const grouped = prev && prev.sender === m.sender && prev.user_id === m.user_id && new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 120000;
              return (
                <div key={m.id}>
                  {showDay && (
                    <div className="flex items-center gap-3 my-4">
                      <div className="flex-1 h-px bg-line" />
                      <div className="text-[11.5px] text-faint font-medium">{new Date(m.created_at).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</div>
                      <div className="flex-1 h-px bg-line" />
                    </div>
                  )}
                  <MessageRow m={m} grouped={!!grouped && !showDay} visitor={c} seen={i === lastAgentIdx && !!seenByVisitor} />
                </div>
              );
            })}
            {visitorTyping && (
              <div className="flex gap-2.5 mt-3 fade-up">
                <VisitorAvatar p={c} size={28} />
                <div className="max-w-[70%]">
                  <div className="text-[11.5px] text-muted mb-1">{name} is typing…</div>
                  <div className="px-3.5 py-2 rounded-2xl rounded-bl-md border border-dashed border-[#d9d5cc] text-[14px] text-muted whitespace-pre-wrap">
                    {visitorTyping.preview || (
                      <span className="inline-flex gap-1 py-1">
                        <span className="size-1.5 rounded-full bg-faint animate-bounce" />
                        <span className="size-1.5 rounded-full bg-faint animate-bounce [animation-delay:.15s]" />
                        <span className="size-1.5 rounded-full bg-faint animate-bounce [animation-delay:.3s]" />
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0 px-3 sm:px-6 pt-2 sm:pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-5 bg-canvas/40">
          <div className={cx('max-w-[720px] mx-auto rounded-2xl shadow-card transition-colors', mode === 'note' ? 'bg-[#fff9e8]' : 'bg-panel')}>
            <div className="flex items-center gap-1 px-2.5 pt-2">
              <button onClick={() => setMode('reply')} className={cx('h-7 px-2.5 rounded-md text-[12.5px] flex items-center gap-1.5', mode === 'reply' ? 'bg-line-2 font-medium' : 'text-muted hover:text-ink')}>
                <MessageSquare className="size-3.5" /> Reply
              </button>
              <button onClick={() => setMode('note')} className={cx('h-7 px-2.5 rounded-md text-[12.5px] flex items-center gap-1.5', mode === 'note' ? 'bg-[#f6e7b8] font-medium' : 'text-muted hover:text-ink')}>
                <StickyNote className="size-3.5" /> Internal note
              </button>
              <div className="flex-1" />
              {Object.values(agentTyping).length > 0 && <span className="text-[12px] text-muted pr-2">{Object.values(agentTyping).join(', ')} is replying…</span>}
            </div>
            <textarea
              ref={ta}
              autoFocus={!touch}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (mode === 'reply' && Date.now() - lastTyping.current > 1500) {
                  lastTyping.current = Date.now();
                  send({ type: 'typing', personId: c.person_id, typing: !!e.target.value });
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !touch && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
              rows={touch ? 2 : 3}
              placeholder={mode === 'reply' ? `Reply to ${name.split(' ')[0]}…` : 'Write a note only your team can see…'}
              className="w-full resize-none bg-transparent outline-none px-4 pt-2 pb-1 text-[14px] placeholder:text-faint"
            />
            <div className="flex items-center justify-between gap-3 px-3 pb-2.5">
              <span className="text-[11.5px] text-faint min-w-0">
                {mode === 'reply' ? (isOn ? 'Delivered instantly to their browser' : 'They will see it next time they open the chat') : 'Only visible to your team'}
                {!touch && ' · Enter to send'}
              </span>
              <Button size="sm" className="max-sm:!h-9 max-sm:!px-4" variant={mode === 'note' ? 'dark' : 'primary'} onClick={submit} loading={sending} disabled={!text.trim()}>
                {mode === 'note' ? 'Add note' : 'Send'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Only mounted when visible, so phones don't download the recording for every chat. */}
      {(extraWide || showInfo) && <VisitorPanel d={d} online={!!isOn} page={pages[c.person_id]} projectId={project.id} onClose={extraWide ? undefined : () => setShowInfo(false)} />}
    </>
  );
}

function MessageRow({ m, grouped, visitor, seen }: { m: Message; grouped: boolean; visitor: Conversation; seen: boolean }) {
  const time = new Date(m.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (m.sender === 'system') {
    return (
      <div className="flex justify-center my-3">
        <span className="text-[12px] text-muted bg-line-2/70 rounded-full px-3 py-1">
          {m.body} · {time}
        </span>
      </div>
    );
  }
  const mine = m.sender === 'agent' || m.sender === 'note';
  const label = m.sender === 'bot' ? 'Welcome message' : m.sender === 'note' ? `${m.agent_name} · internal note` : m.sender === 'agent' ? m.agent_name : visitorName(visitor);
  return (
    <div className={cx('flex gap-2.5 group', mine && 'flex-row-reverse', grouped ? 'mt-1' : 'mt-4')}>
      <div className="w-7 shrink-0">
        {!grouped &&
          (m.sender === 'visitor' ? (
            <VisitorAvatar p={visitor} size={28} />
          ) : m.sender === 'bot' ? (
            <span className="size-7 rounded-full bg-line-2 grid place-items-center text-muted">
              <MessageSquare className="size-3.5" />
            </span>
          ) : (
            <Avatar name={m.agent_name || 'Agent'} src={m.agent_avatar} size={28} />
          ))}
      </div>
      <div className={cx('max-w-[82%] sm:max-w-[70%] min-w-0 flex flex-col', mine && 'items-end')}>
        {!grouped && (
          <div className="text-[11.5px] text-muted mb-1 px-1">
            {label} <span className="text-faint">· {time}</span>
          </div>
        )}
        <div
          className={cx(
            'px-3.5 py-2 rounded-2xl text-[14px] leading-relaxed whitespace-pre-wrap break-words',
            m.sender === 'visitor' && 'bg-panel shadow-card rounded-tl-md',
            m.sender === 'bot' && 'bg-line-2/70 text-ink-2 rounded-tl-md',
            m.sender === 'agent' && 'bg-ink text-white rounded-tr-md',
            m.sender === 'note' && 'bg-[#fff3cd] text-[#5c4813] rounded-tr-md ring-1 ring-[#f0dd9c]',
          )}
        >
          {m.body}
        </div>
        {seen && (
          <div className="text-[11px] text-muted mt-1 px-1 flex items-center gap-1">
            <CheckCheck className="size-3.5 text-ok" /> Seen
          </div>
        )}
        {m.sender === 'visitor' && m.url && !grouped && <div className="text-[11px] text-faint mt-1 px-1 font-mono truncate max-w-full">from {shortUrl(m.url)}</div>}
      </div>
    </div>
  );
}

function VisitorPanel({ d, online, page, projectId, onClose }: { d: Detail; online: boolean; page?: string; projectId: string; onClose?: () => void }) {
  const c = d.conversation;
  const replaySession = d.session?.has_recording ? d.session : d.sessions.find((s) => s.has_recording) || null;
  const [rec, setRec] = useState<any[] | null>(null);
  const [loadingRec, setLoadingRec] = useState(false);
  const markers = useMemo(() => markersFromEvents([...d.events].reverse()), [d.events]);
  const loadRec = useCallback(() => {
    if (!replaySession) return;
    setLoadingRec(true);
    api(`/api/projects/${projectId}/sessions/${replaySession.id}/recording`)
      .then((r) => setRec(r.events))
      .finally(() => setLoadingRec(false));
  }, [replaySession?.id, projectId]);
  useEffect(loadRec, [loadRec]);
  const props = c.person_properties || {};
  const s = d.session || d.sessions[0];

  return (
    <aside
      className={cx(
        'overflow-y-auto scroll-thin border-l border-line',
        onClose ? 'fixed inset-y-0 right-0 z-40 w-full sm:w-[380px] bg-canvas shadow-pop fade-up pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]' : 'w-[360px] shrink-0 bg-canvas/40',
      )}
    >
      {onClose && (
        <div className="sticky top-0 z-10 h-14 flex items-center justify-between pl-5 pr-3 border-b border-line bg-canvas">
          <div className="text-[15px] font-semibold">Visitor details</div>
          <button onClick={onClose} aria-label="Close visitor details" className="size-10 grid place-items-center rounded-lg text-muted hover:bg-hover">
            <X className="size-5" />
          </button>
        </div>
      )}
      <div className="p-5 border-b border-line">
        <div className="flex items-center gap-3">
          <VisitorAvatar p={c} size={44} online={online} />
          <div className="min-w-0">
            <Link to={`/people/${c.person_id}`} className="text-[15px] font-semibold truncate block hover:text-brand">
              {visitorName(c)}
            </Link>
            <div className="text-[12.5px] text-muted truncate">{c.person_email || 'Email not shared yet'}</div>
          </div>
        </div>
        <div className="mt-4 space-y-2 text-[12.5px] text-ink-2">
          {c.person_email && (
            <a href={`mailto:${c.person_email}`} className="flex items-center gap-2 hover:text-brand">
              <Mail className="size-3.5 text-muted" /> {c.person_email}
            </a>
          )}
          {online && page && (
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-ok live-dot ml-0.5 mr-0.5" /> Viewing <span className="font-mono truncate">{shortUrl(page)}</span>
            </div>
          )}
          {s && (
            <>
              <div className="flex items-center gap-2">
                <DeviceIcon device={s.device} /> {s.browser} on {s.os} {s.screen && <span className="text-muted">· {s.screen}</span>}
              </div>
              {s.country && (
                <div className="flex items-center gap-2">
                  <Globe className="size-3.5 text-muted" /> {countryName(s.country)}
                </div>
              )}
            </>
          )}
          <div className="flex items-center gap-2">
            <Clock className="size-3.5 text-muted" /> {d.sessions.length} session{d.sessions.length === 1 ? '' : 's'} · first seen {timeAgo(d.sessions[d.sessions.length - 1]?.started_at || c.created_at)}
          </div>
        </div>
        {Object.keys(props).filter((k) => !k.startsWith('$')).length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {Object.entries(props)
              .filter(([k]) => !k.startsWith('$'))
              .slice(0, 8)
              .map(([k, v]) => (
                <Badge key={k}>
                  <span className="text-muted">{k}</span> {String(v)}
                </Badge>
              ))}
          </div>
        )}
      </div>

      <div className="p-5 border-b border-line">
        <div className="flex items-center justify-between mb-3">
          <div className="text-[13px] font-semibold flex items-center gap-1.5">
            <PlayCircle className="size-4 text-brand" /> Session replay
          </div>
          {replaySession && (
            <div className="flex items-center gap-1">
              <button onClick={loadRec} className="size-7 grid place-items-center rounded-md text-muted hover:bg-hover" title="Load the latest recording">
                <RefreshCw className={cx('size-3.5', loadingRec && 'animate-spin')} />
              </button>
              <Link to={`/replays/${replaySession.id}`} className="size-7 grid place-items-center rounded-md text-muted hover:bg-hover" title="Open full replay">
                <ArrowUpRight className="size-4" />
              </Link>
            </div>
          )}
        </div>
        {replaySession ? (
          <div className="h-[230px]">{rec ? <Player key={rec.length} events={rec} markers={markers} compact /> : <Skeleton className="size-full rounded-xl" />}</div>
        ) : (
          <div className="text-[12.5px] text-muted bg-panel rounded-xl shadow-card p-4">No recording for this visitor yet. Recording starts once the hostpog script loads on their page.</div>
        )}
        {replaySession && <div className="text-[11.5px] text-faint mt-2">{duration(replaySession.duration)} · {replaySession.pageviews} pages · started {timeAgo(replaySession.started_at)}</div>}
      </div>

      <div className="p-5">
        <div className="text-[13px] font-semibold mb-2">Recent activity</div>
        <div className="space-y-0.5">
          {d.events.slice(0, 15).map((e) => (
            <div key={e.id} className="flex items-start gap-2.5 py-1.5">
              <span className={cx('mt-0.5 size-5.5 rounded-md grid place-items-center shrink-0', e.name.startsWith('$') ? 'bg-line-2 text-ink-2' : 'bg-brand-100 text-brand-600')}>
                <EventIcon name={e.name} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-medium truncate">
                  {eventLabel(e.name)} {e.name === '$pageview' && <span className="font-mono font-normal text-muted">{e.path}</span>}
                </div>
                <div className="text-[11.5px] text-faint">{timeAgo(e.ts)}</div>
              </div>
            </div>
          ))}
          {!d.events.length && <div className="text-[12.5px] text-faint">No activity recorded yet.</div>}
        </div>
      </div>
    </aside>
  );
}
