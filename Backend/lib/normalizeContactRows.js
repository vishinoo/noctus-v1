// A workflow referencing {{Email}} or {{Name}} only works if the uploaded
// file's header row says exactly that — but real spreadsheets say "Email
// Address", "Contact Email", "Full Name", or split first/last into two
// columns. This adds canonical Email/Name keys alongside whatever the file
// actually had (never renames or removes the original columns — anything
// referencing the original header still works), so any list_upload agent's
// {{Email}}/{{Name}} references just work regardless of the real headers.
import { EMAIL_ALIASES, NAME_ALIASES, FIRST_NAME_ALIASES, LAST_NAME_ALIASES, findKeyByAlias, sniffEmailColumn } from './fieldAliases.js';

export function normalizeContactRows(rows) {
  if (!rows || !rows.length) return rows;

  let headers = Object.keys(rows[0]);
  if (!headers.includes('Email')) {
    const emailKey = findKeyByAlias(rows[0], EMAIL_ALIASES) || sniffEmailColumn(rows, headers);
    if (emailKey) rows = rows.map(r => ({ ...r, Email: r[emailKey] }));
  }

  headers = Object.keys(rows[0]);
  if (!headers.includes('Name')) {
    const nameKey = findKeyByAlias(rows[0], NAME_ALIASES);
    if (nameKey) {
      rows = rows.map(r => ({ ...r, Name: r[nameKey] }));
    } else {
      const firstKey = findKeyByAlias(rows[0], FIRST_NAME_ALIASES);
      const lastKey  = findKeyByAlias(rows[0], LAST_NAME_ALIASES);
      if (firstKey || lastKey) {
        rows = rows.map(r => ({ ...r, Name: [r[firstKey], r[lastKey]].filter(Boolean).join(' ').trim() }));
      }
    }
  }

  return rows;
}
