-- ─────────────────────────────────────────────────────────────────────────────
-- NOCTUS — Full Database Schema
-- Run this ONCE in Supabase: Dashboard → SQL Editor → New query → Run
-- Safe to re-run (all statements use IF NOT EXISTS).
--
-- RLS POLICIES ARE ROLE-SCOPED: each policy below grants access ONLY to
-- `service_role` (the backend key). The anon/authenticated roles are revoked
-- from direct table access at the bottom of this file. A policy name that merely
-- CONTAINS "service_role" does NOT restrict anything — the `to service_role`
-- clause is what scopes the grant.
-- ─────────────────────────────────────────────────────────────────────────────


-- ── 1. USERS ─────────────────────────────────────────────────────────────────
-- Mirrors Supabase auth.users but adds app-specific fields.
-- uid is the Supabase auth user id (uuid stored as text for simplicity).

create table if not exists public.users (
  uid              text primary key,
  email            text,
  name             text,
  avatar           text,
  plan             text not null default 'free',   -- 'free' | 'starter' | 'pro' | 'business'
  onboarding_complete boolean not null default false,
  onboarding_data  jsonb not null default '{}',    -- { companyName, industry, integrations, ... }
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- Role-scoped to service_role via the policy below; anon/authenticated are
-- revoked from direct access at the bottom of this file.
alter table public.users enable row level security;
drop policy if exists "service_role_users" on public.users;
create policy "service_role_users" on public.users to service_role for all using (true) with check (true);


-- ── 2. USER_AGENTS (installed agent instances) ────────────────────────────────

create table if not exists public.user_agents (
  instance_id       text primary key,
  uid               text not null references public.users(uid) on delete cascade,
  agent_id          text not null,         -- references BUILTIN_AGENTS[].id or marketplace_agents.id
  title             text,
  icon              text,
  status            text not null default 'pending_setup',  -- 'active' | 'paused' | 'pending_setup'
  bindings          jsonb not null default '{}',            -- { email: true, phone: true, ... }
  workflow          jsonb not null default '{"nodes":[],"edges":[]}',
  required_bindings jsonb not null default '[]',
  kpi_data          jsonb not null default '{"executions":0,"successRate":0,"revenue":0}',
  installed_at      timestamptz not null default now(),
  last_run_at       timestamptz,
  webhook_secret    text
);

create index if not exists user_agents_uid on public.user_agents(uid);
create index if not exists user_agents_status on public.user_agents(status);

alter table public.user_agents enable row level security;
drop policy if exists "service_role_user_agents" on public.user_agents;
create policy "service_role_user_agents" on public.user_agents to service_role for all using (true) with check (true);


-- ── 3. EXECUTIONS (workflow run logs) ────────────────────────────────────────

create table if not exists public.executions (
  id              text primary key,
  instance_id     text not null references public.user_agents(instance_id) on delete cascade,
  success         boolean,
  duration        integer,                 -- milliseconds
  steps           jsonb,                   -- array of step logs
  error           text,
  has_errors      boolean default false,
  steps_total     integer default 0,
  steps_succeeded integer default 0,
  steps_failed    integer default 0,
  steps_skipped   integer default 0,
  status          text not null default 'success',  -- running | awaiting_approval | success | failed | rejected
  timestamp       timestamptz not null default now()
);

-- Existing databases: run this if the table above already exists without the column.
-- Default is 'success' rather than 'running' on purpose — every row that predates
-- the status column was written by the old logExecution(), which only ever wrote
-- *after* a run finished. Backfilling them as 'running' would make the dashboard's
-- Active Work band show years of phantom in-flight runs.
alter table public.executions add column if not exists status text not null default 'success';
update public.executions set status = 'failed' where success = false;

create index if not exists executions_instance_ts on public.executions(instance_id, timestamp desc);
-- Partial index: the Active Work band queries only unfinished runs, which are a
-- tiny fraction of the table. A partial index keeps that lookup cheap forever.
create index if not exists executions_live on public.executions(instance_id, timestamp desc)
  where status in ('running', 'awaiting_approval');

alter table public.executions enable row level security;
drop policy if exists "service_role_executions" on public.executions;
create policy "service_role_executions" on public.executions to service_role for all using (true) with check (true);


-- ── 4. CREDENTIALS (encrypted user API keys) ─────────────────────────────────

create table if not exists public.credentials (
  uid             text not null references public.users(uid) on delete cascade,
  binding_key     text not null,           -- 'email' | 'phone' | 'slack' | 'sheets' | etc.
  encrypted_value text not null,           -- AES-256-GCM encrypted JSON blob
  updated_at      timestamptz not null default now(),
  primary key (uid, binding_key)
);

alter table public.credentials enable row level security;
drop policy if exists "service_role_credentials" on public.credentials;
create policy "service_role_credentials" on public.credentials to service_role for all using (true) with check (true);


-- ── 5. SUBSCRIPTIONS ─────────────────────────────────────────────────────────

create table if not exists public.subscriptions (
  uid                     text primary key references public.users(uid) on delete cascade,
  plan_id                 text,            -- 'starter' | 'pro' | 'business'
  status                  text,            -- 'active' | 'cancelled' | 'past_due'
  stripe_customer_id      text unique,
  stripe_subscription_id  text unique,
  started_at              timestamptz,
  current_period_end      bigint,          -- Unix timestamp from Stripe
  cancel_at_period_end    boolean default false,
  has_payment_method      boolean default false, -- set true once a card is confirmed on file (setup or subscription checkout)
  pending_plan_id         text,            -- plan a downgrade will switch to at pending_plan_effective_at (null = no scheduled change)
  pending_plan_effective_at bigint         -- Unix timestamp — usually current_period_end at the time the downgrade was requested
);

-- Existing databases: run these if the table above already exists without the new columns.
alter table public.subscriptions add column if not exists pending_plan_id text;
alter table public.subscriptions add column if not exists pending_plan_effective_at bigint;

alter table public.subscriptions enable row level security;
drop policy if exists "service_role_subscriptions" on public.subscriptions;
create policy "service_role_subscriptions" on public.subscriptions to service_role for all using (true) with check (true);


-- ── 6. MARKETPLACE_AGENTS (user-published agents) ────────────────────────────

create table if not exists public.marketplace_agents (
  id            text primary key,
  title         text not null,
  description   text,
  category      text,
  price         numeric(8,4) default 0,
  tags          jsonb default '[]',
  workflow      jsonb default '{"nodes":[],"edges":[]}',
  author        text,
  author_uid    text references public.users(uid) on delete set null,
  author_avatar text,
  internal_only boolean default false,
  verified      boolean default false,
  likes         integer default 0,
  installs      integer default 0,
  icon          text,
  image         text,
  created_at    timestamptz not null default now()
);

-- Existing databases: run this if marketplace_agents already exists without internal_only.
alter table public.marketplace_agents add column if not exists internal_only boolean default false;

alter table public.marketplace_agents enable row level security;
drop policy if exists "service_role_marketplace" on public.marketplace_agents;
create policy "service_role_marketplace" on public.marketplace_agents to service_role for all using (true) with check (true);


-- ── 7. AGENT_MEMORY (per-agent key-value store) ───────────────────────────────

create table if not exists public.agent_memory (
  id          uuid primary key default gen_random_uuid(),
  instance_id text not null,
  key         text not null,
  value       text not null,
  updated_at  timestamptz not null default now(),
  unique (instance_id, key)
);

create index if not exists agent_memory_instance on public.agent_memory(instance_id);

alter table public.agent_memory enable row level security;
drop policy if exists "service_role_memory" on public.agent_memory;
create policy "service_role_memory" on public.agent_memory to service_role for all using (true) with check (true);


-- ── 8. PHONE_INDEX (Twilio number → user lookup) ─────────────────────────────

create table if not exists public.phone_index (
  uid          text not null references public.users(uid) on delete cascade,
  phone_number text not null,
  updated_at   timestamptz not null default now(),
  primary key (uid)
);

create unique index if not exists phone_index_number on public.phone_index(phone_number);

alter table public.phone_index enable row level security;
drop policy if exists "service_role_phone_index" on public.phone_index;
create policy "service_role_phone_index" on public.phone_index to service_role for all using (true) with check (true);


-- ── 9. USAGE_LOGS (per-execution billing records) ────────────────────────────

create table if not exists public.usage_logs (
  id           uuid primary key default gen_random_uuid(),
  uid          text not null,
  instance_id  text not null,
  agent_id     text,
  agent_title  text,
  cost_cents   integer not null default 0,
  success      boolean default true,
  invoice_id   text,             -- NULL = unbilled; set to Stripe invoice ID once charged
  executed_at  timestamptz not null default now()
);

create index if not exists usage_logs_uid_unbilled on public.usage_logs(uid, invoice_id) where invoice_id is null;
create index if not exists usage_logs_uid_ts       on public.usage_logs(uid, executed_at desc);

alter table public.usage_logs enable row level security;
drop policy if exists "service_role_usage_logs" on public.usage_logs;
create policy "service_role_usage_logs" on public.usage_logs to service_role for all using (true) with check (true);


-- ── 10. COMPANY_PROFILES (business context used by all agents) ───────────────

create table if not exists public.company_profiles (
  uid        text primary key,
  data       jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.company_profiles enable row level security;
drop policy if exists "service_role_company_profiles" on public.company_profiles;
create policy "service_role_company_profiles" on public.company_profiles to service_role for all using (true) with check (true);


-- ── 11. CONTACTS (CRM contacts saved by agents) ───────────────────────────────

create table if not exists public.contacts (
  id         text primary key default gen_random_uuid()::text,
  uid        text not null references public.users(uid) on delete cascade,
  name       text,
  email      text,
  phone      text,
  company    text,
  notes      text,
  source     text not null default 'agent',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (uid, email)
);

create index if not exists contacts_uid on public.contacts(uid);
create index if not exists contacts_uid_email on public.contacts(uid, email);

alter table public.contacts enable row level security;
drop policy if exists "service_role_contacts" on public.contacts;
create policy "service_role_contacts" on public.contacts to service_role for all using (true) with check (true);


-- ── 12. GOALS (AI-planned objectives decomposed into agent tasks) ──────────────

create table if not exists public.goals (
  id               text primary key,
  uid              text not null references public.users(uid) on delete cascade,
  objective        text not null,
  plan             jsonb,
  status           text not null default 'draft',  -- 'draft' | 'active' | 'complete' | 'cancelled'
  installed_agents jsonb not null default '[]',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists goals_uid on public.goals(uid);

alter table public.goals enable row level security;
drop policy if exists "service_role_goals" on public.goals;
create policy "service_role_goals" on public.goals to service_role for all using (true) with check (true);

-- ─────────────────────────────────────────────────────────────────────────────
-- Defense in depth: remove direct table access from the public roles.
-- The backend uses the service_role key; the anon key only needs the waitlist insert path.
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated;
-- ─────────────────────────────────────────────────────────────────────────────


-- ── 13. WAITLIST (landing-page signups) ───────────────────────────────────────
-- The site v0/landing_site.html POSTs signups with the anon key. The revoke
-- block above removed anon write access, so this table is created AFTER the
-- revoke/grant block and the explicit grant below runs after the revoke.
-- anon gets INSERT only: there is no SELECT policy, so anon cannot read rows.

create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  source text,
  created_at timestamptz not null default now()
);
alter table public.waitlist enable row level security;
create policy "anon_insert_waitlist" on public.waitlist to anon for insert with check (true);
grant insert on public.waitlist to anon;


-- Future tables: do not give anon/authenticated default privileges by default.
alter default privileges in schema public revoke all on tables from anon, authenticated;
-- ─────────────────────────────────────────────────────────────────────────────


-- ── 14. PROMO_REDEMPTIONS (promo-code redemption ledger) ──────────────────────
-- Durable target for the promo cap/dedup logic. The unique (uid, code) constraint
-- prevents the same user from redeeming a code more than once, and the (code)
-- index lets the backend count redemptions per code efficiently.

create table if not exists public.promo_redemptions (
  id           uuid primary key default gen_random_uuid(),
  uid          text not null,
  email        text,
  code         text not null,
  plan         text,
  trial_expiry timestamptz,
  redeemed_at  timestamptz not null default now(),
  unique (uid, code)
);

create index if not exists promo_redemptions_code on public.promo_redemptions(code);

alter table public.promo_redemptions enable row level security;
drop policy if exists "service_role_promo_redemptions" on public.promo_redemptions;
create policy "service_role_promo_redemptions" on public.promo_redemptions to service_role for all using (true) with check (true);
-- ─────────────────────────────────────────────────────────────────────────────


-- ── 15. APPROVALS (human-in-the-loop workflow gates) ──────────────────────────
-- A run that reaches an approval node suspends: its resume state is written here
-- and the executor returns. Deciding the approval re-enters runAgentWorkflow()
-- with that state, skipping every node already recorded in step_logs.
--
-- resume_state is the ONLY place run state is durable. It holds the node context
-- and step logs, with every `__`-prefixed engine internal (__uid, __company,
-- __memory, __depth) stripped before write and rebuilt fresh on resume.
-- Credentials are NEVER written here — they are re-fetched at resume time.

create table if not exists public.approvals (
  id            text primary key,
  uid           text not null references public.users(uid) on delete cascade,
  instance_id   text not null references public.user_agents(instance_id) on delete cascade,
  execution_id  text not null,
  node_id       text not null,
  node_label    text,
  title         text,
  message       text,
  priority      text default 'high',       -- normal | high | critical
  status        text not null default 'pending',  -- pending | approved | rejected | expired
  resume_state  jsonb,                     -- { context, activeBranch, stepLogs, startedAt }
  decided_at    timestamptz,
  decided_note  text,
  expires_at    timestamptz,
  created_at    timestamptz not null default now()
);

create index if not exists approvals_uid_status on public.approvals(uid, status, created_at desc);
create index if not exists approvals_execution   on public.approvals(execution_id);

alter table public.approvals enable row level security;
drop policy if exists "service_role_approvals" on public.approvals;
create policy "service_role_approvals" on public.approvals to service_role for all using (true) with check (true);
-- ─────────────────────────────────────────────────────────────────────────────
