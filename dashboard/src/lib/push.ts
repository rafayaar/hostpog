import { api } from './api';

// iPadOS calls itself a Mac, but only an iPad has touch.
export const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const isInstalled = matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
export const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function deviceLabel() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (isIOS) return 'iPad';
  if (/Android/.test(ua)) return 'Android phone';
  const os = /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Computer';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : 'Safari';
  return `${browser} on ${os}`;
}

function toBytes(key: string) {
  const s = atob(key.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

export async function currentSubscription() {
  if (!canPush) return null;
  const reg = await navigator.serviceWorker.getRegistration('/');
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Must run from a tap: iPhones only show the permission question then. */
export async function turnOnPush(publicKey: string) {
  if ((await Notification.requestPermission()) !== 'granted')
    throw new Error(isIOS ? 'Notifications are blocked. Allow them in Settings → Notifications → hostpog.' : 'Notifications are blocked. Allow them for this site in your browser settings.');
  await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  const reg = await navigator.serviceWorker.ready;
  // A leftover subscription may belong to another server key. Start clean.
  await (await reg.pushManager.getSubscription())?.unsubscribe();
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey) });
  await api('/api/push', { body: { subscription: sub.toJSON(), label: deviceLabel() } });
  return sub.endpoint;
}

/** Signing out also stops this device's notifications: they show private messages. */
export async function turnOffPushHere() {
  try {
    const sub = await currentSubscription();
    if (!sub) return;
    const { devices } = await api<{ devices: { id: string; endpoint: string }[] }>('/api/phone');
    const mine = devices.find((d) => d.endpoint === sub.endpoint);
    if (mine) await api(`/api/push/${mine.id}`, { method: 'DELETE' });
    await sub.unsubscribe();
    setBadge(0);
  } catch {}
}

export function setBadge(n: number) {
  (navigator as any).setAppBadge?.(n).catch(() => {});
}
