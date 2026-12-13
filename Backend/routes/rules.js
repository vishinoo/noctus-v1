/**
 * Standing Rules — REST surface.
 *
 * GET    /api/rules            — every rule, each with the skills it governs
 * POST   /api/rules            — state a new rule
 * PATCH  /api/rules/:ruleId    — edit text/scope (cuts a version) or pause/resume
 * DELETE /api/rules/:ruleId    — remove it
 *
 * Every response carries `appliesTo` resolved against the live install list,
 * because the entire point of this object is that the user can see what a rule
 * actually governs. A rule endpoint that returned the row alone would put us
 * straight back to "I'll keep that front-and-center" with nothing behind it.
 */
import { Router } from 'express';
import { verifyToken } from '../middleware/auth.js';
import {
  listRules, getRule, createRule, updateRule, deleteRule, appliesTo, RULE_MAX_LEN,
} from '../data/rules.js';
import { getUserAgents } from '../data/store.js';
import { BUILTIN_AGENTS_BY_ID } from '../data/agents.js';
import { safeErrorMessage } from '../lib/errors.js';

export const ruleRoutes = Router();

/**
 * Decorate a rule with the receipt the UI shows: which installed skills it
 * governs, by name. Titles are resolved from the template catalog because an
 * install record does not always carry one.
 */
function decorate(rule, installed) {
  const governed = appliesTo(rule, installed).map(a => ({
    instanceId: a.instanceId,
    title: a.title || BUILTIN_AGENTS_BY_ID.get(a.agentId)?.title || 'Untitled skill',
    status: a.status,
  }));
  return { ...rule, appliesTo: governed, appliesToCount: governed.length };
}

async function installedFor(uid) {
  return getUserAgents(uid).catch(() => []);
}

ruleRoutes.get('/', verifyToken, async (req, res) => {
  try {
    const [rules, installed] = await Promise.all([
      listRules(req.user.uid),
      installedFor(req.user.uid),
    ]);
    // Newest first: the rule you just stated is the one you are looking for.
    const sorted = [...rules].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    res.json({ rules: sorted.map(r => decorate(r, installed)) });
  } catch (err) {
    console.error('[rules] list:', err.message);
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

ruleRoutes.post('/', verifyToken, async (req, res) => {
  try {
    const text = req.body?.text;
    if (typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Rule text is required' });
    }
    if (text.length > RULE_MAX_LEN) {
      return res.status(400).json({ error: `Rule too long (max ${RULE_MAX_LEN} characters)` });
    }

    const { rule, deduped } = await createRule(req.user.uid, {
      text,
      scope: req.body?.scope,
      source: req.body?.source === 'chat' ? 'chat' : 'manual',
      sourceRef: req.body?.sourceRef || null,
    });
    const installed = await installedFor(req.user.uid);
    // `deduped` lets the client say "updated the rule you already had" instead
    // of showing a second identical row and looking like it lost the first.
    res.status(deduped ? 200 : 201).json({ rule: decorate(rule, installed), deduped });
  } catch (err) {
    console.error('[rules] create:', err.message);
    res.status(400).json({ error: safeErrorMessage(err) });
  }
});

ruleRoutes.patch('/:ruleId', verifyToken, async (req, res) => {
  try {
    const updated = await updateRule(req.user.uid, req.params.ruleId, {
      text:   req.body?.text,
      scope:  req.body?.scope,
      status: req.body?.status,
    });
    if (!updated) return res.status(404).json({ error: 'Rule not found' });
    const installed = await installedFor(req.user.uid);
    res.json({ rule: decorate(updated, installed) });
  } catch (err) {
    console.error('[rules] update:', err.message);
    res.status(400).json({ error: safeErrorMessage(err) });
  }
});

ruleRoutes.delete('/:ruleId', verifyToken, async (req, res) => {
  try {
    const ok = await deleteRule(req.user.uid, req.params.ruleId);
    if (!ok) return res.status(404).json({ error: 'Rule not found' });
    res.json({ ok: true });
  } catch (err) {
    console.error('[rules] delete:', err.message);
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});
