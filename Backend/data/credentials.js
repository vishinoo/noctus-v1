import crypto from 'crypto';
import { supabase, isConfigured } from '../lib/supabase.js';
import { setPhoneIndex } from './store.js';
import { fsGetCredentials, fsSetCredential, fsDeleteCredential } from './fileStore.js';

const ALGORITHM = 'aes-256-gcm';
const CURRENT_KEY_VERSION = 1;

function getKeyForVersion(version = 1) {
  const envVar = version === 1 ? 'CREDENTIAL_ENCRYPTION_KEY' : `CREDENTIAL_ENCRYPTION_KEY_V${version}`;
  const hex = process.env[envVar];
  if (hex && hex.length === 64) return Buffer.from(hex, 'hex');
  if (process.env.NODE_ENV === 'development') {
    console.warn(`[credentials] WARNING: ${envVar} not set — using insecure dev key.`);
    return Buffer.alloc(32, 'dev');
  }
  throw new Error(`${envVar} must be a 64-char hex string.`);
}

function encrypt(plaintext) {
  const key = getKeyForVersion(CURRENT_KEY_VERSION);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(plaintext), 'utf8'), cipher.final()]);
  return JSON.stringify({
    keyVersion: CURRENT_KEY_VERSION,
    iv:         iv.toString('hex'),
    authTag:    cipher.getAuthTag().toString('hex'),
    data:       encrypted.toString('hex'),
  });
}

function decrypt(encryptedStr) {
  const encryptedObj = typeof encryptedStr === 'string' ? JSON.parse(encryptedStr) : encryptedStr;
  const key = getKeyForVersion(encryptedObj.keyVersion ?? 1);
  const iv = Buffer.from(encryptedObj.iv, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(Buffer.from(encryptedObj.authTag, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedObj.data, 'hex')),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString('utf8'));
}

export async function storeCredential(uid, bindingKey, credentialData) {
  const encryptedValue = encrypt(credentialData);
  const sb = supabase();
  if (!sb) {
    fsSetCredential(uid, bindingKey, encryptedValue);
  } else {
    await sb.from('credentials').upsert(
      { uid, binding_key: bindingKey, encrypted_value: encryptedValue, updated_at: new Date().toISOString() },
      { onConflict: 'uid,binding_key' }
    );
  }
  if (bindingKey === 'phone' && credentialData.fromNumber) {
    await setPhoneIndex(uid, credentialData.fromNumber);
  }
}

export async function getCredential(uid, bindingKey) {
  const sb = supabase();
  let encryptedValue;
  if (!sb) {
    encryptedValue = fsGetCredentials(uid)[bindingKey] || null;
  } else {
    const { data } = await sb.from('credentials').select('encrypted_value').eq('uid', uid).eq('binding_key', bindingKey).single();
    encryptedValue = data?.encrypted_value;
  }
  if (!encryptedValue) return null;
  try { return decrypt(encryptedValue); } catch { return null; }
}

export async function getAllCredentials(uid) {
  const sb = supabase();
  const result = {};
  if (!sb) {
    const stored = fsGetCredentials(uid);
    for (const [key, encryptedValue] of Object.entries(stored)) {
      try { result[key] = decrypt(encryptedValue); } catch { /* skip */ }
    }
    return result;
  }
  const { data } = await sb.from('credentials').select('binding_key, encrypted_value').eq('uid', uid);
  for (const row of data || []) {
    try { result[row.binding_key] = decrypt(row.encrypted_value); } catch { /* skip */ }
  }
  return result;
}

export async function deleteCredential(uid, bindingKey) {
  const sb = supabase();
  if (!sb) { fsDeleteCredential(uid, bindingKey); return; }
  await sb.from('credentials').delete().eq('uid', uid).eq('binding_key', bindingKey);
}

export async function getConnectedBindings(uid) {
  const sb = supabase();
  if (!sb) {
    return Object.keys(fsGetCredentials(uid));
  }
  const { data } = await sb.from('credentials').select('binding_key').eq('uid', uid);
  return (data || []).map(r => r.binding_key);
}
