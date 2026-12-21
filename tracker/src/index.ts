import { record } from '@rrweb/record';
import { ChatWidget, type WidgetConfig } from './chat/widget';

type Ev = { n: string; t: number; u: string; p?: Record<string, unknown> };

const SESSION_IDLE_MS = 30 * 60 * 1000;
const FLUSH_MS = 5000;

function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

const store = {
  get(k: string) {
    try {
      return localStorage.getItem('hostpog_' + k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem('hostpog_' + k, v);
    } catch {}
  },
};

class Hostpog {
  key = '';
  host = '';
  distinctId = '';
  sessionId = '';
  private queue: Ev[] = [];
  private rec: any[] = [];
  private recBytes = 0;
  private pendingPerson: Record<string, unknown> | null = null;
  private sentMeta = false;
  private stopRecording: (() => void) | undefined;
  private lastUrl = '';
  private timer: number | undefined;
  config: WidgetConfig | null = null;
  chat: ChatWidget | null = null;
  private preview = false;
  private readyCallbacks: Array<() => void> = [];

  init(opts: { key: string; host?: string; preview?: boolean }) {
    if (this.key) return;
    this.key = opts.key;
    this.host = (opts.host || '').replace(/\/$/, '');
    this.preview = !!opts.preview;
    this.distinctId = store.get('did') || uuid();
    store.set('did', this.distinctId);
    this.touchSession();
    if (this.preview) return;

    this.loadConfig().then(() => {
      const w = this.config!.widget;
      this.trackPageview();
      this.patchHistory();
      if (w.autocaptureClicks) this.listenClicks();
      if (w.recordSessions) this.startRecording(w.maskAllInputs);
      if (w.enabled) {
        this.chat = new ChatWidget(this, this.config!);
        this.chat.mount();
      }
      this.timer = window.setInterval(() => {
        this.markMedia();
        this.flush();
      }, FLUSH_MS);
      const leave = () => this.flush(true);
      window.addEventListener('pagehide', leave);
      document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && leave());
      this.readyCallbacks.splice(0).forEach((cb) => cb());
    }).catch((e) => console.warn('[hostpog] could not load config', e));
  }

  /** Session id rolls over after 30 minutes without activity, shared across tabs. */
  private touchSession() {
    const now = Date.now();
    const raw = store.get('session');
    let s: { id: string; last: number } | null = null;
    try {
      s = raw ? JSON.parse(raw) : null;
    } catch {}
    if (!s || now - s.last > SESSION_IDLE_MS) {
      s = { id: uuid(), last: now };
      this.sentMeta = false;
      if (this.sessionId && this.stopRecording) {
        // New session mid-page: restart recording so it opens with a full snapshot.
        const mask = this.config?.widget.maskAllInputs ?? true;
        this.stopRecording();
        this.sessionId = s.id;
        this.startRecording(mask);
      }
    }
    s.last = now;
    this.sessionId = s.id;
    store.set('session', JSON.stringify(s));
  }

  private async loadConfig() {
    const res = await fetch(`${this.host}/api/public/config?key=${encodeURIComponent(this.key)}`);
    if (!res.ok) throw new Error('config ' + res.status);
    this.config = await res.json();
  }

  capture(name: string, props?: Record<string, unknown>) {
    if (!name || this.preview) return;
    this.touchSession();
    this.queue.push({ n: String(name), t: Date.now(), u: location.href, p: props });
    if (this.queue.length >= 50) this.flush();
  }

  identify(id?: string | null, traits?: { email?: string; name?: string; [k: string]: unknown }) {
    const { email, name, ...rest } = traits || {};
    this.pendingPerson = { email, name, props: { ...rest, ...(id ? { $user_id: id } : {}) } };
    this.capture('$identify', { user_id: id, ...traits });
    this.chat?.setKnownContact(email as string | undefined, name as string | undefined);
    this.flush();
  }

  reset() {
    this.distinctId = uuid();
    store.set('did', this.distinctId);
    store.set('session', '');
    this.touchSession();
    this.chat?.reconnect();
  }

  onReady(cb: () => void) {
    if (this.config) cb();
    else this.readyCallbacks.push(cb);
  }

  private trackPageview() {
    if (location.href === this.lastUrl) return;
    this.lastUrl = location.href;
    this.capture('$pageview', { title: document.title, referrer: document.referrer || undefined });
    this.chat?.notifyPage(location.href);
  }

  private patchHistory() {
    const fire = () => setTimeout(() => this.trackPageview(), 0);
    for (const m of ['pushState', 'replaceState'] as const) {
      const orig = history[m];
      history[m] = function (this: History, ...args: any[]) {
        const r = orig.apply(this, args as any);
        fire();
        return r;
      } as any;
    }
    window.addEventListener('popstate', fire);
  }

  private listenClicks() {
    document.addEventListener(
      'click',
      (e) => {
        const target = e.target as Element | null;
        if (!target || !target.closest) return;
        if (target.closest('[data-hostpog-widget]')) return;
        const el = target.closest('a,button,[role="button"],input[type="submit"],[data-hp-event]') as HTMLElement | null;
        if (!el) return;
        const custom = el.getAttribute('data-hp-event');
        const text = (el.innerText || (el as HTMLInputElement).value || el.getAttribute('aria-label') || '').trim().slice(0, 80);
        if (custom) this.capture(custom, { text });
        this.capture('$click', {
          tag: el.tagName.toLowerCase(),
          text,
          href: (el as HTMLAnchorElement).href || undefined,
          id: el.id || undefined,
          classes: typeof el.className === 'string' ? el.className.slice(0, 120) || undefined : undefined,
        });
      },
      true,
    );
  }

  private startRecording(maskAllInputs: boolean) {
    try {
      this.stopRecording = record({
        emit: (event: any) => {
          this.rec.push(event);
          this.recBytes += 200;
          if (this.recBytes > 400_000 || this.rec.length > 400) this.flush();
        },
        maskAllInputs,
        maskInputOptions: { password: true },
        blockClass: 'hp-block',
        maskTextClass: 'hp-mask',
        sampling: { mousemove: 50, scroll: 150, input: 'last' },
        inlineStylesheet: true,
        recordCanvas: false,
        collectFonts: false,
      }) || undefined;
    } catch (e) {
      console.warn('[hostpog] recording unavailable', e);
    }
  }

  /**
   * Someone watching a video or listening without touching the page produces no recording events,
   * and the replay would end there. A small marker keeps it running. Muted loops are decoration.
   */
  private markMedia() {
    if (!this.stopRecording) return;
    const playing = [...document.querySelectorAll<HTMLMediaElement>('video,audio')].some(
      (m) => !m.paused && !m.ended && !(m.muted && m.loop) && !m.closest('.hp-block'),
    );
    if (playing) record.addCustomEvent('media-playing', {});
  }

  flush(unloading = false) {
    if (this.preview || !this.key) return;
    if (!this.queue.length && !this.rec.length && !this.pendingPerson) return;
    this.touchSession();
    const payload: any = { key: this.key, d: this.distinctId, s: this.sessionId, events: this.queue, rec: this.rec };
    if (!this.sentMeta) {
      payload.meta = {
        url: location.href,
        referrer: document.referrer,
        screen: `${screen.width}x${screen.height}`,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
      };
    }
    if (this.pendingPerson) payload.person = this.pendingPerson;
    this.queue = [];
    this.rec = [];
    this.recBytes = 0;
    this.pendingPerson = null;
    this.sentMeta = true;
    const body = JSON.stringify(payload);
    const url = `${this.host}/api/public/ingest`;
    if (unloading && navigator.sendBeacon && body.length < 60_000) {
      navigator.sendBeacon(url, new Blob([body], { type: 'text/plain' }));
      return;
    }
    fetch(url, { method: 'POST', body, headers: { 'content-type': 'text/plain' }, keepalive: body.length < 60_000 }).catch(() => {});
  }

  /** Used by the dashboard's live preview: render the widget with draft settings. */
  renderPreview(config: WidgetConfig) {
    this.config = config;
    if (this.chat) this.chat.update(config);
    else {
      this.chat = new ChatWidget(this, config, true);
      this.chat.mount();
    }
  }
}

const hp = new Hostpog();
const api = {
  init: (o: { key: string; host?: string }) => hp.init(o),
  capture: (n: string, p?: Record<string, unknown>) => hp.capture(n, p),
  identify: (id?: string | null, t?: Record<string, any>) => hp.identify(id, t),
  reset: () => hp.reset(),
  chat: {
    open: () => hp.onReady(() => hp.chat?.open()),
    close: () => hp.chat?.close(),
    toggle: () => hp.onReady(() => hp.chat?.toggle()),
    show: () => hp.onReady(() => hp.chat?.setHidden(false)),
    hide: () => hp.onReady(() => hp.chat?.setHidden(true)),
    send: (text: string) => hp.onReady(() => hp.chat?.sendText(text)),
  },
  get distinctId() {
    return hp.distinctId;
  },
  get sessionId() {
    return hp.sessionId;
  },
  _preview: (c: WidgetConfig) => hp.renderPreview(c),
};

// Calls made before the script loaded (window.hostpog = [['capture', ...]]) are replayed.
const queued = (window as any).hostpog;
(window as any).hostpog = api;

const script = document.currentScript as HTMLScriptElement | null;
if (script) {
  const key = script.getAttribute('data-key');
  const host = script.getAttribute('data-host') || new URL(script.src, location.href).origin;
  if (script.hasAttribute('data-preview')) hp.init({ key: 'preview', host, preview: true });
  else if (key) hp.init({ key, host });
}
if (Array.isArray(queued)) {
  for (const [method, ...args] of queued) {
    const fn = (api as any)[method];
    if (typeof fn === 'function') fn(...args);
  }
}
