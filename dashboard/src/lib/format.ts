export function timeAgo(iso: string | number | Date, short = false) {
  const t = new Date(iso).getTime();
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return short ? `${m}m` : `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return short ? `${h}h` : `${h} hr${h > 1 ? 's' : ''} ago`;
  const d = Math.round(h / 24);
  if (d < 7) return short ? `${d}d` : d === 1 ? 'yesterday' : `${d} days ago`;
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d > 300 ? 'numeric' : undefined });
}

export function duration(sec: number) {
  sec = Math.max(0, Math.round(sec));
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m}m ${String(sec % 60).padStart(2, '0')}s`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

export function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m % 60)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

export const num = (n: number) => new Intl.NumberFormat().format(n ?? 0);
export const compact = (n: number) => new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n ?? 0);
export const pct = (n: number, digits = 1) => `${(n * 100).toFixed(digits).replace(/\.0$/, '')}%`;

export function delta(cur: number, prev: number) {
  if (!prev) return cur ? null : 0;
  return (cur - prev) / prev;
}

export function shortUrl(url?: string | null) {
  if (!url) return '';
  try {
    const u = new URL(url);
    return u.pathname + u.search + u.hash || '/';
  } catch {
    return url;
  }
}

export function host(url?: string | null) {
  if (!url) return '';
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}

const ADJ = ['Amber', 'Brisk', 'Calm', 'Dapper', 'Eager', 'Fuzzy', 'Gentle', 'Happy', 'Jolly', 'Keen', 'Lucky', 'Mellow', 'Nimble', 'Plucky', 'Quiet', 'Rosy', 'Sunny', 'Tidy', 'Witty', 'Zesty'];
const NOUN = ['Otter', 'Falcon', 'Badger', 'Heron', 'Lynx', 'Panda', 'Robin', 'Koala', 'Fox', 'Wren', 'Bison', 'Gecko', 'Moose', 'Puffin', 'Hare', 'Seal', 'Owl', 'Yak', 'Crane', 'Newt'];

/** A friendly, stable name for anonymous visitors. */
export function visitorName(p: { person_name?: string | null; person_email?: string | null; name?: string | null; email?: string | null; distinct_id?: string }) {
  const name = p.person_name ?? p.name;
  const email = p.person_email ?? p.email;
  if (name) return name;
  if (email) return email;
  let h = 0;
  for (const c of p.distinct_id || 'x') h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `${ADJ[h % ADJ.length]} ${NOUN[(h >>> 5) % NOUN.length]}`;
}

export function eventLabel(name: string) {
  if (name === '$pageview') return 'Pageview';
  if (name === '$click') return 'Click';
  if (name === '$identify') return 'Identify';
  return name;
}

const regionNames = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(undefined, { type: 'region' }) : null;

/** "PK" -> "Pakistan" */
export function countryName(code?: string | null) {
  if (!code) return 'Unknown country';
  try {
    return regionNames?.of(code) || code;
  } catch {
    return code;
  }
}
