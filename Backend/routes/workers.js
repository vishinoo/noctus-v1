/**
 * Workers — the persistent staff on My Team. Surfaced in the UI as "Agents";
 * see data/workers.js for why the code says worker.
 *
 *   GET    /api/workers                    — list
 *   POST   /api/workers                    — hire one (auto-drafted from company context)
 *   GET    /api/workers/:workerId          — one, with its authorized workflows resolved
 *   PATCH  /api/workers/:workerId          — rename, re-scope, re-authorize
 *   DELETE /api/workers/:workerId          — fire
 *   POST   /api/workers/:workerId/chat     — talk to it; may come back with actions
 *   POST   /api/workers/:workerId/run      — invoke one authorized workflow
 *   GET    /api/workers/:workerId/outputs  — what it has actually done
 *
 * A worker never owns a workflow. Installed workflows are a shared pool and
 * `authorized` says which ones this worker may call, so two workers can use
 * the same one and each run is attributed to whoever asked.
 */
import { Router } from 'express';
import { verifyToken } from '../middleware/auth.js';
import {
  listWorkers, getWorker, createWorker, updateWorker, deleteWorker,
  bumpAffinity, addSpend, remember, forget,
} from '../data/workers.js';
import {
  getUserAgents, getAgentInstance, getExecutionLogs, installAgent,
  BUILTIN_AGENTS, BUILTIN_AGENTS_BY_ID,
} from '../data/store.js';
import { getCompany } from '../data/company.js';
import { getAllCredentials } from '../data/credentials.js';
import { runAgentWorkflow } from '../engine/executor.js';
import { completeChat, parseActions } from '../lib/llm.js';
import { safeErrorMessage } from '../lib/errors.js';
import { listRules, createRule, formatRulesForPrompt, appliesTo } from '../data/rules.js';

export const workerRoutes = Router();

/**
 * Installed instances don't carry `category` — installAgent copies title, icon
 * and workflow but not the taxonomy. It's on the catalog template, reachable
 * through the agentId the instance does keep. Everything here that reasons
 * about category goes through this rather than reading a field that is always
 * undefined.
 */
function withCategory(instances) {
  return instances.map(a => ({
    ...a,
    category: a.category || BUILTIN_AGENTS_BY_ID.get(a.agentId)?.category || 'Other',
  }));
}

// Every route below is scoped to one worker the caller owns. Resolving and
// ownership-checking in one place keeps the handlers from each re-deriving it
// and one of them eventually forgetting the uid check.
async function loadOwnedWorker(req, res) {
  const worker = await getWorker(req.params.workerId);
  if (!worker) { res.status(404).json({ error: 'Agent not found' }); return null; }
  if (worker.uid !== req.user.uid) { res.status(404).json({ error: 'Agent not found' }); return null; }
  return worker;
}

// ── Roles ─────────────────────────────────────────────────────────────────────
/**
 * An agent owns a DOMAIN, not a task.
 *
 * The first pass at this was task-shaped — one agent for abandoned carts,
 * another for unpaid invoices — which is the wrong unit twice over. You don't
 * hire someone to chase one thing, and a solopreneur has no time to assemble a
 * team out of a dozen single-purpose workers. These are the jobs a solo
 * operator actually wishes were off their plate, each broad enough to own an
 * outcome and specific enough that you can tell what it did today.
 *
 * `names` are the working names an agent of that role can be given: short,
 * concrete, non-human. `wants` are real catalog categories (Sales, Operations,
 * CX, E-Commerce, Marketing, Content, Finance, Strategy, Reputation, Support,
 * Communication, Analytics, Productivity, Research) — a role naming a category
 * the catalog doesn't use silently authorizes nothing.
 */
export const WORKER_ROLES = [
  {
    id: 'role-store', role: 'Store Manager', accent: '#5B8AFF',
    objective: 'Run the shop day to day — orders out the door, listings right, nothing stuck or forgotten.',
    blurb: 'Owns the storefront: orders, fulfilment, returns and the small things that go wrong quietly.',
    wants: ['E-Commerce', 'Operations', 'Productivity'],
    names: ['Storefront', 'Counter', 'Aisle', 'Depot'],
  },
  {
    id: 'role-social', role: 'Social Media Manager', accent: '#f472b6',
    objective: 'Keep the brand posting, replying and visible without you having to think about it.',
    blurb: 'Owns content and social: what goes out, when, and what comes back.',
    wants: ['Marketing', 'Content', 'Reputation', 'Communication'],
    names: ['Signal', 'Broadcast', 'Feed', 'Chorus'],
  },
  {
    id: 'role-inventory', role: 'Inventory Manager', accent: '#4ade80',
    objective: 'Know what is about to run out and what is dead money on the shelf, before either costs you.',
    blurb: 'Owns stock: levels, reorder timing, suppliers and what is not selling.',
    wants: ['Operations', 'E-Commerce', 'Analytics'],
    names: ['Stock', 'Pallet', 'Reserve', 'Crate'],
  },
  {
    id: 'role-books', role: 'Bookkeeper', accent: '#fbbf24',
    objective: 'Keep the money straight — invoices out, payments chased, books current enough to trust.',
    blurb: 'Owns the finances: billing, chasing, expenses and where the money actually went.',
    wants: ['Finance', 'Analytics'],
    names: ['Ledger', 'Tally', 'Balance', 'Reckon'],
  },
  {
    id: 'role-support', role: 'Customer Manager', accent: '#a78bfa',
    objective: 'Answer everyone quickly and turn a decent experience into a repeat customer.',
    blurb: 'Owns the customer relationship: inbox, complaints, reviews and win-backs.',
    wants: ['CX', 'Support', 'Reputation', 'Communication'],
    names: ['Rapport', 'Echo', 'Tend', 'Vouch'],
  },
  {
    id: 'role-sales', role: 'Sales Manager', accent: '#22d3ee',
    objective: 'Find the next customer and keep the pipeline from going quiet.',
    blurb: 'Owns new business: prospects, outreach, follow-up and what the market is doing.',
    wants: ['Sales', 'Research', 'Strategy'],
    names: ['Pipeline', 'Forage', 'Outreach', 'Prospect'],
  },
  {
    id: 'role-desk', role: 'Admin Manager', accent: '#f97316',
    objective: 'Handle the admin that eats your week — the inbox, the calendar, the paperwork.',
    blurb: 'Owns the back office: scheduling, triage, documents and follow-ups nobody else picks up.',
    wants: ['Productivity', 'Communication', 'Operations'],
    names: ['Desk', 'Slate', 'Concierge', 'Clerk'],
  },
  {
    id: 'role-scout', role: 'Market Analyst', accent: '#94a3b8',
    objective: 'Tell you what the market and your competitors are doing before it costs you a sale.',
    blurb: 'Owns the outside view: competitor watch, pricing, trends and the numbers behind them.',
    wants: ['Research', 'Strategy', 'Analytics'],
    names: ['Scout', 'Compass', 'Lookout', 'Radar'],
  },
];

/** First unused name for the role, so a second Store Manager isn't also "Storefront". */
function pickName(role, taken) {
  const spec = WORKER_ROLES.find(r => r.role === role);
  const pool = spec?.names || ['Agent'];
  const used = new Set(taken.map(w => (w.name || '').toLowerCase()));
  return pool.find(n => !used.has(n.toLowerCase())) || `${pool[0]} ${taken.length + 1}`;
}

/**
 * Which installed tools a freshly hired agent starts out reaching for.
 *
 * Category match, not a model call: it runs on every hire, has to be instant,
 * and "the Bookkeeper starts with the Finance tools" is a rule a user can
 * predict and correct. It is a starting kit, not a wall — an agent can run any
 * installed tool and ask to install what it lacks.
 *
 * No fallback when nothing matches: starting a Bookkeeper on eight e-commerce
 * tools because it matched none is worse than starting it on zero.
 */
export function autoAuthorize(installed, role) {
  const spec = WORKER_ROLES.find(r => r.role === role);
  if (!spec) return [];
  const wants = new Set(spec.wants);
  return installed.filter(a => wants.has(a.category)).map(a => a.instanceId);
}

// ── List / create ─────────────────────────────────────────────────────────────

workerRoutes.get('/', verifyToken, async (req, res) => {
  try {
    const workers = await listWorkers(req.user.uid);
    res.json({ workers, roles: WORKER_ROLES });
  } catch (err) {
    console.error('[workers] list:', err.message);
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

workerRoutes.post('/', verifyToken, async (req, res) => {
  try {
    const { name, role, starterId } = req.body || {};

    // Hiring a starter is hiring its role — same code path, so a starter and
    // a hand-picked role can never drift apart.
    if (starterId) {
      const st = WORKER_ROLES.find(x => x.id === starterId);
      if (!st) return res.status(404).json({ error: 'No such starter agent' });
      const [inst, existing] = await Promise.all([
        getUserAgents(req.user.uid).catch(() => []).then(withCategory),
        listWorkers(req.user.uid).catch(() => []),
      ]);
      const worker = await createWorker(req.user.uid, {
        name:       pickName(st.role, existing),
        role:       st.role,
        objective:  st.objective,
        accent:     st.accent,
        authorized: autoAuthorize(inst, st.role),
      });
      return res.status(201).json({ worker });
    }

    const spec = WORKER_ROLES.find(r => r.role === role) || WORKER_ROLES[0];
    const [installed, existing] = await Promise.all([
      getUserAgents(req.user.uid).catch(() => []).then(withCategory),
      listWorkers(req.user.uid).catch(() => []),
    ]);
    const worker = await createWorker(req.user.uid, {
      name:       (typeof name === 'string' && name.trim()) ? name.trim().slice(0, 60) : pickName(spec.role, existing),
      role:       spec.role,
      objective:  typeof req.body?.objective === 'string' ? req.body.objective.slice(0, 500) : spec.objective,
      accent:     spec.accent,
      authorized: autoAuthorize(installed, spec.role),
    });
    res.status(201).json({ worker });
  } catch (err) {
    console.error('[workers] create:', err.message);
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

// ── Starter agents ────────────────────────────────────────────────────────────
// What Discover's Agents tab offers. These ARE the roles — there is no second
// list. The first version kept starters and roles apart and immediately grew
// two Growth starters and two Customer Success ones that did the same job,
// which is exactly the overlap one list can't have.

workerRoutes.get('/starters', verifyToken, async (req, res) => {
  try {
    const installed = withCategory(await getUserAgents(req.user.uid).catch(() => []));
    res.json({
      starters: WORKER_ROLES.map(r => ({
        id: r.id, name: r.names[0], role: r.role, accent: r.accent,
        objective: r.objective, blurb: r.blurb,
        // Say up front how much of the job it could actually do today, rather
        // than hiring someone with nothing to run.
        toolCount: autoAuthorize(installed, r.role).length,
      })),
    });
  } catch (err) {
    console.error('[workers] starters:', err.message);
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

/**
 * Build an agent from a plain-English brief — "chase abandoned carts and win
 * the sale back". The model picks the role and writes the objective; the name
 * and the tool authorization come from the same deterministic code the manual
 * hire path uses, so a generated agent is indistinguishable from a hired one
 * and there's one place to fix if authorization is wrong.
 *
 * Indy calls this too, which is what makes "get me someone to handle X" work.
 */
workerRoutes.post('/generate', verifyToken, async (req, res) => {
  try {
    const task = req.body?.task;
    if (typeof task !== 'string' || !task.trim()) {
      return res.status(400).json({ error: 'task required' });
    }
    if (task.length > 600) return res.status(400).json({ error: 'Task description too long' });

    const [installed, existing, company] = await Promise.all([
      getUserAgents(req.user.uid).catch(() => []).then(withCategory),
      listWorkers(req.user.uid).catch(() => []),
      getCompany(req.user.uid).catch(() => null),
    ]);

    const raw = await completeChat({
      system: [
        'You assign a new member of staff to a job. Reply with ONLY a JSON object, no prose, no fence.',
        `{"role":"<one of: ${WORKER_ROLES.map(r => r.role).join(' | ')}>","objective":"<one sentence, second person, what this agent is responsible for>"}`,
        company?.industry ? `The business is in: ${String(company.industry).slice(0, 120)}.` : '',
        'Pick the role that best owns the job. Never invent a role outside the list.',
      ].filter(Boolean).join('\n'),
      messages: [{ role: 'user', content: task.slice(0, 600) }],
      maxTokens: 200,
    });

    // A model that returns junk shouldn't fail the request — falling back to
    // the first role still gives the user a working agent they can re-aim.
    let parsed = {};
    try { parsed = JSON.parse((raw.match(/\{[\s\S]*\}/) || ['{}'])[0]); } catch { /* keep {} */ }
    const spec = WORKER_ROLES.find(r => r.role === parsed.role) || WORKER_ROLES[0];
    const objective = typeof parsed.objective === 'string' && parsed.objective.trim()
      ? parsed.objective.trim().slice(0, 500)
      : task.trim().slice(0, 500);

    const worker = await createWorker(req.user.uid, {
      name:       pickName(spec.role, existing),
      role:       spec.role,
      objective,
      accent:     spec.accent,
      context:    `Created for this brief: ${task.trim().slice(0, 400)}`,
      authorized: autoAuthorize(installed, spec.role),
    });
    res.status(201).json({ worker });
  } catch (err) {
    console.error('[workers] generate:', err.message);
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

// ── One worker ────────────────────────────────────────────────────────────────

workerRoutes.get('/:workerId', verifyToken, async (req, res) => {
  try {
    const worker = await loadOwnedWorker(req, res);
    if (!worker) return;
    const installed = withCategory(await getUserAgents(req.user.uid).catch(() => []));
    const authorized = new Set(worker.authorized || []);
    res.json({
      worker,
      // Both halves of the "has 87 / currently using 4" split, resolved server
      // side so the client never has to cross-reference two lists.
      workflows: installed.map(a => ({
        instanceId: a.instanceId, title: a.title, icon: a.icon,
        // agentId drives the tool's icon on the client — without it every
        // tool falls back to the generic category glyph.
        agentId: a.agentId,
        category: a.category, status: a.status,
        // The detail panel's Integrations tab is built from these — without
        // them it renders an empty list for every agent.
        requiredBindings: a.requiredBindings || [],
        authorized: authorized.has(a.instanceId),
      })),
    });
  } catch (err) {
    console.error('[workers] get:', err.message);
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

workerRoutes.patch('/:workerId', verifyToken, async (req, res) => {
  try {
    const worker = await loadOwnedWorker(req, res);
    if (!worker) return;
    const patch = {};
    if (typeof req.body?.name === 'string')      patch.name      = req.body.name.trim().slice(0, 60);
    if (typeof req.body?.objective === 'string') patch.objective = req.body.objective.slice(0, 500);
    if (typeof req.body?.context === 'string')   patch.context   = req.body.context.slice(0, 4000);
    if (typeof req.body?.role === 'string')      patch.role      = req.body.role.trim().slice(0, 60);
    if (Array.isArray(req.body?.authorized)) {
      // Only ever authorize workflows this user actually has installed —
      // otherwise a crafted PATCH could point a worker at someone else's.
      const owned = new Set((await getUserAgents(req.user.uid)).map(a => a.instanceId));
      patch.authorized = req.body.authorized.filter(id => owned.has(id));
    }
    const updated = await updateWorker(worker.workerId, patch);
    res.json({ worker: updated });
  } catch (err) {
    console.error('[workers] patch:', err.message);
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

workerRoutes.delete('/:workerId', verifyToken, async (req, res) => {
  try {
    const worker = await loadOwnedWorker(req, res);
    if (!worker) return;
    await deleteWorker(worker.workerId);
    res.json({ ok: true });
  } catch (err) {
    console.error('[workers] delete:', err.message);
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

// ── Chat ──────────────────────────────────────────────────────────────────────

/** Total successful runs this worker has had out of one workflow, across all task kinds. */
function usedCount(worker, instanceId) {
  return Object.values(worker.affinity || {})
    .reduce((n, forKind) => n + (forKind[instanceId] || 0), 0);
}

function buildWorkerPrompt(worker, company, workflows, catalog, rules = []) {
  // Most-proven first, so if the list ever has to be truncated for prompt
  // budget it is the untested ones that fall off the end.
  workflows = [...workflows].sort((a, b) => usedCount(worker, b.instanceId) - usedCount(worker, a.instanceId));

  const lines = [
    `You are ${worker.name}, the ${worker.role} agent for this business. You are a member of staff, not an assistant: you talk about the work in the first person and you get on with it.`,
    `Your standing objective: ${worker.objective}`,
    'Keep replies to 2-4 sentences. Say what you did or what you are about to do. No preamble, no bullet lists unless asked.',
    'Write plain prose. No markdown — no **bold**, no headings, no asterisks.',
    'Never say a workflow id out loud. Ids exist only for the JSON block; in conversation call a workflow by its name.',
    '',
  ];

  if (company) {
    lines.push('THE BUSINESS:');
    for (const [k, v] of Object.entries(company)) {
      if (v && typeof v === 'string' && k !== 'uid') lines.push(`- ${k}: ${v.slice(0, 300)}`);
    }
    lines.push('');
  }
  if (worker.context) {
    lines.push('WHAT YOU HAVE BEEN TOLD SPECIFICALLY:', worker.context.slice(0, 2000), '');
  }

  // What it has picked up so far. Most recent last, so the freshest facts sit
  // closest to the conversation.
  const mem = (worker.memory || []).slice(-25);
  if (mem.length) {
    lines.push('WHAT YOU HAVE LEARNED ON THE JOB:');
    for (const m of mem) lines.push(`- ${m.text}`);
    lines.push('');
  }

  // Rules sit above the tool list deliberately: they constrain what the
  // agent may do with the tools, so the model must read them first.
  const ruleBlock = formatRulesForPrompt(rules);
  if (ruleBlock) lines.push(ruleBlock, '');

  if (workflows.length) {
    lines.push('TOOLS YOU CAN RUN (these are your hands):');
    for (const w of workflows) {
      const used = usedCount(worker, w.instanceId);
      lines.push(
        `- ${w.instanceId} · ${w.title}${w.category ? ` (${w.category})` : ''}` +
        `${w.status === 'active' ? '' : ' [not connected yet]'}` +
        `${used ? ` [you have used this ${used} time${used === 1 ? '' : 's'} and it worked]` : ''}`
      );
    }
    lines.push('Prefer a tool you have used successfully before when it fits the job.');
  } else {
    lines.push('You have no tools installed yet.');
  }
  lines.push('');

  if (catalog.length) {
    lines.push('TOOLS YOU DO NOT HAVE (you may ASK to install one — you cannot install it yourself):');
    for (const c of catalog) lines.push(`- ${c.id} · ${c.title} (${c.category})`);
    lines.push('');
  }

  lines.push('To act, append a JSON block at the END of your reply, in a ```json fence:');
  lines.push('[{"type":"run_tool","instanceId":"<exact id from TOOLS YOU CAN RUN>","taskKind":"<short slug, e.g. lead-research>"}]');
  lines.push('[{"type":"request_install","agentId":"<exact id from TOOLS YOU DO NOT HAVE>","reason":"<one sentence: why you need it>"}]');
  lines.push('[{"type":"remember","fact":"<one durable fact about this business worth keeping>"}]');
  lines.push('Only remember something that will still be true next week — a preference, a constraint, a name, a number. Never remember small talk or what you just said.');
  lines.push('[{"type":"rule","text":"<the instruction, stated as a standing rule in one sentence>"}]');
  lines.push('When the owner tells you how the business must or must not operate — a policy, a limit, a threshold, a never/always — emit a rule block. A rule is what you are permanently held to; a memory is only a fact you know.');
  lines.push('Do NOT claim you will remember or apply an instruction unless you attach the rule block in that same reply. Saying "I will keep that front and centre" without the block is a promise the system cannot keep, and the owner will be shown that nothing was saved.');
  lines.push('If the owner repeats a rule you already hold, say plainly that it is already in force and when it was set, rather than accepting it again as if it were new.');
  lines.push('Never invent an id. Only add the block when you actually intend to act now.');
  lines.push('If your reply says you are going to run or request something, the block MUST be in that same reply — saying you will do it and not attaching the block leaves the user with nothing to click.');
  lines.push('Installing costs the user money and adds to their account, so always ask rather than assume — the block is a request they approve or decline, never something that just happens.');

  return lines.join('\n');
}

workerRoutes.post('/:workerId/chat', verifyToken, async (req, res) => {
  try {
    const worker = await loadOwnedWorker(req, res);
    if (!worker) return;

    const text = req.body?.message;
    if (typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'message required' });
    }
    if (text.length > 4000) return res.status(400).json({ error: 'Message too long (max 4000 characters)' });

    const [company, installed, rules] = await Promise.all([
      getCompany(req.user.uid).catch(() => null),
      getUserAgents(req.user.uid).catch(() => []).then(withCategory),
      listRules(req.user.uid).catch(() => []),
    ]);

    // Every installed tool is reachable. `authorized` still exists and still
    // drives what the UI highlights as this agent's own kit, but it is no
    // longer a wall — an agent that can see a tool and not use it is just a
    // dead end in the conversation.
    const ownIds = new Set(installed.map(a => a.instanceId));

    // What it could ask for. Capped, and scoped to the categories its role
    // cares about, so the prompt doesn't carry the whole catalog.
    const haveTemplates = new Set(installed.map(a => a.agentId));
    const wants = new Set(WORKER_ROLES.find(r => r.role === worker.role)?.wants || []);
    const catalog = BUILTIN_AGENTS
      .filter(c => !haveTemplates.has(c.id) && (!wants.size || wants.has(c.category)))
      .slice(0, 25)
      .map(c => ({ id: c.id, title: c.title, category: c.category }));

    const history = [...(worker.messages || []), { role: 'user', content: text, ts: Date.now() }];
    const forModel = history.slice(-12).map(m => ({ role: m.role, content: m.content }));

    const raw = await completeChat({
      system: buildWorkerPrompt(worker, company, installed, catalog, rules),
      messages: forModel,
      maxTokens: 700,
    });
    if (!raw) return res.status(503).json({ error: 'No AI provider configured.' });

    let { text: reply, actions } = parseActions(raw);
    // Ids are still checked against reality — a hallucinated one is dropped
    // rather than surfaced as a button that 404s.
    const catalogIds = new Set(catalog.map(c => c.id));

    // `remember` isn't a button — it happens silently and is stripped from the
    // actions the client sees, so the transcript doesn't fill with chips for
    // something the user never has to decide on.
    for (const a of actions.filter(a => a.type === 'remember' && typeof a.fact === 'string')) {
      await remember(worker.workerId, { text: a.fact, source: 'chat' });
    }

    // A stated rule becomes a real row before the reply is returned, and the
    // receipt rides back with it. This is the whole fix for "the agent said it
    // would remember and nothing happened": the client renders `rulesSaved`
    // under the message, naming the skills the rule now governs and the moment
    // it took effect. If the write fails, the user is told — silence here
    // would be the original bug wearing a new coat.
    const rulesSaved = [];
    for (const a of actions.filter(a => a.type === 'rule' && typeof a.text === 'string' && a.text.trim())) {
      try {
        const { rule, deduped } = await createRule(req.user.uid, {
          text: a.text,
          source: 'chat',
          sourceRef: { workerId: worker.workerId, at: Date.now() },
        });
        rulesSaved.push({
          ruleId: rule.ruleId,
          text: rule.text,
          deduped,
          activeSince: rule.activeSince,
          appliesTo: appliesTo(rule, installed).map(w => w.title || 'Untitled skill'),
        });
      } catch (e) {
        console.error('[workers] rule save:', e.message);
        rulesSaved.push({ text: a.text, error: safeErrorMessage(e) });
      }
    }

    actions = actions.filter(a =>
      (a.type === 'run_tool' && ownIds.has(a.instanceId)) ||
      (a.type === 'request_install' && catalogIds.has(a.agentId))
    );

    // Re-read: `remember` above may have written to this same record, and
    // patching from the stale copy would drop the fact it just learned.
    const fresh = await getWorker(worker.workerId);
    // The receipt is stored on the message, not just returned, so reopening
    // the thread still shows what was committed rather than a bare promise.
    const updated = await updateWorker(worker.workerId, {
      messages: [...history, { role: 'assistant', content: reply, actions, rulesSaved, ts: Date.now() }],
    });

    res.json({ reply, actions, rulesSaved, messages: updated.messages, memory: fresh?.memory || [] });
  } catch (err) {
    console.error('[workers] chat:', err.message);
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

// ── Run ───────────────────────────────────────────────────────────────────────

workerRoutes.post('/:workerId/run', verifyToken, async (req, res) => {
  try {
    const worker = await loadOwnedWorker(req, res);
    if (!worker) return;

    const { instanceId, taskKind } = req.body || {};
    const instance = await getAgentInstance(instanceId);
    if (!instance || instance.uid !== req.user.uid) {
      return res.status(404).json({ error: 'Workflow not found' });
    }
    // Same guard the manual run route uses — a workflow missing its
    // integrations fails deep inside the executor with a far worse message.
    if (instance.status !== 'active') {
      return res.status(400).json({
        error: `"${instance.title}" isn't connected yet.`,
        requiredBindings: instance.requiredBindings || [],
      });
    }

    const credentials = await getAllCredentials(req.user.uid).catch(() => ({}));
    const result = await runAgentWorkflow(
      instance,
      { triggeredBy: 'worker', workerId: worker.workerId, workerName: worker.name },
      credentials,
    );

    // Only a run that worked teaches anything — counting failures would push
    // the worker toward whatever it has broken most often.
    if (result?.success !== false && taskKind) {
      await bumpAffinity(worker.workerId, String(taskKind).slice(0, 60), instanceId);
    }
    // Billed either way: a failed run still consumed the call.
    const pricePerRun = BUILTIN_AGENTS_BY_ID.get(instance.agentId)?.price ?? 0;
    await addSpend(worker.workerId, pricePerRun * 100);
    await remember(worker.workerId, {
      text: result?.success === false
        ? `Running ${instance.title} failed${result?.error ? `: ${String(result.error).slice(0, 150)}` : '.'}`
        : `I ran ${instance.title}${taskKind ? ` for ${String(taskKind).slice(0, 60)}` : ''} and it worked.`,
      source: 'run',
    });

    res.json({ result });
  } catch (err) {
    console.error('[workers] run:', err.message);
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

// ── Install requests ──────────────────────────────────────────────────────────

/**
 * Approve an agent's request to install a tool it doesn't have.
 *
 * Only ever reached from the user clicking Approve. The agent proposes; the
 * install happens here, on an explicit request from the browser, because it
 * adds to the user's account and costs them money. Nothing about the chat
 * endpoint can install anything.
 */
workerRoutes.post('/:workerId/install', verifyToken, async (req, res) => {
  try {
    const worker = await loadOwnedWorker(req, res);
    if (!worker) return;

    const template = BUILTIN_AGENTS_BY_ID.get(req.body?.agentId);
    if (!template) return res.status(404).json({ error: 'No such tool' });

    const installed = await getUserAgents(req.user.uid).catch(() => []);
    const already = installed.find(a => a.agentId === template.id);
    const instance = already || await installAgent(req.user.uid, template);

    // The agent asked for it, so it goes straight into that agent's own kit.
    const authorized = [...new Set([...(worker.authorized || []), instance.instanceId])];
    await updateWorker(worker.workerId, { authorized });
    await remember(worker.workerId, {
      text: `I was given the ${instance.title} tool${req.body?.reason ? ` — ${String(req.body.reason).slice(0, 200)}` : ''}.`,
      source: 'install',
    });
    const updated = await getWorker(worker.workerId);

    res.status(201).json({ worker: updated, instance, alreadyInstalled: Boolean(already) });
  } catch (err) {
    console.error('[workers] install:', err.message);
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

workerRoutes.delete('/:workerId/memory/:memoryId', verifyToken, async (req, res) => {
  try {
    const worker = await loadOwnedWorker(req, res);
    if (!worker) return;
    const updated = await forget(worker.workerId, req.params.memoryId);
    res.json({ worker: updated });
  } catch (err) {
    console.error('[workers] forget:', err.message);
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

// ── Outputs ───────────────────────────────────────────────────────────────────

workerRoutes.get('/:workerId/outputs', verifyToken, async (req, res) => {
  try {
    const worker = await loadOwnedWorker(req, res);
    if (!worker) return;
    const installed = await getUserAgents(req.user.uid).catch(() => []);

    const perWorkflow = await Promise.all(installed.map(async a => {
      const logs = await getExecutionLogs(a.instanceId, 20).catch(() => []);
      return logs.map(l => ({ ...l, workflowTitle: a.title, workflowIcon: a.icon }));
    }));

    const outputs = perWorkflow.flat()
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, 50);

    res.json({ outputs });
  } catch (err) {
    console.error('[workers] outputs:', err.message);
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

export default workerRoutes;
