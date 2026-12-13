/**
 * One status vocabulary for skills.
 *
 * The product used to show three states — active, pending_setup, paused — and
 * a user could not tell the difference between the last two. Both rendered as
 * "not running", neither said why, and "paused" was frequently something the
 * system did on install rather than something the user chose. A state the user
 * did not pick and cannot explain is not a state, it is a bug with a label.
 *
 * So the UI now speaks two words:
 *
 *   Live  — it will run when its trigger fires. Nothing is owed.
 *   Draft — it will not run, and there is exactly one named reason why,
 *           with one thing the user can do about it.
 *
 * The three backend statuses are unchanged; billing and credential gating
 * still work the way they did. What changed is that every not-running skill
 * now has to account for itself.
 */

/**
 * @param {object} skill  installed instance (status, bindings, missingBindings)
 * @returns {{live:boolean, label:string, reason:string|null, cta:string|null, tone:'live'|'blocked'|'draft'}}
 */
export function skillStatus(skill) {
  if (!skill) return { live: false, label: 'Draft', reason: null, cta: null, tone: 'draft' };

  if (skill.status === 'active') {
    return { live: true, label: 'Live', reason: null, cta: null, tone: 'live' };
  }

  // Missing connections are the honest, common case and the only one the user
  // can actually fix in one click — so name the integration rather than saying
  // "needs setup", which is the phrasing that produced ten pieces of homework
  // and no explanation.
  const missing = missingConnections(skill);
  if (missing.length) {
    return {
      live: false,
      label: 'Draft',
      reason: missing.length === 1
        ? `Needs ${missing[0]}`
        : `Needs ${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}`,
      cta: 'Connect',
      tone: 'blocked',
    };
  }

  if (skill.status === 'pending_setup') {
    return { live: false, label: 'Draft', reason: 'Not finished setting up', cta: 'Finish setup', tone: 'blocked' };
  }

  // Everything reachable here is connected and simply switched off. That is a
  // real user choice, and it is the only case that should read as "paused".
  return { live: false, label: 'Draft', reason: 'Switched off', cta: 'Turn on', tone: 'draft' };
}

/**
 * Human names for the connections a skill still needs. Reads whichever shape
 * the backend supplied — `missingBindings` when the API resolved it, otherwise
 * inferred from unfilled `requiredBindings`.
 */
export function missingConnections(skill) {
  if (Array.isArray(skill?.missingBindings) && skill.missingBindings.length) {
    return skill.missingBindings.map(prettyBinding);
  }
  const required = skill?.requiredBindings || [];
  const bound    = skill?.bindings || {};
  return required.filter(k => !bound[k]).map(prettyBinding);
}

const BINDING_NAMES = {
  phone: 'a phone number', gmail: 'Gmail', google: 'Google Workspace',
  calendar: 'Google Calendar', sheets: 'Google Sheets', stripe: 'Stripe',
  quickbooks: 'QuickBooks', shopify: 'Shopify', slack: 'Slack',
  hubspot: 'HubSpot', twilio: 'SMS', outlook: 'Outlook', sms: 'SMS',
};

export function prettyBinding(key) {
  if (!key) return 'a connection';
  return BINDING_NAMES[key] || key.replace(/[_-]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * The last thing this skill actually did, as a sentence.
 *
 * The old cards showed a run *count*, which answers a question nobody asked —
 * "0 runs" four times across a dashboard is just an admission of failure in
 * small type. What an owner wants to know is whether the last one worked.
 */
export function lastOutcome(skill) {
  const last = skill?.lastRun || skill?.lastExecution || null;
  if (!last && !skill?.lastRunAt) return { text: 'Never run', tone: 'idle' };

  const ok = last ? (last.success ?? last.ok) : null;
  if (last?.awaitingApproval) return { text: 'Waiting on your approval', tone: 'waiting' };
  if (ok === false)           return { text: last.error ? `Failed — ${truncate(last.error, 60)}` : 'Last run failed', tone: 'fail' };
  if (ok === true || skill?.lastRunAt) {
    const summary = last?.summary || last?.outcome;
    return { text: summary ? truncate(summary, 70) : 'Last run succeeded', tone: 'ok' };
  }
  return { text: 'Never run', tone: 'idle' };
}

export const OUTCOME_TONE = {
  ok:      'var(--n-ok, #6ee7a0)',
  fail:    '#ef4444',
  waiting: '#f59e0b',
  idle:    'var(--n-sub)',
};

function truncate(s, n) {
  const t = String(s);
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
}
