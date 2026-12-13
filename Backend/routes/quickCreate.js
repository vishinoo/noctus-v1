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
// Must match the exact strings the trigger dispatcher (engine/triggers.js) and
// the Node Editor's own trigger-type dropdown use — a value the AI invents
// here (e.g. a generic "cron") would install an agent that can never
// actually fire, since nothing in the runtime matches on anything but these.
//
// Split by whether the runtime can start the agent on its own. 'webhook' and
// 'form_submit' only ever fire through the generic per-instance route, which
// means somebody has to wire up a POST by hand — an agent built on one of
// those looks finished and then never runs. They stay valid (some agents
// genuinely are webhook-driven) but the prompt steers away from them.
const SELF_STARTING_TRIGGERS = ['cron_hourly','cron_daily','cron_daily_check','cron_daily_schedule','cron_weekly','cron_midweek','cron_monthly','missed_call','sms','inbound_message','email_received','list_upload','shopify_order_paid','shopify_order_delivered','shopify_cart_abandoned'];
const MANUAL_TRIGGERS        = ['webhook','form_submit'];
const VALID_TRIGGER_TYPES    = [...SELF_STARTING_TRIGGERS, ...MANUAL_TRIGGERS];

// Every case dispatchAction actually handles (engine/executor.js).
const VALID_ACTION_TYPES = ['email','sms','slack','calendar','sheets','crm','shopify','scrape','web_search','web_fetch','rss_fetch','memory_read','memory_write','output','save_contact','tag_contact','social_post','create_invoice','hubspot_deal','send_report','voice_call','phone','escalate','assign','accounting','wait','mcp','agent','generic'];

// Every case evaluateCondition actually handles (engine/integrations.js).
// There is no "generic" — a condition with an unhandled type silently takes
// the wrong branch.
const VALID_CONDITION_TYPES = ['qualified','complex','change_found','nps_score','low_stock','sentiment','email_type','knowledge_confident','booking_intent','signal_found','sentiment_negative','score_check','churn_risk','payment_overdue','screened','has_anomalies','requires_approval'];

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
      { "id": "n4", "type": "condition", "conditionType": "qualified", "label": "Check Threshold", "x": 1020, "y": 160, "config": {} },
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
2. Use 4-8 nodes. More complex requests warrant more nodes.
3. Node types: "trigger" (exactly one, first), "ai", "action", "condition", "loop".
4. PREFER a self-starting triggerType: ${SELF_STARTING_TRIGGERS.join(', ')}. These fire on their own. Only use ${MANUAL_TRIGGERS.join(' or ')} when the request is explicitly about receiving an external webhook — those require the user to wire up a POST by hand, so an agent built on one appears finished and then never runs. Cron slots are fixed, not custom expressions: pick the closest cadence.
5. Valid actionType values: ${VALID_ACTION_TYPES.join(', ')}
6. Valid conditionType values: ${VALID_CONDITION_TYPES.join(', ')}. Every condition node MUST carry one of these. There is no "generic" condition.
7. THE LOOP RULE — this is the most common way a generated agent is silently broken. If the agent processes a COLLECTION (a list of contacts, reviews, rows, accounts, products) and then does something PER ITEM (send an email, send an SMS, create a record), you MUST put a "loop" node between the step that loads the collection and the per-item step. Without it the agent processes exactly one item and looks like it worked. A loop node needs config: { "maxIterations": 200 }.
8. WHAT THE NODES CANNOT DO. The "sheets" action only APPENDS or UPDATES rows — it cannot read a sheet. The "crm" action only CREATES a contact — it cannot query, match, filter or score. Never emit a node labelled "Pull ...", "Load ... from Sheet", or "Find matching ..." using sheets or crm. To bring a list INTO a workflow use the "list_upload" trigger (the user uploads a CSV/Excel and the workflow runs once per row). To bring outside information in, use "web_search", "web_fetch", "scrape" or "rss_fetch".
9. For "ai" nodes write a specific "script" in config. The whole trigger payload is appended to every script automatically, so instruct the AI to read whatever fields are present rather than naming fixed column names — that keeps the agent working with any file the user uploads. Files the user adds to this agent's Knowledge are appended too, so a script may say things like "match the voice of the attached writing sample".
10. The description must match the workflow exactly. Never mention Slack unless there is a slack node, or booking unless there is a calendar node.
11. Space nodes horizontally at 340px increments; branch vertically at ±90px from y=160.
12. Return ONLY the JSON object, nothing else. No explanation, no markdown fences.`;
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

  // The model follows the prompt most of the time; these are the failures
  // that produce an agent which installs cleanly and then misbehaves at run
  // time, so they're rejected here rather than trusted.
  if (!VALID_TRIGGER_TYPES.includes(trigger.triggerType)) {
    throw new Error(`Invalid triggerType "${trigger.triggerType}"`);
  }
  for (const n of nodes) {
    if (n.type === 'action' && !VALID_ACTION_TYPES.includes(n.actionType)) {
      throw new Error(`Node "${n.label}" uses unknown actionType "${n.actionType}"`);
    }
    if (n.type === 'condition' && !VALID_CONDITION_TYPES.includes(n.conditionType)) {
      throw new Error(`Node "${n.label}" uses unknown conditionType "${n.conditionType}"`);
    }
  }

  // Fan-out: a per-item action fed by a collection with no loop between them
  // runs exactly once and looks successful. Catch it before it installs.
  const LOADERS  = new Set(['sheets','crm','web_search','rss_fetch','scrape','memory_read']);
  const PER_ITEM = new Set(['email','sms','social_post','save_contact','tag_contact','hubspot_deal','create_invoice']);
  const hasLoop   = nodes.some(n => n.type === 'loop');
  const fromList  = trigger.triggerType === 'list_upload' || nodes.some(n => LOADERS.has(n.actionType));
  const perItem   = nodes.some(n => PER_ITEM.has(n.actionType));
  // list_upload already runs the whole workflow once per row, so it needs no
  // loop node — only an in-workflow collection does.
  if (!hasLoop && perItem && fromList && trigger.triggerType !== 'list_upload'
      && nodes.some(n => LOADERS.has(n.actionType))) {
    throw new Error('Workflow loads a collection and acts per item but has no loop node');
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
        model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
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
