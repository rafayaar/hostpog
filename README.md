# hostpog

**Open source product analytics, session replay and live chat, in one script tag and one `docker compose up`.**

hostpog combines the two tools almost every SaaS ends up paying for: a PostHog-style analytics and replay tool, and a Crisp-style live chat widget. Because both live in one place, your support team sees the visitor's session replay, current page and recent activity right next to every conversation.

![Support inbox with the visitor's replay beside the conversation](docs/inbox.png)

## Features

**Live chat (the widget)**
- A polished, fast widget in a Shadow DOM, so it never clashes with your site's CSS
- Deep customization with a live preview: brand color (text contrast handled for you), light, dark or match-visitor theme, three header styles, three fonts, corner roundness, bubble or labelled launcher, five icons or your own image, size, corner and spacing
- Team avatars with online status, greeting, intro text, welcome message, reply-time line and away message
- Email capture (never, after the first message, or before chatting), proactive messages after N seconds, sound, unread badge with message preview, emoji, read receipts, typing indicators, retry on failed sends
- Full-screen on phones, keyboard friendly, respects reduced motion
- JavaScript API: `hostpog.chat.open()`, `close()`, `toggle()`, `hide()`, `show()`, `send(text)`

**Support inbox**
- Real-time conversations over WebSockets with Open, Mine, Unassigned and Resolved views
- See what the visitor is typing before they hit send
- Session replay, device, timezone, current page and recent activity beside every chat
- Assign to teammates, internal notes, resolve and reopen, seen receipts, desktop notifications and sound

**Analytics & replay**
- Session recording with [rrweb](https://github.com/rrweb-io/rrweb), all inputs masked by default
- Replay player with timeline markers, activity list you can click to jump, skip inactivity, 1–8× speed and fullscreen
- Pageviews (single-page apps included), click autocapture and custom events
- Overview dashboard: visitors, pageviews, sessions, session length, bounce rate, top pages, sources, devices, browsers
- Events explorer with live mode and trends, funnels with drop-off and median time between steps, and people profiles

| Overview | Replay |
| --- | --- |
| ![Overview](docs/overview.png) | ![Replay](docs/replay.png) |

| Widget editor | Widget on a site |
| --- | --- |
| ![Widget settings](docs/widget-settings.png) | ![Widget](docs/widget.png) |

## Quick start

> Using an AI assistant? Point it at [AGENTS.md](AGENTS.md). It's a step-by-step guide it can follow to install, deploy and add hostpog to your website, with checks after each step.

You need Docker. Then:

```bash
git clone https://github.com/rafayaar/hostpog.git
cd hostpog
docker compose up -d
```

Open http://localhost:8080, create your workspace, and copy your script tag from **Install & project**. Data starts showing up a few seconds after the first visit to a page with the tag.

## Add it to your site

Copy the snippet from **Install & project** in the dashboard. It looks like this:

```html
<script src="https://your-hostpog-server.com/hostpog.js" data-key="pk_..." async></script>
```

That one tag turns on analytics, session replay and the chat widget. Everything else is configured from the dashboard, and changes reach visitors within about 30 seconds.

```js
// After login, put a name to the visitor
hostpog.identify(user.id, { email: user.email, name: user.name, plan: 'pro' })

// Track what matters to you
hostpog.capture('checkout_completed', { value: 49 })

// Drive the chat from your own UI
hostpog.chat.open()
hostpog.chat.send('I need help with billing')

// On logout
hostpog.reset()
```

No-code events: add `data-hp-event="signup_clicked"` to any button. To hide something from recordings, add the class `hp-block` (removes the element) or `hp-mask` (masks its text).

## Deploy

hostpog is one Node container plus Postgres, so it runs anywhere Docker does.

### Any VPS (Hetzner, DigitalOcean, Lightsail…) with automatic HTTPS

1. Point a domain, for example `hostpog.example.com`, at the server.
2. On the server:

```bash
git clone https://github.com/rafayaar/hostpog.git && cd hostpog
echo "DOMAIN=hostpog.example.com" >> .env
docker compose -f docker-compose.yml -f docker-compose.https.yml up -d
```

Caddy gets and renews the TLS certificate for you. To update later: `git pull && docker compose -f docker-compose.yml -f docker-compose.https.yml up -d --build`.

### Same server as your existing website

Say your app runs at `xyz.com` on a server, and you want hostpog at `admin-chat.xyz.com` on that same server. Your web server (Nginx, Caddy, Apache) already owns ports 80 and 443, so hostpog runs on a private port and your web server forwards the subdomain to it.

1. In your DNS, add an A record for `admin-chat.xyz.com` pointing at the same IP as `xyz.com`.
2. On the server, start hostpog so it only listens locally:

```bash
git clone https://github.com/rafayaar/hostpog.git && cd hostpog
echo "BIND_ADDRESS=127.0.0.1" >> .env      # reachable only through your web server
docker compose up -d                        # listens on 127.0.0.1:8080
```

If port 8080 is taken, also add `PORT=8090` (or any free port) to `.env` and use that port below.

3. Add the subdomain to your web server.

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

If your Caddy or Nginx runs inside Docker, `127.0.0.1` means its own container. Use the host's Docker IP instead (usually `172.17.0.1`), and leave `BIND_ADDRESS` unset.

**Any other proxy** (Apache, Traefik, a load balancer): forward the subdomain to hostpog's port, allow WebSocket upgrades on `/ws/`, pass `X-Forwarded-Proto`, and allow request bodies up to 20 MB.

4. Open `https://admin-chat.xyz.com`, create your account, and add the script tag from **Install & project** to `xyz.com`. The tag points at `admin-chat.xyz.com`, so data from `xyz.com` lands there.

### Render

The repo includes a `render.yaml` blueprint. In Render choose **New → Blueprint**, select this repo, and it creates the web service and the Postgres database with a generated `SECRET_KEY`.

### Railway, Fly.io and others

Create a service from this repo (the `Dockerfile` is detected automatically), add a Postgres database, and set `DATABASE_URL`. The app reads `PORT` from the platform.

## Configuration

Nothing is required. To change a default, put it in a `.env` file next to `docker-compose.yml` (see `.env.example`) and run `docker compose up -d` again.

| Variable | Default | What it does |
| --- | --- | --- |
| `SECRET_KEY` | generated | Signs login sessions. Generated on first start and stored in the database unless you set it. |
| `DATABASE_URL` | set by Compose | Postgres connection string. |
| `POSTGRES_PASSWORD` | `hostpog` | Password for the bundled Postgres, which isn't exposed outside Docker. `./scripts/setup.sh` writes a random one; set it before the first start. |
| `PORT` | `8080` | Port the app listens on. |
| `BIND_ADDRESS` | `0.0.0.0` | Set `127.0.0.1` when a web server on the same machine forwards to hostpog. |
| `RECORDING_RETENTION_DAYS` | `30` | Recordings older than this are deleted hourly. `0` keeps them forever. |
| `COOKIE_SECURE` | `auto` | `true` forces secure cookies, `auto` uses them on HTTPS. |

## Development

```bash
npm install
cp .env.example .env
npm run dev
```

This starts Postgres in Docker, the API on :8080 with reload, the tracker in watch mode, and the dashboard on http://localhost:5173 with hot reload.

```
hostpog/
├── server/      Fastify API, WebSockets, Postgres migrations, serves the built app
├── tracker/     hostpog.js: rrweb recording, events and the chat widget (vanilla TS, esbuild)
├── dashboard/   React + Vite + Tailwind dashboard
└── docker-compose.yml, Dockerfile, render.yaml
```

How the pieces talk:
- The tracker batches events and recording chunks every 5 seconds to `POST /api/public/ingest` (and with `sendBeacon` when the page closes). Recordings are gzipped into Postgres.
- Chat uses `POST /api/public/messages` to send and a WebSocket (`/ws/visitor`) for replies, typing and presence. The dashboard holds one socket (`/ws/agent`).
- The project key in the snippet can only send data, never read it. Dashboard routes need a signed-in session.

## Notes and limits

- Realtime presence and chat delivery run in memory, so run one app instance. That handles a lot of traffic; to scale out, swap the hub for Postgres LISTEN/NOTIFY or Redis.
- Events live in Postgres. For very high event volume, ClickHouse is the natural next step.
- Email notifications for offline replies are not built yet. Visitors' emails are captured so you can follow up.

## License

MIT
