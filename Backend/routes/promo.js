/**
 * Promo code routes.
 *
 * POST /api/promo/redeem   — redeem a code (sets trial plan + expiry)
 * GET  /api/promo/list     — admin: list redemptions per code (owner only)
 *
 * Codes are loaded from the PROMO_CODES env var (JSON) — no codes when unset or
 * malformed. Redemptions are stored in the users table (redeemedPromo) and logged
 * to the optional promo_redemptions Supabase table.
 */

import { Router } from 'express';
import { verifyToken } from '../middleware/auth.js';
import { getUser, upsertUser } from '../data/store.js';
import { supabase } from '../lib/supabase.js';
import { isOwnerEmail } from '../lib/owner.js';
import { safeErrorMessage } from '../lib/errors.js';

export const promoRoutes = Router();

const OWNER_EMAIL = process.env.OWNER_EMAIL || null;

// Promo codes come ONLY from the PROMO_CODES env var (JSON). No codes = every redeem returns invalid.
const ALLOWED_PROMO_PLANS = new Set(['starter', 'pro']);
//
//PROMO_CODES={"PROLAUNCH14":{"plan":"pro","trialDays":14,"expiresAt":"2026-12-31T23:59:59Z","maxRedemptions":10,"description":"30-day Pro launch trial"},"STARTER14":{"plan":"starter","trialDays":14,"expiresAt":"2026-12-31T23:59:59Z","maxRedemptions":10,"description":"14-day Starter trial, 10 redemptions"},"FLASH7":{"plan":"starter","trialDays":7,"expiresAt":"2026-09-15T23:59:59Z","maxRedemptions":10,"description":"7-day Starter flash code, 10 redemptions"}}


function isUsablePromo(entry) {
  if (!entry || typeof entry !== 'object') return false;
  if (!ALLOWED_PROMO_PLANS.has(entry.plan)) return false;
  return Number.isInteger(entry.trialDays) && entry.trialDays >= 1 && entry.trialDays <= 90;
}

function buildPromoCodes() {
  const raw = process.env.PROMO_CODES;
  if (!raw) {
    console.error('[promo] PROMO_CODES env var is not set; no promo codes loaded');
    return {};
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    console.error(`[promo] PROMO_CODES env var is malformed JSON (${err.message}); no promo codes loaded`);
    return {};
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    console.error('[promo] PROMO_CODES env var is not a JSON object; no promo codes loaded');
    return {};
  }
  const out = {};
  for (const [code, entry] of Object.entries(parsed)) {
    if (isUsablePromo(entry)) out[code] = entry;
  }
  return out;
}

const PROMO_CODES = buildPromoCodes();

// In-memory fallback for redemption caps when Supabase is not configured.
const redemptionCounts = new Map();

promoRoutes.post('/redeem', verifyToken, async (req, res) => {
  try {
    const { code } = req.body;
    if (!code || typeof code !== 'string') return res.status(400).json({ error: 'Code is required' });

    const upper = code.trim().toUpperCase();
    const promo = PROMO_CODES[upper];
    if (!promo) return res.status(404).json({ error: 'Invalid or expired promo code' });

    // Reject codes past their expiry
    if (promo.expiresAt && new Date(promo.expiresAt).getTime() < Date.now()) {
      return res.status(400).json({ error: 'This promo code has expired' });
    }

    const user = await getUser(req.user.uid);
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Don't let paying subscribers downgrade via promo
    if (user.plan === 'pro' || user.plan === 'business') {
      return res.status(400).json({ error: 'You already have an active paid plan' });
    }

    // Block stacking: any prior redemption (not just the same code) is rejected.
    // redeemedPromo is stored top-level in file-store mode and inside
    // onboarding_data in Supabase mode — check both.
    if (user.redeemedPromo || user.onboardingData?.redeemedPromo) {
      return res.status(400).json({ error: 'You have already redeemed a promo code' });
    }

    // Enforce maxRedemptions by counting existing rows in promo_redemptions,
    // or an in-memory Map when Supabase is not configured. Absent maxRedemptions
    // means unlimited. If the count query itself errors, fail closed in
    // production rather than silently allowing an over-cap redemption.
    const sb = supabase();
    if (typeof promo.maxRedemptions === 'number' && promo.maxRedemptions >= 0) {
      if (sb) {
        const { count: dbCount, error: countError } = await sb
          .from('promo_redemptions')
          .select('*', { count: 'exact', head: true })
          .eq('code', upper);
        if (countError) {
          console.error('[promo] failed to count redemptions:', countError.message);
          if (process.env.NODE_ENV === 'production') {
            return res.status(503).json({ error: 'Cannot verify promo availability' });
          }
        } else if ((dbCount ?? 0) >= promo.maxRedemptions) {
          return res.status(400).json({ error: 'This promo code has reached its redemption limit' });
        }
      } else {
        const count = redemptionCounts.get(upper) || 0;
        if (count >= promo.maxRedemptions) {
          return res.status(400).json({ error: 'This promo code has reached its redemption limit' });
        }
      }
    }

    const trialExpiry = new Date(Date.now() + promo.trialDays * 24 * 60 * 60 * 1000).toISOString();

    await upsertUser(req.user.uid, {
      plan: promo.plan,
      redeemedPromo: upper,
      trialExpiry,
      trialPlan: promo.plan,
    });

    // Log to Supabase promo_redemptions if table exists — best effort only.
    // The audit insert must never fail the redemption: upsertUser above is the
    // source of truth, and the table may not exist yet. See GET /list handling.
    if (sb) {
      try {
        const { error: logError } = await sb.from('promo_redemptions').insert({
          uid: req.user.uid,
          email: user.email,
          code: upper,
          plan: promo.plan,
          trial_expiry: trialExpiry,
          redeemed_at: new Date().toISOString(),
        });
        if (logError) console.error('[promo] failed to log redemption:', logError.message);
      } catch (err) {
        console.error('[promo] failed to log redemption:', err.message);
      }
    } else if (typeof promo.maxRedemptions === 'number' && promo.maxRedemptions >= 0) {
      redemptionCounts.set(upper, (redemptionCounts.get(upper) || 0) + 1);
    }

    res.json({
      success: true,
      plan: promo.plan,
      trialDays: promo.trialDays,
      trialExpiry,
      description: promo.description,
    });
  } catch (err) {
console.error('[promo] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Admin-only: list who redeemed each code
promoRoutes.get('/list', verifyToken, async (req, res) => {
  try {
    if (!OWNER_EMAIL) return res.status(503).json({ error: 'OWNER_EMAIL not configured' });

    const user = await getUser(req.user.uid);
    if (!isOwnerEmail(user?.email)) return res.status(403).json({ error: 'Forbidden' });

    const sb = supabase();
    if (!sb) return res.json({ redemptions: [], note: 'Supabase not configured' });

    const { data, error } = await sb
      .from('promo_redemptions')
      .select('*')
      .order('redeemed_at', { ascending: false });

    if (error) return res.json({ redemptions: [], note: 'Table may not exist yet. Run the SQL setup.' });

    res.json({ redemptions: data || [] });
  } catch (err) {
console.error('[promo] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});
