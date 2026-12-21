import { useEffect, useState } from 'react';
import { BellRing, Check, LayoutGrid, Share, Smartphone, SquarePlus } from 'lucide-react';
import { api } from '../lib/api';
import { useApp, useAsync } from '../lib/store';
import { timeAgo } from '../lib/format';
import { canPush, currentSubscription, isInstalled, isIOS, turnOnPush } from '../lib/push';
import template from '../lib/scriptableWidget.js?raw';
import { Button, Card, CardHeader, CopyButton, PageHeader, Skeleton, Toggle } from '../components/ui';

type Device = { id: string; endpoint: string; label: string; messages: boolean; visitors: boolean; created_at: string };
type WidgetKey = { id: string; project: string; created_at: string; last_used_at: string | null };
type Info = { publicKey: string | null; devices: Device[]; widgetKeys: WidgetKey[] };

export default function Phone() {
  const { project } = useApp();
  const info = useAsync<Info>((signal) => api('/api/phone', { signal }), []);
  const d = info.data;
  const [here, setHere] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [script, setScript] = useState('');

  useEffect(() => {
    currentSubscription().then((s) => setHere(s?.endpoint ?? null));
  }, []);

  const run = async (fn: () => Promise<unknown>, done = '') => {
    setBusy(true);
    setError('');
    setNote('');
    try {
      await fn();
      setNote(done);
    } catch (e: any) {
      setError(e.message || 'That did not work');
    } finally {
      setBusy(false);
      info.reload();
    }
  };

  const on = !!d?.devices.some((x) => x.endpoint === here);

  return (
    <div className="max-w-[760px] mx-auto px-4 md:px-8 py-6 md:py-8">
      <PageHeader title="Phone" sub="Know when a visitor writes, also when hostpog is closed." />

      <Card className="mb-4">
        <CardHeader title="Notifications" sub="Works on iPhone, Android and computers. Each device is turned on by itself." />
        <div className="px-5 pb-5">
          {isIOS && !isInstalled ? (
            <ol className="space-y-3 text-[13.5px] text-ink-2">
              <Step n={1}>
                In Safari, tap <Share className="inline size-4 -mt-1" /> Share, then <SquarePlus className="inline size-4 -mt-1" /> <b>Add to Home Screen</b>.
              </Step>
              <Step n={2}>Open hostpog from its new icon and sign in.</Step>
              <Step n={3}>
                Open this page there and tap <b>Turn on notifications</b>.
              </Step>
            </ol>
          ) : !canPush ? (
            <p className="text-[13.5px] text-muted">This browser can't receive notifications. On an iPhone, open this page in Safari and add it to your Home Screen.</p>
          ) : !d ? (
            <Skeleton className="h-9 w-44" />
          ) : (
            !on && (
              <Button
                variant="primary"
                size="lg"
                loading={busy}
                disabled={!d.publicKey}
                icon={<BellRing className="size-4" />}
                onClick={() => run(async () => setHere(await turnOnPush(d.publicKey!)), 'Notifications are on. Send a test to check.')}
              >
                Turn on notifications
              </Button>
            )
          )}

          {!!d?.devices.length && (
            <div className="mt-4 first:mt-0 space-y-3">
              {d.devices.map((x) => (
                <div key={x.id} className="rounded-xl border border-line-2 p-4">
                  <div className="flex items-center gap-2 text-[13.5px] font-medium">
                    <Smartphone className="size-4 text-muted" />
                    <span className="flex-1 truncate">
                      {x.label}
                      {x.endpoint === here && <span className="text-muted font-normal"> (this device)</span>}
                    </span>
                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => api(`/api/push/${x.id}/test`, { method: 'POST' }), 'Test sent.')}>
                      Send test
                    </Button>
                    <Button size="sm" variant="ghost" className="text-bad" disabled={busy} onClick={() => run(() => api(`/api/push/${x.id}`, { method: 'DELETE' }))}>
                      Remove
                    </Button>
                  </div>
                  <div className="mt-2">
                    <Toggle
                      label="New messages"
                      hint="Each time a visitor writes in the chat."
                      checked={x.messages}
                      onChange={(messages) => run(() => api(`/api/push/${x.id}`, { method: 'PATCH', body: { messages } }))}
                    />
                    <Toggle
                      label="Visitors on the site"
                      hint="At most one alert every 5 minutes, and once per person in 30 minutes."
                      checked={x.visitors}
                      onChange={(visitors) => run(() => api(`/api/push/${x.id}`, { method: 'PATCH', body: { visitors } }))}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
          {error && <p className="text-[12.5px] text-bad mt-3">{error}</p>}
          {note && !error && (
            <p className="text-[12.5px] text-ok mt-3 flex items-center gap-1">
              <Check className="size-3.5" /> {note}
            </p>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader title="iPhone widget" sub="Visitors online, unread chats and today's visits on your Home Screen or Lock Screen." />
        <div className="px-5 pb-5">
          <ol className="space-y-3 text-[13.5px] text-ink-2">
            <Step n={1}>
              On your iPhone, install the free app{' '}
              <a className="text-brand-600 underline" href="https://apps.apple.com/app/scriptable/id1405459188" target="_blank" rel="noreferrer">
                Scriptable
              </a>
              .
            </Step>
            <Step n={2}>
              <span className="block mb-2">
                Create the script for <b>{project.name}</b> and copy it. It has its own key that can only read what the widget shows.
              </span>
              {script ? (
                <CopyButton text={script} label="Copy script" />
              ) : (
                <Button
                  size="sm"
                  loading={busy}
                  icon={<LayoutGrid className="size-3.5" />}
                  onClick={() =>
                    run(async () => {
                      const { key } = await api<{ key: string }>('/api/widget-keys', { body: { projectId: project.id } });
                      setScript(template.replace('__HOST__', location.origin).replace('__KEY__', key));
                    })
                  }
                >
                  Create script
                </Button>
              )}
              {script && <span className="block mt-2 text-[12.5px] text-muted">Copy it now. The key is shown only once.</span>}
            </Step>
            <Step n={3}>In Scriptable, tap + and paste it. Name it hostpog.</Step>
            <Step n={4}>Hold your Home Screen, tap Edit, Add Widget, Scriptable. Then hold the new widget, tap Edit Widget and choose hostpog.</Step>
          </ol>
          <p className="text-[12.5px] text-muted mt-4">iOS decides when a widget refreshes, so it can be some minutes behind. It shows the time of its numbers.</p>

          {!!d?.widgetKeys.length && (
            <div className="mt-4 border-t border-line-2 pt-3">
              {d.widgetKeys.map((k) => (
                <div key={k.id} className="flex items-center gap-2 py-1 text-[13px]">
                  <span className="flex-1 min-w-0 truncate">
                    {k.project} <span className="text-muted">· {k.last_used_at ? `last used ${timeAgo(k.last_used_at)}` : 'not used yet'}</span>
                  </span>
                  <Button size="sm" variant="ghost" className="text-bad" disabled={busy} onClick={() => run(async () => (await api(`/api/widget-keys/${k.id}`, { method: 'DELETE' }), setScript('')))}>
                    Remove key
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="size-5.5 shrink-0 rounded-full bg-line-2 grid place-items-center text-[12px] font-semibold text-ink-2">{n}</span>
      <div className="min-w-0 flex-1 pt-px">{children}</div>
    </li>
  );
}
