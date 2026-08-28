/**
 * Workers — the persistent staff a user hires and names ("Maya — Growth").
 *
 * NAMING: the UI calls these **Agents**. In code they are workers, because
 * "agent" already means the installed workflow instance (data/store.js,
 * routes/agents.js, runAgentWorkflow, the user_agents table). Reusing the word
 * here would make both unreadable. The mapping is:
 *
 *   UI "Agent"     → worker            (this file)
 *   UI "Workflow"  → agent instance    (data/store.js)
 *   UI "Integration" → credential      (data/credentials.js)
 *
 * A worker does not own workflows. It is *authorized* for them: installed
 * workflows are a shared pool, and `authorized` lists which ones this worker
 * may invoke. Two workers can call the same workflow; each run is attributed
 * to whichever one asked for it.
 */
import { v4 as uuidv4 } from 'uuid';
import { supabase } from '../lib/supabase.js';
import {
  fsGetWorkers, fsGetWorker, fsPutWorker, fsUpdateWorker, fsDeleteWorker,
} from './fileStore.js';

const DEV_UID = 'dev-user-123';
const useFs = (uid) => !supabase() || uid === DEV_UID;

// The chat transcript rides along on the worker record, so it has to stay
// bounded for the same reason Indy's does — the whole row is rewritten on
// every message.
export const WORKER_HISTORY_LIMIT = 40;
export const WORKER_MEMORY_LIMIT  = 60;

// ── Shape ─────────────────────────────────────────────────────────────────────

function newWorker(uid, patch = {}) {
  const now = new Date().toISOString();
  return {
    workerId:   uuidv4(),
    uid,
    name:       patch.name    || 'New Agent',
    role:       patch.role    || 'Generalist',
    objective:  patch.objective || '',
    icon:       patch.icon    || '🧭',
    accent:     patch.accent  || '#5B8AFF',
    // Free text the worker is told about the business on top of the company
    // profile. Empty means "inherit the company profile unchanged".
    context:    patch.context || '',
    authorized: Array.isArray(patch.authorized) ? patch.authorized : [],
    // taskKind → instanceId → times it worked. Read when the worker picks a
    // workflow for a job it has done before; this is the whole learning story
    // for now, deliberately a counter rather than a model.
    affinity:   patch.affinity || {},
    // What this agent has cost, in cents. Tracked here rather than derived
    // from usage_logs because those rows are keyed by instance and user only —
    // nothing in them says which agent asked for the run.
    spentCents: patch.spentCents || 0,
    runCount:   patch.runCount || 0,
    // What the agent has picked up on the job: facts it was told, tools it
    // was given, jobs it ran. Append-only from the agent's side; the user can
    // delete an entry that's wrong. Capped for the same reason messages are —
    // the whole record is rewritten on every write.
    memory:     Array.isArray(patch.memory) ? patch.memory : [],
    messages:   [],
    createdAt:  now,
    updatedAt:  now,
  };
}

// ── Read ──────────────────────────────────────────────────────────────────────

export async function listWorkers(uid) {
  if (useFs(uid)) return fsGetWorkers(uid);
  const sb = supabase();
  const { data, error } = await sb.from('workers').select('*').eq('uid', uid);
  if (error) throw error;
  return (data || []).map(row => ({ ...row.data, workerId: row.worker_id, uid: row.uid }));
}

export async function getWorker(workerId) {
  const local = fsGetWorker(workerId);
  if (local) return local;
  const sb = supabase();
  if (!sb) return null;
  const { data, error } = await sb.from('workers').select('*').eq('worker_id', workerId).single();
  if (error && error.code !== 'PGRST116') throw error;
  return data ? { ...data.data, workerId: data.worker_id, uid: data.uid } : null;
}

// ── Write ─────────────────────────────────────────────────────────────────────

export async function createWorker(uid, patch) {
  const worker = newWorker(uid, patch);
  if (useFs(uid)) { fsPutWorker(worker); return worker; }
  const sb = supabase();
  const { error } = await sb.from('workers').insert({
    worker_id: worker.workerId, uid, data: worker, updated_at: worker.updatedAt,
  });
  if (error) throw error;
  return worker;
}

export async function updateWorker(workerId, patch) {
  const existing = await getWorker(workerId);
  if (!existing) return null;
  const updated = { ...existing, ...patch, updatedAt: new Date().toISOString() };
  // Never let the transcript grow without bound — trimmed from the front so
  // the most recent exchange always survives.
  if (Array.isArray(updated.messages)) {
    updated.messages = updated.messages.slice(-WORKER_HISTORY_LIMIT);
  }
  if (Array.isArray(updated.memory)) {
    updated.memory = updated.memory.slice(-WORKER_MEMORY_LIMIT);
  }
  if (fsGetWorker(workerId)) { fsUpdateWorker(workerId, updated); return updated; }
  const sb = supabase();
  if (!sb) return updated;
  const { error } = await sb.from('workers')
    .update({ data: updated, updated_at: updated.updatedAt })
    .eq('worker_id', workerId);
  if (error) throw error;
  return updated;
}

export async function deleteWorker(workerId) {
  if (fsGetWorker(workerId)) { fsDeleteWorker(workerId); return; }
  const sb = supabase();
  if (!sb) return;
  const { error } = await sb.from('workers').delete().eq('worker_id', workerId);
  if (error) throw error;
}

// ── Behaviour ─────────────────────────────────────────────────────────────────

/**
 * Append something the agent learned. `source` says where it came from so the
 * timeline can show whether a fact was told to it, inferred from a run, or a
 * tool it was handed.
 */
export async function remember(workerId, entry) {
  const worker = await getWorker(workerId);
  if (!worker || !entry?.text) return null;
  const text = String(entry.text).trim().slice(0, 400);
  if (!text) return null;
  // Don't stack the same fact twice — agents repeat themselves.
  const existing = worker.memory || [];
  if (existing.some(m => m.text.toLowerCase() === text.toLowerCase())) return worker;
  return updateWorker(workerId, {
    memory: [...existing, {
      id: uuidv4(),
      text,
      source: entry.source || 'chat',
      at: new Date().toISOString(),
    }],
  });
}

/** Drop one remembered entry — the user's escape hatch for a wrong fact. */
export async function forget(workerId, memoryId) {
  const worker = await getWorker(workerId);
  if (!worker) return null;
  return updateWorker(workerId, {
    memory: (worker.memory || []).filter(m => m.id !== memoryId),
  });
}

/** Add the cost of one run this agent initiated. */
export async function addSpend(workerId, cents) {
  const worker = await getWorker(workerId);
  if (!worker) return null;
  return updateWorker(workerId, {
    spentCents: (worker.spentCents || 0) + Math.max(0, Math.round(cents || 0)),
    runCount:   (worker.runCount || 0) + 1,
  });
}

/**
 * Record that `instanceId` did the job for `taskKind`. Called after a run the
 * worker chose, so next time the same kind of task comes up the workflow that
 * has actually worked sorts first.
 */
export async function bumpAffinity(workerId, taskKind, instanceId) {
  const worker = await getWorker(workerId);
  if (!worker || !taskKind || !instanceId) return null;
  const affinity = { ...(worker.affinity || {}) };
  const forKind = { ...(affinity[taskKind] || {}) };
  forKind[instanceId] = (forKind[instanceId] || 0) + 1;
  affinity[taskKind] = forKind;
  return updateWorker(workerId, { affinity });
}

