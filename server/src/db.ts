import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { config } from './config.js';
import { TIMEZONE_COUNTRY } from './countries.js';

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 20 });

export async function q<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await pool.query(text, params as any[]);
  return res.rows as T[];
}

export async function one<T = any>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}

// Each migration runs once, in order. Never edit a shipped migration: append a new one.
const migrations: string[] = [
  /* 1: initial schema */ `
  create table users (
    id uuid primary key default gen_random_uuid(),
    email text not null unique,
    name text not null,
    password_hash text not null,
    avatar_url text,
    role text not null default 'agent',
    created_at timestamptz not null default now()
  );

  create table projects (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    public_key text not null unique,
    site_url text,
    widget jsonb not null default '{}',
    created_at timestamptz not null default now()
  );

  create table persons (
    id uuid primary key default gen_random_uuid(),
    project_id uuid not null references projects(id) on delete cascade,
    distinct_id text not null,
    email text,
    name text,
    properties jsonb not null default '{}',
    first_seen timestamptz not null default now(),
    last_seen timestamptz not null default now(),
    unique (project_id, distinct_id)
  );
  create index persons_project_last_seen on persons (project_id, last_seen desc);

  create table sessions (
    id text primary key,
    project_id uuid not null references projects(id) on delete cascade,
    person_id uuid references persons(id) on delete cascade,
    started_at timestamptz not null,
    last_activity timestamptz not null,
    entry_url text,
    last_url text,
    referrer text,
    browser text,
    os text,
    device text,
    screen text,
    country text,
    pageviews int not null default 0,
    event_count int not null default 0,
    clicks int not null default 0,
    has_recording boolean not null default false,
    recording_bytes bigint not null default 0
  );
  create index sessions_project_started on sessions (project_id, started_at desc);
  create index sessions_person on sessions (person_id, started_at desc);

  create table recording_chunks (
    id bigserial primary key,
    session_id text not null references sessions(id) on delete cascade,
    project_id uuid not null,
    first_ts bigint not null,
    last_ts bigint not null,
    data bytea not null,
    created_at timestamptz not null default now()
  );
  create index recording_chunks_session on recording_chunks (session_id, first_ts);

  create table events (
    id bigserial primary key,
    project_id uuid not null references projects(id) on delete cascade,
    session_id text,
    person_id uuid,
    name text not null,
    url text,
    path text,
    properties jsonb not null default '{}',
    ts timestamptz not null
  );
  create index events_project_ts on events (project_id, ts desc);
  create index events_project_name_ts on events (project_id, name, ts desc);
  create index events_session on events (session_id, ts);
  create index events_person on events (person_id, ts desc);

  create table conversations (
    id uuid primary key default gen_random_uuid(),
    project_id uuid not null references projects(id) on delete cascade,
    person_id uuid not null references persons(id) on delete cascade,
    session_id text,
    status text not null default 'open',
    assignee_id uuid references users(id) on delete set null,
    last_message_at timestamptz not null default now(),
    last_message_preview text,
    last_message_sender text,
    unread_agent int not null default 0,
    unread_visitor int not null default 0,
    visitor_last_read_at timestamptz,
    agent_last_read_at timestamptz,
    created_at timestamptz not null default now()
  );
  create index conversations_project_status on conversations (project_id, status, last_message_at desc);
  create index conversations_person on conversations (person_id, last_message_at desc);

  create table messages (
    id uuid primary key default gen_random_uuid(),
    conversation_id uuid not null references conversations(id) on delete cascade,
    sender text not null,
    user_id uuid references users(id) on delete set null,
    body text not null,
    session_id text,
    url text,
    created_at timestamptz not null default now()
  );
  create index messages_conversation on messages (conversation_id, created_at);
  `,
  `
  create table instance_settings (
    key text primary key,
    value text not null
  );
  `,
  // sessions.country used to hold the browser time zone. Keep that in its own column and
  // turn country into a real two-letter code.
  `
  alter table sessions add column timezone text;
  update sessions set timezone = country, country = '${JSON.stringify(TIMEZONE_COUNTRY)}'::jsonb ->> country;
  create index sessions_project_country on sessions (project_id, country, started_at desc);
  `,
  // push notifications and the phone widget
  `
  create table push_subscriptions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    endpoint text not null unique,
    p256dh text not null,
    auth text not null,
    label text not null,
    messages boolean not null default true,
    visitors boolean not null default false,
    created_at timestamptz not null default now()
  );

  create table widget_keys (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    project_id uuid not null references projects(id) on delete cascade,
    key_hash text not null unique,
    created_at timestamptz not null default now(),
    last_used_at timestamptz
  );
  `,
  // Internal team: people whose visits are not recorded and who trigger no notifications.
  // Visitors who signed in with a dashboard user's email count as team.
  `
  alter table persons add column internal boolean not null default false;
  update persons p set internal = true where p.email is not null and exists (select 1 from users u where lower(u.email) = lower(p.email));
  `,
];

export async function migrate() {
  const client = await pool.connect();
  try {
    await client.query('select pg_advisory_lock(424242)');
    await client.query('create table if not exists _migrations (version int primary key, applied_at timestamptz not null default now())');
    const { rows } = await client.query('select coalesce(max(version), 0) as v from _migrations');
    const current = Number(rows[0].v);
    for (let i = current; i < migrations.length; i++) {
      await client.query('begin');
      try {
        await client.query(migrations[i]);
        await client.query('insert into _migrations (version) values ($1)', [i + 1]);
        await client.query('commit');
        console.log(`[hostpog] applied migration ${i + 1}`);
      } catch (e) {
        await client.query('rollback');
        throw e;
      }
    }
  } finally {
    await client.query('select pg_advisory_unlock(424242)').catch(() => {});
    client.release();
  }
}

export async function waitForDb(retries = 30) {
  for (let i = 0; i < retries; i++) {
    try {
      await pool.query('select 1');
      return;
    } catch (e) {
      if (i === retries - 1) throw e;
      console.log('[hostpog] waiting for postgres...');
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

// Without SECRET_KEY in the environment, generate one on first start and keep it in the
// database, so `docker compose up -d` works with no setup and logins survive restarts.
export async function ensureSecretKey() {
  if (config.secretKey) return;
  const fresh = randomBytes(48).toString('hex');
  await q(`insert into instance_settings (key, value) values ('secret_key', $1) on conflict (key) do nothing`, [fresh]);
  const row = await one<{ value: string }>(`select value from instance_settings where key = 'secret_key'`);
  config.secretKey = row!.value;
}
