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

// Dev fallback — resets on restart, fine for local testing
const devStore = new Map(); // uid → companyData

export async function getCompany(uid) {
  const sb = supabase();
  if (sb && isConfigured()) {
    const { data, error } = await sb
      .from('company_profiles')
      .select('*')
      .eq('uid', uid)
      .single();
    if (error && error.code !== 'PGRST116') throw error; // PGRST116 = row not found
    return data ? { ...data.data, uid } : null;
  }
  return devStore.get(uid) || null;
}

export async function upsertCompany(uid, patch) {
  const now = new Date().toISOString();
  const existing = await getCompany(uid) || {};
  const updated = { ...existing, ...patch, updatedAt: now };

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
  devStore.set(uid, { ...updated, uid });
  return { ...updated, uid };
}
