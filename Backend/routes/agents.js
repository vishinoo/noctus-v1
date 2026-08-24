/**
 * Agent routes.
 *
 * GET    /api/agents/builtin                  — list all built-in agent templates
 * GET    /api/agents/marketplace              — list marketplace agents (built-in + user-published)
 * GET    /api/agents/my                       — list the current user's installed agent instances
 * POST   /api/agents/install/:agentId         — install an agent from the catalog
 * PATCH  /api/agents/my/:instanceId/binding   — update credentials binding on an instance
 * PATCH  /api/agents/my/:instanceId/toggle    — pause / resume an agent
 * PATCH  /api/agents/my/:instanceId/workflow  — save edited workflow
 * POST   /api/agents/my/:instanceId/run       — execute the agent's workflow immediately
 * GET    /api/agents/my/:instanceId/logs      — get execution logs for an instance
 * DELETE /api/agents/my/:instanceId           — uninstall an agent
 * POST   /api/agents/upload-workflow          — import an n8n or Zapier JSON export
 * POST   /api/agents/publish                  — publish an agent to the marketplace
 */

import { Router } from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { verifyToken } from '../middleware/auth.js';
import { writeMemory, listMemory, deleteMemory } from '../data/memory.js';
import { kpiLabel } from '../data/kpiCopy.js';
import {
  BUILTIN_AGENTS,
  BUILTIN_AGENTS_BY_ID,
  SPARKS,
  getUserAgents,
  getAgentInstance,
  installAgent,
  updateAgentInstance,
  deleteAgentInstance,
  getMarketplaceAgents,
  addMarketplaceAgent,
  getExecutionLogs,
  getUser,
  getEffectivePlan,
  getSubscription,
} from '../data/store.js';
import { getAllCredentials, getConnectedBindings } from '../data/credentials.js';
import { runAgentWorkflow } from '../engine/executor.js';
import { parseWorkflowFile } from '../lib/parseWorkflow.js';
import { PLANS } from './billing.js';
import { safeErrorMessage } from '../lib/errors.js';
import { extractFileText, SUPPORTED_KNOWLEDGE_EXTS } from '../lib/extractFileText.js';

export const agentRoutes = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// Must mirror CAT_THEME's keys in Frontend/src/lib/agentIcons.jsx — a spark's
// icon and color are resolved from this category on the frontend, so an
// unrecognized value silently degrades to a plain generic icon. Indy's
// category output is freeform AI text, so it's normalized against this list
// as a safety net even though the system prompt already constrains it.
const VALID_SPARK_CATEGORIES = [
  'Sales', 'Communication', 'Finance', 'Marketing', 'Support', 'E-Commerce', 'Reputation', 'HR',
  'Analytics', 'Strategy', 'Scheduling', 'Content', 'Operations', 'CX', 'Healthcare', 'Legal',
  'Real Estate', 'Trades', 'Fitness', 'Insurance', 'Research', 'Productivity', 'Engineering', 'Accounting',
];
function normalizeSparkCategory(raw) {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) return 'Operations';
  const match = VALID_SPARK_CATEGORIES.find(c => c.toLowerCase() === trimmed.toLowerCase());
  return match || 'Operations';
}

// ── Active-agent plan cap + payment gate ────────────────────────────────────
// Installing/connecting an agent should never silently exceed the plan's
// active-agent limit, and agents can also fire on their own (cron/webhook
// triggers) once active — so a card on file must be required at the same
// choke point, not just on the manual "run" button. Returns the plan's cap
// (-1 = unlimited), the current active count, and whether a payment method
// is on file, so callers can gate each activation — including when
// activating several agents in a loop (spark bundle installs).
// `knownAgents` lets a caller that already fetched the user's agent list
// this request (very common — every install flow checks for duplicates
// first) pass it straight through instead of triggering a second identical
// fetch here.
async function getActivationBudget(uid, knownAgents = null) {
  const [effectivePlan, sub] = await Promise.all([getEffectivePlan(uid), getSubscription(uid)]);
  const planLimits = PLANS[effectivePlan] || PLANS.free;
  const hasPayment = !!sub?.hasPaymentMethod;
  if (planLimits.agents === -1) return { limit: -1, activeCount: 0, planLimits, hasPayment };
  const allAgents = knownAgents || await getUserAgents(uid);
  const activeCount = allAgents.filter(a => a.status === 'active').length;
  return { limit: planLimits.agents, activeCount, planLimits, hasPayment };
}

function underActivationCap(limit, activeCount) {
  return limit === -1 || activeCount < limit;
}

// ── Built-in catalog ──────────────────────────────────────────────────────────

agentRoutes.get('/builtin', (req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  res.json({ agents: BUILTIN_AGENTS });
});

agentRoutes.get('/sparks', (req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  // Minor KPI chips for Discover — aggregated from the real kpis[] on each
  // spark's constituent agents, the same way onboarding's spark cards do it.
  const enriched = SPARKS.map(spark => {
    const agents = (spark.agentIds || []).map(id => BUILTIN_AGENTS_BY_ID.get(id)).filter(Boolean);
    const kpiLabels = [...new Set(agents.flatMap(a => a.kpis || []))]
      .map(kpiLabel)
      .slice(0, 3);
    return { ...spark, kpiLabels };
  });
  res.json({ sparks: enriched });
});

// ── Marketplace ───────────────────────────────────────────────────────────────

agentRoutes.get('/marketplace', async (req, res) => {
  try {
    const userPublished = await getMarketplaceAgents();
    const publicPublished = userPublished.filter(a => !a.internalOnly);
    const all = [...BUILTIN_AGENTS.map(a => ({ ...a, isBuiltin: true })), ...publicPublished];

    const { category, search, tag } = req.query;
    let results = all;
    if (category && category !== 'All') results = results.filter(a => a.category === category);
    if (tag) results = results.filter(a => (a.tags || []).some(t => t.toLowerCase() === tag.toLowerCase()));
    if (search) {
      const q = search.toLowerCase();
      results = results.filter(a =>
        a.title.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.tags?.some(t => t.includes(q))
      );
    }

    res.json({ agents: results });
  } catch (err) {
console.error('[agents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── User's own published agents ───────────────────────────────────────────────
agentRoutes.get('/published', verifyToken, async (req, res) => {
  try {
    const all = await getMarketplaceAgents();
    const mine = all.filter(a => a.authorUid === req.user.uid);
    res.json({ agents: mine });
  } catch (err) {
console.error('[agents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Installed agent instances ─────────────────────────────────────────────────

agentRoutes.get('/my', verifyToken, async (req, res) => {
  try {
    const agents = await getUserAgents(req.user.uid);
    const templateMap = BUILTIN_AGENTS_BY_ID;

    // Deduplicate by agentId — keep the most recent instance of each template
    const seen = new Map();
    for (const a of agents) {
      const existing = seen.get(a.agentId);
      if (!existing || new Date(a.installedAt) > new Date(existing.installedAt)) {
        seen.set(a.agentId, a);
      }
    }

    // Merge in the user's globally-connected credentials — an agent's stored
    // `bindings` only reflects what was true at install time (or the last
    // credential change), so a binding connected afterward via the Connections
    // page would otherwise still show as "not connected" here.
    const connected = await getConnectedBindings(req.user.uid);
    const enriched = [...seen.values()].map(a => {
      const tpl = templateMap.get(a.agentId);
      const bindings = { ...a.bindings };
      for (const key of connected) bindings[key] = true;
      return { ...a, bindings, description: tpl?.description || '', category: tpl?.category || '', icon: tpl?.icon || a.icon };
    });

    res.json({ agents: enriched });
  } catch (err) {
console.error('[agents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Single agent instance ─────────────────────────────────────────────────────

agentRoutes.get('/my/:instanceId', verifyToken, async (req, res) => {
  try {
    const agent = await getAgentInstance(req.params.instanceId);
    if (!agent || agent.uid !== req.user.uid) return res.status(404).json({ error: 'Not found' });
    const connected = await getConnectedBindings(req.user.uid);
    const bindings = { ...agent.bindings };
    for (const key of connected) bindings[key] = true;
    res.json({ agent: { ...agent, bindings } });
  } catch (err) {
console.error('[agents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Install ───────────────────────────────────────────────────────────────────

agentRoutes.post('/install/:agentId', verifyToken, async (req, res) => {
  try {
    const template =
      BUILTIN_AGENTS_BY_ID.get(req.params.agentId) ||
      (await getMarketplaceAgents()).find(a => a.id === req.params.agentId);

    if (!template) return res.status(404).json({ error: 'Agent not found' });

    // Prevent duplicate installs
    const existing = await getUserAgents(req.user.uid);
    const duplicate = existing.find(a => a.agentId === req.params.agentId);
    if (duplicate) return res.status(409).json({ error: 'Already installed', instanceId: duplicate.instanceId });

    const instance = await installAgent(req.user.uid, template);

    // Immediately activate if the user already has all required credentials
    // and hasn't hit their plan's active-agent cap.
    const connected = new Set(await getConnectedBindings(req.user.uid));
    const required = template.requiredBindings || [];
    const credsReady = required.length === 0 || required.every(b => connected.has(b));
    if (credsReady) {
      const { limit, activeCount, hasPayment } = await getActivationBudget(req.user.uid, existing);
      if (hasPayment && underActivationCap(limit, activeCount)) {
        await updateAgentInstance(instance.instanceId, { status: 'active' });
        instance.status = 'active';
      }
    }

    res.json({ instance });
  } catch (err) {
console.error('[agents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Install a full Spark bundle (tags each agent with sparkId) ────────────────

agentRoutes.post('/install-spark/:sparkId', verifyToken, async (req, res) => {
  try {
    const spark = SPARKS.find(s => s.id === req.params.sparkId);
    if (!spark) return res.status(404).json({ error: 'Spark not found' });

    const existing = await getUserAgents(req.user.uid);
    const connected = new Set(await getConnectedBindings(req.user.uid));
    const results = [];
    const { limit, activeCount: startingActiveCount, hasPayment } = await getActivationBudget(req.user.uid, existing);
    let activeCount = startingActiveCount;
    let capHit = false;
    let paymentMissing = false;

    for (const agentId of (spark.agentIds || [])) {
      const template = BUILTIN_AGENTS_BY_ID.get(agentId);
      if (!template) continue;

      const dup = existing.find(a => a.agentId === agentId);
      if (dup) {
        // Tag existing agent with sparkId if not already tagged
        if (!dup.bindings?._sparkId) {
          await updateAgentInstance(dup.instanceId, { bindings: { ...(dup.bindings || {}), _sparkId: spark.id } });
        }
        results.push({ agentId, instanceId: dup.instanceId, status: 'already_installed' });
        continue;
      }

      const instance = await installAgent(req.user.uid, template);
      // Tag with sparkId
      const newBindings = { ...(instance.bindings || {}), _sparkId: spark.id };
      await updateAgentInstance(instance.instanceId, { bindings: newBindings });

      const required = template.requiredBindings || [];
      const credsReady = required.length === 0 || required.every(b => connected.has(b));
      if (credsReady && hasPayment && underActivationCap(limit, activeCount)) {
        await updateAgentInstance(instance.instanceId, { status: 'active' });
        instance.status = 'active';
        activeCount++;
      } else if (credsReady && !hasPayment) {
        paymentMissing = true;
      } else if (credsReady) {
        capHit = true;
      }
      results.push({ agentId, instanceId: instance.instanceId, status: 'installed' });
    }

    const newInstalls = results.filter(r => r.status === 'installed').length;
    res.json({
      results, sparkId: spark.id, sparkTitle: spark.title, newInstalls,
      planCapHit: capHit,
      paymentMissing,
      planCapNote: paymentMissing
        ? 'Some agents were installed but left paused — add a payment method to activate them.'
        : capHit
        ? `Some agents were installed but left paused — your plan allows ${limit} active agent${limit !== 1 ? 's' : ''}.`
        : undefined,
    });
  } catch (err) {
console.error('[agents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Create custom spark from Indy suggestions ─────────────────────────────────
agentRoutes.post('/create-custom-spark', verifyToken, async (req, res) => {
  try {
    const { title, description, category, agentIds } = req.body;
    if (!agentIds?.length) return res.status(400).json({ error: 'agentIds required' });
    if (agentIds.length > 20) return res.status(400).json({ error: 'Too many agents in a spark (max 20)' });

    const existing = await getUserAgents(req.user.uid);

    const effectivePlan = await getEffectivePlan(req.user.uid);
    const planLimits = PLANS[effectivePlan] || PLANS.free;
    if (planLimits.customSparks !== -1) {
      const customSparkCount = new Set(
        existing.map(a => a.bindings?._sparkId).filter(id => typeof id === 'string' && id.startsWith('spark-custom-'))
      ).size;
      if (customSparkCount >= planLimits.customSparks) {
        return res.status(403).json({
          error: `Your ${planLimits.name} plan allows ${planLimits.customSparks} custom spark${planLimits.customSparks !== 1 ? 's' : ''}. Upgrade for more, or remove an existing spark first.`,
        });
      }
    }

    const slug = (title || 'custom').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28);
    const sparkId = `spark-custom-${slug}-${Date.now().toString(36)}`;
    const results = [];

    const sparkMeta = { _sparkId: sparkId, _sparkTitle: title || 'Custom Spark', _sparkCategory: normalizeSparkCategory(category) };
    const { limit, activeCount: startingActiveCount, hasPayment } = await getActivationBudget(req.user.uid, existing);
    let activeCount = startingActiveCount;
    let capHit = false;
    let paymentMissing = false;
    for (const agentId of agentIds) {
      const template = BUILTIN_AGENTS_BY_ID.get(agentId);
      if (!template) continue;
      const dup = existing.find(a => a.agentId === agentId);
      if (dup) {
        await updateAgentInstance(dup.instanceId, { bindings: { ...(dup.bindings || {}), ...sparkMeta } });
        results.push({ agentId, instanceId: dup.instanceId, status: 'already_installed' });
        continue;
      }
      const instance = await installAgent(req.user.uid, template);
      await updateAgentInstance(instance.instanceId, { bindings: { ...(instance.bindings || {}), ...sparkMeta } });
      if (hasPayment && underActivationCap(limit, activeCount)) {
        await updateAgentInstance(instance.instanceId, { status: 'active' });
        activeCount++;
      } else if (!hasPayment) {
        paymentMissing = true;
      } else {
        capHit = true;
      }
      results.push({ agentId, instanceId: instance.instanceId, status: 'installed' });
    }

    const newInstalls = results.filter(r => r.status === 'installed').length;
    res.json({
      sparkId, title, description, category, agentIds, results, newInstalls,
      planCapHit: capHit,
      paymentMissing,
      planCapNote: paymentMissing
        ? 'Some agents were installed but left paused — add a payment method to activate them.'
        : capHit
        ? `Some agents were installed but left paused — your plan allows ${limit} active agent${limit !== 1 ? 's' : ''}.`
        : undefined,
    });
  } catch (err) {
console.error('[agents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Update credentials binding ────────────────────────────────────────────────

agentRoutes.patch('/my/:instanceId/binding', verifyToken, async (req, res) => {
  try {
    const agent = await getAgentInstance(req.params.instanceId);
    if (!agent || agent.uid !== req.user.uid) return res.status(404).json({ error: 'Not found' });

    const newBindings = { ...agent.bindings, ...req.body.bindings };
    const required = (BUILTIN_AGENTS_BY_ID.get(agent.agentId) || agent).requiredBindings || [];
    const allMet = required.every(b => newBindings[b]);
    // Preserve 'paused' — connecting a credential shouldn't auto-resume a paused agent
    let status;
    if (!allMet) {
      status = 'pending_setup';
    } else if (agent.status === 'paused') {
      status = 'paused';
    } else {
      const { limit, activeCount, hasPayment } = await getActivationBudget(req.user.uid);
      status = (hasPayment && underActivationCap(limit, activeCount)) ? 'active' : 'paused';
    }

    await updateAgentInstance(agent.instanceId, { bindings: newBindings, status });
    res.json({ agent: { ...agent, bindings: newBindings, status } });
  } catch (err) {
console.error('[agents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Pause / resume ────────────────────────────────────────────────────────────

agentRoutes.patch('/my/:instanceId/toggle', verifyToken, async (req, res) => {
  try {
    const agent = await getAgentInstance(req.params.instanceId);
    if (!agent || agent.uid !== req.user.uid) return res.status(404).json({ error: 'Not found' });

    const newStatus = agent.status === 'active' ? 'paused' : 'active';

    // Enforce payment-method gate + active agent limit when activating
    if (newStatus === 'active') {
      // agent.status !== 'active' here (that's the only way newStatus becomes 'active'),
      // so it's never counted in activeCount and needs no exclusion.
      const { limit, activeCount, planLimits, hasPayment } = await getActivationBudget(req.user.uid);
      if (!hasPayment) {
        return res.status(402).json({
          error: 'Add a payment method before activating agents.',
          requiresPayment: true,
        });
      }
      if (!underActivationCap(limit, activeCount)) {
        return res.status(403).json({
          error: `Your ${planLimits.name} plan allows ${planLimits.agents} active agent${planLimits.agents !== 1 ? 's' : ''}. Pause another agent first, or upgrade your plan.`,
          limit: planLimits.agents,
          activeCount,
        });
      }
    }

    await updateAgentInstance(agent.instanceId, { status: newStatus });
    res.json({ agent: { ...agent, status: newStatus } });
  } catch (err) {
console.error('[agents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Save workflow edits ───────────────────────────────────────────────────────

agentRoutes.patch('/my/:instanceId/workflow', verifyToken, async (req, res) => {
  try {
    const agent = await getAgentInstance(req.params.instanceId);
    if (!agent || agent.uid !== req.user.uid) return res.status(404).json({ error: 'Not found' });

    const { workflow } = req.body;
    if (!workflow || !Array.isArray(workflow.nodes)) {
      return res.status(400).json({ error: 'Invalid workflow: nodes must be an array' });
    }

    await updateAgentInstance(agent.instanceId, { workflow });
    res.json({ success: true, instanceId: agent.instanceId });
  } catch (err) {
console.error('[agents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Run ───────────────────────────────────────────────────────────────────────

agentRoutes.post('/my/:instanceId/run', verifyToken, async (req, res) => {
  try {
    const agent = await getAgentInstance(req.params.instanceId);
    if (!agent || agent.uid !== req.user.uid) return res.status(404).json({ error: 'Not found' });

    if (agent.status !== 'active') {
      return res.status(400).json({
        error: 'Agent is not active. Connect all required integrations first.',
        requiredBindings: agent.requiredBindings || [],
      });
    }

    const credentials = await getAllCredentials(req.user.uid);
    const triggerPayload = req.body?.triggerPayload || req.body || {};
    const result = await runAgentWorkflow(agent, triggerPayload, credentials);
    res.json(result);
  } catch (err) {
console.error('[agents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Execution logs ────────────────────────────────────────────────────────────

agentRoutes.get('/my/:instanceId/logs', verifyToken, async (req, res) => {
  try {
    const agent = await getAgentInstance(req.params.instanceId);
    if (!agent || agent.uid !== req.user.uid) return res.status(404).json({ error: 'Not found' });
    const logs = await getExecutionLogs(req.params.instanceId);
    res.json({ logs });
  } catch (err) {
console.error('[agents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Knowledge files (stored in memory system) ─────────────────────────────────

agentRoutes.post('/my/:instanceId/files', verifyToken, upload.single('file'), async (req, res) => {
  try {
    const agent = await getAgentInstance(req.params.instanceId);
    if (!agent || agent.uid !== req.user.uid) return res.status(404).json({ error: 'Not found' });
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const { originalname, buffer } = req.file;
    const ext = originalname.split('.').pop()?.toLowerCase();
    if (!SUPPORTED_KNOWLEDGE_EXTS.includes(ext)) {
      return res.status(400).json({ error: 'Supported formats: .txt, .md, .csv, .json, .pdf, .docx, .xlsx' });
    }

    let content;
    try {
      content = (await extractFileText(buffer, originalname)).slice(0, 25000);
    } catch (err) {
      return res.status(400).json({ error: `Couldn't read that file — it may be corrupted, scanned/image-only, or password-protected` });
    }
    if (!content.trim()) {
      return res.status(400).json({ error: 'No readable text found in that file' });
    }

    const fileId  = uuidv4().slice(0, 8);
    await writeMemory(req.params.instanceId, `__file__:${fileId}:${originalname}`, content);

    res.json({ file: { id: fileId, name: originalname, uploadedAt: new Date().toISOString() } });
} catch (err) {
    console.error('[agents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

agentRoutes.get('/my/:instanceId/files', verifyToken, async (req, res) => {
  try {
    const agent = await getAgentInstance(req.params.instanceId);
    if (!agent || agent.uid !== req.user.uid) return res.status(404).json({ error: 'Not found' });

    const all   = await listMemory(req.params.instanceId);
    const files = all
      .filter(m => m.key.startsWith('__file__:'))
      .map(m => {
        const parts = m.key.split(':');
        const id    = parts[1];
        const name  = parts.slice(2).join(':');
        const text  = typeof m.value === 'string' ? m.value : JSON.stringify(m.value);
        return { id, name, sizeChars: text.length, uploadedAt: m.updatedAt, key: m.key };
      });

    res.json({ files });
} catch (err) {
    console.error('[agents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

agentRoutes.delete('/my/:instanceId/files/:fileId', verifyToken, async (req, res) => {
  try {
    const agent = await getAgentInstance(req.params.instanceId);
    if (!agent || agent.uid !== req.user.uid) return res.status(404).json({ error: 'Not found' });

    const all   = await listMemory(req.params.instanceId);
    const match = all.find(m => m.key.startsWith(`__file__:${req.params.fileId}:`));
    if (!match) return res.status(404).json({ error: 'File not found' });

    await deleteMemory(req.params.instanceId, match.key);
    res.json({ deleted: true });
  } catch (err) {
    console.error('[agents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Target list upload (cold calling / cold email campaigns) ───────────────────
// Runs the agent's workflow once per row of an uploaded CSV — no engine
// changes needed, this just calls the same runAgentWorkflow every other
// trigger path uses, one row at a time.

// RFC4180-ish CSV parser (quoted fields, embedded commas/newlines, CRLF or LF).
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false; }
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  if (!rows.length) return [];
  const headers = rows[0].map(h => h.trim());
  return rows.slice(1)
    .filter(r => r.some(c => c.trim()))
    .map(r => Object.fromEntries(headers.map((h, i) => [h, (r[i] || '').trim()])));
}

const MAX_LIST_ROWS      = 250;   // hard cap per upload — cost + deliverability safety
const BATCH_STAGGER_MS   = 4000;  // pace outreach like a human would, not a burst
const BATCH_TTL_MS       = 60 * 60 * 1000; // evict finished batch status after 1h
const uploadBatches = new Map(); // `${instanceId}:${batchId}` -> status

setInterval(() => {
  const now = Date.now();
  for (const [key, b] of uploadBatches) {
    if (b.done && now - new Date(b.startedAt).getTime() > BATCH_TTL_MS) uploadBatches.delete(key);
  }
}, 15 * 60 * 1000);

agentRoutes.post('/my/:instanceId/upload-list', verifyToken, upload.single('file'), async (req, res) => {
  try {
    const agent = await getAgentInstance(req.params.instanceId);
    if (!agent || agent.uid !== req.user.uid) return res.status(404).json({ error: 'Not found' });
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const ext = req.file.originalname.split('.').pop()?.toLowerCase();
    if (!['csv', 'txt', 'xlsx', 'xls'].includes(ext)) {
      return res.status(400).json({ error: 'Upload a .csv, .txt, or .xlsx file.' });
    }

    let rows;
    if (ext === 'xlsx' || ext === 'xls') {
      const XLSX = (await import('xlsx')).default;
      const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      rows = XLSX.utils.sheet_to_json(sheet, { defval: '' })
        .map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, String(v)])));
    } else {
      rows = parseCsv(req.file.buffer.toString('utf-8'));
    }
    if (!rows.length) return res.status(400).json({ error: 'No rows found — make sure the first row has column headers (name, email, phone, etc).' });
    if (rows.length > MAX_LIST_ROWS) {
      return res.status(400).json({ error: `Max ${MAX_LIST_ROWS} contacts per upload (this file has ${rows.length}). Split it into smaller batches.` });
    }

    if (req.user.uid !== 'dev-user-123') {
      const sub = await getSubscription(req.user.uid).catch(() => null);
      if (!sub?.hasPaymentMethod) {
        return res.status(402).json({ error: 'Add a payment method before running a campaign.', requiresPayment: true });
      }
    }

    const batchId = uuidv4().slice(0, 8);
    const key = `${req.params.instanceId}:${batchId}`;
    uploadBatches.set(key, {
      total: rows.length, processed: 0, succeeded: 0, failed: 0,
      startedAt: new Date().toISOString(), done: false,
    });

    res.json({ batchId, queued: rows.length });

    // Fire-and-forget: staggered so this reads as human-paced outreach, not a
    // burst that trips provider rate limits or gets the sending number/domain
    // flagged as spam.
    (async () => {
      const credentials = await getAllCredentials(req.user.uid).catch(() => ({}));
      for (const row of rows) {
        const batch = uploadBatches.get(key);
        if (!batch) return; // evicted mid-run
        try {
          const result = await runAgentWorkflow(agent, row, credentials);
          batch.processed++;
          if (result.success) batch.succeeded++; else batch.failed++;
        } catch {
          batch.processed++; batch.failed++;
        }
        await new Promise(r => setTimeout(r, BATCH_STAGGER_MS));
      }
      const finalBatch = uploadBatches.get(key);
      if (finalBatch) finalBatch.done = true;
    })();
  } catch (err) {
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

agentRoutes.get('/my/:instanceId/upload-list/:batchId', verifyToken, async (req, res) => {
  const agent = await getAgentInstance(req.params.instanceId);
  if (!agent || agent.uid !== req.user.uid) return res.status(404).json({ error: 'Not found' });
  const batch = uploadBatches.get(`${req.params.instanceId}:${req.params.batchId}`);
  if (!batch) return res.status(404).json({ error: 'Batch not found or expired' });
  res.json(batch);
});

// ── Uninstall ─────────────────────────────────────────────────────────────────

agentRoutes.delete('/my/:instanceId', verifyToken, async (req, res) => {
  try {
    const agent = await getAgentInstance(req.params.instanceId);
    if (!agent || agent.uid !== req.user.uid) return res.status(404).json({ error: 'Not found' });
    await deleteAgentInstance(req.params.instanceId);
    res.json({ success: true });
  } catch (err) {
console.error('[agents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Import n8n / Zapier workflow ──────────────────────────────────────────────
// Add ?install=true to automatically create an agent instance from the import.

agentRoutes.post('/upload-workflow', verifyToken, upload.single('workflow'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    let json;
    try {
      json = JSON.parse(req.file.buffer.toString('utf8'));
    } catch {
      return res.status(400).json({ error: 'File is not valid JSON' });
    }

    const parsed = parseWorkflowFile(json);

    if (req.query.install === 'true') {
      const template = {
        id:               `imported-${uuidv4().slice(0, 8)}`,
        title:            parsed.name,
        description:      parsed.description || `Imported from ${parsed.format}`,
        category:         'Imported',
        price:            0,
        icon:             '⚡',
        tags:             parsed.tags,
        requiredBindings: parsed.requiredBindings,
        workflow:         { nodes: parsed.nodes, edges: parsed.edges },
        author:           req.user.email,
        verified:         false,
        likes:            0,
        installs:         0,
      };
      const instance = await installAgent(req.user.uid, template);
      return res.json({ ...parsed, installed: true, instance });
    }

    res.json(parsed);
  } catch (err) {
console.error('[agents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Publish to marketplace ────────────────────────────────────────────────────

agentRoutes.post('/publish', verifyToken, upload.single('image'), async (req, res) => {
  try {
    const { title, description, category, price, tags, workflow, internalOnly } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: 'title is required' });
    if (title.length > 100) return res.status(400).json({ error: 'title too long (max 100)' });
    if (description && description.length > 1000) return res.status(400).json({ error: 'description too long (max 1000)' });
    if (tags) {
      const parsedTags = JSON.parse(tags);
      if (!Array.isArray(parsedTags) || parsedTags.length > 10) return res.status(400).json({ error: 'tags must be an array of up to 10 items' });
    }
    const user = await getUser(req.user.uid);

    // Clamp the price so a generated agent can't set an absurd value, and strip
    // control characters from the title/description before persisting.
    const p = Number.isFinite(parseFloat(price)) ? parseFloat(price) : 0.05;
    const cleanTitle = title.replace(/[\u0000-\u001f\u007f]/g, '');
    const cleanDescription = description ? description.replace(/[\u0000-\u001f\u007f]/g, '') : description;

    const agent = {
      id:          `market-${uuidv4().slice(0, 8)}`,
      title:       cleanTitle,
      description: cleanDescription,
      category,
      price:       Math.min(10000, Math.max(0.05, p)),
      tags:        tags ? JSON.parse(tags) : [],
      workflow:    workflow ? JSON.parse(workflow) : { nodes: [], edges: [] },
      author:      user?.name || req.user.email,
      authorAvatar: user?.avatar || null,
      authorUid:   req.user.uid,
      internalOnly: !!internalOnly,
      verified:    false,
      likes:       0,
      installs:    0,
      image:       null,
      createdAt:   new Date().toISOString(),
      icon:        '⚡',
    };

    await addMarketplaceAgent(agent);
    res.json({ agent });
  } catch (err) {
console.error('[agents] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});
