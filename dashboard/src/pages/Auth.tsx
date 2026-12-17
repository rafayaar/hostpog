import { useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, Check, Eye, EyeOff, Globe, Lock, Mail, User } from 'lucide-react';
import { api } from '../lib/api';
import { Logo } from '../components/Logo';
import { Spinner, cx } from '../components/ui';

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

function strength(pw: string) {
  if (!pw) return 0;
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw) || /[^\w]/.test(pw)) s++;
  return Math.min(s, 4);
}
const STRENGTH = ['', 'Too weak', 'Okay', 'Good', 'Strong'];
const STRENGTH_COLOR = ['#e9e6e0', '#dc2626', '#d97706', '#65a30d', '#15803d'];

function nameFromUrl(url: string) {
  try {
    const host = new URL(url.includes('://') ? url : `https://${url}`).hostname.replace(/^www\./, '');
    const base = host.split('.')[0];
    return base ? base.charAt(0).toUpperCase() + base.slice(1) : '';
  } catch {
    return '';
  }
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  icon: ReactNode;
  error?: string | false;
  hint?: ReactNode;
  right?: ReactNode;
  optional?: boolean;
};

function AuthField({ label, icon, error, hint, right, optional, id, ...rest }: FieldProps) {
  return (
    <div>
      <label htmlFor={id} className="flex items-baseline justify-between text-[13px] font-medium text-ink-2 mb-1.5">
        {label}
        {optional && <span className="text-[12px] font-normal text-faint">Optional</span>}
      </label>
      <div
        className={cx(
          'flex items-center gap-2.5 h-11 px-3.5 rounded-xl bg-panel transition-shadow',
          error
            ? 'shadow-[0_0_0_1px_var(--color-bad),0_0_0_4px_rgba(220,38,38,.1)]'
            : 'shadow-[0_0_0_1px_var(--color-line)] focus-within:shadow-[0_0_0_1px_var(--color-brand),0_0_0_4px_rgba(232,89,12,.14)] hover:shadow-[0_0_0_1px_#d9d5cc]',
        )}
      >
        <span className={cx('shrink-0', error ? 'text-bad' : 'text-faint')}>{icon}</span>
        <input id={id} className="flex-1 min-w-0 bg-transparent outline-none text-[14.5px] text-ink placeholder:text-faint" aria-invalid={!!error} {...rest} />
        {right}
      </div>
      {error ? (
        <div className="flex items-center gap-1.5 text-[12.5px] text-bad mt-1.5">
          <AlertCircle className="size-3.5 shrink-0" /> {error}
        </div>
      ) : (
        hint && <div className="text-[12.5px] text-muted mt-1.5">{hint}</div>
      )}
    </div>
  );
}

function PasswordField({ value, onChange, showMeter, error, autoFocus }: { value: string; onChange: (v: string) => void; showMeter?: boolean; error?: string | false; autoFocus?: boolean }) {
  const [visible, setVisible] = useState(false);
  const s = strength(value);
  return (
    <div>
      <AuthField
        id="password"
        label="Password"
        icon={<Lock className="size-4" />}
        type={visible ? 'text' : 'password'}
        autoComplete={showMeter ? 'new-password' : 'current-password'}
        placeholder={showMeter ? 'At least 8 characters' : 'Your password'}
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        error={error}
        right={
          <button type="button" onClick={() => setVisible((v) => !v)} className="text-faint hover:text-ink-2 -mr-1 p-1" aria-label={visible ? 'Hide password' : 'Show password'}>
            {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        }
      />
      {showMeter && !error && (
        <div className="flex items-center gap-3 mt-2">
          <div className="flex-1 grid grid-cols-4 gap-1">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-1 rounded-full transition-colors duration-300" style={{ background: s >= i ? STRENGTH_COLOR[s] : '#e9e6e0' }} />
            ))}
          </div>
          <span className="text-[12px] w-16 text-right font-medium" style={{ color: value ? STRENGTH_COLOR[s] : '#a39e94' }}>
            {value ? STRENGTH[s] : '8+ chars'}
          </span>
        </div>
      )}
    </div>
  );
}

function SubmitButton({ busy, children, disabled }: { busy: boolean; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="submit"
      disabled={busy || disabled}
      className="group w-full h-11 rounded-xl bg-brand text-white text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 transition-all hover:bg-brand-600 active:scale-[.99] disabled:opacity-60 shadow-[inset_0_1px_0_rgba(255,255,255,.18),0_1px_2px_rgba(209,77,7,.35),0_4px_12px_-4px_rgba(232,89,12,.5)] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/30"
    >
      {busy ? <Spinner className="size-4" /> : children}
      {!busy && <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />}
    </button>
  );
}

export default function Auth({ setup, onDone }: { setup: boolean; onDone: () => void }) {
  return (
    <div className="min-h-full grid lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-6 py-7 sm:px-14 sm:py-8">
        <div className="flex items-center gap-2.5">
          <Logo size={28} />
          <span className="text-[16px] font-semibold tracking-tight">hostpog</span>
        </div>
        <div className="w-full max-w-[400px] my-auto py-12">{setup ? <SetupForm onDone={onDone} /> : <LoginForm onDone={onDone} />}</div>
        <div className="text-[12px] text-faint">Open source analytics, session replay and live chat. Self-hosted, your data stays on your server.</div>
      </div>
      <AuthArt />
    </div>
  );
}

function LoginForm({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEmail(email) || !password) return setError('Enter your email and password.');
    setBusy(true);
    setError('');
    try {
      await api('/api/auth/login', { body: { email, password } });
      onDone();
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="fade-up">
      <h1 className="text-[30px] font-semibold tracking-[-0.03em] leading-tight">Welcome back</h1>
      <p className="text-muted text-[15px] mt-2 mb-8">Sign in to see your visitors, replays and conversations.</p>
      <div className="space-y-4">
        <AuthField id="email" label="Email" icon={<Mail className="size-4" />} type="email" autoComplete="email" autoFocus placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <PasswordField value={password} onChange={setPassword} />
      </div>
      {error && (
        <div className="flex items-start gap-2 mt-4 text-[13px] text-bad bg-bad-50 rounded-xl px-3.5 py-2.5">
          <AlertCircle className="size-4 shrink-0 mt-px" /> {error}
        </div>
      )}
      <div className="mt-6">
        <SubmitButton busy={busy}>Sign in</SubmitButton>
      </div>
      <p className="text-[12.5px] text-muted mt-5 leading-relaxed">Forgot your password? Ask the workspace owner to re-add you from the Team page.</p>
    </form>
  );
}

function SetupForm({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [form, setForm] = useState({ name: '', email: '', password: '', projectName: '', siteUrl: '' });
  const [touched, setTouched] = useState(false);
  const [nameEdited, setNameEdited] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const errs1 = {
    name: !form.name.trim() && 'Tell us what to call you.',
    email: !isEmail(form.email) && (form.email ? "That email doesn't look right." : 'Enter your email.'),
    password: form.password.length < 8 && 'Use at least 8 characters.',
  };
  const errs2 = { projectName: !form.projectName.trim() && 'Give your website a name.' };

  const next = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (Object.values(errs1).some(Boolean)) return;
    setTouched(false);
    setStep(2);
  };

  const finish = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (errs2.projectName) return;
    setBusy(true);
    setError('');
    try {
      const siteUrl = form.siteUrl.trim() && !form.siteUrl.includes('://') ? `https://${form.siteUrl.trim()}` : form.siteUrl.trim();
      await api('/api/auth/setup', { body: { ...form, siteUrl } });
      onDone();
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="fade-up">
      <div className="flex items-center gap-2 mb-7">
        {[1, 2].map((s) => (
          <div key={s} className="flex items-center gap-2">
            <span
              className={cx(
                'size-6 rounded-full grid place-items-center text-[12px] font-semibold transition-colors',
                step > s ? 'bg-ink text-white' : step === s ? 'bg-brand text-white' : 'bg-line-2 text-muted',
              )}
            >
              {step > s ? <Check className="size-3.5" /> : s}
            </span>
            <span className={cx('text-[13px]', step === s ? 'text-ink font-medium' : 'text-muted')}>{s === 1 ? 'Your account' : 'Your website'}</span>
            {s === 1 && <span className="w-8 h-px bg-line mx-1" />}
          </div>
        ))}
      </div>

      {step === 1 ? (
        <form onSubmit={next} noValidate key="s1" className="fade-up">
          <h1 className="text-[30px] font-semibold tracking-[-0.03em] leading-tight">Create your workspace</h1>
          <p className="text-muted text-[15px] mt-2 mb-8 leading-relaxed">You'll be the owner. Invite your team once you're in.</p>
          <div className="space-y-4">
            <AuthField id="name" label="Your name" icon={<User className="size-4" />} autoComplete="name" autoFocus placeholder="Ada Lovelace" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={touched && errs1.name} hint="Visitors see your first name when you reply." />
            <AuthField id="email" label="Work email" icon={<Mail className="size-4" />} type="email" autoComplete="email" placeholder="you@company.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={touched && errs1.email} />
            <PasswordField value={form.password} onChange={(password) => setForm({ ...form, password })} showMeter error={touched && errs1.password} />
          </div>
          <div className="mt-7">
            <SubmitButton busy={false}>Continue</SubmitButton>
          </div>
        </form>
      ) : (
        <form onSubmit={finish} noValidate key="s2" className="fade-up">
          <h1 className="text-[30px] font-semibold tracking-[-0.03em] leading-tight">Which site is this for?</h1>
          <p className="text-muted text-[15px] mt-2 mb-8 leading-relaxed">We'll create your first project and the install snippet for it. You can add more sites later.</p>
          <div className="space-y-4">
            <AuthField
              id="site"
              autoFocus
              label="Website address"
              optional
              icon={<Globe className="size-4" />}
              inputMode="url"
              autoComplete="url"
              placeholder="acme.com"
              value={form.siteUrl}
              onChange={(e) => {
                const siteUrl = e.target.value;
                setForm((f) => ({ ...f, siteUrl, projectName: nameEdited ? f.projectName : nameFromUrl(siteUrl) }));
              }}
            />
            <AuthField
              id="project"
              label="Website or product name"
              icon={<span className="size-4 rounded-[5px] bg-brand-100 text-brand-600 grid place-items-center text-[10px] font-bold">{(form.projectName || 'A').charAt(0).toUpperCase()}</span>}
              placeholder="Acme"
              value={form.projectName}
              onChange={(e) => {
                setNameEdited(true);
                setForm({ ...form, projectName: e.target.value });
              }}
              error={touched && errs2.projectName}
              hint="Shown as the team name in your chat widget."
            />
          </div>
          {error && (
            <div className="flex items-start gap-2 mt-4 text-[13px] text-bad bg-bad-50 rounded-xl px-3.5 py-2.5">
              <AlertCircle className="size-4 shrink-0 mt-px" /> {error}
            </div>
          )}
          <div className="mt-7 flex gap-2.5">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="h-11 w-12 shrink-0 rounded-xl bg-panel shadow-[0_0_0_1px_var(--color-line)] grid place-items-center text-ink-2 hover:bg-hover"
              aria-label="Back"
            >
              <ArrowLeft className="size-4" />
            </button>
            <SubmitButton busy={busy}>Create workspace</SubmitButton>
          </div>
        </form>
      )}
    </div>
  );
}

function AuthArt() {
  return (
    <div className="hidden lg:flex relative overflow-hidden bg-[#1c1a17] text-[#f3efe6] p-14 flex-col justify-end">
      <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '22px 22px' }} />
      <div className="relative w-full max-w-[460px] mx-auto mb-auto mt-10 space-y-3">
        <div className="rounded-2xl bg-[#2a2723] p-4 shadow-2xl ring-1 ring-white/5">
          <div className="flex items-center gap-2 text-[12px] text-[#a8a196]">
            <span className="size-2 rounded-full bg-[#22c55e]" /> Live · Jamie is on /pricing
          </div>
          <div className="mt-3 rounded-xl bg-[#f7f6f3] h-40 overflow-hidden relative">
            <div className="absolute inset-x-4 top-4 h-3 w-1/3 rounded bg-[#e2ded5]" />
            <div className="absolute inset-x-4 top-10 h-2 w-3/4 rounded bg-[#ebe8e1]" />
            <div className="absolute left-4 top-16 h-16 w-[42%] rounded-lg bg-white ring-1 ring-[#e9e6e0]" />
            <div className="absolute right-4 top-16 h-16 w-[42%] rounded-lg bg-white ring-2 ring-[#e8590c]" />
            <svg className="absolute right-14 top-24" width="18" height="18" viewBox="0 0 24 24"><path d="M5 3l14 8-6.5 1.5L9 19z" fill="#1c1a17" stroke="#fff" strokeWidth="1.5" /></svg>
          </div>
          <div className="mt-3 h-1.5 rounded-full bg-[#3a3631] overflow-hidden"><div className="h-full w-[62%] bg-[#e8590c]" /></div>
        </div>
        <div className="flex justify-end">
          <div className="max-w-[78%] rounded-2xl rounded-br-md bg-[#e8590c] text-white px-4 py-2.5 text-[14px]">Is there a discount for annual plans?</div>
        </div>
        <div className="flex gap-2 items-end">
          <div className="size-7 rounded-full bg-[#0d9488] grid place-items-center text-[11px] font-semibold">SK</div>
          <div className="max-w-[78%] rounded-2xl rounded-bl-md bg-[#2a2723] px-4 py-2.5 text-[14px]">Yes, two months free. I can see you're on Team, want me to switch it?</div>
        </div>
      </div>
      <div className="relative max-w-[460px] mx-auto w-full">
        <div className="text-[22px] font-semibold tracking-[-0.02em] leading-snug">See what your visitor saw, then answer them while they're still on the page.</div>
        <div className="text-[14px] text-[#a8a196] mt-3">Session replay, product analytics and live chat, self-hosted in one container.</div>
      </div>
    </div>
  );
}
