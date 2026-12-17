import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { api } from '../lib/api';
import { Logo } from '../components/Logo';
import { Button, Field, Input } from '../components/ui';

export default function Auth({ setup, onDone }: { setup: boolean; onDone: () => void }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', projectName: '', siteUrl: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(setup ? '/api/auth/setup' : '/api/auth/login', { body: form });
      onDone();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-full grid lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-8 py-8 sm:px-14">
        <div className="flex items-center gap-2.5">
          <Logo size={28} />
          <span className="text-[16px] font-semibold tracking-tight">hostpog</span>
        </div>
        <form onSubmit={submit} className="w-full max-w-[380px] my-auto py-12 fade-up">
          <h1 className="text-[28px] font-semibold tracking-[-0.025em] leading-tight">{setup ? 'Set up your workspace' : 'Welcome back'}</h1>
          <p className="text-muted text-[14.5px] mt-2 mb-8">
            {setup ? 'Create the owner account. This takes about a minute, then you get your install snippet.' : 'Sign in to see your visitors, replays and conversations.'}
          </p>
          <div className="space-y-4">
            {setup && (
              <Field label="Your name">
                <Input required autoFocus value={form.name} onChange={set('name')} placeholder="Ada Lovelace" className="[&_input]:h-10" />
              </Field>
            )}
            <Field label="Email">
              <Input required type="email" autoFocus={!setup} value={form.email} onChange={set('email')} placeholder="you@company.com" className="[&_input]:h-10" />
            </Field>
            <Field label="Password" hint={setup ? 'At least 8 characters.' : undefined}>
              <Input required type="password" minLength={setup ? 8 : undefined} value={form.password} onChange={set('password')} placeholder="••••••••" className="[&_input]:h-10" />
            </Field>
            {setup && (
              <>
                <div className="h-px bg-line my-2" />
                <Field label="Website or product name" hint="Shown as the team name in your chat widget. You can change it later.">
                  <Input required value={form.projectName} onChange={set('projectName')} placeholder="Acme" className="[&_input]:h-10" />
                </Field>
                <Field label="Website URL (optional)">
                  <Input value={form.siteUrl} onChange={set('siteUrl')} placeholder="https://acme.com" className="[&_input]:h-10" />
                </Field>
              </>
            )}
          </div>
          {error && <div className="mt-4 text-[13px] text-bad bg-bad-50 rounded-lg px-3 py-2">{error}</div>}
          <Button variant="primary" size="lg" type="submit" loading={busy} className="w-full mt-6 h-11" icon={!busy && <ArrowRight className="size-4" />}>
            {setup ? 'Create workspace' : 'Sign in'}
          </Button>
          {!setup && <p className="text-[12.5px] text-muted mt-5">Forgot your password? Ask the workspace owner to reset it from the Team page.</p>}
        </form>
        <div className="text-[12px] text-faint">Open source analytics, session replay and live chat.</div>
      </div>
      <AuthArt />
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
