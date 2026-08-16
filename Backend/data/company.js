/**
 * Company context store.
 *
 * Every agent execution receives the company profile in context.__company.
 * This lets AI nodes reference service area, pricing, target customer, etc.
 * without the user wiring it up manually.
 *
 * Schema (all fields optional):
 *   name, industry, serviceArea, description, phone, website,
 *   services: [{ name, avgPrice }],
 *   team: [{ name, role }],
 *   avgJobValue, targetCustomer, businessHours, monthlyRevenue
 */

import { supabase, isConfigured } from '../lib/supabase.js';
import { fsGetUser, fsUpsertUser } from './fileStore.js';

const DEV_UID = 'dev-user-123';
const useFs = (uid) => !supabase() || uid === DEV_UID;

export async function getCompany(uid) {
  if (useFs(uid)) {
    const profile = fsGetUser(uid);
    return profile?.company || null;
  }
  const sb = supabase();
  if (sb && isConfigured()) {
    const { data, error } = await sb
      .from('company_profiles')
      .select('*')
      .eq('uid', uid)
      .single();
    if (error && error.code !== 'PGRST116') throw error;
    return data ? { ...data.data, uid } : null;
  }
  return null;
}

export async function upsertCompany(uid, patch) {
  const now = new Date().toISOString();
  const existing = await getCompany(uid) || {};
  const updated = { ...existing, ...patch, updatedAt: now };

  if (useFs(uid)) {
    const profile = fsGetUser(uid) || {};
    fsUpsertUser(uid, { ...profile, company: updated });
    return { ...updated, uid };
  }
  const sb = supabase();
  if (sb && isConfigured()) {
    const { data, error } = await sb
      .from('company_profiles')
      .upsert({ uid, data: updated, updated_at: now }, { onConflict: 'uid' })
      .select()
      .single();
    if (error) throw error;
    return { ...data.data, uid };
  }
  return { ...updated, uid };
}
