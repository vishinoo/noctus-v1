/**
 * Waitlist route — the landing page's only conversion path while the app is
 * closed for early access.
 *
 * POST /api/waitlist   — { email, source } → records a signup
 *
 * Writes to the Supabase `waitlist` table when Supabase is configured. If that
 * insert fails for any reason (table not created yet, RLS, network), the signup
 * is still kept in the dev file store and logged loudly rather than dropped —
 * losing an early-access email is worse than storing a duplicate.
 */

import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { supabase, isConfigured } from '../lib/supabase.js';
import { fsAddWaitlist } from '../data/fileStore.js';

export const waitlistRoutes = Router();

// Postgres unique_violation — the address is already on the list, which is a
// success from the visitor's point of view, not an error.
const DUPLICATE = '23505';

waitlistRoutes.post(
  '/',
  body('email').isEmail().withMessage('invalid').bail().isLength({ max: 254 }).trim().toLowerCase(),
  body('source').optional().isString().trim().isLength({ max: 40 }),
  async (req, res) => {
    if (!validationResult(req).isEmpty()) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }

    const entry = {
      email:      req.body.email,
      source:     req.body.source || 'landing',
      created_at: new Date().toISOString(),
    };

    if (isConfigured()) {
      const { error } = await supabase().from('waitlist').insert(entry);
      if (!error || error.code === DUPLICATE) return res.json({ ok: true });
      console.error('[waitlist] Supabase insert failed, falling back to file store:', error.message, entry.email);
    }

    fsAddWaitlist(entry);
    res.json({ ok: true });
  }
);
