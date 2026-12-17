import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { compact, num } from '../lib/format';

type Series = { key: string; label: string; color: string };

export function TimeChart({ data, series, height = 240 }: { data: any[]; series: Series[]; height?: number }) {
  const fmtDate = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`g-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity={0.16} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid vertical={false} stroke="#efece6" />
        <XAxis dataKey="date" tickFormatter={fmtDate} tick={{ fontSize: 11.5, fill: '#a39e94' }} axisLine={false} tickLine={false} minTickGap={24} dy={6} />
        <YAxis tickFormatter={(v) => compact(v)} tick={{ fontSize: 11.5, fill: '#a39e94' }} axisLine={false} tickLine={false} allowDecimals={false} width={44} />
        <Tooltip
          cursor={{ stroke: '#d9d5cc', strokeDasharray: '3 3' }}
          content={({ active, payload, label }) =>
            active && payload?.length ? (
              <div className="bg-panel rounded-lg shadow-pop px-3 py-2 text-[12.5px]">
                <div className="text-muted mb-1">{fmtDate(String(label))}</div>
                {payload.map((p) => (
                  <div key={String(p.dataKey)} className="flex items-center gap-2">
                    <span className="size-2 rounded-full" style={{ background: p.color }} />
                    <span className="text-ink-2">{series.find((s) => s.key === p.dataKey)?.label}</span>
                    <span className="ml-auto pl-4 font-semibold tnum">{num(Number(p.value))}</span>
                  </div>
                ))}
              </div>
            ) : null
          }
        />
        {series.map((s) => (
          <Area key={s.key} type="monotone" dataKey={s.key} stroke={s.color} strokeWidth={2} fill={`url(#g-${s.key})`} dot={false} activeDot={{ r: 3.5, strokeWidth: 0 }} />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function BarList({ rows, valueKey, labelKey, render, empty = 'No data yet' }: { rows: any[]; valueKey: string; labelKey: string; render?: (r: any) => React.ReactNode; empty?: string }) {
  const max = Math.max(1, ...rows.map((r) => r[valueKey]));
  if (!rows.length) return <div className="text-[13px] text-faint px-5 pb-5">{empty}</div>;
  return (
    <div className="px-3 pb-3 space-y-0.5">
      {rows.map((r, i) => (
        <div key={i} className="relative flex items-center h-8 px-2 rounded-md text-[13px]">
          <div className="absolute inset-y-0.5 left-0 rounded-md bg-brand-50" style={{ width: `${(r[valueKey] / max) * 100}%` }} />
          <span className="relative flex-1 truncate text-ink-2">{render ? render(r) : r[labelKey]}</span>
          <span className="relative tnum font-medium pl-3">{num(r[valueKey])}</span>
        </div>
      ))}
    </div>
  );
}
