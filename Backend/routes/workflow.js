import { Router } from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { verifyToken } from '../middleware/auth.js';
import { getAgentInstance, getExecutionLogs, getRecentActivity } from '../data/store.js';
import { getAllCredentials } from '../data/credentials.js';
import { readMemory, writeMemory, listMemory, deleteMemory, clearAllMemory } from '../data/memory.js';
import { listMcpTools, BUILTIN_MCP_TOOLS } from '../engine/mcp.js';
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
} from '../engine/integrations.js';

export const workflowRoutes = Router();

// ---- RECENT ACTIVITY ----

workflowRoutes.get('/activity', verifyToken, async (req, res) => {
  try {
    const logs = await getRecentActivity(req.user.uid, 15);
    res.json({ logs });
  } catch (err) {
    res.status(500).json({ error: err.message });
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
    res.status(500).json({ error: err.message });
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
    res.status(500).json({ error: err.message });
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
    res.status(500).json({ error: err.message });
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
    res.status(500).json({ error: err.message });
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
    res.status(500).json({ error: err.message });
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
    res.status(500).json({ error: err.message, builtin: BUILTIN_MCP_TOOLS });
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
    res.status(500).json({ error: err.message });
  }
});
