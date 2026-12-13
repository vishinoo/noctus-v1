// Shared "look through a list of common variations" matching — used
// wherever the system needs to find an email/name field but can't assume
// the source used the exact header name a workflow references (e.g.
// {{Email}}). One list, reused by the upload-time row normalizer
// (normalizeContactRows.js) and by runtime field resolution (integrations.js'
// email action), instead of two copies drifting apart.
export const EMAIL_ALIASES = ['email', 'e-mail', 'e mail', 'email address', 'emailaddress', 'contact email', 'work email'];
export const NAME_ALIASES  = ['name', 'full name', 'fullname', 'contact name', 'contact'];
export const FIRST_NAME_ALIASES = ['first name', 'firstname', 'first', 'given name'];
export const LAST_NAME_ALIASES  = ['last name', 'lastname', 'last', 'surname', 'family name'];
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function findKeyByAlias(obj, aliases) {
  if (!obj || typeof obj !== 'object') return null;
  return Object.keys(obj).find(k => aliases.includes(k.trim().toLowerCase())) || null;
}

// Single-object version of "does any value here look like a real email" —
// for a lone trigger payload (one webhook call, one loop item), not a batch
// of rows, so there's no confidence-score-across-many-rows to compute:
// the first value that matches the shape wins.
export function sniffEmailValue(obj) {
  if (!obj || typeof obj !== 'object') return null;
  for (const v of Object.values(obj)) {
    const s = String(v ?? '').trim();
    if (EMAIL_RE.test(s)) return s;
  }
  return null;
}

// Column-sniffing version for a batch of rows (upload-time normalization) —
// whichever column's non-empty values look like real emails most
// consistently wins, so a header that matches no alias at all ("Recipient",
// a blank/renamed header) still gets found.
export function sniffEmailColumn(rows, headers) {
  let best = null, bestScore = 0;
  for (const h of headers) {
    const vals = rows.map(r => String(r[h] ?? '').trim()).filter(Boolean);
    if (!vals.length) continue;
    const score = vals.filter(v => EMAIL_RE.test(v)).length / vals.length;
    if (score > bestScore && score >= 0.6) { best = h; bestScore = score; }
  }
  return best;
}
