<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark.svg">
    <img alt="hostpog" src="docs/brand/logo-light.svg" width="280">
  </picture>
</p>

<p align="center"><b>See what your visitors do, and chat with them. Free, open source, on your own server.</b></p>

<p align="center">
  <a href="#how-to-set-it-up">Set it up</a> ·
  <a href="#features">Features</a> ·
  <a href="AGENTS.md">AI setup guide</a> ·
  <a href="LICENSE">MIT license</a>
</p>

![Support inbox with the visitor's replay beside the conversation](docs/inbox.png)

## What is this?

Most websites and SaaS apps pay for two tools:

- an **analytics and session replay** tool (like PostHog), to see what visitors do
- a **live chat** tool (like Crisp), to talk to them

hostpog is both in one app. You run it on your own server, add one line of code to your website, and get:

- a chat bubble on your website
- recordings of every visit you can watch like a video
- charts of visitors, pages and events
- an inbox where you answer chats and see the visitor's recording right next to the conversation

Your data stays on your server. There are no monthly fees.

## Features

**Chat widget on your website**
- Change the color, theme, font, icon, position, texts and more, with a live preview
- Shows your team's photos, online status and usual reply time
- Can ask for the visitor's email, send a message after a few seconds, and play a sound
- Typing indicators, read receipts, emoji, unread badge
- Works well on phones

**Inbox for your team**
- Chats arrive live. You can even see what the visitor is typing.
- The visitor's recording, page, device and recent clicks sit beside every chat
- Assign chats to teammates, write internal notes, mark chats resolved

**Analytics and recordings**
- Watch recordings of visits, with speed controls and skipping of idle time
- Images, videos and sound from your pages play inside the recording, with a mute button
- Filter recordings by country, length, page or person
- Tabs left in the background aren't recorded and don't count as online
- Write to a visitor first, right from their replay or profile; they see it in the chat now or on their next visit
- Mark your own team on their profile: their visits aren't recorded and send no notifications
- Passwords and form fields are hidden in recordings by default
- Visitors, page views, sessions, bounce rate, top pages, sources and devices
- Custom events, funnels (where people drop off) and a profile per visitor

| Overview | Recording |
| --- | --- |
| ![Overview](docs/overview.png) | ![Replay](docs/replay.png) |

| Widget settings | Widget on a website |
| --- | --- |
| ![Widget settings](docs/widget-settings.png) | ![Widget](docs/widget.png) |

## How to set it up

You only need [Docker](https://docs.docker.com/get-docker/).

### Fastest: let your AI assistant do it

It works with any AI coding tool that can read a web page and run commands:

| | |
| --- | --- |
| **Editors** | Cursor, Windsurf, GitHub Copilot (VS Code), JetBrains AI Assistant, Zed, Cline, Roo Code, Continue |
| **Terminal agents** | Claude Code, OpenAI Codex CLI, Gemini CLI, Aider, Amp, Goose |
| **Chat apps** | Claude, ChatGPT, Gemini, Copilot, DeepSeek, Mistral Le Chat, Perplexity |
| **App builders** | Replit, Lovable, Bolt.new, v0, Firebase Studio |

Paste this into your tool:

```text
Install hostpog for me by following https://github.com/rafayaar/hostpog/blob/main/AGENTS.md
```

[AGENTS.md](AGENTS.md) is a step-by-step guide written for AI assistants. It covers both setup steps, adding the script to your app, and checks after each step.

Already running hostpog? The **Install & project** page has a **Copy prompt** button. It gives your assistant a ready-made prompt with your own script tag and where to put it.

### Or do it yourself

Setup has two steps: try it on your computer, then put it on your server.

#### Step 1: Try it on your computer

```bash
git clone https://github.com/rafayaar/hostpog.git
cd hostpog
docker compose up -d
```

1. Open http://localhost:8080 and create your account.
2. Go to **Install & project** and copy your script tag.
3. Paste it into your app (for example, your app running on `localhost:3000`) and open a page.
4. After a few seconds you will see your visit in the dashboard, and a chat bubble in your app. Send a message from your app and answer it from the **Inbox**.

That's it. No config files are needed.

#### Step 2: Put it on your server

Say your website is `xyz.com` and you want the dashboard at `admin-chat.xyz.com`.

First, in your domain's DNS settings, add an **A record** for `admin-chat` that points at your server's IP address.

Then pick the option that matches your server.

**Option A: Same server as your website (most common)**

Your website already uses the server's web ports, so hostpog runs on a private port and your web server (Nginx or Caddy) sends `admin-chat.xyz.com` to it.

On the server:

```bash
git clone https://github.com/rafayaar/hostpog.git && cd hostpog
echo "BIND_ADDRESS=127.0.0.1" >> .env
docker compose up -d
```

hostpog is now running privately on port 8080. Next, tell your web server about the new address.

**If you use Nginx**, save this as `/etc/nginx/sites-available/hostpog`:

```nginx
server {
    listen 80;
    server_name admin-chat.xyz.com;
    client_max_body_size 20m;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 1h;
    }
}
```

Then turn it on and add HTTPS:

```bash
sudo ln -s /etc/nginx/sites-available/hostpog /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d admin-chat.xyz.com
```

**If you use Caddy**, add this to your Caddyfile and run `sudo systemctl reload caddy`. Caddy adds HTTPS by itself.

```caddy
admin-chat.xyz.com {
    reverse_proxy 127.0.0.1:8080
}
```

If your Nginx or Caddy runs inside Docker, use `172.17.0.1` instead of `127.0.0.1`, and skip the `BIND_ADDRESS` line.

**Option B: A new, empty server**

If nothing else runs on the server, hostpog can handle HTTPS by itself:

```bash
git clone https://github.com/rafayaar/hostpog.git && cd hostpog
echo "DOMAIN=admin-chat.xyz.com" >> .env
docker compose -f docker-compose.yml -f docker-compose.https.yml up -d
```

**Option C: Render, Railway or Fly.io**

- **Render:** choose **New → Blueprint** and select this repo. Render sets up everything.
- **Railway, Fly.io and others:** deploy this repo's `Dockerfile`, add a Postgres database, and set `DATABASE_URL` to its connection string.

**Finish**

1. Open `https://admin-chat.xyz.com` and create your account.
2. Copy the new script tag from **Install & project**. It points at `admin-chat.xyz.com`.
3. In your app, replace the localhost tag with this one and deploy your app as usual.

Visits and chats from `xyz.com` now show up at `admin-chat.xyz.com`, on your laptop or phone.

## Add it to your website

The script tag looks like this:

```html
<script src="https://admin-chat.xyz.com/hostpog.js" data-key="pk_..." async></script>
```

Put it once on every page, just before `</body>` or in your main layout:

| Your site uses | Put the tag in |
| --- | --- |
| Plain HTML | the shared footer or layout |
| Next.js | `app/layout.tsx`, using `<Script strategy="afterInteractive">` |
| React (Vite), Vue, Svelte, Angular | `index.html` |
| WordPress, Webflow, Shopify, Framer | the site's "custom code" or "footer code" setting |

The key (`pk_...`) is safe to put in public code. It can only send data, never read it.

**Optional extras:**

```js
// After a user logs in, show their name in the inbox
hostpog.identify(user.id, { email: user.email, name: user.name })

// Track something important
hostpog.capture('checkout_completed', { value: 49 })

// Open the chat from your own button
hostpog.chat.open()

// When the user logs out
hostpog.reset()
```

- No code needed: add `data-hp-event="signup_clicked"` to any button to track clicks.
- Hide something from recordings: add the class `hp-block`. Hide only its text: add `hp-mask`.

## Updating

On the server, in the `hostpog` folder:

```bash
git pull
docker compose up -d --build
```

If you used Option B, add the same `-f` flags you started it with. Your data is kept, and database changes apply by themselves.

## Disk space and memory

Measured on a real install:

| Part | Disk | Memory (idle) |
| --- | --- | --- |
| hostpog app | 270 MB | about 40 MB |
| Database (Postgres) | 411 MB | about 40 MB |
| Your data at the start | about 50 MB | |
| **Total to start** | **about 750 MB** | **about 80 MB** |

A server with 1 GB of RAM and 10 GB of disk is plenty for most sites.

**What grows over time: recordings.** One recorded visit takes about 250 KB (from 100 KB to 1 MB, depending on the page and how long the visit is). Events, chats and people are tiny next to that.

You choose how long recordings are kept on the **Storage** page in the dashboard: 7 days minimum, up to forever. Older recordings are deleted automatically, so disk use stops growing. The page shows an estimate based on your own traffic. As a guide:

| Recorded visits a day | Kept 7 days | Kept 30 days | Kept 90 days |
| --- | --- | --- | --- |
| 100 | 175 MB | 750 MB | 2.3 GB |
| 1,000 | 1.8 GB | 7.5 GB | 23 GB |
| 10,000 | 18 GB | 75 GB | 225 GB |

## Settings

Nothing is required. To change something, put it in a file named `.env` in the `hostpog` folder, then run `docker compose up -d` again.

| Setting | Default | What it does |
| --- | --- | --- |
| `PORT` | `8080` | The port hostpog uses on your machine. |
| `BIND_ADDRESS` | `0.0.0.0` | Set to `127.0.0.1` when Nginx or Caddy on the same server forwards to hostpog. |
| `DOMAIN` | none | Your domain, for Option B. |
| `RECORDING_RETENTION_DAYS` | `30` | Starting value for how long recordings are kept (minimum 7, `0` keeps them forever). Change it any time on the dashboard's **Storage** page. |
| `SECRET_KEY` | made for you | Keeps logins secure. Created on first start. |
| `POSTGRES_PASSWORD` | `hostpog` | Password of the built-in database, which can't be reached from outside. Change it only before the first start. |
| `DATABASE_URL` | built-in database | Set it to use your own Postgres. |
| `COOKIE_SECURE` | `auto` | `true` forces secure cookies. |

## Problems?

| What you see | What to do |
| --- | --- |
| Port 8080 is already in use | Add `PORT=8090` to `.env`, run `docker compose up -d`, and use port 8090 in your Nginx or Caddy config. |
| No chat bubble on my website | Check the browser console. A 404 on `/api/public/config` means the `data-key` is wrong. Also check that **Chat widget → Behavior** has the widget turned on. |
| Chat doesn't update live | Your web server must forward WebSockets. The Nginx config above already does. |
| A picture or video is missing in a recording | hostpog loads media from your website's own address, so the file must still be online and open without a login. Embedded players like YouTube and streamed video (HLS, DASH) can't be played back. |
| A visitor's country is wrong | It comes from the time zone of their browser (or from Cloudflare, if your hostpog is behind it), so travellers can show up under their home country. |
| Recordings are empty or missing | Wait 10 seconds after opening a page. Behind Nginx, make sure `client_max_body_size 20m;` is in your config. |
| HTTPS doesn't work | The DNS A record must point at your server, and ports 80 and 443 must be open. |
| I forgot my password | Another admin can remove and re-add you from **Team**. If you're the only admin, see [AGENTS.md](AGENTS.md#troubleshooting). |

## Local development

This is for working on hostpog's own code. To just use hostpog, see [How to set it up](#how-to-set-it-up).

```bash
npm install
cp .env.example .env
npm run dev
```

This starts the database in Docker, the server on :8080 and the dashboard on http://localhost:5173. Both reload when you save.

```
hostpog/
├── server/      API, WebSockets and database (Fastify, Postgres)
├── tracker/     hostpog.js: recordings, events and the chat widget
├── dashboard/   the dashboard (React, Vite, Tailwind)
└── docker-compose.yml, Dockerfile, render.yaml
```

Before you open a pull request, run `npm run typecheck` and `npm run build`.

## Limits

- Run one copy of the app. Live chat works in memory, which handles a lot of traffic. Spreading it across several servers would need Redis or similar.
- All data is stored in Postgres. For very large traffic, a database like ClickHouse would be the next step.
- Email alerts for missed chats aren't built yet. Visitors' emails are saved so you can reply later.

## License

MIT. Free to use, change and share.
