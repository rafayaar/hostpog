import webpush from 'web-push';
import { one, q } from './db.js';
import { hub } from './hub.js';

/**
 * Web Push: notifications on phones and computers while the dashboard is closed.
 * The key pair is generated on first start and kept in the database, like the login secret.
 */

// Push services ask for a contact address. It is only used if they need to report a problem.
const CONTACT = 'https://github.com/rafayaar/hostpog';

let keys: { publicKey: string; privateKey: string } | null = null;

export async function ensurePushKeys() {
  await q(`insert into instance_settings (key, value) values ('push_keys', $1) on conflict (key) do nothing`, [
    JSON.stringify(webpush.generateVAPIDKeys()),
  ]);
  const row = await one<{ value: string }>(`select value from instance_settings where key = 'push_keys'`);
  keys = JSON.parse(row!.value);
}

export const pushPublicKey = () => keys?.publicKey ?? null;

// The server posts to the endpoint a browser gives us, so accept only the real push services.
const PUSH_HOSTS = [/\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

export function isPushEndpoint(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > 2000) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.port && PUSH_HOSTS.some((h) => h.test(u.hostname));
  } catch {
    return false;
  }
}

export type PushPayload = { title: string; body: string; url: string; tag: string; badge?: number };
type Subscription = { id: string; endpoint: string; p256dh: string; auth: string };

/** Sends to one device. A device that no longer exists is removed. Returns null if it was sent, else what went wrong. */
export async function sendPush(s: Subscription, payload: PushPayload): Promise<string | null> {
  if (!keys) return 'Push is not ready yet';
  try {
    await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), {
      vapidDetails: { subject: CONTACT, ...keys },
      TTL: 60 * 60 * 24,
      urgency: 'high',
      timeout: 10_000,
    });
    return null;
  } catch (e: any) {
    if (e?.statusCode === 404 || e?.statusCode === 410) {
      await q('delete from push_subscriptions where id = $1', [s.id]);
      return 'This device turned notifications off';
    }
    // The endpoint is a secret address of the device, so log only its host.
    console.warn(`[hostpog] push to ${new URL(s.endpoint).host} failed: ${e?.statusCode ?? e?.code ?? 'error'} ${String(e?.body ?? '').slice(0, 200)}`);
    return `The push service refused it (${e?.statusCode ?? e?.code ?? 'no answer'})`;
  }
}

export async function unreadChats(projectId?: string) {
  const row = await one<{ n: number }>(
    `select count(*)::int as n from conversations
      where status = 'open' and unread_agent > 0 and ($1::uuid is null or project_id = $1)`,
    [projectId ?? null],
  );
  return row!.n;
}

async function sendToAll(kind: 'messages' | 'visitors', payload: PushPayload) {
  const subs = await q<Subscription>(`select id, endpoint, p256dh, auth from push_subscriptions where ${kind}`);
  if (!subs.length) return;
  const badge = await unreadChats();
  await Promise.all(subs.map((s) => sendPush(s, { ...payload, badge })));
}

const who = (p: { name?: string | null; email?: string | null }) => p.name || p.email || 'A visitor';

/** A visitor wrote in the chat. Runs in the background, so the visitor never waits for it. */
export function pushMessage(conversation: any, text: string) {
  sendToAll('messages', {
    title: who({ name: conversation.person_name, email: conversation.person_email }),
    body: text.slice(0, 300),
    url: `/inbox/${conversation.id}`,
    tag: `chat-${conversation.id}`,
  }).catch((e) => console.warn('[hostpog] push failed:', e.message));
}

// Visitor alerts are easy to overdo: a person counts once in 30 minutes, and a project sends at most
// one alert in 5 minutes. Right after a restart everybody reconnects at once, which is not news.
const PERSON_QUIET = 30 * 60_000;
const PROJECT_QUIET = 5 * 60_000;
const AFTER_START = 90_000;
const startedAt = Date.now();
const seenAt = new Map<string, number>();
const alertedAt = new Map<string, number>();

export function pushVisitor(projectId: string, personId: string, url?: string) {
  const now = Date.now();
  const last = seenAt.get(personId) ?? 0;
  seenAt.set(personId, now);
  if (seenAt.size > 5000) for (const [id, at] of seenAt) if (now - at > PERSON_QUIET) seenAt.delete(id);
  if (now - startedAt < AFTER_START || now - last < PERSON_QUIET) return;
  (async () => {
    if (!(await one('select 1 from push_subscriptions where visitors limit 1'))) return;
    if (now - (alertedAt.get(projectId) ?? 0) < PROJECT_QUIET) return;
    alertedAt.set(projectId, now);
    const row = await one<{ name: string | null; email: string | null; project: string }>(
      `select p.name, p.email, pr.name as project from persons p join projects pr on pr.id = p.project_id where p.id = $1`,
      [personId],
    );
    if (!row) return;
    const others = hub.onlineVisitors(projectId).length - 1;
    let page = '';
    try {
      page = url ? ` on ${new URL(url).pathname}` : '';
    } catch {}
    await sendToAll('visitors', {
      title: `${who(row)} is on ${row.project}`,
      body: `Now${page}${others > 0 ? `, with ${others} other${others === 1 ? '' : 's'} online` : ''}`.slice(0, 300),
      url: '/',
      tag: `visitors-${projectId}`,
    });
  })().catch((e) => console.warn('[hostpog] push failed:', e.message));
}
