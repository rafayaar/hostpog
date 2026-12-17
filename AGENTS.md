# hostpog setup guide for AI agents

This file is for AI coding assistants (Claude, Cursor, Copilot, Codex and others) that are helping someone install hostpog. Follow it in order. Every step has a command and a way to check that it worked.

hostpog is self-hosted analytics, session replay and live chat. It is one Node app plus Postgres, shipped as Docker Compose. A website uses it by adding one `<script>` tag.

## What to ask the user first

Ask only what you can't detect yourself:

1. **Where should hostpog run?** On this machine to try it out, on a server they own (VPS), or on Render, Railway or Fly.
2. **For a server: which domain?** For example `hostpog.example.com`. Its DNS A record must point at the server before HTTPS works.
3. **Which website should get the tracking script?** If it's a repo you can open, you can add the script for them (step 4).

Don't ask for a password or secret: the setup script generates them.

## Rules

- Never commit `.env`. It holds `SECRET_KEY` and the database password, and it is already in `.gitignore`.
- Don't print the values in `.env` back to the user.
- The user creates their own dashboard account in the browser (step 3). Don't create it for them unless they ask, and never pick a password for them.
- Prefer the commands below over guessing. If one fails, read the error and the troubleshooting table at the end before trying something else.

## 1. Requirements

```bash
docker --version          # needs Docker 24+
docker compose version    # needs Compose v2.24+ for the HTTPS override
git --version
```

If Docker is missing, tell the user to install Docker Desktop (Mac or Windows) or Docker Engine (Linux: https://docs.docker.com/engine/install/), then continue.

## 2. Install and start

```bash
git clone https://github.com/rafayaar/hostpog.git
cd hostpog
./scripts/setup.sh
```

`setup.sh` creates `.env` with a random `SECRET_KEY` and `POSTGRES_PASSWORD`. If `.env` already exists, it leaves it alone. On Windows without a POSIX shell, copy `.env.example` to `.env` and set `SECRET_KEY` to a random string of 64 characters or more.

Then pick one of the following.

**A. Local, to try it out**

```bash
docker compose up -d
```

**B. Your own server, with automatic HTTPS**

```bash
echo "DOMAIN=hostpog.example.com" >> .env     # use the user's real domain
docker compose -f docker-compose.yml -f docker-compose.https.yml up -d
```

Ports 80 and 443 must be open. Caddy gets the certificate automatically.

**C. Render**

The repo has a `render.yaml` blueprint. The user picks **New → Blueprint** in Render and selects their fork. Render creates the database and a `SECRET_KEY`. Nothing else to configure.

**D. Railway, Fly.io or any platform that runs Docker**

Deploy the repo's `Dockerfile`, add a Postgres database, and set two variables: `DATABASE_URL` (the database connection string) and `SECRET_KEY` (random, 64+ characters). The platform's `PORT` is picked up automatically.

### Check that it's running

```bash
curl -s http://localhost:8080/health      # expect {"ok":true}
docker compose ps                         # app and db should be "running" / "healthy"
docker compose logs app --tail 30         # expect "hostpog is running on http://localhost:8080"
```

For a server, use `https://<domain>/health` instead.

## 3. First login (the user does this)

Tell the user to open the dashboard (`http://localhost:8080` or `https://<domain>`). The first visit shows **Set up your workspace**. They enter their name, email, a password and their website name. This creates the owner account and the first project.

To check the whole flow right away, they can open `/demo` (for example `http://localhost:8080/demo`). It's a sample site already connected to their first project: clicking around and opening the chat there fills the dashboard with a replay, events and a conversation.

## 4. Add the script to the user's website

The snippet is on the dashboard's **Install & project** page. It looks like this:

```html
<script src="https://HOSTPOG_URL/hostpog.js" data-key="PROJECT_KEY" async></script>
```

- `HOSTPOG_URL` is where hostpog runs, for example `hostpog.example.com` or `localhost:8080`.
- `PROJECT_KEY` starts with `pk_`. Ask the user to copy it from **Install & project**. It is public by design: it can only send data, never read it.

Put the script on every page, ideally just before `</body>` or in the root layout. It turns on analytics, session replay and the chat widget. Single-page app route changes are tracked automatically.

**Plain HTML or server templates:** paste the tag into the shared layout or footer template.

**Next.js (App Router):** in `app/layout.tsx`

```tsx
import Script from 'next/script';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Script src="https://HOSTPOG_URL/hostpog.js" data-key="PROJECT_KEY" strategy="afterInteractive" />
      </body>
    </html>
  );
}
```

**Next.js (Pages Router):** put the same `<Script>` in `pages/_app.tsx`.

**Vite, Create React App, Vue, Svelte or Angular:** add the `<script>` tag to `index.html` inside `<body>`.

**Nuxt:** in `nuxt.config.ts`

```ts
export default defineNuxtConfig({
  app: { head: { script: [{ src: 'https://HOSTPOG_URL/hostpog.js', 'data-key': 'PROJECT_KEY', async: true }] } },
});
```

**WordPress, Webflow, Shopify, Framer:** paste the tag into the site's custom code or footer code setting.

### Identify signed-in users (recommended)

Wherever the app knows the logged-in user (after login, or when the session loads), add:

```js
window.hostpog?.identify(user.id, { email: user.email, name: user.name });
```

On logout:

```js
window.hostpog?.reset();
```

If `hostpog.*` might be called before the script has loaded, add this stub above the script tag. It queues the calls:

```html
<script>
  window.hostpog = window.hostpog || [];
  ['capture', 'identify', 'reset'].forEach(function (m) {
    if (!window.hostpog[m]) window.hostpog[m] = function () { window.hostpog.push([m].concat([].slice.call(arguments))); };
  });
</script>
```

### Other API calls

```js
hostpog.capture('checkout_completed', { value: 49 });  // custom event
hostpog.chat.open();      // also close(), toggle(), hide(), show()
hostpog.chat.send('Hi');  // open the chat and send a message as the visitor
```

No code needed: `data-hp-event="signup_clicked"` on any element sends that event when it's clicked. The class `hp-block` hides an element from recordings, and `hp-mask` masks its text. Inputs are masked by default.

### Check that the website is connected

Load a page of the website in a browser, then either:

- ask the user to open **Install & project** in the dashboard and click **Check again** (it should say "Installed and receiving data"), or
- check the browser's network tab for a `POST` to `/api/public/ingest` returning 200 within about 5 seconds.

The chat bubble should appear in the corner. Its look is configured in the dashboard under **Chat widget**, not in code.

## 5. Updating

```bash
cd hostpog
git pull
docker compose up -d --build
# with HTTPS: docker compose -f docker-compose.yml -f docker-compose.https.yml up -d --build
```

Database migrations run automatically when the app starts.

## Configuration reference

All settings live in `.env`.

| Variable | Default | Notes |
| --- | --- | --- |
| `SECRET_KEY` | required | Signs dashboard logins. Changing it signs everyone out. |
| `POSTGRES_PASSWORD` | `hostpog` | Bundled database password. Set it before the first start: changing it later needs a database reset. |
| `PORT` | `8080` | Port published on the host. |
| `RECORDING_RETENTION_DAYS` | `30` | Older recordings are deleted hourly. `0` keeps them forever. |
| `DOMAIN` | none | Only for `docker-compose.https.yml`. |
| `COOKIE_SECURE` | `auto` | `true` forces secure cookies. |
| `DATABASE_URL` | set by Compose | Only set it yourself for external Postgres or local development. |

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Set SECRET_KEY in .env` when starting | Run `./scripts/setup.sh`, or add `SECRET_KEY=...` to `.env`. |
| Port 8080 already in use | Set `PORT=8090` (or any free port) in `.env`, then `docker compose up -d`. |
| `waiting for postgres...` keeps repeating | Run `docker compose logs db`. If `POSTGRES_PASSWORD` changed after the first start, either restore the old value or reset the data with `docker compose down -v` (this deletes all hostpog data, so ask the user first). |
| HTTPS certificate fails | DNS for `DOMAIN` must point at this server and ports 80/443 must be reachable. Check with `docker compose logs caddy`. |
| No chat bubble on the website | Open the browser console. A 404 from `/api/public/config` means the `data-key` is wrong. Also check the widget is enabled under **Chat widget → Behavior**. |
| Chat or visitor presence doesn't update live | A reverse proxy in front of hostpog must pass WebSocket upgrades for `/ws/*`. Caddy does this already. For nginx, add `proxy_http_version 1.1; proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade";`. |
| Blank replays | The page needs time to send its first snapshot. Wait 5–10 seconds after loading the page, and check **Chat widget → Tracking → Record sessions** is on. |
| The user forgot their password | Another owner or admin can remove and re-add them from **Team**. If they are the only owner, see the next row. |
| Need to reset the owner password with no other admin | `docker compose exec db psql -U hostpog -c "delete from users"` removes every account but keeps all data. The next dashboard visit shows the setup screen again. Ask the user before running it. |

## For agents changing the code

- `server/`: Fastify API, WebSockets, Postgres migrations (`server/src/db.ts`, append-only).
- `tracker/`: the embeddable `hostpog.js` and the chat widget (`tracker/src/chat/`), built with esbuild.
- `dashboard/`: React + Vite + Tailwind.
- Local development: `npm install`, `cp .env.example .env`, `npm run dev`. The dashboard runs at http://localhost:5173 and the API at :8080.
- Before committing: `npm run typecheck` and `npm run build`.
