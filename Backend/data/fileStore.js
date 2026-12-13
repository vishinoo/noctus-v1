/**
 * File-based persistence for dev mode (no Supabase configured).
 * Writes a single JSON file next to this module; reads it on startup.
 * Writes are debounced 500ms so rapid mutations don't thrash disk.
 */
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dir   = dirname(fileURLToPath(import.meta.url));
const DB_PATH = join(__dir, 'dev-db.json');

let _data = {
  users:             {},
  userAgents:        {},
  marketplaceAgents: [],
  executions:        {},
  subscriptions:     {},
  credentials:       {},
  workers:           {},
  rules:             {},
  waitlist:          [],
};

// Load on startup
if (existsSync(DB_PATH)) {
  try {
    _data = JSON.parse(readFileSync(DB_PATH, 'utf8'));
    // Ensure all top-level keys exist (backward compat)
    _data.users             ??= {};
    _data.userAgents        ??= {};
    _data.marketplaceAgents ??= [];
    _data.executions        ??= {};
    _data.subscriptions     ??= {};
    _data.credentials       ??= {};
    _data.workers           ??= {};
    _data.rules             ??= {};
    _data.waitlist          ??= [];
  } catch (e) {
    console.warn('[fileStore] Failed to parse dev-db.json, starting fresh:', e.message);
  }
}

let _saveTimer = null;
function scheduleSave() {
  if (_saveTimer) clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => {
    try { writeFileSync(DB_PATH, JSON.stringify(_data, null, 2)); }
    catch (e) { console.warn('[fileStore] Write failed:', e.message); }
  }, 500);
}

// ── Waitlist ──────────────────────────────────────────────────────────────────
// Fallback store for landing-page signups when Supabase is unavailable. Append
// only — a duplicate line is cheap, a lost early-access email is not.

export function fsAddWaitlist(entry) {
  _data.waitlist.push(entry);
  scheduleSave();
  return entry;
}

export function fsGetWaitlist() {
  return _data.waitlist;
}

// ── Users ─────────────────────────────────────────────────────────────────────

export function fsGetUser(uid) {
  return _data.users[uid] || null;
}

export function fsUpsertUser(uid, data) {
  const existing = _data.users[uid] || {};
  _data.users[uid] = { ...existing, ...data, uid };
  scheduleSave();
  return _data.users[uid];
}

// ── User agents ───────────────────────────────────────────────────────────────

export function fsGetUserAgents(uid) {
  return Object.values(_data.userAgents).filter(a => a.uid === uid);
}

export function fsGetAgentInstance(instanceId) {
  return _data.userAgents[instanceId] || null;
}

export function fsInstallAgent(instance) {
  _data.userAgents[instance.instanceId] = instance;
  scheduleSave();
  return instance;
}

export function fsUpdateAgentInstance(instanceId, patch) {
  const existing = _data.userAgents[instanceId];
  if (existing) {
    _data.userAgents[instanceId] = { ...existing, ...patch };
    scheduleSave();
  }
}

export function fsDeleteAgentInstance(instanceId) {
  delete _data.userAgents[instanceId];
  scheduleSave();
}

// ── Workers ───────────────────────────────────────────────────────────────────
// The persistent worker the user hires and names ("Maya — Growth"). Surfaced
// in the UI as an *Agent*; called a worker in code because "agent" is already
// the installed workflow instance, three modules deep.

export function fsGetWorkers(uid) {
  return Object.values(_data.workers).filter(w => w.uid === uid);
}

export function fsGetWorker(workerId) {
  return _data.workers[workerId] || null;
}

export function fsPutWorker(worker) {
  _data.workers[worker.workerId] = worker;
  scheduleSave();
  return worker;
}

export function fsUpdateWorker(workerId, patch) {
  const existing = _data.workers[workerId];
  if (existing) {
    _data.workers[workerId] = { ...existing, ...patch };
    scheduleSave();
  }
  return _data.workers[workerId] || null;
}

export function fsDeleteWorker(workerId) {
  delete _data.workers[workerId];
  scheduleSave();
}

// ── Standing rules ────────────────────────────────────────────────────────────

// Owner-stated rules that govern what the agents may do. Kept in their own
// bucket rather than on the worker record because a rule outlives the agent
// that heard it: fire the agent, the rule still stands.

export function fsGetRules(uid) {
  return Object.values(_data.rules).filter(r => r.uid === uid);
}

export function fsGetRule(ruleId) {
  return _data.rules[ruleId] || null;
}

export function fsPutRule(rule) {
  _data.rules[rule.ruleId] = rule;
  scheduleSave();
  return rule;
}

export function fsUpdateRule(ruleId, patch) {
  const existing = _data.rules[ruleId];
  if (existing) {
    _data.rules[ruleId] = { ...existing, ...patch };
    scheduleSave();
  }
  return _data.rules[ruleId] || null;
}

export function fsDeleteRule(ruleId) {
  delete _data.rules[ruleId];
  scheduleSave();
}

// ── Executions ────────────────────────────────────────────────────────────────

export function fsLogExecution(instanceId, entry) {
  if (!_data.executions[instanceId]) _data.executions[instanceId] = [];
  const list = _data.executions[instanceId];
  // A run now writes twice — once as 'running' when it starts, once with the
  // final result — so this has to update in place on the second write rather
  // than append a duplicate row for the same execution.
  const at = entry.id ? list.findIndex(e => e.id === entry.id) : -1;
  if (at >= 0) list[at] = { ...list[at], ...entry };
  else list.push(entry);
  if (list.length > 200) _data.executions[instanceId] = list.slice(-200);
  scheduleSave();
}

// Unfinished runs across a user's agents, newest first — backs the dashboard's
// Active Work band on the dev/file path.
export function fsGetActiveRuns(uid) {
  const out = [];
  for (const agent of fsGetUserAgents(uid)) {
    for (const e of _data.executions[agent.instanceId] || []) {
      if (e.status === 'running' || e.status === 'awaiting_approval') {
        out.push({ ...e, agentTitle: agent.title, agentIcon: agent.icon || '\u{1F916}' });
      }
    }
  }
  return out.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
}

export function fsGetExecutionLogs(instanceId, limit = 50) {
  const logs = _data.executions[instanceId] || [];
  return logs.slice(-limit).reverse();
}

// ── Marketplace ───────────────────────────────────────────────────────────────

export function fsGetMarketplaceAgents() {
  return _data.marketplaceAgents;
}

export function fsAddMarketplaceAgent(agent) {
  _data.marketplaceAgents.push(agent);
  scheduleSave();
  return agent;
}

// ── Subscriptions ─────────────────────────────────────────────────────────────

export function fsGetSubscription(uid) {
  return _data.subscriptions[uid] || null;
}

export function fsSetSubscription(uid, data) {
  _data.subscriptions[uid] = { ...(_data.subscriptions[uid] || {}), ...data, uid };
  scheduleSave();
}

// ── All agent instances (cross-user scan for trigger dispatch) ────────────────

export function fsGetAllAgentInstances() {
  return Object.values(_data.userAgents);
}

// ── Credentials (for dev persistence) ────────────────────────────────────────

export function fsGetCredentials(uid) {
  return _data.credentials[uid] || {};
}

export function fsSetCredential(uid, key, value) {
  if (!_data.credentials[uid]) _data.credentials[uid] = {};
  _data.credentials[uid][key] = value;
  scheduleSave();
}

export function fsDeleteCredential(uid, key) {
  if (_data.credentials[uid]) {
    delete _data.credentials[uid][key];
    scheduleSave();
  }
}

// ── Account deletion ──────────────────────────────────────────────────────────
// File-store has no foreign-key cascades, so every section this module
// tracks for a uid needs an explicit delete here — mirrors the scope of
// store.js's Supabase-mode deleteUser (user row + owned agent instances +
// their execution logs + subscription + credentials).
export function fsDeleteUser(uid) {
  delete _data.users[uid];
  for (const [instanceId, agent] of Object.entries(_data.userAgents)) {
    if (agent.uid === uid) {
      delete _data.userAgents[instanceId];
      delete _data.executions[instanceId];
    }
  }
  delete _data.subscriptions[uid];
  delete _data.credentials[uid];
  scheduleSave();
}
