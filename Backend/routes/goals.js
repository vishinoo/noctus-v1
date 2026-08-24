/**
 * Goals & AI planner.
 *
 * POST /api/goals          — takes a plain-English objective, returns an AI-generated plan
 * GET  /api/goals          — list this user's goals
 * GET  /api/goals/:id      — single goal detail
 * POST /api/goals/:id/activate — install + activate the plan's agents
 * DELETE /api/goals/:id    — cancel/archive a goal
 */

import { Router } from 'express';
import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';
import { verifyToken } from '../middleware/auth.js';
import { createGoal, listGoals, getGoal, updateGoal } from '../data/goals.js';
import { getCompany } from '../data/company.js';
import { getUser, installAgent } from '../data/store.js';
import { BUILTIN_AGENTS, BUILTIN_AGENTS_BY_ID } from '../data/agents.js';
import { safeErrorMessage } from '../lib/errors.js';

export const goalsRoutes = Router();

// ── Helpers ───────────────────────────────────────────────────────────────────

function buildAgentSummary() {
  return BUILTIN_AGENTS.map(a =>
    `${a.id} | ${a.title} | ${a.category || 'General'} | ${a.description}`
  ).join('\n');
}

function buildCompanyBlock(company, user) {
  if (!company && !user) return 'No company context set.';
  const c = company || {};
  const lines = [];
  if (c.name || user?.companyName)   lines.push(`Company: ${c.name || user.companyName}`);
  if (c.industry || user?.industry)  lines.push(`Industry: ${c.industry || user.industry}`);
  if (c.serviceArea)                 lines.push(`Service area: ${c.serviceArea}`);
  if (c.avgJobValue)                 lines.push(`Avg job value: $${c.avgJobValue}`);
  if (c.targetCustomer)              lines.push(`Target customer: ${c.targetCustomer}`);
  if (c.services?.length)            lines.push(`Services: ${c.services.map(s => s.name).join(', ')}`);
  return lines.join('\n') || 'No company context set.';
}

async function callAI(prompt) {
  // Groq first — free tier (14,400 req/day), fast, Llama 3.3 70B
  if (process.env.GROQ_API_KEY) {
    try {
      const client = new OpenAI({ apiKey: process.env.GROQ_API_KEY, baseURL: 'https://api.groq.com/openai/v1' });
      const resp = await client.chat.completions.create({
        model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
        max_tokens: 2000,
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
      });
      return resp.choices[0]?.message?.content?.trim() || '';
    } catch (e) { console.warn('[goals] Groq error:', e.message); }
  }

  // Cerebras — free tier (1M tokens/day), fastest inference
  if (process.env.CEREBRAS_API_KEY) {
    try {
      const client = new OpenAI({ apiKey: process.env.CEREBRAS_API_KEY, baseURL: 'https://api.cerebras.ai/v1' });
      const resp = await client.chat.completions.create({
        model: 'llama-3.3-70b',
        max_tokens: 2000,
        messages: [{ role: 'user', content: prompt }],
      });
      return resp.choices[0]?.message?.content?.trim() || '';
    } catch (e) { console.warn('[goals] Cerebras error:', e.message); }
  }

  // Together AI — cheap paid fallback
  if (process.env.TOGETHER_API_KEY) {
    try {
      const client = new OpenAI({ apiKey: process.env.TOGETHER_API_KEY, baseURL: 'https://api.together.xyz/v1' });
      const resp = await client.chat.completions.create({
        model: 'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo',
        max_tokens: 2000,
        messages: [{ role: 'user', content: prompt }],
      });
      return resp.choices[0]?.message?.content?.trim() || '';
    } catch (e) { console.warn('[goals] Together error:', e.message); }
  }

  // Anthropic last — only if nothing else available
  if (process.env.ANTHROPIC_API_KEY) {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const msg = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 2000,
      messages: [{ role: 'user', content: prompt }],
    });
    return msg.content[0]?.text?.trim() || '';
  }

  throw new Error('No AI provider configured. Add GROQ_API_KEY to .env (free at console.groq.com)');
}

// ── Routes ────────────────────────────────────────────────────────────────────

// Generate an AI plan from a plain-English objective
goalsRoutes.post('/', verifyToken, async (req, res) => {
  const { objective } = req.body;
  if (!objective?.trim()) return res.status(400).json({ error: 'objective is required' });

  try {
    const [company, user] = await Promise.all([
      getCompany(req.user.uid),
      getUser(req.user.uid),
    ]);

    const prompt = `You are a strategic AI planner for Noctus, a business automation platform.

COMPANY CONTEXT:
${buildCompanyBlock(company, user)}

USER OBJECTIVE:
"${objective.trim()}"

AVAILABLE AGENTS (id | title | category | description):
${buildAgentSummary()}

Create an execution plan to achieve this objective using the available agents. Return ONLY valid JSON — no markdown fences, no explanations:

{
  "objectiveSummary": "one sentence: what success looks like",
  "category": "lead_gen|retention|marketing|finance|operations|support|hiring|research",
  "steps": [
    {
      "step": 1,
      "title": "Short step name",
      "agentId": "exact-agent-id-from-list or null if manual step",
      "agentTitle": "display name",
      "description": "what this step does and why it's needed",
      "automated": true
    }
  ],
  "agentIds": ["only the automated agent IDs, as an array"],
  "estimatedTime": "e.g. 48-72 hours",
  "estimatedCost": "e.g. ~$8-15 in AI credits",
  "requiresApproval": ["short labels for things needing human approval, e.g. outbound_sms, crm_write"],
  "successMetric": "concrete measurable outcome",
  "insight": "1-2 sentence business insight specific to their company context explaining why this approach will work"
}`;

    const raw = await callAI(prompt);
    let plan;
    try {
      plan = JSON.parse(raw.replace(/^```(?:json)?\n?|\n?```$/g, ''));
    } catch {
      throw new Error('AI returned invalid JSON. Try rephrasing your objective.');
    }

    const goal = await createGoal(req.user.uid, objective.trim(), plan);
    res.json({ goal });
  } catch (err) {
    console.error('[goals] Plan generation error:', err.message);
res.status(500).json({ error: 'Internal server error' });
  }
});

goalsRoutes.get('/', verifyToken, async (req, res) => {
  try {
    const goals = await listGoals(req.user.uid);
    res.json({ goals });
  } catch (err) {
console.error('[goals] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

goalsRoutes.get('/:id', verifyToken, async (req, res) => {
  try {
    const goal = await getGoal(req.user.uid, req.params.id);
    if (!goal) return res.status(404).json({ error: 'Goal not found' });
    res.json({ goal });
  } catch (err) {
console.error('[goals] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Activate a plan — install and activate all agents in it
goalsRoutes.post('/:id/activate', verifyToken, async (req, res) => {
  try {
    const goal = await getGoal(req.user.uid, req.params.id);
    if (!goal) return res.status(404).json({ error: 'Goal not found' });
    if (goal.status === 'active') return res.status(400).json({ error: 'Goal is already active' });

    const agentIds = goal.plan?.agentIds || [];
    const installed = [];
    const errors = [];

    // Each install is an independent create (new instanceId, no shared
    // state to race on), so there's no reason to wait for one before
    // starting the next — matters once a plan has more than a couple agents.
    await Promise.all(agentIds.map(async agentId => {
      try {
        const template = BUILTIN_AGENTS_BY_ID.get(agentId);
        if (!template) { errors.push({ agentId, error: 'Agent template not found' }); return; }
        const instance = await installAgent(req.user.uid, template);
        installed.push({ agentId, instanceId: instance.instanceId, title: template.title });
      } catch (err) {
        console.error('[goals] activate agent failed:', err.message);
        errors.push({ agentId, error: 'Internal server error' });
      }
    }));

    const updated = await updateGoal(req.user.uid, goal.id, {
      status: 'active',
      activatedAt: new Date().toISOString(),
      installedAgents: installed,
    });

    res.json({ activated: true, goal: updated, installed, errors });
  } catch (err) {
console.error('[goals] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

goalsRoutes.delete('/:id', verifyToken, async (req, res) => {
  try {
    const goal = await getGoal(req.user.uid, req.params.id);
    if (!goal) return res.status(404).json({ error: 'Goal not found' });
    await updateGoal(req.user.uid, goal.id, { status: 'cancelled' });
    res.json({ cancelled: true });
  } catch (err) {
console.error('[goals] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});
