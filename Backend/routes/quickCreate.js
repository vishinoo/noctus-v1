/**
 * Quick Create — AI-powered custom agent builder (Pro plan only).
 *
 * POST /agents/quick-create
 *   body: { prompt: string }
 *
 * Uses a powerful AI model to generate a fully-wired multi-node workflow
 * based on the user's natural language description, then installs it as
 * a real agent in their account.
 */

import { Router } from 'express';
import OpenAI from 'openai';
import { verifyToken } from '../middleware/auth.js';
import { installAgent, getUser } from '../data/store.js';
import { safeErrorMessage } from '../lib/errors.js';
import { findDisconnectedNodes } from '../lib/graphUtils.js';
import { PLANS } from './billing.js';

export const quickCreateRoutes = Router();

// Must match the exact strings the trigger dispatcher (engine/triggers.js) and
// the Node Editor's own trigger-type dropdown use — a value the AI invents
// here (e.g. a generic "cron") would install an agent that can never
// actually fire, since nothing in the runtime matches on anything but these.
const VALID_TRIGGER_TYPES = ['missed_call','inbound_voice','inbound_message','email_received','cron_hourly','cron_daily','cron_daily_check','cron_daily_schedule','cron_weekly','cron_midweek','cron_monthly','shopify_cart_abandoned','shopify_order_delivered','form_submit','webhook'];
const VALID_ACTION_TYPES  = ['email','calendar','crm','sms','slack','sheets','shopify','scrape','save_contact','escalate','wait','generic'];

function buildQuickCreatePrompt(userPrompt) {
  return `You are an expert AI automation architect for Noctus, a business automation platform.

The user wants to build a custom AI agent. Based on their description, generate a complete, production-ready agent definition as a JSON object.

USER REQUEST: "${userPrompt}"

Generate a JSON object with this EXACT structure (no markdown, just raw JSON):
{
  "title": "Agent title (3-6 words, professional)",
  "description": "One-sentence description of what this agent does automatically",
  "category": "One of: Sales, Communication, Finance, Marketing, Support, E-Commerce, Operations, Analytics, Scheduling, Content, CX, HR, Research, Productivity",
  "icon": "Single relevant emoji",
  "tags": ["tag1", "tag2", "tag3"],
  "outcome": "2-3 sentences describing the business outcome this agent delivers.",
  "requiredBindings": ["email", "crm"],
  "workflow": {
    "nodes": [
      { "id": "n1", "type": "trigger", "triggerType": "cron_daily", "label": "Daily Schedule", "x": 0, "y": 160, "config": {} },
      { "id": "n2", "type": "ai", "label": "Analyze Data", "x": 340, "y": 160, "config": { "script": "Detailed AI instruction here..." } },
      { "id": "n3", "type": "action", "actionType": "email", "label": "Send Report", "x": 680, "y": 160, "config": {} },
      { "id": "n4", "type": "condition", "conditionType": "generic", "label": "Check Threshold", "x": 1020, "y": 160, "config": {} },
      { "id": "n5", "type": "action", "actionType": "slack", "label": "Alert Team", "x": 1360, "y": 80, "config": {} },
      { "id": "n6", "type": "action", "actionType": "crm", "label": "Update CRM", "x": 1360, "y": 260, "config": {} }
    ],
    "edges": [
      { "from": "n1", "to": "n2" },
      { "from": "n2", "to": "n3" },
      { "from": "n3", "to": "n4" },
      { "from": "n4", "to": "n5", "label": "YES" },
      { "from": "n4", "to": "n6", "label": "NO" }
    ]
  }
}

CRITICAL RULES:
1. Every node must be reachable from the trigger node via edges — no disconnected nodes.
2. Use 4-8 nodes for a rich, detailed workflow. More complex requests warrant more nodes.
3. Node types: "trigger" (exactly one, must be first), "ai" (for AI processing steps), "action" (for integrations), "condition" (for branching), "loop" (for iteration).
4. Valid triggerType values: ${VALID_TRIGGER_TYPES.join(', ')}. These are fixed schedule slots, not custom cron expressions — there is no config field for a custom schedule, so pick whichever cron_* slot best matches the requested cadence.
5. Valid actionType values: ${VALID_ACTION_TYPES.join(', ')}
6. For "ai" nodes, write a detailed, specific "script" in config — 2-4 sentences describing exactly what the AI should do at that step.
7. Space nodes horizontally at 340px increments; branch nodes vertically at ±90px from center (y=160).
8. Make this agent genuinely smart and specialized — not generic.
9. Return ONLY the JSON object, nothing else. No explanation, no markdown fences.`;
}

function validateWorkflow(workflow) {
  const nodes = workflow?.nodes;
  const edges = workflow?.edges;
  if (!Array.isArray(nodes) || nodes.length < 2) throw new Error('Agent must have at least 2 nodes');
  if (!Array.isArray(edges) || edges.length < 1) throw new Error('Agent must have at least 1 connection');

  const trigger = nodes.find(n => n.type === 'trigger');
  if (!trigger) throw new Error('Agent must have a trigger node');

  const disconnected = findDisconnectedNodes(nodes, edges, trigger.id);
  if (disconnected.length) {
    throw new Error(`Generated workflow has disconnected nodes: ${disconnected.map(n => n.label).join(', ')}`);
  }
}

quickCreateRoutes.post('/', verifyToken, async (req, res) => {
  const { prompt } = req.body;
  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    return res.status(400).json({ error: 'prompt is required' });
  }
  if (prompt.trim().length > 2000) {
    return res.status(400).json({ error: 'Prompt too long (max 2000 characters)' });
  }

  const user = await getUser(req.user.uid).catch(() => null);
  const planId = user?.plan || 'free';
  const planLimits = PLANS[planId] || PLANS.free;

  if (!planLimits.canQuickCreate) {
    return res.status(403).json({ error: 'Quick Create is a Pro feature. Upgrade to Pro or Business to build custom AI agents.' });
  }

  const systemPrompt = buildQuickCreatePrompt(prompt.trim());
  let rawJson = '';

  // Try Anthropic claude-sonnet-5 first (most powerful, best for structured generation)
  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const { default: Anthropic } = await import('@anthropic-ai/sdk');
      const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
      const msg = await client.messages.create({
        model: 'claude-sonnet-5',
        max_tokens: 3000,
        messages: [{ role: 'user', content: systemPrompt }],
      });
      rawJson = msg.content[0]?.text?.trim() || '';
    } catch (e) { console.warn('[quick-create] Anthropic error:', e.message); }
  }

  // Fallback to Groq
  if (!rawJson && process.env.GROQ_API_KEY) {
    try {
      const client = new OpenAI({ apiKey: process.env.GROQ_API_KEY, baseURL: 'https://api.groq.com/openai/v1' });
      const resp = await client.chat.completions.create({
        model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
        max_tokens: 3000,
        messages: [{ role: 'user', content: systemPrompt }],
        response_format: { type: 'json_object' },
      });
      rawJson = resp.choices[0]?.message?.content?.trim() || '';
    } catch (e) { console.warn('[quick-create] Groq error:', e.message); }
  }

  if (!rawJson) {
    return res.status(503).json({ error: 'No AI provider available. Configure ANTHROPIC_API_KEY or GROQ_API_KEY.' });
  }

  // Strip any accidental markdown fences
  rawJson = rawJson.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();

  let agentDef;
  try {
    agentDef = JSON.parse(rawJson);
  } catch {
    console.error('[quick-create] Failed to parse AI response:', rawJson.slice(0, 500));
    return res.status(500).json({ error: 'AI returned invalid JSON. Please try a different prompt.' });
  }

  try {
    validateWorkflow(agentDef.workflow);
  } catch (err) {
    console.error('[quick-create] Connectivity check failed:', err.message);
    return res.status(500).json({ error: `Generated agent has workflow issues: ${safeErrorMessage(err)}. Please try again.` });
  }

  // Build a template object that installAgent expects
  const template = {
    id: `custom-qc-${Date.now()}`,
    title: agentDef.title || 'Custom Agent',
    icon: agentDef.icon || '⚡',
    description: agentDef.description || '',
    category: agentDef.category || 'Operations',
    tags: agentDef.tags || [],
    outcome: agentDef.outcome || '',
    requiredBindings: agentDef.requiredBindings || [],
    workflow: agentDef.workflow,
  };

  let instance;
  try {
    instance = await installAgent(req.user.uid, template);
  } catch (err) {
    console.error('[quick-create] installAgent error:', err.message);
    return res.status(500).json({ error: 'Failed to install agent: ' + safeErrorMessage(err) });
  }

  res.json({ instance, agentDef });
});
