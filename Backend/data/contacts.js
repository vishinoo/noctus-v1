import { v4 as uuidv4 } from 'uuid';
import { supabase } from '../lib/supabase.js';

const mem = new Map(); // uid → contact[]

export async function saveContact(uid, fields) {
  const sb = supabase();
  const now = new Date().toISOString();

  if (!sb) {
    const list = mem.get(uid) || [];
    const existingIdx = fields.email ? list.findIndex(c => c.email === fields.email) : -1;
    if (existingIdx !== -1) {
      list[existingIdx] = { ...list[existingIdx], ...fields, updatedAt: now };
      mem.set(uid, list);
      return list[existingIdx];
    }
    const contact = { id: uuidv4(), uid, ...fields, source: fields.source || 'agent', createdAt: now, updatedAt: now };
    list.push(contact);
    mem.set(uid, list);
    return contact;
  }

  if (fields.email) {
    // Upsert by (uid, email)
    const row = {
      uid, name: fields.name || null, email: fields.email,
      phone: fields.phone || null, company: fields.company || null,
      notes: fields.notes || null, source: fields.source || 'agent',
      updated_at: now,
    };
    const { data, error } = await sb.from('contacts')
      .upsert(row, { onConflict: 'uid,email', ignoreDuplicates: false })
      .select()
      .single();
    if (error) throw error;
    return contactFromDb(data);
  }

  // No email — always insert
  const row = {
    id: uuidv4(), uid,
    name: fields.name || null, phone: fields.phone || null,
    company: fields.company || null, notes: fields.notes || null,
    source: fields.source || 'agent', created_at: now, updated_at: now,
  };
  const { data, error } = await sb.from('contacts').insert(row).select().single();
  if (error) throw error;
  return contactFromDb(data);
}

export async function getContacts(uid, limit = 200) {
  const sb = supabase();
  if (!sb) {
    const list = mem.get(uid) || [];
    return list.slice(-limit).reverse();
  }
  const { data } = await sb.from('contacts').select('*').eq('uid', uid).order('created_at', { ascending: false }).limit(limit);
  return (data || []).map(contactFromDb);
}

export async function getContact(uid, contactId) {
  const sb = supabase();
  if (!sb) return (mem.get(uid) || []).find(c => c.id === contactId) || null;
  const { data } = await sb.from('contacts').select('*').eq('uid', uid).eq('id', contactId).single();
  return contactFromDb(data);
}

export async function deleteContact(uid, contactId) {
  const sb = supabase();
  if (!sb) {
    mem.set(uid, (mem.get(uid) || []).filter(c => c.id !== contactId));
    return;
  }
  await sb.from('contacts').delete().eq('uid', uid).eq('id', contactId);
}

export async function exportContactsCsv(uid) {
  const contacts = await getContacts(uid, 10000);
  if (!contacts.length) return 'name,email,phone,company,notes,source,createdAt\n';
  const headers = ['name', 'email', 'phone', 'company', 'notes', 'source', 'createdAt'];
  const rows = contacts.map(c => headers.map(h => JSON.stringify(c[h] || '')).join(','));
  return [headers.join(','), ...rows].join('\n');
}

function contactFromDb(row) {
  if (!row) return null;
  return {
    id:        row.id,
    uid:       row.uid,
    name:      row.name,
    email:     row.email,
    phone:     row.phone,
    company:   row.company,
    notes:     row.notes,
    source:    row.source,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
