import { Router } from 'express';
import { verifyToken } from '../middleware/auth.js';
import { upsertUser, BUILTIN_AGENTS, BUILTIN_AGENTS_BY_ID, SPARKS } from '../data/store.js';
import { upsertCompany } from '../data/company.js';
import { kpiLabel } from '../data/kpiCopy.js';
import OpenAI from 'openai';
import { safeErrorMessage } from '../lib/errors.js';

export const onboardingRoutes = Router();

const INDUSTRY_KEYWORDS = {
  restaurant: ['agent-call-capture', 'agent-review-responder', 'agent-appointment-reminder', 'agent-feedback-collector'],
  food: ['agent-call-capture', 'agent-review-responder', 'agent-inventory-alert', 'agent-feedback-collector'],
  retail: ['agent-ecommerce-recovery', 'agent-inventory-alert', 'agent-feedback-collector', 'agent-review-responder'],
  ecommerce: ['agent-ecommerce-recovery', 'agent-inventory-alert', 'agent-customer-support', 'agent-feedback-collector'],
  shop: ['agent-ecommerce-recovery', 'agent-inventory-alert', 'agent-feedback-collector', 'agent-customer-support'],
  law: ['agent-customer-support', 'agent-appointment-reminder', 'agent-data-reporter', 'agent-lead-capture'],
  legal: ['agent-customer-support', 'agent-appointment-reminder', 'agent-lead-capture', 'agent-feedback-collector'],
  medical: ['agent-appointment-reminder', 'agent-feedback-collector', 'agent-customer-support', 'agent-data-reporter'],
  clinic: ['agent-appointment-reminder', 'agent-lead-capture', 'agent-feedback-collector', 'agent-review-responder'],
  dental: ['agent-appointment-reminder', 'agent-review-responder', 'agent-feedback-collector', 'agent-lead-capture'],
  marketing: ['agent-social-scheduler', 'agent-content-repurposer', 'agent-competitor-monitor', 'agent-data-reporter'],
  agency: ['agent-lead-capture', 'agent-social-scheduler', 'agent-content-repurposer', 'agent-data-reporter'],
  saas: ['agent-lead-capture', 'agent-customer-support', 'agent-data-reporter', 'agent-competitor-monitor'],
  software: ['agent-customer-support', 'agent-data-reporter', 'agent-lead-capture', 'agent-feedback-collector'],
  tech: ['agent-lead-capture', 'agent-customer-support', 'agent-data-reporter', 'agent-competitor-monitor'],
  real: ['agent-lead-capture', 'agent-call-capture', 'agent-appointment-reminder', 'agent-feedback-collector'],
  estate: ['agent-lead-capture', 'agent-call-capture', 'agent-appointment-reminder', 'agent-review-responder'],
  gym: ['agent-appointment-reminder', 'agent-lead-capture', 'agent-feedback-collector', 'agent-review-responder'],
  fitness: ['agent-appointment-reminder', 'agent-lead-capture', 'agent-content-repurposer', 'agent-feedback-collector'],
  hvac: ['agent-call-capture', 'agent-lead-capture', 'agent-appointment-reminder', 'agent-review-responder'],
  plumbing: ['agent-call-capture', 'agent-lead-capture', 'agent-appointment-reminder', 'agent-review-responder'],
  consulting: ['agent-lead-capture', 'agent-data-reporter', 'agent-invoice-automator', 'agent-appointment-reminder'],
  finance: ['agent-invoice-automator', 'agent-data-reporter', 'agent-lead-capture', 'agent-feedback-collector'],
  hr: ['agent-hr-onboarding', 'agent-data-reporter', 'agent-feedback-collector', 'agent-appointment-reminder'],
  recruitment: ['agent-hr-onboarding', 'agent-lead-capture', 'agent-data-reporter', 'agent-feedback-collector'],
  content: ['agent-content-repurposer', 'agent-social-scheduler', 'agent-data-reporter', 'agent-competitor-monitor'],
  media: ['agent-content-repurposer', 'agent-social-scheduler', 'agent-review-responder', 'agent-data-reporter'],
};

function recommendAgents(text) {
  const lower = text.toLowerCase();
  const scores = new Map();
  for (const [keyword, agentIds] of Object.entries(INDUSTRY_KEYWORDS)) {
    if (lower.includes(keyword)) {
      agentIds.forEach((id, idx) => scores.set(id, (scores.get(id) || 0) + (4 - idx)));
    }
  }
  if (scores.size === 0) return ['agent-lead-capture', 'agent-customer-support', 'agent-data-reporter', 'agent-social-scheduler'];
  return [...scores.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => id);
}

async function recommendAgentsWithAI(text, agents) {
  if (!process.env.GROQ_API_KEY) return null;
  try {
    const client = new OpenAI({ apiKey: process.env.GROQ_API_KEY, baseURL: 'https://api.groq.com/openai/v1' });
    const agentList = agents.map(a => `${a.id}: ${a.title} (${a.category}) — ${a.description?.slice(0, 80)}`).join('\n');
    const completion = await client.chat.completions.create({
      model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
      messages: [{ role: 'user', content: `You are helping recommend AI automation agents for a small business owner.

Business info: "${text}"

Available agents:
${agentList}

Select the 6 most relevant agent IDs for this specific business, ranked best-first. Return ONLY a valid JSON array of agent ID strings, nothing else. Example: ["agent-lead-capture","agent-review-responder"]` }],
      temperature: 0.2,
      max_tokens: 200,
    });
    const content = completion.choices[0]?.message?.content || '';
    const match = content.match(/\[[\s\S]*?\]/);
    if (!match) return null;
    const ids = JSON.parse(match[0]);
    return Array.isArray(ids) ? ids : null;
  } catch (e) {
    console.warn('[onboarding] AI recommendation failed:', e.message);
    return null;
  }
}

onboardingRoutes.post('/analyze', verifyToken, async (req, res) => {
  try {
    const { companyName, companyDescription, industry } = req.body;
    if (!companyDescription) return res.status(400).json({ error: 'Description required' });

    const fullText = `${companyName || ''} ${industry || ''} ${companyDescription}`;

    // Try AI-powered recommendation first, fall back to keyword matching
    const aiIds = await recommendAgentsWithAI(fullText, BUILTIN_AGENTS);
    const recommendedIds = aiIds || recommendAgents(fullText);

    const ordered = recommendedIds.map(id => BUILTIN_AGENTS_BY_ID.get(id)).filter(Boolean);

    if (ordered.length < 6) {
      const extra = BUILTIN_AGENTS.filter(a => !recommendedIds.includes(a.id)).slice(0, 6 - ordered.length);
      ordered.push(...extra);
    }

    res.json({
      recommended: ordered,
      aiPowered: !!aiIds,
      reasoning: aiIds
        ? `AI analyzed "${companyName || 'your business'}" and identified the highest-impact agents.`
        : `Based on "${companyName || 'your company'}", we identified agents for your workflows.`,
    });
  } catch (err) {
console.error('[onboarding] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

onboardingRoutes.post('/complete', verifyToken, async (req, res) => {
  try {
    const { firstName, role, companyName, companyDescription, industry, integrations, selectedAgentIds } = req.body;
    const user = await upsertUser(req.user.uid, {
      firstName, role,
      companyName, companyDescription, industry,
      integrations: integrations || {},
      selectedAgentIds: selectedAgentIds || [],
      onboardingComplete: true,
    });
    // Also save personal info to company profile so Indy and agents can reference it
    if (firstName || role) {
      const { upsertCompany } = await import('../data/company.js');
      await upsertCompany(req.user.uid, {
        ownerFirstName: firstName || undefined,
        ownerRole: role || undefined,
      }).catch(err => console.warn(`[onboarding] Failed to save owner info to company profile for ${req.user.uid}:`, err.message));
    }
    res.json({ user });
  } catch (err) {
console.error('[onboarding] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── Company Brain — AI extracts company data + creates named AI workforce ──────
onboardingRoutes.post('/company-brain', verifyToken, async (req, res) => {
  const { description } = req.body;
  if (!description?.trim()) return res.status(400).json({ error: 'description is required' });
  if (description.trim().length > 2000) return res.status(400).json({ error: 'Description too long (max 2000 characters)' });

  const sparkCatalog = SPARKS.map(s => `${s.id} | ${s.title} | ${s.category} | ${s.description?.slice(0, 80) || ''}`).join('\n');

  const prompt = `You are setting up a business on Noctus, an AI company OS.

The business owner said: "${description.trim()}"

Your job is to:
1. Extract the company profile from their description
2. Recommend the best Spark bundles for their business from the catalog below

AVAILABLE SPARK BUNDLES (use only these exact IDs):
${sparkCatalog}

Return ONLY valid JSON (no markdown):
{
  "company": {
    "name": "string or null",
    "industry": "string",
    "serviceArea": "city/region string or null",
    "description": "1-2 sentence summary of what they do",
    "targetCustomer": "who they serve",
    "avgJobValue": number or null
  },
  "sparkIds": ["spark-id-1", "spark-id-2", "spark-id-3"],
  "initialGoal": "the most important thing they should do first, as a one sentence objective",
  "insight": "1 sentence about what you noticed about their business situation"
}

Select 3-5 spark IDs from AVAILABLE SPARK BUNDLES that best match this specific business. Use only IDs from that list.`;

  try {
    let raw = '';
    if (process.env.GROQ_API_KEY) {
      try {
        const client = new OpenAI({ apiKey: process.env.GROQ_API_KEY, baseURL: 'https://api.groq.com/openai/v1' });
        const resp = await client.chat.completions.create({
          model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
          max_tokens: 2500,
          messages: [{ role: 'user', content: prompt }],
          response_format: { type: 'json_object' },
        });
        raw = resp.choices[0]?.message?.content || '';
      } catch (e) { console.warn('[onboarding] Groq error:', e.message); }
    }

    if (!raw && process.env.CEREBRAS_API_KEY) {
      try {
        const client = new OpenAI({ apiKey: process.env.CEREBRAS_API_KEY, baseURL: 'https://api.cerebras.ai/v1' });
        const resp = await client.chat.completions.create({
          model: 'llama-3.3-70b', max_tokens: 2500,
          messages: [{ role: 'user', content: prompt }],
        });
        raw = resp.choices[0]?.message?.content || '';
      } catch (e) { console.warn('[onboarding] Cerebras error:', e.message); }
    }

    if (!raw && process.env.TOGETHER_API_KEY) {
      try {
        const client = new OpenAI({ apiKey: process.env.TOGETHER_API_KEY, baseURL: 'https://api.together.xyz/v1' });
        const resp = await client.chat.completions.create({
          model: 'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo', max_tokens: 2500,
          messages: [{ role: 'user', content: prompt }],
        });
        raw = resp.choices[0]?.message?.content || '';
      } catch (e) { console.warn('[onboarding] Together error:', e.message); }
    }

    if (!raw && process.env.ANTHROPIC_API_KEY) {
      const { default: Anthropic } = await import('@anthropic-ai/sdk');
      const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
      const msg = await client.messages.create({
        model: 'claude-haiku-4-5-20251001', max_tokens: 2500,
        messages: [{ role: 'user', content: prompt }],
      });
      raw = msg.content[0]?.text || '';
    }

    if (!raw) return res.status(503).json({ error: 'No AI provider configured. Add GROQ_API_KEY to .env' });

    let result;
    try {
      result = JSON.parse(raw.replace(/^```(?:json)?\n?|\n?```$/g, ''));
    } catch {
      return res.status(500).json({ error: 'AI returned invalid JSON. Please try rephrasing.' });
    }

    // Save company profile
    if (result.company) {
      await upsertCompany(req.user.uid, result.company).catch(e => console.warn('[onboarding] company save error:', e.message));
    }

    // Resolve recommended spark IDs to full spark objects
    const rawIds = Array.isArray(result.sparkIds) ? result.sparkIds : [];
    const resolvedSparks = rawIds.map(id => SPARKS.find(s => s.id === id)).filter(Boolean);
    // Fallback: use first 3 sparks if AI returned nothing valid
    const baseSparks = resolvedSparks.length > 0 ? resolvedSparks.slice(0, 5) : SPARKS.slice(0, 3);

    // Enrich each spark with preview of the agents inside it, plus the concrete
    // business outcome and the KPIs it moves — this is what actually gets shown
    // to the owner when picking sparks, so it needs to sell the result, not just
    // list agent names.
    const sparks = baseSparks.map(spark => {
      const agents = (spark.agentIds || []).map(id => BUILTIN_AGENTS.find(ag => ag.id === id)).filter(Boolean);
      const agentPreviews = agents.slice(0, 5).map(a => ({
        id: a.id, title: a.title, category: a.category,
        timeSaved: a.timeSaved || null, revenueImpact: a.revenueImpact || null,
      }));
      const kpiLabels = [...new Set(agents.flatMap(a => a.kpis || []))]
        .map(kpiLabel)
        .slice(0, 4);
      return { ...spark, agentPreviews, kpiLabels };
    });

    res.json({ brain: { ...result, sparks } });
  } catch (err) {
    console.error('[onboarding] company-brain error:', err.message);
res.status(500).json({ error: 'Internal server error' });
  }
});

onboardingRoutes.get('/integrations', verifyToken, (req, res) => {
  res.json({
    available: [
      { id: 'google_sheets', name: 'Google Sheets', icon: '📊', category: 'Productivity', authType: 'oauth', bindingKey: 'sheets' },
      { id: 'gmail', name: 'Gmail', icon: '✉️', category: 'Email', authType: 'smtp', bindingKey: 'email', hint: 'Use an App Password if you have 2FA enabled.' },
      { id: 'slack', name: 'Slack', icon: '💬', category: 'Communication', authType: 'token', bindingKey: 'slack', hint: 'Create a Slack App and get the Bot User OAuth Token.' },
      { id: 'notion', name: 'Notion', icon: '📝', category: 'Productivity', authType: 'apikey', bindingKey: 'notion' },
      { id: 'airtable', name: 'Airtable', icon: '🗃️', category: 'Database', authType: 'apikey', bindingKey: 'crm' },
      { id: 'hubspot', name: 'HubSpot', icon: '🧲', category: 'CRM', authType: 'token', bindingKey: 'crm', hint: 'Use a Private App token from HubSpot settings.' },
      { id: 'salesforce', name: 'Salesforce', icon: '☁️', category: 'CRM', authType: 'oauth', bindingKey: 'crm' },
      { id: 'stripe', name: 'Stripe', icon: '💳', category: 'Payments', authType: 'apikey', bindingKey: 'payments' },
      { id: 'shopify', name: 'Shopify', icon: '🛍️', category: 'E-Commerce', authType: 'apikey', bindingKey: 'ecommerce_platform', hint: 'Create a Custom App in Shopify Admin to get your access token.' },
      { id: 'twilio', name: 'Twilio', icon: '📞', category: 'Communication', authType: 'apikey', bindingKey: 'phone', hint: 'Find your Account SID, Auth Token, and phone number in the Twilio Console.' },
      { id: 'calendly', name: 'Calendly', icon: '📅', category: 'Scheduling', authType: 'oauth', bindingKey: 'calendar' },
      { id: 'google_calendar', name: 'Google Calendar', icon: '📅', category: 'Scheduling', authType: 'oauth', bindingKey: 'calendar' },
      { id: 'quickbooks', name: 'QuickBooks', icon: '💰', category: 'Finance', authType: 'oauth', bindingKey: 'accounting' },
    ]
  });
});
