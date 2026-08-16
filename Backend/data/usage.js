/**
 * Usage tracking — records per-execution cost and exposes weekly summaries.
 *
 * Supabase table: usage_logs  (run the SQL in docs/supabase-usage-logs.sql)
 *   id            uuid PK DEFAULT gen_random_uuid()
 *   uid           text NOT NULL
 *   instance_id   text NOT NULL
 *   agent_id      text
 *   agent_title   text
 *   cost_cents    integer NOT NULL DEFAULT 0
 *   success       boolean DEFAULT true
 *   invoice_id    text             -- set when billed; NULL = unbilled
 *   executed_at   timestamptz DEFAULT now()
 *
 * Falls back to in-memory when Supabase is not configured.
 */

import { supabase, isConfigured } from '../lib/supabase.js';
import { v4 as uuidv4 } from 'uuid';

// In-memory store: each record gets an invoiceId field once billed
const memUsage = [];

// ── Write ─────────────────────────────────────────────────────────────────────

export async function logUsage({ uid, instanceId, agentId, agentTitle, pricePerRun, success }) {
  const costCents = Math.round((pricePerRun || 0) * 100);
  const record = {
    id:          uuidv4(),
    uid,
    instanceId,
    agentId,
    agentTitle,
    costCents,
    success:     success ?? true,
    invoiceId:   null,
    executedAt:  new Date().toISOString(),
  };

  if (!isConfigured()) {
    memUsage.push(record);
    return record;
  }

  await supabase().from('usage_logs').insert({
    id:           record.id,
    uid:          record.uid,
    instance_id:  record.instanceId,
    agent_id:     record.agentId,
    agent_title:  record.agentTitle,
    cost_cents:   record.costCents,
    success:      record.success,
    invoice_id:   null,
    executed_at:  record.executedAt,
  }).throwOnError();

  // Keep only the 30 most recent logs per user to control storage. Capped
  // at 500 oldest rows per pass rather than fetching the whole table — an
  // account with a genuine backlog beyond that converges over a few more
  // executions instead of one unbounded fetch on every single run.
  const { data: oldest } = await supabase().from('usage_logs')
    .select('id')
    .eq('uid', record.uid)
    .order('executed_at', { ascending: true })
    .limit(500);
  if (oldest && oldest.length > 30) {
    const toDelete = oldest.slice(0, oldest.length - 30).map(r => r.id);
    await supabase().from('usage_logs').delete().in('id', toDelete)
      .catch(err => console.warn(`[usage] Failed to prune old usage_logs for ${record.uid}:`, err.message));
  }

  return record;
}

// ── Read weekly breakdown ─────────────────────────────────────────────────────

export async function getWeeklyUsage(uid) {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  if (!isConfigured()) {
    const rows = memUsage.filter(r => r.uid === uid && r.executedAt >= weekAgo);
    return summarise(rows);
  }

  const { data, error } = await supabase()
    .from('usage_logs')
    .select('*')
    .eq('uid', uid)
    .gte('executed_at', weekAgo)
    .order('executed_at', { ascending: false });

  if (error) throw error;

  const rows = (data || []).map(r => ({
    id:          r.id,
    uid:         r.uid,
    instanceId:  r.instance_id,
    agentId:     r.agent_id,
    agentTitle:  r.agent_title,
    costCents:   r.cost_cents,
    success:     r.success,
    executedAt:  r.executed_at,
  }));

  return summarise(rows);
}

// ── Collect unbilled rows (invoice_id IS NULL) ────────────────────────────────

export async function getUnbilledRows(uid) {
  if (!isConfigured()) {
    return memUsage.filter(r => r.uid === uid && r.success && r.invoiceId === null);
  }

  const { data, error } = await supabase()
    .from('usage_logs')
    .select('id, cost_cents')
    .eq('uid', uid)
    .eq('success', true)
    .is('invoice_id', null);

  if (error) throw error;
  return (data || []).map(r => ({ id: r.id, costCents: r.cost_cents }));
}

// ── Mark rows as billed ───────────────────────────────────────────────────────

export async function markBilled(ids, invoiceId) {
  if (!ids.length) return;

  if (!isConfigured()) {
    for (const r of memUsage) {
      if (ids.includes(r.id)) r.invoiceId = invoiceId;
    }
    return;
  }

  await supabase()
    .from('usage_logs')
    .update({ invoice_id: invoiceId })
    .in('id', ids)
    .throwOnError();
}

// ── Legacy: total of unbilled cents (used by cron summary log) ───────────────

export async function getUnbilledTotal(uid) {
  const rows = await getUnbilledRows(uid);
  return rows.reduce((s, r) => s + (r.costCents || 0), 0);
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function summarise(rows) {
  const totalCents = rows.reduce((s, r) => s + (r.costCents || 0), 0);
  const totalRuns  = rows.length;

  // Per-agent breakdown
  const byAgent = {};
  for (const r of rows) {
    const key = r.agentId || r.instanceId;
    if (!byAgent[key]) byAgent[key] = { agentId: r.agentId, agentTitle: r.agentTitle, runs: 0, costCents: 0 };
    byAgent[key].runs      += 1;
    byAgent[key].costCents += r.costCents || 0;
  }

  // Daily totals (last 7 days)
  const daily = {};
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    daily[key] = { date: key, runs: 0, costCents: 0 };
  }
  for (const r of rows) {
    const key = (r.executedAt || '').slice(0, 10);
    if (daily[key]) {
      daily[key].runs      += 1;
      daily[key].costCents += r.costCents || 0;
    }
  }

  return {
    totalCents,
    totalRuns,
    byAgent: Object.values(byAgent).sort((a, b) => b.costCents - a.costCents),
    daily:   Object.values(daily),
    rows:    rows.slice(0, 50),
  };
}
