/** A self-contained markdown brief the user pastes into their AI coding assistant. */
export function aiInstallPrompt({ origin, key, project }: { origin: string; key: string; project: string }) {
  const tag = `<script src="${origin}/hostpog.js" data-key="${key}" async></script>`;
  return `# Add hostpog to this website

You are helping me install hostpog (analytics, session replay and live chat) on this codebase for the project "${project}". Follow these steps in order and show me the diff before you finish.

## The script tag

\`\`\`html
${tag}
\`\`\`

Use it exactly as written. The \`data-key\` is a public project key: it can only send data, so it is safe to commit. Do not move it into a secret or an environment variable unless this repo already keeps public config that way.

## Where to add it

Add the tag **once**, in the single place that renders on every public page, as late in the page as possible (just before \`</body>\`, or with the framework's "after interactive" loading):

| Stack | Where |
| --- | --- |
| Plain HTML / server templates | The shared layout or footer template, just before \`</body>\` |
| Next.js App Router | \`app/layout.tsx\`, inside \`<body>\`, using \`next/script\` with \`strategy="afterInteractive"\` |
| Next.js Pages Router | \`pages/_app.tsx\` (or \`_document.tsx\`), using \`next/script\` with \`strategy="afterInteractive"\` |
| Vite, CRA, Vue, Svelte, Angular, Astro | \`index.html\` (or the base layout), inside \`<body>\` |
| Nuxt | \`nuxt.config.ts\` → \`app.head.script\` with \`src\`, \`'data-key'\` and \`async: true\` |
| Remix / React Router | \`app/root.tsx\`, inside \`<body>\` |
| WordPress, Webflow, Shopify, Framer | The site's "footer code" / custom code setting (tell me where to paste it, you can't edit it) |

For Next.js, keep the \`data-key\` attribute:

\`\`\`tsx
import Script from 'next/script';
<Script src="${origin}/hostpog.js" data-key="${key}" strategy="afterInteractive" />
\`\`\`

## Where NOT to add it

- **Not more than once.** No per-page or per-component copies, and not in both a layout and a page. Two copies means double events.
- **Not in admin, internal or staff-only pages** (for example \`/admin\`, back-office tools, the CMS editor) unless I ask. Those would pollute analytics and record sensitive screens.
- **Not in transactional emails, iframes, embeds or widgets** you ship to other sites.
- **Not on pages that show highly sensitive data** (payment forms hosted by you, health or banking details) unless I confirm. If such pages share the main layout, add \`class="hp-block"\` to those sections so they are excluded from recordings.
- **Not inside \`<head>\` as a blocking script.** Keep \`async\` (or \`afterInteractive\`), so it never slows page load.
- **Not behind a cookie-consent check that never fires.** If this site already gates analytics on consent, load the tag through that same mechanism and tell me.
- Do not add a second chat widget. If the site already has Intercom, Crisp, Drift, Tawk or similar, ask me before removing it.

## Identify signed-in users

Find the place where the app knows the logged-in user (after login, or where the session is loaded on the client) and add:

\`\`\`js
window.hostpog?.identify(user.id, { email: user.email, name: user.name });
\`\`\`

On logout, call:

\`\`\`js
window.hostpog?.reset();
\`\`\`

Only send fields this app already has. Never send passwords, tokens or payment data. If calls can run before the script loads, add this stub just above the script tag:

\`\`\`html
<script>
  window.hostpog = window.hostpog || [];
  ['capture','identify','reset'].forEach(function (m) {
    if (!window.hostpog[m]) window.hostpog[m] = function () { window.hostpog.push([m].concat([].slice.call(arguments))); };
  });
</script>
\`\`\`

## Optional: key events

If there are obvious conversion points (signup completed, checkout completed, plan upgraded), add one line at each, after the action succeeds:

\`\`\`js
window.hostpog?.capture('signed_up', { plan: 'pro' });
\`\`\`

Use short snake_case names. Don't add events anywhere else without asking.

## Privacy

Inputs are masked in recordings by default. Add \`class="hp-mask"\` to elements whose text should be masked and \`class="hp-block"\` to elements that should not be recorded at all.

## Check your work

1. Run the app, open a public page and confirm the chat bubble appears in the corner.
2. In the browser's network tab, look for \`POST ${origin}/api/public/ingest\` returning 200 within about 5 seconds.
3. If there's a Content Security Policy, allow \`${origin}\` in \`script-src\` and \`connect-src\` (and \`${origin.replace(/^http/, 'ws')}\` in \`connect-src\` for live chat).
4. Tell me which files you changed, and anything I need to paste somewhere you can't edit.
`;
}
