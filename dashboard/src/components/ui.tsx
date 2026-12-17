import { forwardRef, useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { Check, Copy, X } from 'lucide-react';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  icon?: ReactNode;
  loading?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = 'secondary', size = 'md', icon, loading, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 font-medium whitespace-nowrap rounded-lg transition-[background,box-shadow,color,opacity] select-none',
        'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/25 disabled:opacity-50 disabled:pointer-events-none',
        size === 'sm' && 'h-7 px-2.5 text-[12.5px]',
        size === 'md' && 'h-8.5 px-3 text-[13.5px]',
        size === 'lg' && 'h-10 px-4 text-[14px]',
        variant === 'primary' && 'bg-brand text-white hover:bg-brand-600 shadow-[inset_0_1px_0_rgba(255,255,255,.18),0_1px_2px_rgba(209,77,7,.3)]',
        variant === 'dark' && 'bg-ink text-white hover:bg-ink-2',
        variant === 'secondary' && 'bg-panel text-ink shadow-card hover:bg-hover',
        variant === 'ghost' && 'text-ink-2 hover:bg-hover',
        variant === 'danger' && 'bg-panel text-bad shadow-card hover:bg-bad-50',
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner className="size-3.5" /> : icon}
      {children}
    </button>
  );
});

export function Spinner({ className }: { className?: string }) {
  return <span className={cx('inline-block rounded-full border-2 border-current/25 border-t-current animate-spin', className || 'size-4')} />;
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { icon?: ReactNode }>(function Input(
  { className, icon, ...rest },
  ref,
) {
  return (
    <div className={cx('relative flex items-center', className)}>
      {icon && <span className="absolute left-2.5 text-faint pointer-events-none">{icon}</span>}
      <input
        ref={ref}
        className={cx(
          'w-full h-8.5 rounded-lg bg-panel px-3 text-[13.5px] text-ink placeholder:text-faint shadow-card outline-none transition-shadow',
          'focus:shadow-[0_0_0_1px_var(--color-brand),0_0_0_4px_rgba(232,89,12,.14)]',
          !!icon && 'pl-8',
        )}
        {...rest}
      />
    </div>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      className={cx(
        'w-full rounded-lg bg-panel px-3 py-2 text-[13.5px] text-ink placeholder:text-faint shadow-card outline-none transition-shadow resize-none',
        'focus:shadow-[0_0_0_1px_var(--color-brand),0_0_0_4px_rgba(232,89,12,.14)]',
        className,
      )}
      {...rest}
    />
  );
});

export function Select({ value, onChange, options, className }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; className?: string }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cx(
        'h-8.5 rounded-lg bg-panel pl-3 pr-8 text-[13.5px] shadow-card outline-none appearance-none cursor-pointer',
        "bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2378736a' stroke-width='2.5'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")] bg-no-repeat bg-[right_10px_center]",
        'focus:shadow-[0_0_0_1px_var(--color-brand),0_0_0_4px_rgba(232,89,12,.14)]',
        className,
      )}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Card({ children, className, ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('bg-panel rounded-xl shadow-card', className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
      <div>
        <div className="text-[13.5px] font-semibold text-ink">{title}</div>
        {sub && <div className="text-[12.5px] text-muted mt-0.5">{sub}</div>}
      </div>
      {right}
    </div>
  );
}

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'brand' | 'ok' | 'bad' | 'info'; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 h-5 px-1.5 rounded-md text-[11.5px] font-medium whitespace-nowrap',
        tone === 'neutral' && 'bg-line-2 text-ink-2',
        tone === 'brand' && 'bg-brand-50 text-brand-600',
        tone === 'ok' && 'bg-ok-50 text-ok',
        tone === 'bad' && 'bg-bad-50 text-bad',
        tone === 'info' && 'bg-blue-50 text-info',
        className,
      )}
    >
      {children}
    </span>
  );
}

export function PageHeader({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4 mb-6">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">{title}</h1>
        {sub && <p className="text-[13.5px] text-muted mt-1">{sub}</p>}
      </div>
      {right && <div className="flex items-center gap-2">{right}</div>}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; size?: 'sm' | 'md' }) {
  return (
    <div className="inline-flex p-0.5 rounded-lg bg-line-2 gap-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx(
            'rounded-md font-medium transition-all inline-flex items-center gap-1.5 justify-center',
            size === 'sm' ? 'h-6 px-2 text-[12px]' : 'h-7.5 px-3 text-[13px]',
            value === o.value ? 'bg-panel text-ink shadow-[0_1px_2px_rgba(0,0,0,.08),0_0_0_1px_rgba(0,0,0,.04)]' : 'text-muted hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; hint?: ReactNode }) {
  const sw = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cx('relative w-8.5 h-5 rounded-full transition-colors shrink-0', checked ? 'bg-brand' : 'bg-[#d9d5cc]')}
    >
      <span className={cx('absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow-sm transition-transform', checked && 'translate-x-3.5')} />
    </button>
  );
  if (!label) return sw;
  return (
    <label className="flex items-start justify-between gap-4 py-2 cursor-pointer" onClick={(e) => e.target === e.currentTarget && onChange(!checked)}>
      <span>
        <span className="block text-[13.5px] text-ink">{label}</span>
        {hint && <span className="block text-[12.5px] text-muted mt-0.5">{hint}</span>}
      </span>
      {sw}
    </label>
  );
}

export function Field({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="text-[12.5px] font-medium text-ink-2">{label}</div>
      {children}
      {hint && <div className="text-[12px] text-muted">{hint}</div>}
    </div>
  );
}

export function Empty({ icon, title, children, action }: { icon?: ReactNode; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-16 px-6">
      {icon && <div className="size-11 rounded-xl bg-line-2 text-muted grid place-items-center mb-4">{icon}</div>}
      <div className="text-[15px] font-semibold text-ink">{title}</div>
      {children && <div className="text-[13.5px] text-muted mt-1.5 max-w-sm leading-relaxed">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function CopyButton({ text, label = 'Copy', className }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      size="sm"
      className={className}
      icon={done ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />}
      onClick={() => {
        navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? 'Copied' : label}
    </Button>
  );
}

export function Modal({ open, onClose, title, children, footer, width = 440 }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; width?: number }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4 bg-ink/30 backdrop-blur-[2px] fade-up" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bg-panel rounded-2xl shadow-pop w-full" style={{ maxWidth: width }}>
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <div className="text-[15px] font-semibold">{title}</div>
          <button onClick={onClose} className="size-7 grid place-items-center rounded-md text-muted hover:bg-hover">
            <X className="size-4" />
          </button>
        </div>
        <div className="px-5 pb-5 pt-1">{children}</div>
        {footer && <div className="flex justify-end gap-2 px-5 py-3.5 border-t border-line-2 bg-canvas/60 rounded-b-2xl">{footer}</div>}
      </div>
    </div>
  );
}

export function Menu({ trigger, children, align = 'left' }: { trigger: (open: boolean) => ReactNode; children: (close: () => void) => ReactNode; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <div onClick={() => setOpen((o) => !o)}>{trigger(open)}</div>
      {open && (
        <div className={cx('absolute z-40 mt-1.5 min-w-52 bg-panel rounded-xl shadow-pop p-1 fade-up', align === 'right' ? 'right-0' : 'left-0')}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ children, onClick, icon, active }: { children: ReactNode; onClick?: () => void; icon?: ReactNode; active?: boolean }) {
  return (
    <button onClick={onClick} className="w-full flex items-center gap-2 h-8 px-2.5 rounded-lg text-[13.5px] text-left hover:bg-hover">
      {icon && <span className="text-muted">{icon}</span>}
      <span className="flex-1 truncate">{children}</span>
      {active && <Check className="size-3.5 text-brand" />}
    </button>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('bg-line-2 rounded-md animate-pulse', className)} />;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex items-center h-4.5 px-1 rounded border border-line text-[10.5px] text-muted font-sans bg-panel">{children}</kbd>;
}
