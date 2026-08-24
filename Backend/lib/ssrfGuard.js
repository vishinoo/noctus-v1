/**
 * SSRF guard — shared URL validation for all outbound fetches.
 *
 * The string-only regex checks in the old code could be bypassed with
 * integer/hex/octal IP forms (e.g. http://2130706433 -> 127.0.0.1), IPv6
 * loopback/mapped forms (::1, ::ffff:127.0.0.1), and DNS rebinding. The async
 * assertSafeUrl resolves the hostname and rejects it if ANY resolved address
 * is private/reserved, which defeats those bypasses.
 */

import { lookup } from 'node:dns/promises';

// Fast literal check — catches the common cases without a DNS round trip.
const PRIVATE_HOST_RE = /^(localhost|0\.0\.0\.0|127\.|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|169\.254\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|::ffff:|\[::1\]|fc00:|fd[0-9a-f]{2}:|fe[89ab][0-9a-f]:)/i;

function ipIsPrivate(ip) {
  const s = ip.toLowerCase();
  if (s === '0.0.0.0' || s === '::' || s === '::1' || s === '169.254.169.254') return true;
  if (s.startsWith('127.') || s.startsWith('10.') || s.startsWith('192.168.') || s.startsWith('169.254.') || s.startsWith('100.')) return true;
  if (s.startsWith('172.')) {
    const b = parseInt(s.split('.')[1] || '0', 10);
    if (b >= 16 && b <= 31) return true;
  }
  if (s.startsWith('fc') || s.startsWith('fd') || s.startsWith('fe8') || s.startsWith('fe9') || s.startsWith('fea') || s.startsWith('feb')) return true;
  if (s.startsWith('::ffff:')) {
    const v4 = s.slice(7);
    return ipIsPrivate(v4);
  }
  return false;
}

export function isPrivateHostLiteral(host) {
  return PRIVATE_HOST_RE.test(String(host || '').toLowerCase());
}

// Synchronous first-pass: protocol + literal host check only. Use assertSafeUrl
// (async) where actual fetching happens; use this for quick validation of
// user-supplied config before persisting.
export function isSafeUrlSync(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (!host || isPrivateHostLiteral(host)) return false;
    return true;
  } catch {
    return false;
  }
}

// Async, DNS-resolving check. Fails closed (returns false) when the hostname
// cannot be resolved. Rejects any URL whose resolved addresses include a
// private/reserved target — defeats integer IP forms, IPv6 mapped loopback,
// and DNS rebinding to the extent possible (a rebinding attacker can swap A
// records between validation and fetch; pair this with maxRedirects:0 and
// do not retry on the same socket).
export async function isSafeUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return false; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  const host = u.hostname.toLowerCase();
  if (!host || isPrivateHostLiteral(host)) return false;
  try {
    const addrs = await lookup(host, { all: true, verbatim: true });
    if (!addrs || addrs.length === 0) return false;
    for (const { address } of addrs) if (ipIsPrivate(address)) return false;
    return true;
  } catch {
    return false; // fail closed on resolution failure
  }
}

// Throwing variant for call sites that prefer exceptions.
export async function assertSafeUrl(raw) {
  if (!(await isSafeUrl(raw))) throw new Error(`Blocked private/internal URL: ${raw}`);
}