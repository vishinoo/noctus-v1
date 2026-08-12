/**
 * One-time reconciliation: pause any active agents beyond a user's plan cap.
 * Keeps the oldest-installed active agents (by installedAt), pauses the newest
 * excess ones down to the plan's limit. Unlimited plans (agents === -1) are skipped.
 *
 * Usage:
 *   node scripts/reconcile-active-agent-caps.js          — dry run, prints what would change
 *   node scripts/reconcile-active-agent-caps.js --apply  — actually applies the changes
 */
import 'dotenv/config';
import { supabase, isConfigured } from '../lib/supabase.js';
import { PLANS } from '../routes/billing.js';

const APPLY = process.argv.includes('--apply');

async function main() {
  if (!isConfigured()) {
    console.error('Supabase not configured (SUPABASE_URL / SUPABASE_SERVICE_KEY missing). Nothing to reconcile.');
    return;
  }
  const sb = supabase();

  const { data: users, error: userErr } = await sb.from('users').select('uid, plan, email');
  if (userErr) throw userErr;

  let totalPaused = 0;
  let affectedUsers = 0;

  for (const user of users || []) {
    const planLimits = PLANS[user.plan || 'free'] || PLANS.free;
    if (planLimits.agents === -1) continue; // unlimited plan, nothing to cap

    const { data: agents, error: agentErr } = await sb
      .from('user_agents')
      .select('instance_id, title, status, installed_at')
      .eq('uid', user.uid)
      .eq('status', 'active');
    if (agentErr) throw agentErr;
    if (!agents || agents.length <= planLimits.agents) continue;

    // Keep the oldest N active, pause the rest
    const sorted = [...agents].sort((a, b) => new Date(a.installed_at) - new Date(b.installed_at));
    const toPause = sorted.slice(planLimits.agents);

    affectedUsers++;
    console.log(`\n${user.email || user.uid} — plan "${user.plan || 'free'}" (limit ${planLimits.agents}), ${agents.length} active`);
    for (const a of toPause) {
      console.log(`  ${APPLY ? 'pausing' : 'would pause'}: ${a.title} (${a.instance_id})`);
    }

    if (APPLY) {
      const ids = toPause.map(a => a.instance_id);
      const { error: updateErr } = await sb.from('user_agents').update({ status: 'paused' }).in('instance_id', ids);
      if (updateErr) throw updateErr;
    }
    totalPaused += toPause.length;
  }

  console.log(`\n${APPLY ? 'Paused' : 'Would pause'} ${totalPaused} agent(s) across ${affectedUsers} user(s).`);
  if (!APPLY && totalPaused > 0) console.log('Re-run with --apply to make it permanent.');
}

main().catch(err => { console.error(err); process.exit(1); });
