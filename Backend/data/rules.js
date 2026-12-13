/**
 * Standing Rules — the durable, visible answer to "did it actually hear me?".
 *
 * A rule is something the owner has told the business to always do (or never
 * do). It is deliberately NOT worker memory: memory is a private, append-only
 * scratchpad the agent writes to itself, and nothing in the UI promises it
 * changed anything. A rule is a first-class row with an owner, a scope, a
 * version, and a list of the skills it governs — so the product can say
 * "Rule saved. Applies to: After-Hours Call Catcher, Quote Follow-Up. Active
 * since 22:44" and have that be literally true.
 *
 * The contract that makes it worth having: every rule in here is injected into
 * the prompt of every run and every chat it scopes to (see rulesForInstance /
 * formatRulesForPrompt). If a rule exists and is active, it is in the model's
 * context. There is no path where the UI shows a rule that the agent cannot
 * see — that gap is the exact failure this object was built to close.
 *
 * Storage follows workers.js: Supabase for real users, the dev file store for
 * the dev user and unconfigured local setups.
 */
import { v4 as uuidv4 } from 'uuid';
import { supabase } from '../lib/supabase.js';
import {
  fsGetRules, fsGetRule, fsPutRule, fsUpdateRule, fsDeleteRule,
} from './fileStore.js';

const DEV_UID = 'dev-user-123';
const useFs = (uid) => !supabase() || uid === DEV_UID;

// A rule is a sentence, not a document. The cap is a product decision as much
// as a prompt-budget one: if it does not fit here it is a policy, and policy
// belongs in the company profile where it is edited deliberately.
export const RULE_MAX_LEN = 400;

// Every active rule rides in the prompt of every run it scopes to, so the
// count is bounded. Past this, rules stop being rules and start being noise
// the model averages over.
export const RULE_LIMIT = 40;

// How many prior versions we keep per rule. Enough to answer "what did this
// say last week and who changed it", not enough to grow unbounded.
export const RULE_HISTORY_LIMIT = 20;

// ── Shape ─────────────────────────────────────────────────────────────────────

/**
 * scope.kind:
 *   'all'    — governs every skill this user runs, present and future.
 *   'skills' — governs exactly scope.instanceIds.
 *
 * 'all' is the default because it matches how owners actually speak. "We never
 * promise same-day" is a fact about the business, not about one workflow, and
 * making the user pick a scope before the rule takes effect is how you get a
 * rule that silently governs nothing.
 */
function newRule(uid, patch = {}) {
  const now = new Date().toISOString();
  const text = String(patch.text || '').trim().slice(0, RULE_MAX_LEN);
  return {
    ruleId:  patch.ruleId || uuidv4(),
    uid,
    text,
    scope: normalizeScope(patch.scope),
    // 'active' | 'paused'. Paused keeps the row and its history but takes it
    // out of every prompt — the reversible version of delete.
    status:  patch.status === 'paused' ? 'paused' : 'active',
    // Where it came from. 'chat' rules are the important case: the owner said
    // something in conversation and the agent promoted it to a rule, which is
    // the moment the UI has to show a receipt.
    source:  patch.source || 'manual',
    // Provenance for a chat-born rule, so the Rules screen can link back to
    // the message that created it.
    sourceRef: patch.sourceRef || null,
    version: 1,
    history: [],
    createdAt:   now,
    updatedAt:   now,
    // Distinct from createdAt: a paused-then-resumed rule was not in force for
    // that gap, and "Active since" must not lie about it.
    activeSince: patch.status === 'paused' ? null : now,
  };
}

function normalizeScope(scope) {
  if (!scope || scope.kind === 'all') return { kind: 'all', instanceIds: [] };
  const ids = Array.isArray(scope.instanceIds)
    ? [...new Set(scope.instanceIds.filter(id => typeof id === 'string' && id))]
    : [];
  // A 'skills' scope with nothing in it governs nothing, which is a silently
  // dead rule. Collapse it to 'all' rather than store a no-op.
  return ids.length ? { kind: 'skills', instanceIds: ids } : { kind: 'all', instanceIds: [] };
}

function toDb(r) {
  return {
    rule_id: r.ruleId, uid: r.uid, text: r.text, scope: r.scope,
    status: r.status, source: r.source, source_ref: r.sourceRef,
    version: r.version, history: r.history,
    created_at: r.createdAt, updated_at: r.updatedAt, active_since: r.activeSince,
  };
}

function fromDb(row) {
  if (!row) return null;
  return {
    ruleId: row.rule_id, uid: row.uid, text: row.text,
    scope: normalizeScope(row.scope), status: row.status,
    source: row.source, sourceRef: row.source_ref,
    version: row.version || 1, history: row.history || [],
    createdAt: row.created_at, updatedAt: row.updated_at, activeSince: row.active_since,
  };
}

// ── Read ──────────────────────────────────────────────────────────────────────

export async function listRules(uid) {
  if (useFs(uid)) return fsGetRules(uid);
  const sb = supabase();
  const { data, error } = await sb.from('standing_rules').select('*').eq('uid', uid);
  if (error) throw error;
  return (data || []).map(fromDb);
}

export async function getRule(uid, ruleId) {
  if (useFs(uid)) return fsGetRule(ruleId);
  const sb = supabase();
  const { data, error } = await sb
    .from('standing_rules').select('*').eq('rule_id', ruleId).maybeSingle();
  if (error) throw error;
  const rule = fromDb(data);
  // Ownership is enforced here rather than trusted from the caller, so a
  // guessed id from another tenant reads as "not found" and not as a leak.
  return rule && rule.uid === uid ? rule : null;
}

/**
 * The rules that govern one skill instance. This is the function the executor
 * and the chat prompt call — everything else in this module exists to keep
 * what it returns honest.
 */
export async function rulesForInstance(uid, instanceId) {
  const all = await listRules(uid);
  return all.filter(r =>
    r.status === 'active' &&
    (r.scope.kind === 'all' || r.scope.instanceIds.includes(instanceId))
  );
}

/**
 * Which installed skills a rule actually governs right now, resolved against
 * the live install list. Used for the "Applies to: …" receipt.
 *
 * `installed` is passed in rather than imported to keep this module free of a
 * dependency on store.js — rules are read on the hot path of every run, and a
 * cycle there would be expensive to unpick later.
 */
export function appliesTo(rule, installed = []) {
  if (rule.scope.kind === 'all') return installed;
  const want = new Set(rule.scope.instanceIds);
  return installed.filter(a => want.has(a.instanceId));
}

/**
 * Render active rules as a prompt block. Kept here, next to the data, so the
 * executor and the chat route cannot drift into two different phrasings of the
 * same rules — the agent's behaviour and the Rules screen have to describe the
 * same thing or the whole object is theatre again.
 */
export function formatRulesForPrompt(rules) {
  const active = rules.filter(r => r.status === 'active');
  if (!active.length) return '';
  const lines = [
    'STANDING RULES FROM THE OWNER — these are not suggestions.',
    'They override your own judgement and anything in the catalog description.',
    'If a rule makes a job impossible, stop and say so rather than working around it.',
  ];
  for (const r of active) lines.push(`- ${r.text}`);
  return lines.join('\n');
}

// ── Write ─────────────────────────────────────────────────────────────────────

export async function createRule(uid, patch) {
  const text = String(patch?.text || '').trim();
  if (!text) throw new Error('Rule text is required');

  const existing = await listRules(uid);
  if (existing.length >= RULE_LIMIT) {
    throw new Error(`Rule limit reached (${RULE_LIMIT}). Remove one before adding another.`);
  }

  // A near-duplicate rule is worse than no rule: two subtly different versions
  // of the same instruction in one prompt is how you get inconsistent
  // behaviour that nobody can trace. Treat a repeat as an edit of the original.
  const dupe = existing.find(r => sameRule(r.text, text));
  if (dupe) {
    return { rule: await updateRule(uid, dupe.ruleId, { text, scope: patch.scope }), deduped: true };
  }

  const rule = newRule(uid, { ...patch, text });
  if (useFs(uid)) { fsPutRule(rule); return { rule, deduped: false }; }

  const sb = supabase();
  const { error } = await sb.from('standing_rules').insert(toDb(rule));
  if (error) throw error;
  return { rule, deduped: false };
}

export async function updateRule(uid, ruleId, patch) {
  const current = await getRule(uid, ruleId);
  if (!current) return null;

  const next = { ...current };
  let versioned = false;

  if (typeof patch.text === 'string' && patch.text.trim() &&
      patch.text.trim() !== current.text) {
    next.text = patch.text.trim().slice(0, RULE_MAX_LEN);
    versioned = true;
  }
  if (patch.scope !== undefined) {
    const scope = normalizeScope(patch.scope);
    if (JSON.stringify(scope) !== JSON.stringify(current.scope)) {
      next.scope = scope;
      versioned = true;
    }
  }
  if (patch.status === 'active' || patch.status === 'paused') {
    if (patch.status !== current.status) {
      next.status = patch.status;
      // Resuming restarts the clock. A rule that was off for a week did not
      // govern the runs in that week, and the receipt must not imply it did.
      next.activeSince = patch.status === 'active' ? new Date().toISOString() : null;
    }
  }

  // Only a change to what the rule *says or governs* cuts a version. Pausing
  // is a status change, not a new revision of the text.
  if (versioned) {
    next.version = current.version + 1;
    next.history = [
      ...(current.history || []),
      { version: current.version, text: current.text, scope: current.scope, at: current.updatedAt },
    ].slice(-RULE_HISTORY_LIMIT);
  }
  next.updatedAt = new Date().toISOString();

  if (useFs(uid)) { fsUpdateRule(ruleId, next); return next; }
  const sb = supabase();
  const { error } = await sb.from('standing_rules').update(toDb(next)).eq('rule_id', ruleId);
  if (error) throw error;
  return next;
}

export async function deleteRule(uid, ruleId) {
  const current = await getRule(uid, ruleId);
  if (!current) return false;
  if (useFs(uid)) { fsDeleteRule(ruleId); return true; }
  const sb = supabase();
  const { error } = await sb.from('standing_rules').delete().eq('rule_id', ruleId);
  if (error) throw error;
  return true;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Whether two rule texts are "the same instruction". Deliberately crude —
 * normalised punctuation and word order, no model call — because this runs on
 * the chat hot path and a false negative (one extra near-duplicate row the
 * user can delete) is much cheaper than a false positive (silently editing a
 * rule the user meant to add alongside the first).
 */
function sameRule(a, b) {
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const na = norm(a), nb = norm(b);
  if (na === nb) return true;
  const wa = new Set(na.split(' ').filter(w => w.length > 3));
  const wb = new Set(nb.split(' ').filter(w => w.length > 3));
  if (!wa.size || !wb.size) return false;
  const overlap = [...wa].filter(w => wb.has(w)).length;
  return overlap / Math.max(wa.size, wb.size) >= 0.85;
}
