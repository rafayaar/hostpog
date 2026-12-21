import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, Monitor, Moon, Plus, RotateCcw, Smartphone, Sun, SunMoon, X } from 'lucide-react';
import { api, type WidgetSettings as W } from '../lib/api';
import { useApp } from '../lib/store';
import { Button, Field, Input, Segmented, Textarea, Toggle, cx } from '../components/ui';

const PRESETS = ['#E8590C', '#E11D48', '#DB2777', '#7C3AED', '#4F46E5', '#2563EB', '#0284C7', '#0D9488', '#16A34A', '#CA8A04', '#1C1A17', '#57534E'];

const ICONS: { value: W['launcherIcon']; svg: ReactNode }[] = [
  { value: 'chat', svg: <path fill="currentColor" d="M12 3c5.25 0 9.5 3.69 9.5 8.25S17.25 19.5 12 19.5c-.98 0-1.93-.13-2.82-.37L4.6 21.1a.6.6 0 0 1-.8-.7l.98-3.53C3.3 15.4 2.5 13.4 2.5 11.25 2.5 6.69 6.75 3 12 3Z" /> },
  {
    value: 'dots',
    svg: (
      <>
        <path fill="currentColor" d="M12 3c5.25 0 9.5 3.69 9.5 8.25S17.25 19.5 12 19.5c-.98 0-1.93-.13-2.82-.37L4.6 21.1a.6.6 0 0 1-.8-.7l.98-3.53C3.3 15.4 2.5 13.4 2.5 11.25 2.5 6.69 6.75 3 12 3Z" />
        <circle cx="8" cy="11.25" r="1.3" fill="#fff" />
        <circle cx="12" cy="11.25" r="1.3" fill="#fff" />
        <circle cx="16" cy="11.25" r="1.3" fill="#fff" />
      </>
    ),
  },
  {
    value: 'help',
    svg: (
      <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <circle cx="12" cy="12" r="9.5" />
        <path d="M9.3 9.2a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.5-2.7 4" />
        <circle cx="12" cy="17.3" r=".6" fill="currentColor" />
      </g>
    ),
  },
  {
    value: 'headset',
    svg: (
      <g fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
        <rect x="2.8" y="13.5" width="4.2" height="6" rx="1.6" />
        <rect x="17" y="13.5" width="4.2" height="6" rx="1.6" />
        <path d="M19 19.5c0 1.4-1.6 2-3.5 2H13" />
      </g>
    ),
  },
  {
    value: 'wave',
    svg: (
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7 11.5V6.8a1.4 1.4 0 0 1 2.8 0V11" />
        <path d="M9.8 10.5V5.3a1.4 1.4 0 0 1 2.8 0v5.2" />
        <path d="M12.6 10.3V6.3a1.4 1.4 0 0 1 2.8 0v5.5" />
        <path d="M15.4 9.6a1.4 1.4 0 0 1 2.8 0V14a7 7 0 0 1-7 7h-.6a6.5 6.5 0 0 1-5-2.4L3 15.4a1.5 1.5 0 0 1 2.2-2L7 15" />
      </g>
    ),
  },
];

const TABS = ['Look', 'Launcher', 'Messages', 'Behavior', 'Tracking'] as const;
type Tab = (typeof TABS)[number];

function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="py-5 border-b border-line-2 last:border-0">
      <div className="mb-3.5">
        <div className="text-[13.5px] font-semibold">{title}</div>
        {sub && <div className="text-[12.5px] text-muted mt-0.5">{sub}</div>}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function Slider({ value, onChange, min, max, step = 1, unit = 'px' }: { value: number; onChange: (v: number) => void; min: number; max: number; step?: number; unit?: string }) {
  return (
    <div className="flex items-center gap-3">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="flex-1 accent-[var(--color-brand)] h-1.5 cursor-pointer"
      />
      <span className="w-14 text-right text-[12.5px] tnum text-ink-2">
        {value}
        {unit}
      </span>
    </div>
  );
}

function Choice<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; preview: ReactNode }[] }) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx('rounded-xl p-2 text-left transition-shadow', value === o.value ? 'shadow-[0_0_0_2px_var(--color-brand)] bg-panel' : 'shadow-card bg-panel hover:shadow-pop')}
        >
          <div className="h-14 rounded-lg bg-canvas overflow-hidden mb-1.5">{o.preview}</div>
          <div className="text-[12.5px] font-medium px-0.5 flex items-center justify-between">
            {o.label}
            {value === o.value && <Check className="size-3.5 text-brand" />}
          </div>
        </button>
      ))}
    </div>
  );
}

export default function WidgetSettings() {
  const { project, updateProject, team } = useApp();
  const [w, setW] = useState<W>(project.widget);
  const [saved, setSaved] = useState<W>(project.widget);
  const [tab, setTab] = useState<Tab>('Look');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [view, setView] = useState<'edit' | 'preview'>('edit'); // below lg only one fits
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const [frameReady, setFrameReady] = useState(0);

  useEffect(() => {
    setW(project.widget);
    setSaved(project.widget);
  }, [project.id]);

  const dirty = useMemo(() => JSON.stringify(w) !== JSON.stringify(saved), [w, saved]);
  const set = <K extends keyof W>(k: K, v: W[K]) => setW((cur) => ({ ...cur, [k]: v }));

  useEffect(() => {
    const h = (e: MessageEvent) => e.origin === location.origin && e.data?.type === 'hostpog:preview-ready' && setFrameReady((n) => n + 1);
    window.addEventListener('message', h);
    return () => window.removeEventListener('message', h);
  }, []);

  useEffect(() => {
    if (!frameReady) return;
    const agents = team.map((t) => ({ id: t.id, name: t.name.split(' ')[0], avatar: t.avatar_url, online: true }));
    frame.current?.contentWindow?.postMessage({ type: 'hostpog:preview', config: { project: { name: project.name }, widget: w, agents, online: true } }, location.origin);
  }, [w, frameReady, team, project.name]);

  const save = async () => {
    setSaving(true);
    try {
      const { project: p } = await api(`/api/projects/${project.id}`, { method: 'PATCH', body: { widget: w } });
      updateProject(p);
      setSaved(p.widget);
      setW(p.widget);
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full flex flex-col lg:flex-row">
      <div className="lg:hidden shrink-0 flex items-center justify-between gap-3 px-4 py-3 bg-panel border-b border-line-2">
        <h1 className="text-[18px] font-semibold tracking-tight">Chat widget</h1>
        <Segmented value={view} onChange={setView} options={[{ value: 'edit', label: 'Edit' }, { value: 'preview', label: 'Preview' }]} />
      </div>
      <div className={cx('lg:w-[460px] flex-1 lg:flex-none min-h-0 flex flex-col lg:border-r border-line bg-panel', view === 'preview' && 'max-lg:hidden')}>
        <div className="px-4 sm:px-6 lg:pt-6">
          <h1 className="max-lg:hidden text-[20px] font-semibold tracking-tight">Chat widget</h1>
          <p className="max-lg:hidden text-[13px] text-muted mt-1">Make it feel like part of your product. Changes preview live on the right.</p>
          <div className="flex gap-1 mt-1 lg:mt-4 -mx-1 border-b border-line-2 overflow-x-auto no-scrollbar">
            {TABS.map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={cx('h-10 lg:h-9 px-2.5 text-[13px] relative shrink-0', tab === t ? 'text-ink font-medium' : 'text-muted hover:text-ink')}
              >
                {t}
                {tab === t && <span className="absolute left-2 right-2 bottom-0 h-0.5 rounded-full bg-brand" />}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto scroll-thin px-4 sm:px-6">
          {tab === 'Look' && (
            <>
              <Section title="Brand color" sub="Used for the launcher, header and visitor messages. Text color adjusts automatically for contrast.">
                <div className="flex flex-wrap gap-2">
                  {PRESETS.map((c) => (
                    <button
                      key={c}
                      onClick={() => set('brandColor', c)}
                      className={cx('size-8 rounded-full grid place-items-center transition-transform hover:scale-110', w.brandColor.toLowerCase() === c.toLowerCase() && 'ring-2 ring-offset-2 ring-ink/70')}
                      style={{ background: c }}
                      aria-label={c}
                    >
                      {w.brandColor.toLowerCase() === c.toLowerCase() && <Check className="size-4 text-white" />}
                    </button>
                  ))}
                  <label className="relative size-8 rounded-full shadow-card grid place-items-center cursor-pointer overflow-hidden" title="Custom color" style={{ background: 'conic-gradient(red, yellow, lime, aqua, blue, magenta, red)' }}>
                    <input type="color" value={w.brandColor} onChange={(e) => set('brandColor', e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer" />
                    <span className="size-5 rounded-full bg-panel grid place-items-center">
                      <Plus className="size-3" />
                    </span>
                  </label>
                </div>
                <Input value={w.brandColor} onChange={(e) => /^#[0-9a-f]{0,6}$/i.test(e.target.value) && set('brandColor', e.target.value)} className="w-32 [&_input]:font-mono" />
              </Section>

              <Section title="Theme">
                <Segmented
                  value={w.theme}
                  onChange={(v) => set('theme', v)}
                  options={[
                    { value: 'light', label: <><Sun className="size-3.5" /> Light</> },
                    { value: 'dark', label: <><Moon className="size-3.5" /> Dark</> },
                    { value: 'auto', label: <><SunMoon className="size-3.5" /> Match visitor</> },
                  ]}
                />
              </Section>

              <Section title="Header style">
                <Choice
                  value={w.headerStyle}
                  onChange={(v) => set('headerStyle', v)}
                  options={[
                    { value: 'brand', label: 'Bold', preview: <div className="h-7" style={{ background: w.brandColor }} /> },
                    { value: 'soft', label: 'Soft', preview: <div className="h-7" style={{ background: w.brandColor + '22' }} /> },
                    { value: 'minimal', label: 'Minimal', preview: <div className="h-7 bg-white border-b border-line" /> },
                  ]}
                />
              </Section>

              <Section title="Typography & shape">
                <Field label="Font">
                  <Segmented
                    value={w.font}
                    onChange={(v) => set('font', v)}
                    options={[
                      { value: 'system', label: 'System' },
                      { value: 'rounded', label: <span style={{ fontFamily: 'ui-rounded, system-ui' }}>Rounded</span> },
                      { value: 'serif', label: <span style={{ fontFamily: 'ui-serif, Georgia' }}>Serif</span> },
                    ]}
                  />
                </Field>
                <Field label="Corner roundness">
                  <Slider value={w.radius} onChange={(v) => set('radius', v)} min={0} max={28} />
                </Field>
              </Section>
            </>
          )}

          {tab === 'Launcher' && (
            <>
              <Section title="Button style">
                <Choice
                  value={w.launcherStyle}
                  onChange={(v) => set('launcherStyle', v)}
                  options={[
                    { value: 'circle', label: 'Bubble', preview: <div className="h-full flex items-end justify-end p-2"><span className="size-8 rounded-full" style={{ background: w.brandColor }} /></div> },
                    { value: 'pill', label: 'Bubble with label', preview: <div className="h-full flex items-end justify-end p-2"><span className="h-8 w-24 rounded-full" style={{ background: w.brandColor }} /></div> },
                  ]}
                />
                {w.launcherStyle === 'pill' && (
                  <Field label="Label">
                    <Input value={w.launcherLabel} maxLength={30} onChange={(e) => set('launcherLabel', e.target.value)} />
                  </Field>
                )}
              </Section>
              <Section title="Icon">
                <div className="flex gap-2 flex-wrap">
                  {ICONS.map((i) => (
                    <button
                      key={i.value}
                      onClick={() => set('launcherIcon', i.value)}
                      className={cx('size-12 rounded-xl grid place-items-center transition-shadow', w.launcherIcon === i.value ? 'shadow-[0_0_0_2px_var(--color-brand)]' : 'shadow-card hover:shadow-pop')}
                      style={{ color: w.brandColor }}
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24">{i.svg}</svg>
                    </button>
                  ))}
                  <button
                    onClick={() => set('launcherIcon', 'custom')}
                    className={cx('h-12 px-3 rounded-xl text-[12.5px] font-medium transition-shadow', w.launcherIcon === 'custom' ? 'shadow-[0_0_0_2px_var(--color-brand)]' : 'shadow-card hover:shadow-pop')}
                  >
                    Your image
                  </button>
                </div>
                {w.launcherIcon === 'custom' && (
                  <Field label="Image URL" hint="A square PNG or SVG with a transparent background works best.">
                    <Input value={w.launcherIconUrl} placeholder="https://…/logo.svg" onChange={(e) => set('launcherIconUrl', e.target.value)} />
                  </Field>
                )}
              </Section>
              <Section title="Size & position">
                <Field label="Button size">
                  <Slider value={w.launcherSize} onChange={(v) => set('launcherSize', v)} min={48} max={72} />
                </Field>
                <Field label="Corner">
                  <Segmented
                    value={w.position}
                    onChange={(v) => set('position', v)}
                    options={[
                      { value: 'left', label: 'Bottom left' },
                      { value: 'right', label: 'Bottom right' },
                    ]}
                  />
                </Field>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Side spacing">
                    <Slider value={w.offsetX} onChange={(v) => set('offsetX', v)} min={0} max={80} />
                  </Field>
                  <Field label="Bottom spacing">
                    <Slider value={w.offsetY} onChange={(v) => set('offsetY', v)} min={0} max={120} />
                  </Field>
                </div>
              </Section>
            </>
          )}

          {tab === 'Messages' && (
            <>
              <Section title="Header">
                <Field label="Team name">
                  <Input value={w.teamName} maxLength={40} onChange={(e) => set('teamName', e.target.value)} />
                </Field>
                <Field label="Greeting">
                  <Input value={w.title} maxLength={60} onChange={(e) => set('title', e.target.value)} />
                </Field>
                <Field label="Intro text">
                  <Textarea rows={2} value={w.subtitle} maxLength={160} onChange={(e) => set('subtitle', e.target.value)} />
                </Field>
                <Field label="Reply time" hint="Shown next to the online dot.">
                  <Input value={w.replyTime} maxLength={60} onChange={(e) => set('replyTime', e.target.value)} />
                </Field>
              </Section>
              <Section title="Conversation">
                <Field label="Welcome message" hint="The first message every visitor sees, sent from your team.">
                  <Textarea rows={2} value={w.welcomeMessage} maxLength={500} onChange={(e) => set('welcomeMessage', e.target.value)} />
                </Field>
                <Field label="Away message" hint="Shown when nobody on your team has the dashboard open.">
                  <Textarea rows={2} value={w.offlineMessage} maxLength={300} onChange={(e) => set('offlineMessage', e.target.value)} />
                </Field>
                <Field label="Input placeholder">
                  <Input value={w.inputPlaceholder} maxLength={60} onChange={(e) => set('inputPlaceholder', e.target.value)} />
                </Field>
              </Section>
              <Section title="Team avatars" sub="By default the widget shows your teammates' photos, with whoever is online first.">
                <Toggle label="Show team avatars" checked={w.showAgentAvatars} onChange={(v) => set('showAgentAvatars', v)} />
                <Field label="Custom avatar images (optional)" hint="Replace teammate photos with up to three image URLs.">
                  <div className="space-y-2">
                    {w.customAvatars.map((url, i) => (
                      <div key={i} className="flex gap-2">
                        <Input
                          className="flex-1"
                          value={url}
                          placeholder="https://…/photo.jpg"
                          onChange={(e) => set('customAvatars', w.customAvatars.map((u, j) => (j === i ? e.target.value : u)))}
                        />
                        <Button variant="ghost" icon={<X className="size-4" />} onClick={() => set('customAvatars', w.customAvatars.filter((_, j) => j !== i))} />
                      </div>
                    ))}
                    {w.customAvatars.length < 3 && (
                      <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => set('customAvatars', [...w.customAvatars, ''])}>
                        Add image
                      </Button>
                    )}
                  </div>
                </Field>
              </Section>
            </>
          )}

          {tab === 'Behavior' && (
            <>
              <Section title="Ask for email" sub="So you can follow up after the visitor leaves.">
                <Segmented
                  value={w.emailCapture}
                  onChange={(v) => set('emailCapture', v)}
                  options={[
                    { value: 'off', label: 'Never' },
                    { value: 'after', label: 'After first message' },
                    { value: 'before', label: 'Before chatting' },
                  ]}
                />
              </Section>
              <Section title="Proactive message" sub="Pop a friendly message above the launcher after a visitor has been on the page for a while.">
                <Toggle label="Send a proactive message" checked={w.proactive.enabled} onChange={(v) => set('proactive', { ...w.proactive, enabled: v })} />
                {w.proactive.enabled && (
                  <>
                    <Field label="Message">
                      <Textarea rows={2} value={w.proactive.message} maxLength={200} onChange={(e) => set('proactive', { ...w.proactive, message: e.target.value })} />
                    </Field>
                    <Field label="Show after">
                      <Slider value={w.proactive.delay} onChange={(v) => set('proactive', { ...w.proactive, delay: v })} min={0} max={60} unit="s" />
                    </Field>
                  </>
                )}
              </Section>
              <Section title="Details">
                <Toggle label="Widget enabled" hint="Turn off to keep analytics and replays but hide chat." checked={w.enabled} onChange={(v) => set('enabled', v)} />
                <Toggle label="Sound on new message" checked={w.sound} onChange={(v) => set('sound', v)} />
                <Toggle label="Hide on phones" hint="Analytics still run on mobile." checked={w.hideOnMobile} onChange={(v) => set('hideOnMobile', v)} />
                <Toggle label="Show “Powered by hostpog”" checked={w.showBranding} onChange={(v) => set('showBranding', v)} />
              </Section>
            </>
          )}

          {tab === 'Tracking' && (
            <Section title="Analytics & privacy" sub="These apply to the same script, so you only ever install one tag.">
              <Toggle label="Record sessions" hint="Capture replays of what visitors see and do." checked={w.recordSessions} onChange={(v) => set('recordSessions', v)} />
              <Toggle label="Mask everything typed into inputs" hint="Passwords are always masked. Add class hp-mask or hp-block to hide any element." checked={w.maskAllInputs} onChange={(v) => set('maskAllInputs', v)} />
              <Toggle label="Capture clicks automatically" hint="Records clicks on links and buttons as $click events." checked={w.autocaptureClicks} onChange={(v) => set('autocaptureClicks', v)} />
            </Section>
          )}
        </div>

        <div className={cx('shrink-0 px-4 sm:px-6 py-3 lg:py-3.5 border-t border-line flex items-center gap-2 transition-colors', dirty ? 'bg-brand-50/70' : 'bg-panel')}>
          <span className="text-[12.5px] text-muted flex-1">{dirty ? 'You have unsaved changes' : justSaved ? 'Saved. Live on your site within 30 seconds.' : 'All changes saved'}</span>
          {dirty && (
            <Button variant="ghost" icon={<RotateCcw className="size-3.5" />} onClick={() => setW(saved)}>
              Discard
            </Button>
          )}
          <Button variant="primary" disabled={!dirty} loading={saving} onClick={save}>
            Save changes
          </Button>
        </div>
      </div>

      <div className={cx('flex-1 min-w-0 min-h-0 flex flex-col', view === 'edit' && 'max-lg:hidden')}>
        <div className="max-lg:hidden h-14 shrink-0 flex items-center justify-between px-6">
          <div className="text-[13px] text-muted">Live preview</div>
          <Segmented
            size="sm"
            value={device}
            onChange={setDevice}
            options={[
              { value: 'desktop', label: <><Monitor className="size-3.5" /> Desktop</> },
              { value: 'mobile', label: <><Smartphone className="size-3.5" /> Phone</> },
            ]}
          />
        </div>
        <div className="flex-1 min-h-0 p-4 lg:px-6 lg:pb-6 lg:pt-0 flex items-center justify-center">
          <div
            className={cx('bg-panel shadow-pop overflow-hidden transition-all duration-300', device === 'mobile' ? 'w-[390px] h-[780px] max-h-full rounded-[38px] ring-[10px] ring-ink' : 'w-full h-full rounded-2xl')}
          >
            <iframe key={device} ref={frame} src="/widget-preview.html" title="Widget preview" className="size-full" />
          </div>
        </div>
      </div>
    </div>
  );
}
