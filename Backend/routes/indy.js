/**
 * Indy — Noctus AI Chief of Staff.
 *
 * POST /api/indy/chat  — conversational AI with full company + agent context
 *
 * Indy knows:
 *   - Company profile (context.__company)
 *   - Installed agents and their status
 *   - Available Sparks
 *   - User's active goals
 *
 * Indy can suggest actions:
 *   { type: 'install_spark', sparkId }
 *   { type: 'create_goal',   objective }
 *   { type: 'navigate',      to }
 *   { type: 'run_agent',     instanceId }
 */

import { Router } from 'express';
import OpenAI from 'openai';
import { verifyToken } from '../middleware/auth.js';
import { getUserAgents, SPARKS, BUILTIN_AGENTS, getEffectivePlan } from '../data/store.js';
import { getCompany } from '../data/company.js';
import { listGoals } from '../data/goals.js';
import { PLANS } from './billing.js';
import { safeErrorMessage } from '../lib/errors.js';

// ── Per-uid hourly Indy rate limiter (in-memory) ──────────────────────────────
const rateMap = new Map(); // uid → { count, resetAt }

function checkIndyLimit(uid, effectivePlan) {
  const max = (PLANS[effectivePlan] || PLANS.free).indyMsgsPerHr;
  if (max === -1) return { allowed: true }; // unlimited

  const now = Date.now();
  const entry = rateMap.get(uid);

  if (!entry || now > entry.resetAt) {
    rateMap.set(uid, { count: 1, resetAt: now + 3_600_000 });
    return { allowed: true, remaining: max - 1 };
  }
  if (entry.count >= max) {
    const minsLeft = Math.ceil((entry.resetAt - now) / 60_000);
    return {
      allowed: false,
      limit: max,
      minsLeft,
      reply: `You've used all ${max} Indy message${max !== 1 ? 's' : ''} for this hour (${effectivePlan} plan). Resets in ${minsLeft} min — upgrade for more.`,
    };
  }
  entry.count++;
  return { allowed: true, remaining: max - entry.count };
}

export const indyRoutes = Router();

// Static catalog string — built once at startup, not per-request
const AGENT_CATALOG_STRING = BUILTIN_AGENTS.slice(0, 60).map(a => `${a.id} | ${a.title} | ${a.category}`).join('\n');

// Compact, token-frugal summary of one node — full text fields get truncated
// since the model only needs enough to recognize which node the user means
// and what it currently says, not the whole prompt verbatim.
function summarizeNode(n) {
  const kind = n.promptType || n.actionType || n.conditionType || n.triggerType || '';
  const text = n.config?.simpleDesc || n.config?.script || n.config?.style || '';
  const snippet = text ? ` — "${text.slice(0, 120)}${text.length > 120 ? '…' : ''}"` : '';
  return `  ${n.id} (${n.type}${kind ? `/${kind}` : ''}) "${n.label}"${snippet}`;
}

function buildSystemPrompt(company, agents, sparks, goals, openAgent) {
  const agentCatalog = AGENT_CATALOG_STRING;

  const lines = [
    'You are Indy, the AI Chief of Staff for Noctus — a solo-founder operating system. You are sharp, direct, and action-oriented.',
    'Your core job: help solo entrepreneurs build an automated business by assigning AI workers (sparks) to handle every repeatable task.',
    '',
    'Keep replies to 2-3 sentences max. Lead with the insight, end with the action.',
    '',
    '=== HOW TO RESPOND ===',
    'When you recommend an action, append a JSON block at the END of your reply in this EXACT format (use ```json):',
    '```json',
    '[{"type":"install_spark","sparkId":"spark-id"}]',
    '```',
    'CRITICAL: The JSON block must contain an array of action objects. Only add it when you have a concrete action to suggest.',
    '',
    'Available action types:',
    '- install_spark: { type, sparkId } — install a pre-built spark bundle',
    '- create_spark: { type, title, description, category, agentIds: string[] } — BUILD a CUSTOM spark from the agent catalog below. Use when no pre-built spark fits the need. category MUST be exactly one of: Sales, Communication, Finance, Marketing, Support, E-Commerce, Reputation, HR, Analytics, Strategy, Scheduling, Content, Operations, CX, Healthcare, Legal, Real Estate, Trades, Fitness, Insurance, Research, Productivity, Engineering, Accounting — pick whichever fits best, never invent a new category (it controls the spark\'s icon and color).',
    '- quick_create: { type, prompt: string } — Generate a fully custom AI agent from a prompt. Use this when the user says "make me an agent", "create an agent for X", "build a custom agent", or describes a specific automation they want built from scratch. The prompt should capture exactly what they want the agent to do.',
    '- create_goal: { type, objective: string }',
    '- navigate: { type, to: string } — e.g. "/my-agents", "/discover", "/connections"',
    '- run_agent: { type, instanceId: string }',
    '- edit_node: { type, instanceId, nodeId, label?: string, config?: object } — ONLY valid when a CURRENTLY OPEN IN NODE EDITOR section appears below, and instanceId/nodeId must match exactly what\'s shown there. Directly rewrites that node. For an AI node, set config: {"simpleDesc": "...", "script": "..."} — simpleDesc is the plain-language description, script is the actual instructions the AI reads (write both, in the same voice as the user\'s request). For other node types, set whatever config fields fit (e.g. {"body": "..."} for an email/sms action). Never invent a nodeId that isn\'t listed.',
    '',
    '=== WHEN TO USE EACH CREATION TYPE ===',
    'quick_create: User says "make me an agent", "create an agent", "build an agent for X" — they want a brand-new custom AI workflow. Include the full description as prompt.',
    'create_spark: User describes a business problem and you want to bundle existing pre-built agents into a team (e.g. "I keep losing leads" → bundle lead capture + follow-up agents).',
    'Example quick_create: user says "make an agent that follows up with missed calls" → quick_create with prompt "AI agent that detects missed calls and sends a personalized SMS follow-up to the caller within 2 minutes"',
    'Example create_spark: user says "what workers do I need for lead gen?" → create_spark with agents: agent-call-capture, agent-lead-capture, agent-lead-followup',
    '',
    '=== AGENT CATALOG (use IDs exactly as shown) ===',
    agentCatalog,
    '',
  ];

  if (company?.name || company?.industry) {
    lines.push('=== COMPANY ===');
    if (company.name)           lines.push(`Name: ${company.name}`);
    if (company.industry)       lines.push(`Industry: ${company.industry}`);
    if (company.serviceArea)    lines.push(`Service area: ${company.serviceArea}`);
    if (company.targetCustomer) lines.push(`Target customer: ${company.targetCustomer}`);
    if (company.avgJobValue)    lines.push(`Avg job value: $${company.avgJobValue}`);
    if (company.services?.length) lines.push(`Services: ${company.services.map(s => s.name).join(', ')}`);
    lines.push('');
  }

  if (agents?.length) {
    lines.push('=== INSTALLED AGENTS ===');
    for (const a of agents.slice(0, 20)) {
      lines.push(`[${a.status || 'unknown'}] ${a.title || a.id} (${a.instanceId})`);
    }
    lines.push('');
  }

  const activeGoals = (goals || []).filter(g => g.status === 'active' || g.status === 'draft');
  if (activeGoals.length) {
    lines.push('=== ACTIVE GOALS ===');
    for (const g of activeGoals) lines.push(`[${g.status}] ${g.objective}`);
    lines.push('');
  }

  if (sparks?.length) {
    lines.push('=== AVAILABLE SPARKS (pre-built agent bundles) ===');
    for (const s of sparks) {
      lines.push(`${s.id}: ${s.title} — ${s.description?.slice(0, 80)}`);
    }
    lines.push('');
  }

  if (openAgent?.instanceId && Array.isArray(openAgent.nodes)) {
    lines.push('=== CURRENTLY OPEN IN NODE EDITOR ===');
    lines.push(`Agent: "${openAgent.agentTitle}" (instanceId: ${openAgent.instanceId})`);
    if (openAgent.selectedNodeId) lines.push(`User currently has this node selected: ${openAgent.selectedNodeId}`);
    lines.push('Nodes:');
    for (const n of openAgent.nodes) lines.push(summarizeNode(n));
    lines.push('The user can see this canvas right now — when they say "this node" or "the one I have open", they mean the selected node above. You can rewrite any node here with edit_node.');
  }

  return lines.join('\n');
}

function parseActions(reply) {
  // Only strip ```json or ```actions fences — never plain ``` (might be real code)
  const fence = reply.match(/```(?:actions|json)\n?([\s\S]*?)```/);
  if (!fence) return { text: reply.trim(), actions: [] };

  // Always strip the fence from display text, even if JSON is malformed
  const text = reply.replace(/```(?:actions|json)\n?[\s\S]*?```/, '').trim();

  try {
    const parsed = JSON.parse(fence[1].trim());
    const actions = Array.isArray(parsed) ? parsed : [];
    const isActions = actions.length > 0 && actions.every(a => typeof a?.type === 'string');
    return { text, actions: isActions ? actions : [] };
  } catch {
    return { text, actions: [] };
  }
}

indyRoutes.post('/chat', verifyToken, async (req, res) => {
  const { messages, context } = req.body;
  if (!Array.isArray(messages) || !messages.length) {
    return res.status(400).json({ error: 'messages array required' });
  }
  // Cap the open-node-editor payload so a huge workflow can't blow the prompt budget
  const openAgent = context?.openAgent?.instanceId ? {
    instanceId:     String(context.openAgent.instanceId).slice(0, 100),
    agentTitle:     String(context.openAgent.agentTitle || '').slice(0, 200),
    selectedNodeId: context.openAgent.selectedNodeId ? String(context.openAgent.selectedNodeId).slice(0, 100) : null,
    nodes: Array.isArray(context.openAgent.nodes) ? context.openAgent.nodes.slice(0, 40) : [],
  } : null;
  for (const m of messages) {
    if (!['user', 'assistant'].includes(m?.role)) return res.status(400).json({ error: 'Invalid message role' });
    if (typeof m.content !== 'string') return res.status(400).json({ error: 'Message content must be a string' });
    if (m.content.length > 4000) return res.status(400).json({ error: 'Message too long (max 4000 characters)' });
  }

  try {
    const [company, agents, goals, effectivePlan] = await Promise.all([
      getCompany(req.user.uid).catch(() => null),
      getUserAgents(req.user.uid).catch(() => []),
      listGoals(req.user.uid).catch(() => []),
      getEffectivePlan(req.user.uid).catch(() => 'free'),
    ]);

    const rateCheck = checkIndyLimit(req.user.uid, effectivePlan);
    if (!rateCheck.allowed) {
      return res.json({ reply: rateCheck.reply, actions: [], rateLimited: true });
    }

    const planLimits = PLANS[effectivePlan] || PLANS.free;

    const systemPrompt = buildSystemPrompt(company, agents, SPARKS, goals, openAgent);

    // Trim to last 12 messages to keep context manageable
    const trimmed = messages.slice(-12);

    let rawReply = '';

    if (process.env.GROQ_API_KEY) {
      try {
        const client = new OpenAI({ apiKey: process.env.GROQ_API_KEY, baseURL: 'https://api.groq.com/openai/v1' });
        const resp = await client.chat.completions.create({
          model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
          max_tokens: 800,
          messages: [{ role: 'system', content: systemPrompt }, ...trimmed],
        });
        rawReply = resp.choices[0]?.message?.content || '';
      } catch (e) { console.warn('[indy] Groq error:', e.message); }
    }

    if (!rawReply && process.env.CEREBRAS_API_KEY) {
      try {
        const client = new OpenAI({ apiKey: process.env.CEREBRAS_API_KEY, baseURL: 'https://api.cerebras.ai/v1' });
        const resp = await client.chat.completions.create({
          model: 'llama-3.3-70b', max_tokens: 800,
          messages: [{ role: 'system', content: systemPrompt }, ...trimmed],
        });
        rawReply = resp.choices[0]?.message?.content || '';
      } catch (e) { console.warn('[indy] Cerebras error:', e.message); }
    }

    if (!rawReply && process.env.TOGETHER_API_KEY) {
      try {
        const client = new OpenAI({ apiKey: process.env.TOGETHER_API_KEY, baseURL: 'https://api.together.xyz/v1' });
        const resp = await client.chat.completions.create({
          model: 'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo', max_tokens: 800,
          messages: [{ role: 'system', content: systemPrompt }, ...trimmed],
        });
        rawReply = resp.choices[0]?.message?.content || '';
      } catch (e) { console.warn('[indy] Together error:', e.message); }
    }

    if (!rawReply && process.env.ANTHROPIC_API_KEY) {
      const { default: Anthropic } = await import('@anthropic-ai/sdk');
      const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
      const msg = await client.messages.create({
        model: 'claude-haiku-4-5-20251001', max_tokens: 800,
        system: systemPrompt,
        messages: trimmed,
      });
      rawReply = msg.content[0]?.text || '';
    }

    if (!rawReply) {
      return res.status(503).json({ error: 'No AI provider configured.' });
    }

    let { text, actions } = parseActions(rawReply);

    // edit_node only makes sense against the workflow that was actually sent
    // as context — reject anything targeting a different agent or a nodeId
    // that doesn't exist, in case the model hallucinates one.
    if (openAgent) {
      const validNodeIds = new Set(openAgent.nodes.map(n => n.id));
      actions = actions.filter(a =>
        a.type !== 'edit_node' || (a.instanceId === openAgent.instanceId && validNodeIds.has(a.nodeId))
      );
    } else {
      actions = actions.filter(a => a.type !== 'edit_node');
    }

    // quick_create (full custom-agent builder) stays a Pro+ feature
    if (!planLimits.canQuickCreate) {
      actions = actions.filter(a => a.type !== 'quick_create');
    }

    // Custom sparks (create_spark) are available on every tier, capped by count —
    // not gated behind a plan feature flag. Count distinct custom sparks already
    // built (tagged _sparkId starting with spark-custom- on installed agents).
    if (actions.some(a => a.type === 'create_spark') && planLimits.customSparks !== -1) {
      const customSparkIds = new Set(
        agents
          .map(a => a.bindings?._sparkId)
          .filter(id => typeof id === 'string' && id.startsWith('spark-custom-'))
      );
      if (customSparkIds.size >= planLimits.customSparks) {
        actions = actions.filter(a => a.type !== 'create_spark');
        if (text && !text.includes('spark limit')) {
          text += `\n\nYou've hit your plan's spark limit (${planLimits.customSparks}). Upgrade for more, or remove an existing spark first.`;
        }
      }
    }

    res.json({ reply: text, actions, planId: effectivePlan, remaining: rateCheck.remaining });
  } catch (err) {
    console.error('[indy] error:', err.message);
res.status(500).json({ error: 'Internal server error' });
  }
});
