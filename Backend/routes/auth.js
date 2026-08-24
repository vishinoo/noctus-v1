import { Router } from 'express';
import { verifyToken } from '../middleware/auth.js';
import { upsertUser, getUser, deleteUser } from '../data/store.js';
import { supabase } from '../lib/supabase.js';
import { isOwnerEmail } from '../lib/owner.js';
import { safeErrorMessage } from '../lib/errors.js';

export const authRoutes = Router();

authRoutes.post('/sync', verifyToken, async (req, res) => {
  try {
    const { uid, email, name } = req.user;

    // Check if user already exists so we don't reset onboardingComplete on every login
    const existing = await getUser(uid);

    // JWT name is often the email address for magic-link users — only use it as a name if
    // it looks like an actual name (no @ sign). Prefer an already-saved name over the JWT name.
    const jwtName = name && !name.includes('@') ? name : null;

    const updateData = {
      email,
      name: existing?.name || jwtName || (typeof req.body.displayName === 'string' ? req.body.displayName.replace(/<[^>]*>/g, '').trim().slice(0, 100) : null) || null,
      // Preserve the user's custom avatar (base64) over a Supabase photo URL.
      // Only fall back to photoURL when there's no stored avatar yet.
      avatar: existing?.avatar || (typeof req.body.photoURL === 'string' && req.body.photoURL.startsWith('https://') ? req.body.photoURL.slice(0, 2048) : null),
    };

    // Only set onboardingComplete=false for brand-new users
    if (!existing) {
      updateData.onboardingComplete = false;
      updateData.createdAt = new Date().toISOString();
    }

    const user = await upsertUser(uid, updateData);
    res.json({ user: { ...user, isOwner: isOwnerEmail(email) } });
  } catch (err) {
console.error('[auth] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

authRoutes.put('/profile', verifyToken, async (req, res) => {
  try {
    const stripHtml = (val, max = 200) =>
      typeof val === 'string' ? String(val).replace(/<[^>]*>/g, '').trim().slice(0, max) : undefined;

    // Avatar is a base64 data URI — don't run HTML stripping on it; validate format instead.
    const sanitizeAvatar = (val) => {
      if (val === null || val === undefined) return val;
      if (typeof val !== 'string') return undefined;
      if (val === '') return null;
      // Must be a base64 data URI for a supported image type (png/jpeg/webp/gif)
      if (!/^data:image\/(png|jpeg|webp|gif);base64,/i.test(val)) return undefined;
      if (val.length > 524288) return undefined; // 512KB base64 max (~384KB raw image)
      return val;
    };

    const { name, avatar, companyName, companyDescription, industry } = req.body;
    const updateData = {};
    if (name               !== undefined) updateData.name               = stripHtml(name, 100);
    if (avatar             !== undefined) updateData.avatar             = sanitizeAvatar(avatar);
    if (companyName        !== undefined) updateData.companyName        = stripHtml(companyName, 200);
    if (companyDescription !== undefined) updateData.companyDescription = stripHtml(companyDescription, 1000);
    if (industry           !== undefined) updateData.industry           = stripHtml(industry, 100);
    const user = await upsertUser(req.user.uid, updateData);
    res.json({ user });
  } catch (err) {
console.error('[auth] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

authRoutes.get('/me', verifyToken, async (req, res) => {
  try {
    const user = await getUser(req.user.uid);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user: { ...user, isOwner: isOwnerEmail(user.email) } });
  } catch (err) {
console.error('[auth] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

authRoutes.delete('/account', verifyToken, async (req, res) => {
  try {
    const sb = supabase();
    if (sb) {
      const { error } = await sb.auth.admin.deleteUser(req.user.uid);
      if (error) throw error;
    }
    await deleteUser(req.user.uid);
    res.json({ deleted: true });
  } catch (err) {
console.error('[auth] error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});
