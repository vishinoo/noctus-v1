import { Router } from 'express';
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { verifyToken } from '../middleware/auth.js';
import { getAgentInstance, getExecutionLogs, getRecentActivity, getUserAgents, getUser } from '../data/store.js';
import { getAllCredentials } from '../data/credentials.js';
import { getCompany } from '../data/company.js';
import { readMemory, writeMemory, listMemory, deleteMemory, clearAllMemory } from '../data/memory.js';
import { listMcpTools, BUILTIN_MCP_TOOLS } from '../engine/mcp.js';
import { PLANS } from './billing.js';
import {
  runAiNode,
  runSmsNode,
  runEmailNode,
  runSheetsNode,
  runCalendarNode,
  runSlackNode,
  runWebSearchNode,
  runWebFetchNode,
  runMemoryReadNode,
  runMemoryWriteNode,
  runMcpActionNode,
  getSheetStructure,
} from '../engine/integrations.js';
import { safeErrorMessage } from '../lib/errors.js';

export const workflowRoutes = Router();

// ---- RECENT ACTIVITY ----

workflowRoutes.get('/activity', verifyToken, async (req, res) => {
  try {
    const logs = await getRecentActivity(req.user.uid, 15);
    res.json({ logs });
  } catch (err) {
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

// ---- DAILY RECAP ----
// The dashboard's answer to "instead of a to-do list, a briefing" — turns
// the last 24h of raw execution logs into plain-English highlights, and
// surfaces real problems (agents stuck on a missing integration, agents
// that failed) instead of just a raw activity dump.

const RECAP_WINDOW_MS = 24 * 60 * 60 * 1000;

// Distinguishes each action node's output shape (from engine/integrations.js)
// by its most unique field(s) — ordered so no earlier, looser match can
// swallow a later, more specific one (e.g. save_contact's {contactId} is
// checked before the generic HubSpot-contact {contactId} fallback).
function summarizeStep(step) {
  if (step.type !== 'action' || step.status !== 'success') return null;
  const o = step.output;
  if (!o || typeof o !== 'object' || o.skipped || o.executed === false) return null;

  if (o.callId !== undefined) return `Called ${o.to || 'a contact'}`;
  if (o.sid !== undefined || o.chatFallback !== undefined) return `Texted ${o.to || 'a contact'}`;
  if (o.messageId !== undefined && o.subject !== undefined) return `Emailed ${o.to || 'a contact'}: "${o.subject}"`;
  if (o.eventLink !== undefined) return `Booked an appointment`;
  if (o.rowsAdded !== undefined) return `Logged a new row to Sheets`;
  if (o.rowsUpdated !== undefined) return `Updated a row in Sheets`;
  if (o.ok !== undefined && o.channel !== undefined) return `Posted an update to Slack`;
  if (o.lowStockFound !== undefined) return o.lowStockFound ? `Flagged ${o.lowStock?.length || 'some'} low-stock item${o.lowStock?.length === 1 ? '' : 's'}` : `Checked inventory — all good`;
  if (o.dealId !== undefined) return `${o.action === 'updated' ? 'Updated' : 'Created'} deal "${o.dealName || ''}"`.trim();
  if (o.invoiceId !== undefined) return `Sent an invoice to ${o.customerName || 'a customer'}`;
  if (o.tagged !== undefined) return `Tagged ${o.email || 'a contact'}${o.tags?.length ? ` — ${o.tags.join(', ')}` : ''}`;
  if (o.sent !== undefined && o.sections !== undefined) return `Sent a report to ${o.to || 'you'}`;
  if (o.saved !== undefined && o.contactId !== undefined) return `Saved contact ${o.name || o.email || ''}`.trim();
  if (o.contactId !== undefined) return `Added ${o.email || 'a contact'} to HubSpot`;
  return null; // unrecognized shape — skip rather than show raw JSON
}

function buildNeedsAttention(agents, failures) {
  const items = [];
  for (const a of agents) {
    if (a.status === 'pending_setup' && a.requiredBindings?.length) {
      items.push({ type: 'setup', agentTitle: a.title, instanceId: a.instanceId, bindings: a.requiredBindings });
    }
  }
  const byAgent = new Map();
  for (const f of failures) {
    const entry = byAgent.get(f.agentTitle) || { type: 'failure', agentTitle: f.agentTitle, count: 0, lastError: null };
    entry.count++;
    entry.lastError = f.error || entry.lastError;
    byAgent.set(f.agentTitle, entry);
  }
  items.push(...byAgent.values());
  return items;
}

workflowRoutes.get('/recap', verifyToken, async (req, res) => {
  try {
    const uid = req.user.uid;
    const [agents, activity] = await Promise.all([
      getUserAgents(uid),
      getRecentActivity(uid, 200),
    ]);

    const since = Date.now() - RECAP_WINDOW_MS;
    const recent = activity.filter(a => a.timestamp && new Date(a.timestamp).getTime() >= since);

    const highlights = [];
    for (const run of recent) {
      if (!run.success) continue;
      for (const step of run.steps || []) {
        const text = summarizeStep(step);
        if (text) highlights.push({ text, agentTitle: run.agentTitle, agentIcon: run.agentIcon, timestamp: run.timestamp });
      }
    }

    const failures = recent
      .filter(r => !r.success)
      .map(r => ({
        agentTitle: r.agentTitle,
        error: r.error || r.steps?.find(s => s.status === 'error')?.error || 'Unknown error',
        timestamp: r.timestamp,
      }));

    res.json({
      windowHours: 24,
      runsToday: recent.length,
      succeeded: recent.filter(r => r.success).length,
      failed: failures.length,
      highlights: highlights.slice(0, 25),
      needsAttention: buildNeedsAttention(agents, failures),
    });
  } catch (err) {
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

// ---- EXECUTION LOGS ----

workflowRoutes.get('/logs/:instanceId', verifyToken, async (req, res) => {
  try {
    const agent = await getAgentInstance(req.params.instanceId);
    if (!agent || agent.uid !== req.user.uid) return res.status(404).json({ error: 'Not found' });
    const logs = await getExecutionLogs(req.params.instanceId);
    res.json({ logs });
  } catch (err) {
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

// ---- AGENT MEMORY ----

// GET /api/workflow/memory/:instanceId — list all memories
workflowRoutes.get('/memory/:instanceId', verifyToken, async (req, res) => {
  try {
    const agent = await getAgentInstance(req.params.instanceId);
    if (!agent || agent.uid !== req.user.uid) return res.status(404).json({ error: 'Not found' });
    const memories = await listMemory(req.params.instanceId);
    res.json({ memories });
  } catch (err) {
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

// PUT /api/workflow/memory/:instanceId — write a memory entry
workflowRoutes.put('/memory/:instanceId', verifyToken, async (req, res) => {
  try {
    const { key, value } = req.body;
    if (!key) return res.status(400).json({ error: 'key is required' });
    const agent = await getAgentInstance(req.params.instanceId);
    if (!agent || agent.uid !== req.user.uid) return res.status(404).json({ error: 'Not found' });
    const result = await writeMemory(req.params.instanceId, key, value);
    res.json({ saved: true, ...result });
  } catch (err) {
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

// DELETE /api/workflow/memory/:instanceId/:key — delete one memory entry
workflowRoutes.delete('/memory/:instanceId/:key', verifyToken, async (req, res) => {
  try {
    const agent = await getAgentInstance(req.params.instanceId);
    if (!agent || agent.uid !== req.user.uid) return res.status(404).json({ error: 'Not found' });
    await deleteMemory(req.params.instanceId, req.params.key);
    res.json({ deleted: true, key: req.params.key });
  } catch (err) {
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

// DELETE /api/workflow/memory/:instanceId — clear all memory for an agent
workflowRoutes.delete('/memory/:instanceId', verifyToken, async (req, res) => {
  try {
    const agent = await getAgentInstance(req.params.instanceId);
    if (!agent || agent.uid !== req.user.uid) return res.status(404).json({ error: 'Not found' });
    await clearAllMemory(req.params.instanceId);
    res.json({ cleared: true });
  } catch (err) {
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

// ---- MCP TOOLS DISCOVERY ----

// GET /api/workflow/mcp/tools?serverUrl=... — list tools for an MCP server (or built-ins)
workflowRoutes.get('/mcp/tools', verifyToken, async (req, res) => {
  try {
    const { serverUrl } = req.query;
    const tools = await listMcpTools(serverUrl || null);
    res.json({ tools, builtin: BUILTIN_MCP_TOOLS });
  } catch (err) {
    res.status(500).json({ error: safeErrorMessage(err), builtin: BUILTIN_MCP_TOOLS });
  }
});

// ---- TEST A SINGLE NODE ----

workflowRoutes.post('/test-node', verifyToken, async (req, res) => {
  const { nodeType, nodeLabel, config, triggerPayload, instanceId } = req.body;
  const node = { id: 'test', type: nodeType, label: nodeLabel || '', config: config || {} };
  const context = {
    triggerPayload: triggerPayload || {},
    __uid: req.user.uid,
    __instanceId: instanceId || 'test',
    __memory: {},
  };
  const start = Date.now();

  try {
    const credentials = await getAllCredentials(req.user.uid);
    let output;

    switch (nodeType) {
      case 'ai':
        output = await runAiNode(node, context, credentials);
        break;
      case 'action': {
        const actionType = (config.actionType || '').toLowerCase();
        const label = (nodeLabel || '').toLowerCase();
        const matches = (kws) => kws.some(k => actionType.includes(k) || label.includes(k));

        if (actionType === 'web_search' || matches(['search web', 'web search'])) {
          output = await runWebSearchNode(node, context);
        } else if (actionType === 'web_fetch' || matches(['web fetch', 'fetch url', 'fetch page'])) {
          output = await runWebFetchNode(node, context);
        } else if (actionType === 'memory_read' || matches(['memory read', 'recall', 'load memory'])) {
          output = await runMemoryReadNode(node, context);
        } else if (actionType === 'memory_write' || matches(['memory write', 'save to memory', 'store'])) {
          output = await runMemoryWriteNode(node, context);
        } else if (actionType === 'mcp' || matches(['mcp', 'tool:'])) {
          output = await runMcpActionNode(node, context);
        } else if (matches(['sms', 'phone', 'twilio'])) {
          output = await runSmsNode(node, context, credentials);
        } else if (matches(['email', 'mail', 'gmail', 'smtp'])) {
          output = await runEmailNode(node, context, credentials);
        } else if (matches(['sheet', 'log', 'google_sheet'])) {
          output = await runSheetsNode(node, context, credentials);
        } else if (matches(['calendar', 'book', 'schedule'])) {
          output = await runCalendarNode(node, context, credentials);
        } else if (matches(['slack', 'alert', 'notify'])) {
          output = await runSlackNode(node, context, credentials);
        } else {
          output = { note: `No live test for action "${nodeLabel}" (type: ${actionType || 'unset'}). Run the full agent to test this node.` };
        }
        break;
      }
      default:
        output = { note: `Node type "${nodeType}" passes through during execution.` };
    }

    res.json({ success: true, nodeType, nodeLabel, output, duration: Date.now() - start });
  } catch (err) {
    res.json({
      success: false,
      nodeType,
      nodeLabel,
      output: { status: 'error', message: err.message },
      duration: Date.now() - start,
    });
  }
});

// ---- GENERATE AI PROMPT FROM SIMPLE DESCRIPTION ----
// POST /api/workflow/generate-prompt
// Body: { simpleDescription, nodeLabel, agentTitle }
workflowRoutes.post('/generate-prompt', verifyToken, async (req, res) => {
  const { simpleDescription, nodeLabel, agentTitle } = req.body;
  if (!simpleDescription?.trim()) return res.status(400).json({ error: 'simpleDescription is required' });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: 'No AI provider configured.' });
  try {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const msg = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 600,
      messages: [{
        role: 'user',
        content: `You are a prompt engineer. Convert the following casual description into a clear, complete system prompt for an AI node in a workflow.

Node name: "${nodeLabel || 'AI Step'}"
Agent name: "${agentTitle || 'AI Agent'}"
User description: "${simpleDescription}"

Write ONLY the system prompt — no preamble, no explanation, no quotes. Write in second person ("You are..."). Make it specific, warm, and actionable. Include any implicit behaviors from the description. 2-5 sentences.`,
      }],
    });
    const prompt = msg.content[0]?.text?.trim() || '';
    res.json({ prompt });
  } catch (err) {
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

// ---- AI AUTO-FILL A NODE'S CONFIG (Pro+) ----
// POST /api/workflow/autofill-node
// Body: { actionType, nodeLabel, agentTitle, config }
// For "sheets", if config.sheetId points at a spreadsheet the user has
// already connected, this reads its REAL tabs/header row first so the AI is
// filling in what's actually there instead of guessing column names.
const AUTOFILL_FIELD_GUIDE = {
  sheets:         '{"sheetTab": "...", "rowData": "comma-separated {{variable}} placeholders matching the real columns, e.g. {{name}}, {{email}}, {{timestamp}}"}',
  email:          '{"subject": "...", "body": "...use {{variables}} for personalization, sign off appropriately"}',
  sms:            '{"body": "under 160 characters, use {{variables}}"}',
  slack:          '{"channel": "#...", "message": "...use {{variables}}"}',
  calendar:       '{"title": "...", "duration": "30"}',
  create_invoice: '{"memo": "..."}',
  send_report:    '{"reportSubject": "...", "reportBody": "..."}',
  tag_contact:    '{"tags": "comma-separated tag names"}',
};

workflowRoutes.post('/autofill-node', verifyToken, async (req, res) => {
  const { actionType, nodeLabel, agentTitle, config } = req.body;
  if (!actionType) return res.status(400).json({ error: 'actionType is required' });

  const fieldGuide = AUTOFILL_FIELD_GUIDE[actionType];
  if (!fieldGuide) return res.json({ config: {} });

  try {
    const user = await getUser(req.user.uid).catch(() => null);
    const planId = user?.plan || 'free';
    if (!PLANS[planId]?.canAutoFillNodes) {
      return res.status(403).json({ error: 'AI auto-fill is a Pro feature.', upgradeRequired: true });
    }

    const [company, credentials] = await Promise.all([
      getCompany(req.user.uid).catch(() => null),
      getAllCredentials(req.user.uid).catch(() => ({})),
    ]);

    let sheetContext = '';
    let groundedInRealSheet = false;
    if (actionType === 'sheets' && config?.sheetId) {
      const structure = await getSheetStructure(config.sheetId, credentials);
      groundedInRealSheet = !!structure?.tabs?.length;
      sheetContext = groundedInRealSheet
        ? `\n\nThe connected spreadsheet actually has these tabs and header rows — use these REAL names, never invent new ones:\n` +
          structure.tabs.map(t => `- "${t}": columns [${(structure.headerRows[t] || []).join(', ') || 'empty'}]`).join('\n')
        : `\n\n(Could not read the connected spreadsheet's real tabs — either it isn't connected yet or the URL is wrong. Suggest a sensible generic default instead.)`;
    }

    const companyLine = company?.name || company?.industry
      ? `Business: ${company.name || 'Unnamed'}${company.industry ? `, ${company.industry}` : ''}${company.serviceArea ? `, serving ${company.serviceArea}` : ''}.`
      : 'No business profile on file yet — use sensible generic defaults, no placeholder brackets like "[Your Company]".';

    const prompt = `You are auto-configuring one step of an automated workflow for a small business.

${companyLine}
Workflow step: "${nodeLabel || actionType}" (action type: ${actionType})${sheetContext}

Reply with ONLY a JSON object (no markdown, no explanation) matching this exact shape: ${fieldGuide}`;

    let raw = '';
    if (process.env.GROQ_API_KEY) {
      try {
        const client = new OpenAI({ apiKey: process.env.GROQ_API_KEY, baseURL: 'https://api.groq.com/openai/v1' });
        const resp = await client.chat.completions.create({
          model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile', max_tokens: 400,
          messages: [{ role: 'user', content: prompt }],
          response_format: { type: 'json_object' },
        });
        raw = resp.choices[0]?.message?.content || '';
      } catch (e) { console.warn('[workflow] autofill Groq error:', e.message); }
    }
    if (!raw && process.env.ANTHROPIC_API_KEY) {
      const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
      const msg = await client.messages.create({
        model: 'claude-haiku-4-5-20251001', max_tokens: 400,
        messages: [{ role: 'user', content: prompt }],
      });
      raw = msg.content[0]?.text || '';
    }
    if (!raw) return res.status(503).json({ error: 'No AI provider configured.' });

    let patch;
    try {
      patch = JSON.parse(raw.replace(/^```(?:json)?\n?|\n?```$/g, ''));
    } catch {
      return res.status(500).json({ error: 'AI returned invalid JSON — try again.' });
    }

    res.json({ config: patch, groundedInRealSheet });
  } catch (err) {
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

// ---- RETYPE A NODE FROM ITS NEW TITLE (Starter+) ----
// POST /api/workflow/retype-node
// Double-click a node's title on the canvas, retype it, hit Enter — for AI
// and action nodes this doesn't just rename the node, it reinterprets the
// new title as an instruction and can change what the step actually does
// (an action node can switch to a different action type entirely).
const RETYPE_ACTION_TYPES = ['email', 'sms', 'slack', 'crm', 'calendar', 'sheets', 'memory_write', 'memory_read', 'wait', 'escalate', 'create_invoice', 'send_report', 'tag_contact', 'web_search', 'web_fetch', 'social_post'];

workflowRoutes.post('/retype-node', verifyToken, async (req, res) => {
  const { nodeType, actionType, label, agentTitle } = req.body;
  if (!nodeType || !label?.trim()) return res.status(400).json({ error: 'nodeType and label are required' });
  if (!['ai', 'action'].includes(nodeType)) return res.json({}); // trigger/condition/loop: plain rename only, nothing to reinterpret

  try {
    const user = await getUser(req.user.uid).catch(() => null);
    const planId = user?.plan || 'free';
    if (!PLANS[planId]?.canRetypeNode) {
      return res.status(403).json({ error: 'Retyping a node\'s function is a Starter+ feature.', upgradeRequired: true });
    }

    const prompt = nodeType === 'ai'
      ? `Convert this into a clear AI instruction for a workflow step titled "${label}" in an automation called "${agentTitle || 'this agent'}". Write ONLY the instruction itself (2-4 sentences, second person, "You are..."), no preamble, no quotes.`
      : `A workflow step in an automation called "${agentTitle || 'this agent'}" was just retitled to "${label}". Decide which action type best fits this new title from this exact list: ${RETYPE_ACTION_TYPES.join(', ')}. If the current action type (${actionType || 'none'}) still fits the new title, keep it. Reply with ONLY a JSON object: {"actionType": "one of the list above", "config": {...a few sensible starting config fields for that action type...}}.`;

    let raw = '';
    if (process.env.GROQ_API_KEY) {
      try {
        const client = new OpenAI({ apiKey: process.env.GROQ_API_KEY, baseURL: 'https://api.groq.com/openai/v1' });
        const resp = await client.chat.completions.create({
          model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile', max_tokens: 400,
          messages: [{ role: 'user', content: prompt }],
          ...(nodeType === 'action' ? { response_format: { type: 'json_object' } } : {}),
        });
        raw = resp.choices[0]?.message?.content || '';
      } catch (e) { console.warn('[workflow] retype Groq error:', e.message); }
    }
    if (!raw && process.env.ANTHROPIC_API_KEY) {
      const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
      const msg = await client.messages.create({
        model: 'claude-haiku-4-5-20251001', max_tokens: 400,
        messages: [{ role: 'user', content: prompt }],
      });
      raw = msg.content[0]?.text || '';
    }
    if (!raw) return res.status(503).json({ error: 'No AI provider configured.' });

    if (nodeType === 'ai') {
      return res.json({ config: { simpleDesc: label, script: raw.trim() } });
    }

    let parsed;
    try {
      parsed = JSON.parse(raw.replace(/^```(?:json)?\n?|\n?```$/g, ''));
    } catch {
      return res.status(500).json({ error: 'AI returned invalid JSON — try again.' });
    }
    const nextActionType = RETYPE_ACTION_TYPES.includes(parsed.actionType) ? parsed.actionType : actionType;
    res.json({ actionType: nextActionType, config: parsed.config || {} });
  } catch (err) {
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});
