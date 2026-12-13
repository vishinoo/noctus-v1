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
  memory:            {},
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
    _data.memory            ??= {};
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
  delete _data.memory[instanceId];
  scheduleSave();
}

// ── Executions ────────────────────────────────────────────────────────────────

export function fsLogExecution(instanceId, entry) {
  if (!_data.executions[instanceId]) _data.executions[instanceId] = [];
  _data.executions[instanceId].push(entry);
  if (_data.executions[instanceId].length > 200) {
    _data.executions[instanceId] = _data.executions[instanceId].slice(-200);
  }
  scheduleSave();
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

// ── Memory (per-instance key/value — includes Knowledge file contents) ────────
// Same shape as the Supabase agent_memory table (instance_id, key, value,
// updated_at), just keyed by instanceId then key instead of rows in a table.

export function fsReadMemory(instanceId, key) {
  return _data.memory[instanceId]?.[key] || null;
}

export function fsWriteMemory(instanceId, key, value, updatedAt) {
  if (!_data.memory[instanceId]) _data.memory[instanceId] = {};
  _data.memory[instanceId][key] = { value, updatedAt };
  scheduleSave();
  return _data.memory[instanceId][key];
}

export function fsListMemory(instanceId) {
  const entries = _data.memory[instanceId] || {};
  return Object.entries(entries).map(([key, v]) => ({ key, value: v.value, updatedAt: v.updatedAt }));
}

export function fsDeleteMemory(instanceId, key) {
  if (_data.memory[instanceId]) {
    delete _data.memory[instanceId][key];
    scheduleSave();
  }
}

export function fsClearAllMemory(instanceId) {
  delete _data.memory[instanceId];
  scheduleSave();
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
      delete _data.memory[instanceId];
    }
  }
  delete _data.subscriptions[uid];
  delete _data.credentials[uid];
  scheduleSave();
}
