import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL         = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

// Singleton — one client, one connection pool, not a new client per call
let _sb = null;
function sb() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) return null;
  if (!_sb) _sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
  return _sb;
}

// In-memory fallback when Supabase isn't configured
const mem = new Map();

export async function readMemory(instanceId, key) {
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
  const entry = mem.get(`${instanceId}:${key}`);
  return entry || null;
}

export async function writeMemory(instanceId, key, value) {
  const serialized = typeof value === 'string' ? value : JSON.stringify(value);
  const updatedAt  = new Date().toISOString();
  const client = sb();
  if (client) {
    await client.from('agent_memory').upsert(
      { instance_id: instanceId, key, value: serialized, updated_at: updatedAt },
      { onConflict: 'instance_id,key' }
    );
  } else {
    mem.set(`${instanceId}:${key}`, { value: tryParse(serialized), updatedAt });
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
  const result = [];
  for (const [k, v] of mem.entries()) {
    if (k.startsWith(`${instanceId}:`)) {
      result.push({ key: k.slice(instanceId.length + 1), ...v });
    }
  }
  result.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  return result.slice(0, MAX_MEMORY_ENTRIES);
}

export async function deleteMemory(instanceId, key) {
  const client = sb();
  if (client) {
    await client.from('agent_memory').delete().eq('instance_id', instanceId).eq('key', key);
  } else {
    mem.delete(`${instanceId}:${key}`);
  }
  return { deleted: true, key };
}

export async function clearAllMemory(instanceId) {
  const client = sb();
  if (client) {
    await client.from('agent_memory').delete().eq('instance_id', instanceId);
  } else {
    for (const k of [...mem.keys()]) {
      if (k.startsWith(`${instanceId}:`)) mem.delete(k);
    }
  }
  return { cleared: true };
}

function tryParse(v) {
  try { return JSON.parse(v); } catch { return v; }
}
