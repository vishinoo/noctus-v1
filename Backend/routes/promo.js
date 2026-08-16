/**
 * Promo code routes.
 *
 * POST /api/promo/redeem   — redeem a code (sets trial plan + expiry)
 * GET  /api/promo/list     — admin: list redemptions per code (owner only)
 *
 * Codes are defined in PROMO_CODES below. No Supabase table needed — redemptions
 * are stored in the users table via the trialPlan / trialExpiry fields.
 */

import { Router } from 'express';
import { verifyToken } from '../middleware/auth.js';
import { getUser, upsertUser } from '../data/store.js';
import { supabase } from '../lib/supabase.js';
import { safeErrorMessage } from '../lib/errors.js';

export const promoRoutes = Router();

const OWNER_EMAIL = process.env.OWNER_EMAIL || 'fudgeguy2@gmail.com';

const PROMO_CODES = {
  NOTUSBETA2026: { plan: 'pro',     trialDays: 14, description: '14-day Pro trial' },
  FFCODE2026:    { plan: 'starter', trialDays: 14, description: '14-day Starter trial' },
};

promoRoutes.post('/redeem', verifyToken, async (req, res) => {
  try {
    const { code } = req.body;
    if (!code || typeof code !== 'string') return res.status(400).json({ error: 'Code is required' });

    const upper = code.trim().toUpperCase();
    const promo = PROMO_CODES[upper];
    if (!promo) return res.status(404).json({ error: 'Invalid or expired promo code' });

    const user = await getUser(req.user.uid);
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Don't let paying subscribers downgrade via promo
    if (user.plan === 'pro' || user.plan === 'business') {
      return res.status(400).json({ error: 'You already have an active paid plan' });
    }

    // Check if already redeemed this code
    const existingCode = user.onboardingData?.redeemedPromo;
    if (existingCode === upper) {
      return res.status(400).json({ error: 'You have already redeemed this code' });
    }

    const trialExpiry = new Date(Date.now() + promo.trialDays * 24 * 60 * 60 * 1000).toISOString();

    await upsertUser(req.user.uid, {
      plan: promo.plan,
      redeemedPromo: upper,
      trialExpiry,
      trialPlan: promo.plan,
    });

    // Log to Supabase promo_redemptions if table exists
    const sb = supabase();
    if (sb) {
      await sb.from('promo_redemptions').insert({
        uid: req.user.uid,
        email: user.email,
        code: upper,
        plan: promo.plan,
        trial_expiry: trialExpiry,
        redeemed_at: new Date().toISOString(),
      }).catch(() => {}); // table may not exist yet — silent fail
    }

    res.json({
      success: true,
      plan: promo.plan,
      trialDays: promo.trialDays,
      trialExpiry,
      description: promo.description,
    });
  } catch (err) {
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});

// Admin-only: list who redeemed each code
promoRoutes.get('/list', verifyToken, async (req, res) => {
  try {
    const user = await getUser(req.user.uid);
    if (user?.email !== OWNER_EMAIL) return res.status(403).json({ error: 'Forbidden' });

    const sb = supabase();
    if (!sb) return res.json({ redemptions: [], note: 'Supabase not configured' });

    const { data, error } = await sb
      .from('promo_redemptions')
      .select('*')
      .order('redeemed_at', { ascending: false });

    if (error) return res.json({ redemptions: [], note: 'Table may not exist yet. Run the SQL setup.' });

    res.json({ redemptions: data || [] });
  } catch (err) {
    res.status(500).json({ error: safeErrorMessage(err) });
  }
});
