import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  ChevronsUpDown,
  Code2,
  Filter,
  Inbox,
  Menu as MenuIcon,
  LogOut,
  MessageSquareText,
  MousePointerClick,
  Plus,
  PlayCircle,
  Settings2,
  UserRound,
  Users,
  Wifi,
  WifiOff,
  HardDrive,
  Smartphone,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp, useRealtime } from '../lib/store';
import { api } from '../lib/api';
import { desktopNotify, ping } from '../lib/notify';
import { currentSubscription, setBadge, turnOffPushHere } from '../lib/push';
import { visitorName } from '../lib/format';
import { Logo } from './Logo';
import { Avatar } from './Avatar';
import { Button, Input, Menu, MenuItem, Modal, cx } from './ui';

function NavItem({ to, icon, label, badge, end }: { to: string; icon: React.ReactNode; label: string; badge?: number; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cx(
          'group flex items-center gap-2.5 h-10 lg:h-8 px-2.5 rounded-lg text-[14.5px] lg:text-[13.5px] transition-colors',
          isActive ? 'bg-panel text-ink font-medium shadow-card' : 'text-ink-2 hover:bg-hover hover:text-ink',
        )
      }
    >
      {({ isActive }) => (
        <>
          <span className={cx('shrink-0', isActive ? 'text-brand' : 'text-muted group-hover:text-ink-2')}>{icon}</span>
          <span className="flex-1">{label}</span>
          {!!badge && <span className="min-w-5 h-5 px-1.5 rounded-full bg-brand text-white text-[11px] font-semibold grid place-items-center tnum">{badge > 99 ? '99+' : badge}</span>}
        </>
      )}
    </NavLink>
  );
}

function TabItem({ to, icon, label, badge, end }: { to: string; icon: React.ReactNode; label: string; badge?: number; end?: boolean }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => cx(tabClass, isActive ? 'text-brand' : 'text-muted')}>
      <span className="relative">
        {icon}
        {!!badge && <span className="absolute -top-1.5 left-3 min-w-4 h-4 px-1 rounded-full bg-brand text-white text-[10px] font-semibold grid place-items-center tnum ring-2 ring-panel">{badge > 99 ? '99+' : badge}</span>}
      </span>
      {label}
    </NavLink>
  );
}
const tabClass = 'flex-1 h-14 flex flex-col items-center justify-center gap-1 text-[11px] font-medium';

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-5">
      <div className="px-2.5 mb-1 text-[11.5px] font-medium text-faint">{label}</div>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

export default function Layout() {
  const { user, projects, project, setProjectId, addProject, connected, unreadTotal, setUnreadTotal } = useApp();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [drawer, setDrawer] = useState(false);
  useEffect(() => setDrawer(false), [pathname]);
  useEffect(() => {
    if (!drawer) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [drawer]);
  // An open chat uses the whole phone screen; its back arrow leads out.
  const inChat = /^\/inbox\/./.test(pathname);
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState('');

  // A tap on a notification while hostpog is open: go to that chat.
  useEffect(() => {
    const open = (e: MessageEvent) => e.data?.type === 'hostpog:open' && typeof e.data.url === 'string' && e.data.url.startsWith('/') && nav(e.data.url);
    navigator.serviceWorker?.addEventListener('message', open);
    return () => navigator.serviceWorker?.removeEventListener('message', open);
  }, [nav]);

  // Keep the inbox badge fresh everywhere in the app.
  const loadUnread = () =>
    api(`/api/projects/${project.id}/conversations?status=open`).then((d) =>
      setUnreadTotal(d.conversations.reduce((n: number, c: any) => n + (c.unread_agent > 0 ? 1 : 0), 0)),
    );
  useEffect(() => {
    loadUnread();
  }, [project.id]);
  useRealtime((m) => {
    if (m.type === 'resync') loadUnread();
    if (m.projectId === project.id && (m.type === 'message.new' || m.type === 'conversation.read' || m.type === 'conversation.updated')) loadUnread();
    if (m.type === 'message.new' && m.message?.sender === 'visitor') {
      const viewing = location.pathname === `/inbox/${m.conversation.id}` && !document.hidden;
      if (!viewing) ping();
      // With push on, this device already gets a notification from the server.
      currentSubscription().then((s) => s || desktopNotify(visitorName(m.conversation), m.message.body, () => nav(`/inbox/${m.conversation.id}`)));
    }
  }, [project.id]);

  useEffect(() => {
    setBadge(unreadTotal);
    document.title = unreadTotal ? `(${unreadTotal}) hostpog` : 'hostpog';
  }, [unreadTotal]);

  return (
    <div className="h-full flex flex-col lg:flex-row">
      {drawer && <div className="fixed inset-0 z-40 bg-ink/30 lg:hidden" onClick={() => setDrawer(false)} />}
      <aside
        id="main-menu"
        className={cx(
          'w-[280px] lg:w-[232px] shrink-0 flex flex-col border-r border-line bg-canvas px-3 py-3',
          'max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:z-50 max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-lg:pt-[max(0.75rem,env(safe-area-inset-top))] max-lg:transition-[transform,visibility] max-lg:duration-200',
          drawer ? 'max-lg:shadow-pop' : 'max-lg:-translate-x-full max-lg:invisible',
        )}
      >
        <Menu
          trigger={(open) => (
            <button className={cx('w-full flex items-center gap-2.5 h-11 px-2 rounded-xl transition-colors', open ? 'bg-hover' : 'hover:bg-hover')}>
              <Logo size={26} />
              <span className="flex-1 min-w-0 text-left">
                <span className="block text-[13.5px] font-semibold truncate leading-tight">{project.name}</span>
                <span className="block text-[11.5px] text-muted leading-tight">hostpog</span>
              </span>
              <ChevronsUpDown className="size-3.5 text-faint" />
            </button>
          )}
        >
          {(close) => (
            <>
              <div className="px-2.5 pt-1.5 pb-1 text-[11.5px] text-faint font-medium">Projects</div>
              {projects.map((p) => (
                <MenuItem
                  key={p.id}
                  active={p.id === project.id}
                  onClick={() => {
                    setProjectId(p.id);
                    close();
                    setDrawer(false);
                  }}
                >
                  {p.name}
                </MenuItem>
              ))}
              <div className="h-px bg-line-2 my-1" />
              <MenuItem
                icon={<Plus className="size-4" />}
                onClick={() => {
                  close();
                  setDrawer(false);
                  setNewOpen(true);
                }}
              >
                New project
              </MenuItem>
            </>
          )}
        </Menu>

        <nav className="flex-1 overflow-y-auto scroll-thin -mx-1 px-1 mt-2">
          <div className="space-y-0.5">
            <NavItem to="/" end icon={<BarChart3 className="size-4" />} label="Overview" />
            <NavItem to="/inbox" icon={<Inbox className="size-4" />} label="Inbox" badge={unreadTotal} />
          </div>
          <Section label="Analytics">
            <NavItem to="/replays" icon={<PlayCircle className="size-4" />} label="Session replays" />
            <NavItem to="/events" icon={<MousePointerClick className="size-4" />} label="Events" />
            <NavItem to="/funnels" icon={<Filter className="size-4" />} label="Funnels" />
            <NavItem to="/people" icon={<UserRound className="size-4" />} label="People" />
          </Section>
          <Section label="Configure">
            <NavItem to="/widget" icon={<MessageSquareText className="size-4" />} label="Chat widget" />
            <NavItem to="/install" icon={<Code2 className="size-4" />} label="Install & project" />
            <NavItem to="/team" icon={<Users className="size-4" />} label="Team" />
            <NavItem to="/storage" icon={<HardDrive className="size-4" />} label="Storage" />
            <NavItem to="/phone" icon={<Smartphone className="size-4" />} label="Phone" />
          </Section>
        </nav>

        <Menu
          align="left"
          up
          trigger={() => (
            <button className="w-full flex items-center gap-2.5 h-11 px-2 rounded-xl hover:bg-hover mt-2">
              <Avatar name={user.name} src={user.avatar_url} size={28} online={connected} />
              <span className="flex-1 min-w-0 text-left">
                <span className="block text-[13px] font-medium truncate leading-tight">{user.name}</span>
                <span className={cx('flex items-center gap-1 text-[11.5px] leading-tight', connected ? 'text-ok' : 'text-muted')}>
                  {connected ? <Wifi className="size-3" /> : <WifiOff className="size-3" />}
                  {connected ? 'Online for chat' : 'Reconnecting…'}
                </span>
              </span>
            </button>
          )}
        >
          {(close) => (
            <>
              <MenuItem icon={<Settings2 className="size-4" />} onClick={() => (close(), nav('/account'))}>
                Account settings
              </MenuItem>
              <MenuItem
                icon={<LogOut className="size-4" />}
                onClick={async () => {
                  await turnOffPushHere();
                  await api('/api/auth/logout', { method: 'POST' });
                  location.href = '/';
                }}
              >
                Sign out
              </MenuItem>
            </>
          )}
        </Menu>
      </aside>

      <main className="flex-1 min-w-0 min-h-0 overflow-y-auto scroll-thin max-lg:pt-[env(safe-area-inset-top)]">
        <Outlet />
      </main>

      {!inChat && (
        <nav aria-label="Main" className="lg:hidden shrink-0 flex border-t border-line bg-panel safe-b">
          <TabItem to="/" end icon={<BarChart3 className="size-5" />} label="Overview" />
          <TabItem to="/inbox" icon={<Inbox className="size-5" />} label="Inbox" badge={unreadTotal} />
          <TabItem to="/replays" icon={<PlayCircle className="size-5" />} label="Replays" />
          <TabItem to="/people" icon={<UserRound className="size-5" />} label="People" />
          <button type="button" onClick={() => setDrawer(true)} aria-expanded={drawer} aria-controls="main-menu" className={cx(tabClass, 'text-muted')}>
            <MenuIcon className="size-5" />
            More
          </button>
        </nav>
      )}

      <Modal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="New project"
        footer={
          <>
            <Button variant="ghost" onClick={() => setNewOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!newName.trim()}
              onClick={async () => {
                const { project: p } = await api('/api/projects', { body: { name: newName } });
                addProject(p);
                setProjectId(p.id);
                setNewOpen(false);
                setNewName('');
                nav('/install');
              }}
            >
              Create project
            </Button>
          </>
        }
      >
        <p className="text-[13.5px] text-muted mb-3">Each project has its own tracking key, chat widget and data. Use one per website or app.</p>
        <Input autoFocus placeholder="e.g. Marketing site" value={newName} onChange={(e) => setNewName(e.target.value)} />
      </Modal>
    </div>
  );
}
