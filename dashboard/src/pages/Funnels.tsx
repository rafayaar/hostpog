import { useEffect, useState } from 'react';
import { ArrowDown, Eye, Filter, Plus, Save, Sparkles, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { useApp, useAsync } from '../lib/store';
import { duration, eventLabel, num, pct } from '../lib/format';
import { Button, Card, Empty, Input, PageHeader, Segmented, Select, cx } from '../components/ui';

type Step = { type: 'event' | 'pageview'; value: string };
type Saved = { id: string; name: string; steps: Step[] };
type Result = { steps: (Step & { count: number; conversion: number; fromPrevious: number; medianTimeMs: number | null })[] };

const key = (pid: string) => `hostpog.funnels.${pid}`;

export default function Funnels() {
  const { project } = useApp();
  const [saved, setSaved] = useState<Saved[]>(() => JSON.parse(localStorage.getItem(key(project.id)) || '[]'));
  const [name, setName] = useState('Signup funnel');
  const [steps, setSteps] = useState<Step[]>([
    { type: 'pageview', value: '/' },
    { type: 'pageview', value: '/signup' },
    { type: 'event', value: 'signed_up' },
  ]);
  const [days, setDays] = useState('30');
  const [windowH, setWindowH] = useState('24');
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const names = useAsync((signal) => api<{ names: { name: string }[] }>(`/api/projects/${project.id}/event-names`, { signal }), [project.id]);

  useEffect(() => setSaved(JSON.parse(localStorage.getItem(key(project.id)) || '[]')), [project.id]);

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      setResult(await api(`/api/projects/${project.id}/funnel`, { body: { steps, days: Number(days), windowHours: Number(windowH) } }));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    run();
  }, [project.id, days, windowH]);

  const persist = (list: Saved[]) => {
    setSaved(list);
    localStorage.setItem(key(project.id), JSON.stringify(list));
  };

  const update = (i: number, s: Partial<Step>) => setSteps(steps.map((x, j) => (j === i ? { ...x, ...s } : x)));
  const first = result?.steps[0]?.count || 0;

  return (
    <div className="max-w-[1180px] mx-auto px-4 py-5 sm:px-8 sm:py-8">
      <PageHeader title="Funnels" sub="See where visitors drop off between steps, in order, per person." />
      <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-4 items-start">
        <div className="space-y-4">
          <Card className="p-4">
            <Input value={name} onChange={(e) => setName(e.target.value)} className="[&_input]:font-semibold [&_input]:shadow-none [&_input]:px-0 [&_input]:text-[15px] mb-3" />
            <div className="space-y-2">
              {steps.map((s, i) => (
                <div key={i} className="flex items-center gap-2 group">
                  <span className="w-6 text-center text-[12px] font-semibold text-muted tnum">{i + 1}</span>
                  <div className="flex-1 flex flex-col gap-1.5 bg-canvas rounded-xl p-2">
                    <div className="flex gap-1.5">
                      <Select
                        value={s.type}
                        onChange={(v) => update(i, { type: v as Step['type'] })}
                        className="h-7.5 text-[12.5px]"
                        options={[
                          { value: 'pageview', label: 'Viewed page' },
                          { value: 'event', label: 'Did event' },
                        ]}
                      />
                      <button onClick={() => steps.length > 2 && setSteps(steps.filter((_, j) => j !== i))} className="ml-auto size-7.5 grid place-items-center rounded-md text-faint hover:text-bad hover:bg-panel disabled:opacity-30" disabled={steps.length <= 2}>
                        <X className="size-3.5" />
                      </button>
                    </div>
                    <Input
                      list={s.type === 'event' ? 'event-names' : undefined}
                      value={s.value}
                      placeholder={s.type === 'pageview' ? 'URL contains, e.g. /pricing' : 'Event name'}
                      onChange={(e) => update(i, { value: e.target.value })}
                      className="[&_input]:h-7.5 [&_input]:font-mono [&_input]:text-[12.5px]"
                    />
                  </div>
                </div>
              ))}
              <datalist id="event-names">
                {names.data?.names.map((n) => (
                  <option key={n.name} value={n.name}>
                    {eventLabel(n.name)}
                  </option>
                ))}
              </datalist>
            </div>
            <div className="flex flex-wrap gap-2 mt-3 sm:pl-8">
              <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setSteps([...steps, { type: 'event', value: '' }])} disabled={steps.length >= 10}>
                Add step
              </Button>
              <div className="flex-1" />
              <Button
                size="sm"
                variant="ghost"
                icon={<Save className="size-3.5" />}
                onClick={() => persist([{ id: crypto.randomUUID(), name, steps }, ...saved.filter((f) => f.name !== name)])}
              >
                Save
              </Button>
              <Button size="sm" variant="primary" onClick={run} loading={busy}>
                Calculate
              </Button>
            </div>
          </Card>
          <Card className="p-4 space-y-3">
            <div className="text-[12.5px] font-medium text-ink-2">Date range</div>
            <Segmented value={days} onChange={setDays} options={[{ value: '7', label: '7d' }, { value: '30', label: '30d' }, { value: '90', label: '90d' }]} />
            <div className="text-[12.5px] font-medium text-ink-2 pt-1">Complete all steps within</div>
            <Segmented value={windowH} onChange={setWindowH} options={[{ value: '1', label: '1 hour' }, { value: '24', label: '1 day' }, { value: '168', label: '7 days' }]} />
          </Card>
          {saved.length > 0 && (
            <Card className="p-2">
              <div className="text-[12px] font-medium text-faint px-2 pt-1.5 pb-1">Saved funnels</div>
              {saved.map((f) => (
                <div key={f.id} className="flex items-center group">
                  <button
                    onClick={() => {
                      setName(f.name);
                      setSteps(f.steps);
                      setTimeout(run, 0);
                    }}
                    className="flex-1 flex items-center gap-2 h-8 px-2 rounded-lg text-[13px] text-left hover:bg-hover"
                  >
                    <Filter className="size-3.5 text-muted" /> {f.name} <span className="text-faint text-[12px]">{f.steps.length} steps</span>
                  </button>
                  <button onClick={() => persist(saved.filter((x) => x.id !== f.id))} className="size-7 grid place-items-center rounded-md text-faint [@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-bad" aria-label={`Delete ${f.name}`}>
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))}
            </Card>
          )}
        </div>

        <Card className="p-4 sm:p-6 lg:min-h-[420px]">
          {error && <div className="text-[13px] text-bad bg-bad-50 rounded-lg px-3 py-2 mb-4">{error}</div>}
          {!result ? null : first === 0 ? (
            <Empty icon={<Filter className="size-5" />} title="Nobody entered this funnel yet">
              No one matched step 1 in this date range. Check the first step, or widen the range.
            </Empty>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 mb-6">
                <div>
                  <div className="text-[12.5px] text-muted">Overall conversion</div>
                  <div className="text-[30px] font-semibold tracking-tight tnum">{pct(result.steps[result.steps.length - 1].conversion)}</div>
                </div>
                <div className="sm:text-right text-[12.5px] text-muted">
                  {num(result.steps[result.steps.length - 1].count)} of {num(first)} people completed every step
                </div>
              </div>
              <div className="space-y-1">
                {result.steps.map((s, i) => (
                  <div key={i}>
                    {i > 0 && (
                      <div className="flex flex-wrap items-center gap-x-3 py-2 pl-9 text-[12px] text-muted">
                        <ArrowDown className="size-3.5" />
                        <span>
                          <b className="text-ink-2 font-semibold">{pct(s.fromPrevious)}</b> continued
                        </span>
                        <span className={result.steps[i - 1].count - s.count ? 'text-bad' : ''}>{num(result.steps[i - 1].count - s.count)} dropped off</span>
                        {s.medianTimeMs != null && <span>· median {duration(s.medianTimeMs / 1000)}</span>}
                      </div>
                    )}
                    <div className="flex items-center gap-3">
                      <span className="size-6 rounded-md bg-line-2 grid place-items-center text-[12px] font-semibold tnum shrink-0">{i + 1}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-3 text-[13px] mb-1.5">
                          <span className="flex items-center gap-1.5 font-medium min-w-0">
                            {s.type === 'pageview' ? <Eye className="size-3.5 text-muted" /> : <Sparkles className="size-3.5 text-brand" />}
                            {s.type === 'pageview' ? 'Viewed' : 'Did'} <span className="font-mono text-[12.5px] truncate">{s.type === 'event' ? eventLabel(s.value) : s.value}</span>
                          </span>
                          <span className="tnum whitespace-nowrap">
                            <b>{num(s.count)}</b> <span className="text-muted">· {pct(s.conversion)}</span>
                          </span>
                        </div>
                        <div className="h-9 rounded-lg bg-line-2 overflow-hidden relative">
                          <div className={cx('h-full rounded-lg transition-all duration-500', i === 0 ? 'bg-ink' : 'bg-brand')} style={{ width: `${Math.max(s.conversion * 100, 0.5)}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

