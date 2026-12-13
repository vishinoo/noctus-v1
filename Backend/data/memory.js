import { createClient } from '@supabase/supabase-js';
import { fsGetAgentInstance, fsReadMemory, fsWriteMemory, fsListMemory, fsDeleteMemory, fsClearAllMemory } from './fileStore.js';

const SUPABASE_URL         = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

// Singleton — one client, one connection pool, not a new client per call
let _sb = null;
function sb() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) return null;
  if (!_sb) _sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
  return _sb;
}

// store.js routes dev-user-123 (and anyone else Supabase isn't configured
// for) to the local file store via useFs(uid) — every other table here
// (agents, subscriptions, ...) follows that split. This one didn't: it only
// checked "is Supabase configured at all", so a dev account's knowledge-file
// uploads and memory writes were silently landing in the real database
// instead of the local dev store. fsGetAgentInstance succeeding is the same
// signal deleteAgentInstance already uses to know an instance lives locally.
function usesFileStore(instanceId) {
  return !!fsGetAgentInstance(instanceId);
}

export async function readMemory(instanceId, key) {
  if (usesFileStore(instanceId)) {
    const entry = fsReadMemory(instanceId, key);
    return entry ? { value: tryParse(entry.value), updatedAt: entry.updatedAt } : null;
  }
  const client = sb();
  if (client) {
    const { data } = await client
      .from('agent_memory')
      .select('value, updated_at')
      .eq('instance_id', instanceId)
      .eq('key', key)
      .single();
    return data ? { value: tryParse(data.value), updatedAt: data.updated_at } : null;
  }
  return null;
}

export async function writeMemory(instanceId, key, value) {
  const serialized = typeof value === 'string' ? value : JSON.stringify(value);
  const updatedAt  = new Date().toISOString();
  if (usesFileStore(instanceId)) {
    fsWriteMemory(instanceId, key, serialized, updatedAt);
  } else {
    const client = sb();
    if (client) {
      await client.from('agent_memory').upsert(
        { instance_id: instanceId, key, value: serialized, updated_at: updatedAt },
        { onConflict: 'instance_id,key' }
      );
    }
  }
  return { key, value: tryParse(serialized), updatedAt };
}

// This runs on every single agent execution (executor.js pulls it into
// context.__memory unconditionally), so an instance that's accumulated a
// lot of memory keys or knowledge files over time shouldn't turn every run
// into an unbounded fetch. 500 is generous relative to realistic usage —
// most recently-updated entries win, matching the existing ordering.
const MAX_MEMORY_ENTRIES = 500;

export async function listMemory(instanceId) {
  if (usesFileStore(instanceId)) {
    return fsListMemory(instanceId)
      .map(r => ({ key: r.key, value: tryParse(r.value), updatedAt: r.updatedAt }))
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      .slice(0, MAX_MEMORY_ENTRIES);
  }
  const client = sb();
  if (client) {
    const { data } = await client
      .from('agent_memory')
      .select('key, value, updated_at')
      .eq('instance_id', instanceId)
      .order('updated_at', { ascending: false })
      .limit(MAX_MEMORY_ENTRIES);
    return (data || []).map(r => ({ key: r.key, value: tryParse(r.value), updatedAt: r.updated_at }));
  }
  return [];
}

export async function deleteMemory(instanceId, key) {
  if (usesFileStore(instanceId)) {
    fsDeleteMemory(instanceId, key);
  } else {
    const client = sb();
    if (client) await client.from('agent_memory').delete().eq('instance_id', instanceId).eq('key', key);
  }
  return { deleted: true, key };
}

export async function clearAllMemory(instanceId) {
  if (usesFileStore(instanceId)) {
    fsClearAllMemory(instanceId);
  } else {
    const client = sb();
    if (client) await client.from('agent_memory').delete().eq('instance_id', instanceId);
  }
  return { cleared: true };
}

function tryParse(v) {
  try { return JSON.parse(v); } catch { return v; }
}
