import { css } from './styles';
import { icons, type IconName } from './icons';

export type Settings = {
  enabled: boolean;
  brandColor: string;
  theme: 'light' | 'dark' | 'auto';
  position: 'left' | 'right';
  offsetX: number;
  offsetY: number;
  launcherStyle: 'circle' | 'pill';
  launcherLabel: string;
  launcherIcon: IconName | 'custom';
  launcherIconUrl: string;
  launcherSize: number;
  radius: number;
  headerStyle: 'brand' | 'soft' | 'minimal';
  teamName: string;
  title: string;
  subtitle: string;
  welcomeMessage: string;
  replyTime: string;
  offlineMessage: string;
  inputPlaceholder: string;
  showAgentAvatars: boolean;
  customAvatars: string[];
  emailCapture: 'off' | 'after' | 'before';
  proactive: { enabled: boolean; message: string; delay: number };
  sound: boolean;
  showBranding: boolean;
  hideOnMobile: boolean;
  font: 'system' | 'rounded' | 'serif';
  recordSessions: boolean;
  maskAllInputs: boolean;
  autocaptureClicks: boolean;
};

export type Agent = { id: string; name: string; avatar: string | null; online: boolean };
export type WidgetConfig = { project: { name: string }; widget: Settings; agents: Agent[]; online: boolean; internal?: boolean };

type Msg = {
  id: string;
  sender: 'visitor' | 'agent' | 'bot' | 'system';
  body: string;
  created_at: string;
  agent_name?: string | null;
  agent_avatar?: string | null;
  clientId?: string;
  status?: 'sending' | 'failed';
};

type Host = { key: string; host: string; distinctId: string; sessionId: string; setInternal?: (v: boolean) => void };

const EMOJI = ['😀', '😂', '😊', '😍', '🤔', '😅', '😢', '😮', '👍', '👎', '👏', '🙏', '🙌', '💪', '🔥', '🎉', '❤️', '💯', '✅', '❌', '👀', '🚀', '💡', '☕️'];
const AV_COLORS = ['#e8590c', '#2563eb', '#0d9488', '#7c3aed', '#db2777', '#16a34a', '#ca8a04', '#0891b2'];

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const linkify = (s: string) =>
  esc(s).replace(/\b(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || '?') + (parts[1]?.[0] || '')).toUpperCase();
}

function avatar(name: string, url: string | null | undefined, cls = '') {
  if (url) return `<span class="hp-av ${cls}"><img src="${esc(url)}" alt="" referrerpolicy="no-referrer"></span>`;
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `<span class="hp-av ${cls}" style="background:${AV_COLORS[h % AV_COLORS.length]}">${esc(initials(name))}</span>`;
}

function time(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
}

const ss = {
  get: (k: string) => {
    try {
      return sessionStorage.getItem('hostpog_' + k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      sessionStorage.setItem('hostpog_' + k, v);
    } catch {}
  },
};

export class ChatWidget {
  private hostEl!: HTMLDivElement;
  private shadow!: ShadowRoot;
  private root!: HTMLDivElement;
  private styleEl!: HTMLStyleElement;
  private isOpen = false;
  private hidden = false;
  private messages: Msg[] = [];
  private unread = 0;
  private agentTyping: { name: string; avatar: string | null } | null = null;
  private agentTypingTimer: number | undefined;
  private agentReadAt = 0;
  private email: string | null = null;
  private emailDismissed = false;
  private nudge: { title: string; body: string; avatar: string } | null = null;
  private ws: WebSocket | null = null;
  private wsRetry = 0;
  private wsPing: number | undefined;
  private typingSentAt = 0;
  private typingStop: number | undefined;
  private draft = '';
  private emojiOpen = false;
  private loaded = false;
  private online: boolean;
  private readTimer: number | undefined;
  private asleep = false;
  private sleepTimer: number | undefined;

  constructor(private hp: Host, private cfg: WidgetConfig, private preview = false) {
    this.online = cfg.online;
  }

  private get w() {
    return this.cfg.widget;
  }

  mount() {
    this.hostEl = document.createElement('div');
    this.hostEl.setAttribute('data-hostpog-widget', '');
    this.shadow = this.hostEl.attachShadow({ mode: 'open' });
    this.styleEl = document.createElement('style');
    this.root = document.createElement('div');
    this.shadow.append(this.styleEl, this.root);
    (document.body || document.documentElement).appendChild(this.hostEl);
    this.bind();
    this.applyStyle();

    if (this.preview) {
      this.isOpen = true;
      this.seedPreview();
      this.render();
      return;
    }
    this.isOpen = ss.get('open') === '1';
    this.render();
    this.loadThread();
    this.connect();
    this.scheduleProactive();
  }

  update(cfg: WidgetConfig) {
    this.cfg = cfg;
    this.online = cfg.online;
    if (this.preview) this.seedPreview();
    this.applyStyle();
    this.render();
  }

  private applyStyle() {
    this.styleEl.textContent = css(this.w);
  }

  // ---------- Public controls ----------
  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.animateOpen = true;
    this.nudge = null;
    ss.set('open', '1');
    this.render();
    this.markRead();
    setTimeout(() => this.focusComposer(), 60);
  }

  close() {
    if (!this.isOpen) return;
    const panel = this.root.querySelector('.hp-panel');
    ss.set('open', '0');
    this.emojiOpen = false;
    if (panel) {
      panel.classList.add('hp-closing');
      setTimeout(() => {
        this.isOpen = false;
        this.render();
      }, 180);
    } else {
      this.isOpen = false;
      this.render();
    }
  }

  toggle() {
    this.isOpen ? this.close() : this.open();
  }

  setHidden(h: boolean) {
    this.hidden = h;
    this.render();
  }

  sendText(text: string) {
    this.open();
    this.send(text);
  }

  setKnownContact(email?: string, _name?: string) {
    if (email) {
      this.email = email;
      this.render();
    }
  }

  notifyPage(url: string) {
    this.wsSend({ type: 'page', url });
  }

  /** The tab went to the background: after a minute, stop counting as online. */
  sleep() {
    if (this.preview) return;
    clearTimeout(this.sleepTimer);
    this.sleepTimer = window.setTimeout(() => {
      this.asleep = true;
      const ws = this.ws;
      this.ws = null;
      clearInterval(this.wsPing);
      ws?.close();
    }, 60_000);
  }

  wake() {
    clearTimeout(this.sleepTimer);
    if (!this.asleep) return;
    this.asleep = false;
    this.loadThread(); // replies that came in meanwhile
    this.connect();
  }

  reconnect() {
    this.ws?.close();
    this.messages = [];
    this.email = null;
    this.loadThread();
  }

  // ---------- Data ----------
  private seedPreview() {
    const agent = this.cfg.agents[0] || { name: 'Alex', avatar: null };
    const now = Date.now();
    const at = (m: number) => new Date(now - m * 60000).toISOString();
    this.messages = [
      { id: 'p1', sender: 'visitor', body: 'Hi! Does the Pro plan include a free trial?', created_at: at(3) },
      { id: 'p2', sender: 'agent', body: 'Yes! You get 14 days free, no card needed. Want me to set it up for you?', created_at: at(2), agent_name: agent.name, agent_avatar: agent.avatar },
      { id: 'p3', sender: 'visitor', body: 'That would be great 🙌', created_at: at(1) },
    ];
    this.agentReadAt = now;
    this.email = 'jamie@example.com';
    if (this.w.emailCapture === 'before') {
      // Show what a new visitor sees: the welcome message and the contact form.
      this.messages = [];
      this.email = null;
    }
    this.loaded = true;
  }

  private async loadThread() {
    try {
      const r = await fetch(`${this.hp.host}/api/public/conversation?key=${encodeURIComponent(this.hp.key)}&d=${encodeURIComponent(this.hp.distinctId)}`);
      const data = await r.json();
      this.messages = data.messages || [];
      this.email = data.person?.email || this.email;
      this.unread = data.conversation?.unread_visitor || 0;
      this.agentReadAt = data.conversation?.agent_last_read_at ? Date.parse(data.conversation.agent_last_read_at) : 0;
      const last = this.messages[this.messages.length - 1];
      if (this.unread > 0 && last?.sender === 'agent' && !this.isOpen) {
        this.nudge = {
          title: last.agent_name || this.w.teamName,
          body: last.body,
          avatar: avatar(last.agent_name || this.w.teamName, last.agent_avatar ?? null, 'sm'),
        };
      }
    } catch {}
    this.loaded = true;
    this.render();
    if (this.isOpen) this.markRead();
  }

  private connect() {
    if (this.preview || this.asleep) return;
    const base = this.hp.host.replace(/^http/, 'ws');
    const qs = `key=${encodeURIComponent(this.hp.key)}&d=${encodeURIComponent(this.hp.distinctId)}&s=${encodeURIComponent(this.hp.sessionId)}&url=${encodeURIComponent(location.href)}`;
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${base}/ws/visitor?${qs}`);
    } catch {
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      this.wsRetry = 0;
      clearInterval(this.wsPing);
      this.wsPing = window.setInterval(() => this.wsSend({ type: 'ping' }), 25000);
    };
    ws.onmessage = (e) => {
      let m: any;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      this.onSocket(m);
    };
    ws.onclose = () => {
      clearInterval(this.wsPing);
      if (this.ws !== ws) return;
      const delay = Math.min(30000, 1000 * 2 ** this.wsRetry++) + Math.random() * 500;
      setTimeout(() => this.connect(), delay);
    };
  }

  private wsSend(m: unknown) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m));
  }

  private onSocket(m: any) {
    if (m.type === 'message.new') {
      const msg: Msg = m.message;
      if (m.echo && m.clientId) {
        const local = this.messages.find((x) => x.clientId === m.clientId);
        if (local) {
          Object.assign(local, msg, { status: undefined });
          this.render();
          return;
        }
      }
      if (this.messages.some((x) => x.id === msg.id)) return;
      this.messages.push(msg);
      if (msg.sender === 'agent') {
        this.agentTyping = null;
        if (!this.isOpen || document.visibilityState !== 'visible') {
          this.unread++;
          this.ping();
        }
        if (!this.isOpen) {
          this.nudge = {
            title: msg.agent_name || this.w.teamName,
            body: msg.body,
            avatar: avatar(msg.agent_name || this.w.teamName, msg.agent_avatar, 'sm'),
          };
        } else this.markRead();
      }
      this.render();
    } else if (m.type === 'typing') {
      clearTimeout(this.agentTypingTimer);
      this.agentTyping = m.typing ? m.agent : null;
      if (m.typing) this.agentTypingTimer = window.setTimeout(() => ((this.agentTyping = null), this.render()), 6000);
      this.render();
    } else if (m.type === 'agent.read') {
      this.agentReadAt = Date.parse(m.at) || Date.now();
      this.render();
    } else if (m.type === 'internal') {
      this.hp.setInternal?.(!!m.internal);
    } else if (m.type === 'agents.presence') {
      if (this.online !== m.online) {
        this.online = m.online;
        this.render();
      }
    }
  }

  private markRead() {
    if (this.preview) return;
    this.unread = 0;
    clearTimeout(this.readTimer);
    this.readTimer = window.setTimeout(() => {
      fetch(`${this.hp.host}/api/public/read`, {
        method: 'POST',
        headers: { 'content-type': 'text/plain' },
        body: JSON.stringify({ key: this.hp.key, d: this.hp.distinctId }),
      }).catch(() => {});
    }, 300);
  }

  private async send(text: string, retry?: Msg) {
    text = text.trim();
    if (!text) return;
    const clientId = retry?.clientId || Math.random().toString(36).slice(2);
    let msg = retry;
    if (!msg) {
      msg = { id: 'local-' + clientId, clientId, sender: 'visitor', body: text, created_at: new Date().toISOString(), status: 'sending' };
      this.messages.push(msg);
    } else msg.status = 'sending';
    this.render();
    this.scrollToBottom();
    if (this.preview) {
      msg.status = undefined;
      this.render();
      return;
    }
    this.wsSend({ type: 'typing', typing: false });
    try {
      const r = await fetch(`${this.hp.host}/api/public/messages`, {
        method: 'POST',
        headers: { 'content-type': 'text/plain' },
        body: JSON.stringify({ key: this.hp.key, d: this.hp.distinctId, s: this.hp.sessionId, body: text, url: location.href, clientId }),
      });
      if (!r.ok) throw new Error();
      const data = await r.json();
      if (msg.status === 'sending') Object.assign(msg, data.message, { status: undefined });
      // The first message creates the thread server side with the welcome message in it.
      if (!this.messages.some((m) => m.sender === 'bot') && this.w.welcomeMessage) this.loadThread();
    } catch {
      msg.status = 'failed';
    }
    this.render();
  }

  private async saveEmail(email: string, name?: string) {
    if (this.preview) {
      this.email = email;
      this.render();
      return true;
    }
    const r = await fetch(`${this.hp.host}/api/public/contact`, {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: JSON.stringify({ key: this.hp.key, d: this.hp.distinctId, email, name }),
    }).catch(() => null);
    if (!r || !r.ok) return false;
    this.email = email;
    this.render();
    return true;
  }

  private ping() {
    if (!this.w.sound || this.preview) return;
    try {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new Ctx();
      const tone = (f: number, start: number) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, ctx.currentTime + start);
        g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + start + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + 0.25);
        o.connect(g).connect(ctx.destination);
        o.start(ctx.currentTime + start);
        o.stop(ctx.currentTime + start + 0.3);
      };
      tone(880, 0);
      tone(1320, 0.11);
      setTimeout(() => ctx.close(), 600);
    } catch {}
  }

  private scheduleProactive() {
    const p = this.w.proactive;
    if (!p.enabled || !p.message || ss.get('nudged') === '1') return;
    setTimeout(() => {
      if (this.isOpen || this.messages.length || this.hidden) return;
      ss.set('nudged', '1');
      const a = this.team()[0];
      this.nudge = { title: a ? a.name : this.w.teamName, body: p.message, avatar: avatar(a?.name || this.w.teamName, a?.avatar, 'sm') };
      this.ping();
      this.render();
    }, Math.max(0, p.delay) * 1000);
  }

  private team(): { name: string; avatar: string | null; online: boolean }[] {
    const custom = (this.w.customAvatars || []).filter(Boolean);
    if (custom.length) return custom.slice(0, 3).map((url, i) => ({ name: this.w.teamName + i, avatar: url, online: this.online }));
    const sorted = [...this.cfg.agents].sort((a, b) => Number(b.online) - Number(a.online));
    return sorted.slice(0, 3);
  }

  // ---------- Rendering ----------
  private bind() {
    this.root.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
      if (!t) {
        if (this.emojiOpen && !(e.target as HTMLElement).closest('.hp-emoji')) {
          this.emojiOpen = false;
          this.render();
        }
        return;
      }
      const act = t.dataset.act;
      if (act === 'toggle') this.toggle();
      else if (act === 'close') this.close();
      else if (act === 'nudge') this.open();
      else if (act === 'nudge-x') {
        e.stopPropagation();
        this.nudge = null;
        this.render();
      } else if (act === 'send') this.submitComposer();
      else if (act === 'emoji') {
        this.emojiOpen = !this.emojiOpen;
        this.render();
      } else if (act === 'emoji-pick') {
        const ta = this.textarea();
        if (ta) {
          const pos = ta.selectionStart ?? ta.value.length;
          ta.value = ta.value.slice(0, pos) + t.textContent + ta.value.slice(pos);
          this.draft = ta.value;
          this.emojiOpen = false;
          this.render();
          this.focusComposer();
        }
      } else if (act === 'retry') {
        const m = this.messages.find((x) => x.clientId === t.dataset.id);
        if (m) this.send(m.body, m);
      } else if (act === 'skip-email') {
        this.emailDismissed = true;
        this.render();
      }
    });

    this.root.addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.target as HTMLFormElement;
      const email = (form.querySelector('input[name=email]') as HTMLInputElement)?.value.trim();
      const name = (form.querySelector('input[name=name]') as HTMLInputElement | null)?.value.trim();
      const err = form.querySelector('.hp-err') as HTMLElement;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '')) {
        err.textContent = 'Please enter a valid email address.';
        return;
      }
      const btn = form.querySelector('button') as HTMLButtonElement;
      btn.disabled = true;
      const ok = await this.saveEmail(email!, name || undefined);
      if (!ok) {
        btn.disabled = false;
        err.textContent = "Couldn't save that. Try again?";
      } else setTimeout(() => this.focusComposer(), 50);
    });

    this.root.addEventListener('input', (e) => {
      const ta = e.target as HTMLTextAreaElement;
      if (ta.tagName !== 'TEXTAREA') return;
      this.draft = ta.value;
      this.autosize(ta);
      const sendBtn = this.root.querySelector('.hp-send') as HTMLButtonElement | null;
      if (sendBtn) sendBtn.disabled = !ta.value.trim();
      const now = Date.now();
      if (now - this.typingSentAt > 900) {
        this.typingSentAt = now;
        this.wsSend({ type: 'typing', typing: !!ta.value.trim(), preview: ta.value.slice(0, 500) });
      }
      clearTimeout(this.typingStop);
      this.typingStop = window.setTimeout(() => this.wsSend({ type: 'typing', typing: false }), 4000);
    });

    this.root.addEventListener('keydown', (e) => {
      const ta = e.target as HTMLElement;
      if (ta.tagName === 'TEXTAREA' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        this.submitComposer();
      } else if (e.key === 'Escape') {
        if (this.emojiOpen) {
          this.emojiOpen = false;
          this.render();
        } else this.close();
      }
    });
  }

  private textarea() {
    return this.root.querySelector('textarea') as HTMLTextAreaElement | null;
  }

  private focusComposer() {
    const ta = this.textarea();
    if (ta && window.matchMedia('(pointer: fine)').matches) ta.focus();
  }

  private autosize(ta: HTMLTextAreaElement) {
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 120) + 'px';
  }

  private submitComposer() {
    const text = this.draft.trim();
    if (!text) return;
    this.draft = '';
    const ta = this.textarea();
    if (ta) {
      ta.value = '';
      this.autosize(ta);
    }
    this.send(text);
  }

  private scrollToBottom() {
    const body = this.root.querySelector('.hp-body');
    if (body) body.scrollTop = body.scrollHeight;
  }

  private seen = new Set<string>();
  private panelBuilt = false;
  private animateOpen = false;
  private lastBadge = 0;
  private nudgeKey = '';
  private typingShown = false;

  private render() {
    const w = this.w;
    this.root.className = `hp-root${this.isOpen ? ' hp-open' : ''}${this.hidden || !w.enabled ? ' hp-hidden' : ''}`;
    if (!this.root.firstChild) {
      this.root.innerHTML = `<div class="hp-slot-panel"></div><div class="hp-slot-nudge"></div><div class="hp-slot-launcher"></div>`;
    }
    const panelSlot = this.root.querySelector('.hp-slot-panel') as HTMLElement;
    const nudgeSlot = this.root.querySelector('.hp-slot-nudge') as HTMLElement;
    const launcherSlot = this.root.querySelector('.hp-slot-launcher') as HTMLElement;

    launcherSlot.innerHTML = this.launcherHtml();
    this.lastBadge = this.isOpen ? 0 : this.unread;

    if (!this.isOpen && this.nudge) {
      const key = this.nudge.title + this.nudge.body;
      if (key !== this.nudgeKey) {
        nudgeSlot.innerHTML = this.nudgeHtml();
        this.nudgeKey = key;
      }
    } else {
      nudgeSlot.innerHTML = '';
      this.nudgeKey = '';
    }

    if (!this.isOpen) {
      panelSlot.innerHTML = '';
      this.panelBuilt = false;
      return;
    }

    if (!this.panelBuilt) {
      panelSlot.innerHTML = `<div class="hp-panel" role="dialog" aria-label="Chat with ${esc(w.teamName)}">
        <div class="hp-header"></div>
        <div class="hp-body" role="log" aria-live="polite"></div>
        <div class="hp-composer">
          <div class="hp-emoji-slot"></div>
          <div class="hp-compose-box">
            <textarea rows="1" aria-label="Message"></textarea>
            <button class="hp-tool" data-act="emoji" aria-label="Add emoji">${icons.smile()}</button>
            <button class="hp-send" data-act="send" aria-label="Send">${icons.send()}</button>
          </div>
          <div class="hp-brandline">Powered by <a href="https://github.com/rafayaar/hostpog" target="_blank" rel="noopener">hostpog</a></div>
        </div>
      </div>`;
      this.panelBuilt = true;
      this.seen.clear();
      this.typingShown = false;
      if (!this.animateOpen) (panelSlot.firstElementChild as HTMLElement).style.animation = 'none';
      this.animateOpen = false;
      for (const m of this.messages) this.seen.add(m.id);
      this.seen.add('welcome');
      this.seen.add('offline');
      const ta = this.textarea()!;
      ta.value = this.draft;
    }

    const panel = panelSlot.querySelector('.hp-panel') as HTMLElement;
    const gateEmail = w.emailCapture === 'before' && !this.email;
    const started = this.messages.some((m) => m.sender === 'visitor');
    const header = panel.querySelector('.hp-header') as HTMLElement;
    header.className = `hp-header ${w.headerStyle}${started ? ' compact' : ''}`;
    header.innerHTML = this.headerHtml();

    const body = panel.querySelector('.hp-body') as HTMLElement;
    const nearBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 80 || !body.childElementCount;
    body.innerHTML = this.messagesHtml(gateEmail);
    if (nearBottom) {
      body.style.scrollBehavior = 'auto';
      body.scrollTop = body.scrollHeight;
      body.style.scrollBehavior = '';
    }

    const composer = panel.querySelector('.hp-composer') as HTMLElement;
    composer.style.display = gateEmail ? 'none' : '';
    const ta = this.textarea()!;
    ta.placeholder = w.inputPlaceholder;
    this.autosize(ta);
    (panel.querySelector('.hp-send') as HTMLButtonElement).disabled = !this.draft.trim();
    (panel.querySelector('.hp-brandline') as HTMLElement).style.display = w.showBranding ? '' : 'none';
    (panel.querySelector('.hp-emoji-slot') as HTMLElement).innerHTML = this.emojiOpen
      ? `<div class="hp-emoji">${EMOJI.map((e) => `<button data-act="emoji-pick">${e}</button>`).join('')}</div>`
      : '';
  }

  private launcherHtml() {
    const w = this.w;
    const main =
      w.launcherIcon === 'custom' && w.launcherIconUrl
        ? `<img src="${esc(w.launcherIconUrl)}" alt="">`
        : (icons[(w.launcherIcon as IconName) in icons ? (w.launcherIcon as IconName) : 'chat'] as (s?: number) => string)(w.launcherIcon === 'help' || w.launcherIcon === 'headset' || w.launcherIcon === 'wave' ? 27 : 30);
    const pill = w.launcherStyle === 'pill';
    return `<button class="hp-launcher${pill ? ' pill' : ''}" data-act="toggle" aria-label="${this.isOpen ? 'Close chat' : esc(w.launcherLabel || 'Open chat')}">
      <span class="hp-l-icons"><span class="hp-l-main">${main}</span><span class="hp-l-close">${icons.chevronDown(28)}</span></span>
      ${pill && w.launcherLabel ? `<span class="hp-l-label">${esc(w.launcherLabel)}</span>` : ''}
      ${this.unread && !this.isOpen ? `<span class="hp-badge${this.unread > this.lastBadge ? ' hp-pop' : ''}">${this.unread > 9 ? '9+' : this.unread}</span>` : ''}
    </button>`;
  }

  private nudgeHtml() {
    const n = this.nudge!;
    return `<div class="hp-nudge" data-act="nudge" role="button" tabindex="0">
      <button class="hp-nudge-x" data-act="nudge-x" aria-label="Dismiss">${icons.close(14)}</button>
      <div class="hp-nudge-head">${n.avatar}<span><b>${esc(n.title)}</b> · ${esc(this.w.teamName)}</span></div>
      <div class="hp-nudge-body">${esc(n.body)}</div>
    </div>`;
  }

  private headerHtml() {
    const w = this.w;
    const team = this.team();
    const status = this.online
      ? `<span class="hp-dot"></span>${esc(w.replyTime)}`
      : `<span class="hp-dot away"></span>We’re away right now`;
    const avatars =
      w.showAgentAvatars && team.length ? `<span class="hp-avatars">${team.map((a) => avatar(a.name, a.avatar)).join('')}</span>` : '';
    return `<div class="hp-h-top">
        <div class="hp-h-team">${avatars}<div style="min-width:0">
          <div class="hp-h-name">${esc(w.teamName)}</div>
          <div class="hp-h-status">${status}</div></div></div>
        <button class="hp-icon-btn" data-act="close" aria-label="Minimize chat">${icons.chevronDown(24)}</button>
      </div>
      <div class="hp-hero"><h2>${esc(w.title)}</h2>${w.subtitle ? `<p>${esc(w.subtitle)}</p>` : ''}</div>`;
  }

  private messagesHtml(gateEmail: boolean) {
    const w = this.w;
    const out: string[] = [];
    const lead = this.team()[0];
    const botName = lead?.name || w.teamName;
    const list = [...this.messages];
    if (w.welcomeMessage && !list.some((m) => m.sender === 'bot')) {
      list.unshift({ id: 'welcome', sender: 'bot', body: w.welcomeMessage, created_at: list[0]?.created_at || new Date().toISOString() });
    }
    if (!this.online && !list.some((m) => m.sender === 'agent') && w.offlineMessage) {
      list.splice(1, 0, { id: 'offline', sender: 'bot', body: w.offlineMessage, created_at: list[0].created_at });
    }

    let lastDay = '';
    const lastVisitorIdx = list.map((m) => m.sender).lastIndexOf('visitor');
    list.forEach((m, i) => {
      const day = new Date(m.created_at).toDateString();
      if (day !== lastDay && this.messages.length) {
        out.push(`<div class="hp-day">${dayLabel(m.created_at)}</div>`);
        lastDay = day;
      }
      if (m.sender === 'system') {
        if (/shared their email/.test(m.body)) return;
        out.push(`<div class="hp-sys">${esc(m.body)}</div>`);
        return;
      }
      const me = m.sender === 'visitor';
      const prev = list[i - 1];
      const next = list[i + 1];
      const author = me ? 'me' : m.sender === 'agent' ? 'agent:' + (m.agent_name || '') : 'bot';
      const authorOf = (x?: Msg) => (!x ? '' : x.sender === 'visitor' ? 'me' : x.sender === 'agent' ? 'agent:' + (x.agent_name || '') : x.sender === 'bot' ? 'bot' : 'sys');
      const first = authorOf(prev) !== author;
      const last = authorOf(next) !== author;
      const name = m.sender === 'agent' ? m.agent_name || w.teamName : botName;
      const av = m.sender === 'agent' ? avatar(name, m.agent_avatar, 'sm') : avatar(botName, lead?.avatar, 'sm');
      let meta = '';
      if (me && m.status === 'failed') meta = `<div class="hp-meta"><button class="hp-retry" data-act="retry" data-id="${m.clientId}">${icons.retry()} Not sent. Tap to retry</button></div>`;
      else if (me && m.status === 'sending' && last) meta = `<div class="hp-meta">Sending…</div>`;
      else if (me && i === lastVisitorIdx) {
        const seen = this.agentReadAt && this.agentReadAt >= Date.parse(m.created_at);
        meta = `<div class="hp-meta">${seen ? `${icons.check(13)} Seen` : time(m.created_at)}</div>`;
      } else if (!me && last && m.id !== 'welcome' && m.id !== 'offline') meta = `<div class="hp-meta">${time(m.created_at)}</div>`;

      const isNew = !this.seen.has(m.id);
      this.seen.add(m.id);
      out.push(`<div class="hp-row ${me ? 'me' : 'them'}${isNew ? ' hp-new' : ''}${first ? ' first' : ''}${last ? ' last' : ''}${m.status === 'failed' ? ' failed' : ''}">
        ${me ? '' : `<span class="hp-av-slot">${last ? av : ''}</span>`}
        <div class="hp-col">${!me && first ? `<div class="hp-author">${esc(name)}</div>` : ''}
          <div class="hp-bubble">${linkify(m.body)}</div>${meta}</div></div>`);
    });

    if (this.agentTyping) {
      out.push(`<div class="hp-row them first last${this.typingShown ? '' : ' hp-new'}"><span class="hp-av-slot">${avatar(this.agentTyping.name, this.agentTyping.avatar, 'sm')}</span>
        <div class="hp-col"><div class="hp-bubble hp-typing"><i></i><i></i><i></i></div></div></div>`);
    }

    this.typingShown = !!this.agentTyping;

    if (gateEmail) {
      out.push(`<form class="hp-card wide">
        <div class="hp-card-title">Before we start</div>
        <div class="hp-card-text">Leave your details so we can follow up if you leave the page.</div>
        <label class="hp-field"><input name="name" placeholder="Your name" autocomplete="name"></label>
        <label class="hp-field">${icons.mail()}<input name="email" type="email" placeholder="you@company.com" autocomplete="email" required></label>
        <button class="hp-btn" type="submit">Start chatting ${icons.arrow()}</button><div class="hp-err"></div>
      </form>`);
    } else if (
      w.emailCapture === 'after' &&
      !this.emailDismissed &&
      this.messages.some((m) => m.sender === 'visitor' && !m.status) &&
      !this.messages.some((m) => m.sender === 'agent')
    ) {
      out.push(
        this.email
          ? `<div class="hp-card"><div class="hp-done">${icons.check(16)}<span>We'll email <b>${esc(this.email)}</b> if you've left.</span></div></div>`
          : `<form class="hp-card">
              <div class="hp-card-title">Get notified when we reply</div>
              <div class="hp-card-text">${this.online ? "We'll reply here, and by email if you've left." : "We're away. Leave your email and we'll get back to you."}</div>
              <label class="hp-field">${icons.mail()}<input name="email" type="email" placeholder="you@company.com" autocomplete="email"><button class="hp-go" type="submit" aria-label="Save email">${icons.arrow()}</button></label>
              <div class="hp-err"></div>
            </form>`,
      );
    }
    return out.join('');
  }
}
