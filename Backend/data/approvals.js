/**
 * Approvals — durable human-in-the-loop gates.
 *
 * When a run reaches an approval node the executor suspends and parks its
 * resume state here. Deciding the approval re-enters runAgentWorkflow() with
 * that state. This module is the only durable home for mid-run state, so it
 * follows the same storage split as store.js: Supabase for real users, an
 * in-process Map for the dev user / unconfigured local setups.
 */
import { supabase } from '../lib/supabase.js';
import { fsGetAgentInstance } from './fileStore.js';

const DEV_UID = 'dev-user-123';
const useFs = (uid) => !supabase() || uid === DEV_UID;

// Dev/local fallback. Mirrors data/goals.js and data/memory.js, which are also
// process-memory only — fine for a single dev process, never for production,
// which is exactly why the Supabase branch exists alongside it.
const devApprovals = new Map(); // id -> approval

// How long a pending approval stays actionable. A run holding a suspended
// context forever is a slow leak, and an approval answered a week late would
// resume against stale data (the CRM record it was about has moved on).
export const APPROVAL_TTL_MS = parseInt(process.env.APPROVAL_TTL_MS) || 7 * 24 * 60 * 60 * 1000;

function toDb(a) {
  return {
    id: a.id, uid: a.uid, instance_id: a.instanceId, execution_id: a.executionId,
    node_id: a.nodeId, node_label: a.nodeLabel, title: a.title, message: a.message,
    priority: a.priority, status: a.status, resume_state: a.resumeState,
    decided_at: a.decidedAt, decided_note: a.decidedNote,
    expires_at: a.expiresAt, created_at: a.createdAt,
  };
}

function fromDb(row) {
  if (!row) return null;
  return {
    id: row.id, uid: row.uid, instanceId: row.instance_id, executionId: row.execution_id,
    nodeId: row.node_id, nodeLabel: row.node_label, title: row.title, message: row.message,
    priority: row.priority, status: row.status, resumeState: row.resume_state,
    decidedAt: row.decided_at, decidedNote: row.decided_note,
    expiresAt: row.expires_at, createdAt: row.created_at,
  };
}

/** Expire in place on read — there is no cron worker in this codebase. */
function withExpiry(a) {
  if (!a) return null;
  if (a.status === 'pending' && a.expiresAt && new Date(a.expiresAt) < new Date()) {
    return { ...a, status: 'expired' };
  }
  return a;
}

export async function createApproval(approval) {
  const now = new Date();
  const record = {
    status: 'pending',
    priority: 'high',
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + APPROVAL_TTL_MS).toISOString(),
    ...approval,
  };
  if (useFs(record.uid)) {
    devApprovals.set(record.id, record);
  } else {
    const sb = supabase();
    if (sb) {
      const { error } = await sb.from('approvals').insert(toDb(record));
      // Fail loudly: if the gate can't be recorded there is nothing for the
      // user to approve, and the caller must not let the run proceed.
      if (error) throw new Error(`Failed to record approval: ${error.message}`);
    }
  }
  return record;
}

export async function getApproval(id, uid) {
  if (useFs(uid)) return withExpiry(devApprovals.get(id) || null);
  const sb = supabase();
  if (!sb) return null;
  const { data } = await sb.from('approvals').select('*').eq('id', id).maybeSingle();
  return withExpiry(fromDb(data));
}

/**
 * Pending approvals for a user, newest first.
 * `resume_state` is deliberately excluded — it can be hundreds of KB of node
 * output and the list view never needs it.
 */
export async function listPendingApprovals(uid, limit = 50) {
  if (useFs(uid)) {
    return [...devApprovals.values()]
      .filter(a => a.uid === uid)
      .map(withExpiry)
      .filter(a => a.status === 'pending')
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, limit)
      .map(({ resumeState, ...rest }) => ({
        ...rest,
        agentTitle: fsGetAgentInstance(rest.instanceId)?.title || 'Agent',
      }));
  }
  const sb = supabase();
  if (!sb) return [];
  const { data } = await sb
    .from('approvals')
    .select('id, uid, instance_id, execution_id, node_id, node_label, title, message, priority, status, expires_at, created_at')
    .eq('uid', uid)
    .eq('status', 'pending')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(limit);
  if (!data?.length) return [];

  const { data: agentRows } = await sb
    .from('user_agents')
    .select('instance_id, title, icon')
    .in('instance_id', [...new Set(data.map(r => r.instance_id))]);
  const agentMap = new Map((agentRows || []).map(r => [r.instance_id, r]));

  return data.map(row => ({
    ...fromDb(row),
    agentTitle: agentMap.get(row.instance_id)?.title || 'Agent',
    agentIcon:  agentMap.get(row.instance_id)?.icon  || '\u{1F916}',
  }));
}

export async function countPendingApprovals(uid) {
  if (useFs(uid)) return (await listPendingApprovals(uid, 500)).length;
  const sb = supabase();
  if (!sb) return 0;
  const { count } = await sb
    .from('approvals')
    .select('id', { count: 'exact', head: true })
    .eq('uid', uid)
    .eq('status', 'pending')
    .gt('expires_at', new Date().toISOString());
  return count || 0;
}

/**
 * Atomically move a pending approval to approved/rejected.
 *
 * Returns null when the approval was already decided. The Supabase branch
 * scopes the update to `status = 'pending'` so two clicks racing each other
 * can only produce one winner — without that, both would resume the same
 * suspended run and the workflow's actions would happen twice.
 */
export async function decideApproval(id, uid, decision, note) {
  const decidedAt = new Date().toISOString();
  if (useFs(uid)) {
    const existing = withExpiry(devApprovals.get(id));
    if (!existing || existing.uid !== uid || existing.status !== 'pending') return null;
    const updated = { ...existing, status: decision, decidedAt, decidedNote: note || null };
    devApprovals.set(id, updated);
    return updated;
  }
  const sb = supabase();
  if (!sb) return null;
  const { data } = await sb
    .from('approvals')
    .update({ status: decision, decided_at: decidedAt, decided_note: note || null })
    .eq('id', id)
    .eq('uid', uid)
    .eq('status', 'pending')
    .gt('expires_at', decidedAt)
    .select('*')
    .maybeSingle();
  return fromDb(data);
}

/** Drop the parked run state once it has been consumed — it is dead weight after resume. */
export async function clearResumeState(id, uid) {
  if (useFs(uid)) {
    const a = devApprovals.get(id);
    if (a) devApprovals.set(id, { ...a, resumeState: null });
    return;
  }
  const sb = supabase();
  if (sb) await sb.from('approvals').update({ resume_state: null }).eq('id', id).eq('uid', uid);
}
