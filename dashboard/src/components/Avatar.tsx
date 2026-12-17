import { cx } from './ui';
import { visitorName } from '../lib/format';

const COLORS = ['#e8590c', '#2563eb', '#0d9488', '#7c3aed', '#db2777', '#15803d', '#b45309', '#0891b2', '#4f46e5', '#be123c'];

export function hashColor(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

function initials(name: string) {
  const parts = name.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] || '?') + (parts[1]?.[0] || '')).toUpperCase();
}

export function Avatar({ name, src, size = 32, online, className, seed }: { name: string; src?: string | null; size?: number; online?: boolean; className?: string; seed?: string }) {
  return (
    <span className={cx('relative inline-flex shrink-0', className)} style={{ width: size, height: size }}>
      {src ? (
        <img src={src} alt="" className="size-full rounded-full object-cover" referrerPolicy="no-referrer" />
      ) : (
        <span
          className="size-full rounded-full grid place-items-center text-white font-semibold"
          style={{ background: hashColor(seed || name), fontSize: Math.max(10, size * 0.38) }}
        >
          {initials(name)}
        </span>
      )}
      {online !== undefined && (
        <span
          className={cx('absolute -right-0.5 -bottom-0.5 rounded-full border-2 border-panel', online ? 'bg-[#22c55e]' : 'bg-[#c9c4ba]')}
          style={{ width: Math.max(9, size * 0.3), height: Math.max(9, size * 0.3) }}
        />
      )}
    </span>
  );
}

export function VisitorAvatar({ p, size = 32, online }: { p: any; size?: number; online?: boolean }) {
  const name = visitorName(p);
  return <Avatar name={name} seed={p.distinct_id || name} size={size} online={online} />;
}
