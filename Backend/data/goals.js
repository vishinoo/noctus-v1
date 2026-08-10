/**
 * Goals & plans store.
 *
 * A goal is a high-level user objective ("Get 20 leads this week").
 * The AI planner decomposes it into a step-by-step plan + agent list.
 * The user approves → agents are installed and activated.
 *
 * Status flow: draft → active → complete | cancelled
 */

import { supabase, isConfigured } from '../lib/supabase.js';
import crypto from 'crypto';

const devStore = new Map(); // uid → Goal[]

function newId() {
  return `goal_${crypto.randomBytes(6).toString('hex')}`;
}

export async function createGoal(uid, objective, plan) {
  const now = new Date().toISOString();
  const goal = {
    id: newId(),
    uid,
    objective,
    plan,
    status: 'draft',
    installedAgents: [],
    createdAt: now,
    updatedAt: now,
  };

  const sb = supabase();
  if (sb && isConfigured()) {
    const { data, error } = await sb.from('goals').insert(goal).select().single();
    if (error) throw error;
    return data;
  }
  const list = devStore.get(uid) || [];
  list.unshift(goal);
  devStore.set(uid, list);
  return goal;
}

export async function listGoals(uid) {
  const sb = supabase();
  if (sb && isConfigured()) {
    const { data, error } = await sb
      .from('goals')
      .select('*')
      .eq('uid', uid)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  }
  return devStore.get(uid) || [];
}

export async function getGoal(uid, goalId) {
  const sb = supabase();
  if (sb && isConfigured()) {
    const { data, error } = await sb
      .from('goals')
      .select('*')
      .eq('id', goalId)
      .eq('uid', uid)
      .single();
    if (error) throw error;
    return data;
  }
  return (devStore.get(uid) || []).find(g => g.id === goalId) || null;
}

export async function updateGoal(uid, goalId, patch) {
  const now = new Date().toISOString();
  const sb = supabase();
  if (sb && isConfigured()) {
    const { data, error } = await sb
      .from('goals')
      .update({ ...patch, updated_at: now })
      .eq('id', goalId)
      .eq('uid', uid)
      .select()
      .single();
    if (error) throw error;
    return data;
  }
  const list = devStore.get(uid) || [];
  const idx = list.findIndex(g => g.id === goalId);
  if (idx === -1) throw new Error('Goal not found');
  list[idx] = { ...list[idx], ...patch, updatedAt: now };
  devStore.set(uid, list);
  return list[idx];
}
