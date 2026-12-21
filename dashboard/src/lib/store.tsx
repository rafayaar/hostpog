import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, type Project, type User } from './api';

type Listener = (msg: any) => void;

type Ctx = {
  user: User;
  setUser: (u: User) => void;
  projects: Project[];
  project: Project;
  setProjectId: (id: string) => void;
  updateProject: (p: Project) => void;
  addProject: (p: Project) => void;
  removeProject: (id: string) => void;
  team: User[];
  reloadTeam: () => void;
  onlineAgents: string[];
  subscribe: (fn: Listener) => () => void;
  send: (msg: unknown) => void;
  connected: boolean;
  unreadTotal: number;
  setUnreadTotal: (n: number) => void;
};

const AppCtx = createContext<Ctx | null>(null);

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp outside provider');
  return c;
}

export function AppProvider({ user: initialUser, children }: { user: User; children: ReactNode }) {
  const [user, setUser] = useState(initialUser);
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [projectId, setProjectIdState] = useState<string | null>(() => localStorage.getItem('hostpog.project'));
  const [team, setTeam] = useState<User[]>([]);
  const [onlineAgents, setOnlineAgents] = useState<string[]>([]);
  const [connected, setConnected] = useState(false);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const listeners = useRef(new Set<Listener>());
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    api<{ projects: Project[] }>('/api/projects').then((d) => setProjects(d.projects));
  }, []);

  const reloadTeam = useCallback(() => {
    api<{ users: User[] }>('/api/team').then((d) => setTeam(d.users));
  }, []);
  useEffect(reloadTeam, [reloadTeam]);

  // One realtime socket for the whole dashboard; pages subscribe to what they need.
  useEffect(() => {
    let stopped = false;
    let retry = 0;
    let opened = false;
    let timer: number | undefined;
    const connect = () => {
      let ping: number | undefined;
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/agent`);
      wsRef.current = ws;
      ws.onopen = () => {
        retry = 0;
        setConnected(true);
        if (opened) listeners.current.forEach((fn) => fn({ type: 'resync' }));
        opened = true;
        ping = window.setInterval(() => ws.readyState === 1 && ws.send('{"type":"ping"}'), 25000);
      };
      ws.onmessage = (e) => {
        let msg: any;
        try {
          msg = JSON.parse(e.data);
        } catch {
          return;
        }
        if (msg.type === 'agents.online') setOnlineAgents(msg.userIds);
        listeners.current.forEach((fn) => fn(msg));
      };
      ws.onclose = () => {
        clearInterval(ping);
        if (wsRef.current === ws) setConnected(false);
        if (!stopped && wsRef.current === ws) timer = window.setTimeout(connect, Math.min(15000, 800 * 2 ** retry++));
      };
    };
    connect();
    // A phone freezes the page in the background and the socket dies silently. On return, open a new one:
    // that also reloads what arrived in the meantime.
    let hiddenAt = 0;
    const onVisible = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (Date.now() - hiddenAt > 20_000 || wsRef.current?.readyState !== 1) {
        clearTimeout(timer);
        const old = wsRef.current;
        connect();
        old?.close();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      wsRef.current?.close();
    };
  }, []);

  const subscribe = useCallback((fn: Listener) => {
    listeners.current.add(fn);
    return () => void listeners.current.delete(fn);
  }, []);

  const send = useCallback((msg: unknown) => {
    if (wsRef.current?.readyState === 1) wsRef.current.send(JSON.stringify(msg));
  }, []);

  const project = useMemo(() => {
    if (!projects?.length) return null;
    return projects.find((p) => p.id === projectId) || projects[0];
  }, [projects, projectId]);

  const value = useMemo<Ctx | null>(
    () =>
      project && projects
        ? {
            user,
            setUser,
            projects,
            project,
            setProjectId: (id) => {
              localStorage.setItem('hostpog.project', id);
              setProjectIdState(id);
            },
            updateProject: (p) => setProjects((ps) => ps!.map((x) => (x.id === p.id ? p : x))),
            addProject: (p) => setProjects((ps) => [...ps!, p]),
            removeProject: (id) => setProjects((ps) => ps!.filter((x) => x.id !== id)),
            team,
            reloadTeam,
            onlineAgents,
            subscribe,
            send,
            connected,
            unreadTotal,
            setUnreadTotal,
          }
        : null,
    [user, projects, project, team, reloadTeam, onlineAgents, subscribe, send, connected, unreadTotal],
  );

  if (!value) {
    return (
      <div className="h-full grid place-items-center">
        <div className="size-6 rounded-full border-2 border-line border-t-brand animate-spin" />
      </div>
    );
  }
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useRealtime(fn: (msg: any) => void, deps: unknown[] = []) {
  const { subscribe } = useApp();
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => subscribe((m) => ref.current(m)), [subscribe, ...deps]);
}

export function useAsync<T>(fn: (signal: AbortSignal) => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const ac = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    fn(ac.signal)
      .then((data) => !ac.signal.aborted && setState({ data, error: null, loading: false }))
      .catch((e) => !ac.signal.aborted && setState((s) => ({ ...s, error: e.message, loading: false })));
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1), setData: (d: T) => setState((s) => ({ ...s, data: d })) };
}
