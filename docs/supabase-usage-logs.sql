-- Run this in Supabase SQL Editor to enable usage-based billing.
-- Dashboard → SQL Editor → New query → paste → Run

create table if not exists public.usage_logs (
  id            uuid primary key default gen_random_uuid(),
  uid           text not null,
  instance_id   text not null,
  agent_id      text,
  agent_title   text,
  cost_cents    integer not null default 0,
  success       boolean default true,
  invoice_id    text,              -- NULL = unbilled; set to Stripe invoice ID once invoiced
  executed_at   timestamptz not null default now()
);

-- Fast lookups for unbilled rows per user and weekly summaries
create index if not exists usage_logs_uid_unbilled  on public.usage_logs (uid, invoice_id) where invoice_id is null;
create index if not exists usage_logs_uid_executed  on public.usage_logs (uid, executed_at desc);

-- Role-scoped to service_role via the policy below (the `to service_role` clause
-- is what restricts access; the name alone does nothing). anon/authenticated get
-- no direct table access.
alter table public.usage_logs enable row level security;

create policy "Service role manages usage_logs"
  on public.usage_logs to service_role for all
  using (true)
  with check (true);
