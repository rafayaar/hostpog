import type { WebSocket } from 'ws';

type VisitorConn = { ws: WebSocket; projectId: string; personId: string; sessionId?: string; url?: string };
type AgentConn = { ws: WebSocket; userId: string };

/**
 * In-memory realtime hub. Works for a single server instance, which is what the
 * Docker Compose setup runs. To scale out, swap this for Postgres LISTEN/NOTIFY or Redis pub/sub.
 */
class Hub {
  visitors = new Map<string, Set<VisitorConn>>(); // key: personId
  agents = new Set<AgentConn>();

  addVisitor(c: VisitorConn) {
    let set = this.visitors.get(c.personId);
    const firstConn = !set || set.size === 0;
    if (!set) this.visitors.set(c.personId, (set = new Set()));
    set.add(c);
    if (firstConn) this.toAgents({ type: 'visitor.online', projectId: c.projectId, personId: c.personId, url: c.url });
  }

  removeVisitor(c: VisitorConn) {
    const set = this.visitors.get(c.personId);
    if (!set) return;
    set.delete(c);
    if (set.size === 0) {
      this.visitors.delete(c.personId);
      this.toAgents({ type: 'visitor.offline', projectId: c.projectId, personId: c.personId });
    }
  }

  isOnline(personId: string) {
    return (this.visitors.get(personId)?.size ?? 0) > 0;
  }

  onlineVisitors(projectId: string) {
    const out: { personId: string; url?: string; sessionId?: string }[] = [];
    for (const [personId, set] of this.visitors) {
      const first = [...set][0];
      if (first && first.projectId === projectId) out.push({ personId, url: first.url, sessionId: first.sessionId });
    }
    return out;
  }

  toVisitor(personId: string, msg: unknown) {
    const data = JSON.stringify(msg);
    for (const c of this.visitors.get(personId) ?? []) safeSend(c.ws, data);
  }

  addAgent(c: AgentConn) {
    this.agents.add(c);
    this.broadcastAgentPresence();
  }

  removeAgent(c: AgentConn) {
    this.agents.delete(c);
    this.broadcastAgentPresence();
  }

  onlineAgentIds() {
    return [...new Set([...this.agents].map((a) => a.userId))];
  }

  toAgents(msg: unknown) {
    const data = JSON.stringify(msg);
    for (const c of this.agents) safeSend(c.ws, data);
  }

  private broadcastAgentPresence() {
    const msg = JSON.stringify({ type: 'agents.presence', online: this.onlineAgentIds().length > 0 });
    for (const set of this.visitors.values()) for (const c of set) safeSend(c.ws, msg);
    this.toAgents({ type: 'agents.online', userIds: this.onlineAgentIds() });
  }
}

function safeSend(ws: WebSocket, data: string) {
  try {
    if (ws.readyState === 1) ws.send(data);
  } catch {}
}

export const hub = new Hub();

/**
 * A phone that locks or loses signal never says goodbye. Ping every socket and drop the ones that
 * did not answer the last ping, so "online" means online. Browsers answer pings by themselves.
 */
export function watchSockets(sockets: Set<WebSocket>, every = 30_000) {
  const waiting = new WeakMap<WebSocket, boolean>();
  setInterval(() => {
    for (const ws of sockets) {
      if (waiting.get(ws)) {
        ws.terminate();
        continue;
      }
      if (!waiting.has(ws)) ws.on('pong', () => waiting.set(ws, false));
      waiting.set(ws, true);
      ws.ping();
    }
  }, every).unref();
}
