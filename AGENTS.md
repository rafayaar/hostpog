# hostpog setup guide for AI agents

This file is for AI coding assistants (Claude Code, Cursor, Windsurf, GitHub Copilot, OpenAI Codex, Gemini CLI, Cline, Aider, Replit, Lovable, Bolt, v0 and others) that are helping someone install hostpog. Follow it in order. Every step has a command and a way to check that it worked.

hostpog is self-hosted analytics, session replay and live chat. It is one Node app plus Postgres, shipped as Docker Compose. A website uses it by adding one `<script>` tag.

## What to ask the user first

Ask only what you can't detect yourself:

1. **Where should hostpog run?** Most people try it on their own computer first (option A), then put it on their server. Recommend that order unless they say otherwise. Servers: their own (VPS), or Render, Railway or Fly.
2. **For a server: which domain?** For example `admin-chat.xyz.com`. Its DNS A record must point at the server before HTTPS works.
3. **Does that server already run a website?** If Nginx, Caddy or Apache already uses ports 80/443, use option B2 (behind their existing web server). You can check this yourself on the server.
4. **Which website should get the tracking script?** If it's a repo you can open, you can add the script for them (step 4).

Don't ask for a password or secret: hostpog generates its own.

## Rules

- No `.env` is needed. hostpog generates its `SECRET_KEY` on first start and stores it in the database. Create `.env` only to change a default (see the configuration reference).
- Never commit `.env` if one exists, and don't print its values back to the user. It is already in `.gitignore`.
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
```

There is nothing to configure first: the login secret is generated on first start. Pick one of the following.

**A. Local, to try it out (recommended first)**

```bash
docker compose up -d
```

The dashboard is at http://localhost:8080. The user's app can run on any other local port (`localhost:3000`, `:5173`…): the tag points at `http://localhost:8080` and cross-origin requests are allowed. Once it works locally, go live with B or B2 and swap the tag (see step 4).

**B. Your own server, with automatic HTTPS**

```bash
echo "DOMAIN=hostpog.example.com" >> .env     # use the user's real domain
docker compose -f docker-compose.yml -f docker-compose.https.yml up -d
```

Ports 80 and 443 must be open. Caddy gets the certificate automatically.

**B2. The same server as the user's existing website (most common)**

Use this instead of B when ports 80/443 are already taken (`sudo ss -tlnp | grep -E ':(80|443) '` shows a process). Say the app runs at `xyz.com` on a server, and the user wants hostpog at `admin-chat.xyz.com` on that same server. Their web server (Nginx, Caddy, Apache) already owns ports 80 and 443, so hostpog runs on a private port and their web server forwards the subdomain to it.

1. In their DNS, add an A record for `admin-chat.xyz.com` pointing at the same IP as `xyz.com`.
2. On the server, start hostpog so it only listens locally:

```bash
git clone https://github.com/rafayaar/hostpog.git && cd hostpog
echo "BIND_ADDRESS=127.0.0.1" >> .env      # reachable only through their web server
docker compose up -d                        # listens on 127.0.0.1:8080
```

If port 8080 is taken, also add `PORT=8090` (or any free port) to `.env` and use that port below.

3. Add the subdomain to their web server.

**Nginx.** Save this as `/etc/nginx/sites-available/hostpog`:

```nginx
server {
    listen 80;
    server_name admin-chat.xyz.com;
    client_max_body_size 20m;                 # session recordings send large batches

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;   # live chat uses WebSockets
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 1h;
    }
}
```

Then turn it on and get a certificate:

Don't overwrite an existing file. Check `ls /etc/nginx/sites-enabled/` and ask before reloading a web server that serves the user's live site.

```bash
sudo ln -s /etc/nginx/sites-available/hostpog /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d admin-chat.xyz.com
```

**Caddy.** Add this to your Caddyfile, then run `sudo systemctl reload caddy`. Caddy handles HTTPS and WebSockets by itself:

```caddy
admin-chat.xyz.com {
    reverse_proxy 127.0.0.1:8080
}
```

If their Caddy or Nginx runs inside Docker, `127.0.0.1` means its own container. Use the host's Docker IP instead (usually `172.17.0.1`), and leave `BIND_ADDRESS` unset.

**Any other proxy** (Apache, Traefik, a load balancer): forward the subdomain to hostpog's port, allow WebSocket upgrades on `/ws/`, pass `X-Forwarded-Proto`, and allow request bodies up to 20 MB.

4. The user opens `https://admin-chat.xyz.com` and creates their account (step 3). Then add the script tag from **Install & project** to `xyz.com`. The tag points at `admin-chat.xyz.com`, so data from `xyz.com` lands there.

**C. Render**

The repo has a `render.yaml` blueprint. The user picks **New → Blueprint** in Render and selects their fork. Render creates the database and a `SECRET_KEY`. Nothing else to configure.

**D. Railway, Fly.io or any platform that runs Docker**

Deploy the repo's `Dockerfile`, add a Postgres database, and set `DATABASE_URL` (the database connection string). `SECRET_KEY` is optional: without it, one is generated and stored in the database. The platform's `PORT` is picked up automatically.

### Check that it's running

```bash
curl -s http://localhost:8080/health      # expect {"ok":true}
docker compose ps                         # app and db should be "running" / "healthy"
docker compose logs app --tail 30         # expect "hostpog is running on http://localhost:8080"
```

For a server, use `https://<domain>/health` instead.

## 3. First login (the user does this)

Tell the user to open the dashboard (`http://localhost:8080` or `https://<domain>`). The first visit shows **Set up your workspace**. They enter their name, email, a password and their website name. This creates the owner account and the first project.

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

### Local first, then live

The tag for a local hostpog points at `http://localhost:8080` and has a local `pk_` key. The live install has a different URL and key. If the app has environment variables, keep them there so each environment gets the right tag, for example in Next.js:

```tsx
<Script src={`${process.env.NEXT_PUBLIC_HOSTPOG_URL}/hostpog.js`} data-key={process.env.NEXT_PUBLIC_HOSTPOG_KEY} strategy="afterInteractive" />
```

with `NEXT_PUBLIC_HOSTPOG_URL=http://localhost:8080` locally and `https://admin-chat.xyz.com` in production. Otherwise, replace the tag when going live.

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

To leave the site's own team out of recordings and notifications, open the person under **People** and click **Mark as team**. Visitors who sign in with the email of a dashboard user are marked automatically.

### Check that the website is connected

Load a page of the website in a browser, then either:

- ask the user to open **Install & project** in the dashboard and click **Check again** (it should say "Installed and receiving data"), or
- check the browser's network tab for a `POST` to `/api/public/ingest` returning 200 within about 5 seconds.

The chat bubble should appear in the corner. Its look is configured in the dashboard under **Chat widget**, not in code.

## Phone notifications and iPhone widget (optional)

The dashboard's **Phone** page sets up both. The user does this on their phone; hostpog must run on HTTPS (localhost also works for a test on the same computer).

- **Notifications:** on an iPhone (iOS 16.4 or later) the dashboard must first be added to the Home Screen from Safari and opened from there. Then **Phone → Turn on notifications**. The server must be able to reach the push services (`*.push.apple.com`, `fcm.googleapis.com`, `*.push.services.mozilla.com`, `*.notify.windows.com`). Its key pair is generated on first start and kept in the database: keep the database, or every device has to turn notifications on again.
- **Widget:** **Phone → Create script** gives a script for the free app Scriptable. The script holds a key that can only read `GET /api/widget` (visitors online, unread chats, today's visits) for one project. Remove the key on the same page to switch it off. Never commit the script or paste it anywhere public.

## 5. Updating

```bash
cd hostpog
git pull
docker compose up -d --build
# with HTTPS: docker compose -f docker-compose.yml -f docker-compose.https.yml up -d --build
```

Database migrations run automatically when the app starts.

## Configuration reference

All settings are optional. To change one, put it in a `.env` file next to `docker-compose.yml` (copy `.env.example`), then run `docker compose up -d` again.

| Variable | Default | Notes |
| --- | --- | --- |
| `SECRET_KEY` | generated | Signs dashboard logins. Generated on first start and kept in the database. Setting it yourself overrides that; changing it signs everyone out. |
| `POSTGRES_PASSWORD` | `hostpog` | Bundled database password. The database isn't exposed outside Docker. To use a random one, run `./scripts/setup.sh` before the first start: changing it later needs a database reset. |
| `PORT` | `8080` | Port published on the host. |
| `BIND_ADDRESS` | `0.0.0.0` | Set `127.0.0.1` when another web server on the same machine forwards to hostpog. |
| `RECORDING_RETENTION_DAYS` | `30` | Starting value for how long recordings are kept. Minimum 7, `0` keeps them forever. The dashboard's **Storage** page overrides it and shows a disk estimate. About 250 KB per recorded visit. |
| `DOMAIN` | none | Only for `docker-compose.https.yml`. |
| `COOKIE_SECURE` | `auto` | `true` forces secure cookies. |
| `DATABASE_URL` | set by Compose | Only set it yourself for external Postgres or local development. |

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Port 8080 already in use | Set `PORT=8090` (or any free port) in `.env`, then `docker compose up -d`. |
| `waiting for postgres...` keeps repeating | Run `docker compose logs db`. If `POSTGRES_PASSWORD` changed after the first start, either restore the old value or reset the data with `docker compose down -v` (this deletes all hostpog data, so ask the user first). |
| HTTPS certificate fails | DNS for `DOMAIN` must point at this server and ports 80/443 must be reachable. Check with `docker compose logs caddy`. |
| Replays missing or `413 Request Entity Too Large` behind Nginx | Add `client_max_body_size 20m;` to the hostpog server block and reload Nginx. |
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
