import { useState } from 'react';
import { Bot, CheckCircle2, CircleDashed, Download, Trash2 } from 'lucide-react';
import { aiInstallPrompt } from '../lib/aiPrompt';
import { api } from '../lib/api';
import { useApp, useAsync } from '../lib/store';
import { timeAgo } from '../lib/format';
import { Button, Card, CardHeader, CopyButton, Field, Input, PageHeader, Segmented } from '../components/ui';

function Code({ code }: { code: string }) {
  return (
    <div className="relative group">
      <pre className="bg-[#1c1a17] text-[#ece6d9] rounded-xl p-4 pr-24 text-[12.5px] leading-relaxed font-mono overflow-x-auto">{code}</pre>
      <div className="absolute top-2.5 right-2.5">
        <CopyButton text={code} />
      </div>
    </div>
  );
}

export default function Install() {
  const { project, projects, updateProject, removeProject, setProjectId } = useApp();
  const [name, setName] = useState(project.name);
  const [site, setSite] = useState(project.site_url || '');
  const [flavor, setFlavor] = useState<'html' | 'npm'>('html');
  const check = useAsync((signal) => api(`/api/projects/${project.id}/events`, { signal }), [project.id]);
  const lastEvent = check.data?.events?.[0];
  const origin = location.origin;
  const snippet = `<script src="${origin}/hostpog.js" data-key="${project.public_key}" async></script>`;
  const spa = `<script>
  // Queue calls until the script loads
  window.hostpog = window.hostpog || [];
  ['capture','identify','reset'].forEach(function (m) {
    if (!window.hostpog[m]) window.hostpog[m] = function () { window.hostpog.push([m].concat([].slice.call(arguments))); };
  });
</script>
<script src="${origin}/hostpog.js" data-key="${project.public_key}" async></script>`;

  return (
    <div className="max-w-[880px] mx-auto px-4 py-5 sm:px-8 sm:py-8">
      <PageHeader title="Install & project" sub="One script gives you analytics, session replay and the chat widget." />

      <AiInstall origin={origin} projectKey={project.public_key} project={project.name} />

      <Card className="mb-4">
        <CardHeader
          title="1. Add the script"
          sub="Paste it before </body> on every page, or in your app's root layout."
          right={<Segmented size="sm" value={flavor} onChange={setFlavor} options={[{ value: 'html', label: 'HTML' }, { value: 'npm', label: 'React / SPA' }]} />}
        />
        <div className="px-5 pb-5">
          <Code code={flavor === 'html' ? snippet : spa} />
          {flavor === 'npm' && (
            <p className="text-[12.5px] text-muted mt-2">Route changes in single-page apps are tracked automatically through the History API. The stub lets you call hostpog.* before the script finishes loading.</p>
          )}
        </div>
      </Card>

      <Card className="mb-4">
        <CardHeader title="2. Identify signed-in users (optional)" sub="Put names and emails to visitors, in the inbox and in replays." />
        <div className="px-5 pb-5">
          <Code
            code={`hostpog.identify(user.id, { email: user.email, name: user.name, plan: 'pro' })

// Track anything that matters to your funnel
hostpog.capture('checkout_completed', { value: 49, currency: 'USD' })

// Control the chat from your own buttons
hostpog.chat.open()          // also: close(), toggle(), hide(), show()
hostpog.chat.send('I need help with billing')

// On logout
hostpog.reset()`}
          />
          <p className="text-[12.5px] text-muted mt-2">
            No-code option: add <code className="font-mono bg-line-2 px-1 rounded">data-hp-event="signup_clicked"</code> to any button to send that event on click.
          </p>
        </div>
      </Card>

      <Card className="mb-4 p-5 flex flex-wrap sm:flex-nowrap items-center gap-4">
        {lastEvent ? <CheckCircle2 className="size-6 text-ok shrink-0" /> : <CircleDashed className="size-6 text-faint shrink-0" />}
        <div className="flex-1 min-w-0">
          <div className="text-[14px] font-semibold">{lastEvent ? 'Installed and receiving data' : 'Waiting for the first event'}</div>
          <div className="text-[12.5px] text-muted break-words">{lastEvent ? `Last event ${timeAgo(lastEvent.ts)} from ${lastEvent.url}` : 'Load a page with the script on it, then check again.'}</div>
        </div>
        <Button variant="dark" onClick={check.reload} loading={check.loading}>
          Check again
        </Button>
      </Card>

      <Card>
        <CardHeader title="Project settings" />
        <div className="px-5 pb-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Project name">
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Website URL">
              <Input value={site} onChange={(e) => setSite(e.target.value)} placeholder="https://" />
            </Field>
          </div>
          <Field label="Project key" hint="Public by design: it only allows sending data, never reading it.">
            <div className="flex gap-2">
              <Input readOnly value={project.public_key} className="flex-1 [&_input]:font-mono" />
              <CopyButton text={project.public_key} />
            </div>
          </Field>
          <div className="flex justify-between pt-1">
            <Button
              variant="danger"
              icon={<Trash2 className="size-3.5" />}
              disabled={projects.length <= 1}
              onClick={async () => {
                if (!confirm(`Delete ${project.name} and all of its data? This cannot be undone.`)) return;
                await api(`/api/projects/${project.id}`, { method: 'DELETE' });
                removeProject(project.id);
                setProjectId(projects.find((p) => p.id !== project.id)!.id);
              }}
            >
              Delete project
            </Button>
            <Button
              variant="primary"
              disabled={name === project.name && site === (project.site_url || '')}
              onClick={async () => {
                const { project: p } = await api(`/api/projects/${project.id}`, { method: 'PATCH', body: { name, siteUrl: site } });
                updateProject(p);
              }}
            >
              Save
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

function AiInstall({ origin, projectKey, project }: { origin: string; projectKey: string; project: string }) {
  const [show, setShow] = useState(false);
  const prompt = aiInstallPrompt({ origin, key: projectKey, project });
  return (
    <Card className="mb-4 overflow-hidden">
      <div className="p-5 flex gap-4 items-start">
        <div className="size-10 rounded-xl bg-brand-50 text-brand grid place-items-center shrink-0 max-sm:hidden">
          <Bot className="size-5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[14.5px] font-semibold">Install with your AI assistant</div>
          <div className="text-[13px] text-muted mt-0.5 leading-relaxed">
            Copy this prompt into Claude Code, Cursor, Windsurf, GitHub Copilot, Codex, Gemini CLI, Lovable, Replit or any coding agent working in your website's repo. It has your script tag and key, where to add it, where not to, and how to check it worked.
          </div>
          <div className="flex flex-wrap gap-2 mt-3">
            <CopyButton text={prompt} label="Copy prompt" className="!h-8 !px-3 !text-[13px]" />
            <Button
              size="sm"
              className="!h-8"
              icon={<Download className="size-3.5" />}
              onClick={() => {
                const url = URL.createObjectURL(new Blob([prompt], { type: 'text/markdown' }));
                const a = document.createElement('a');
                a.href = url;
                a.download = 'hostpog-install.md';
                a.click();
                URL.revokeObjectURL(url);
              }}
            >
              Download .md
            </Button>
            <Button size="sm" variant="ghost" className="!h-8" onClick={() => setShow((v) => !v)}>
              {show ? 'Hide prompt' : 'Preview prompt'}
            </Button>
          </div>
        </div>
      </div>
      {show && (
        <pre className="border-t border-line-2 bg-canvas px-5 py-4 text-[12px] leading-relaxed font-mono text-ink-2 whitespace-pre-wrap max-h-[420px] overflow-y-auto scroll-thin fade-up">{prompt}</pre>
      )}
    </Card>
  );
}
