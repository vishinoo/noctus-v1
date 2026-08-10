import { supabase, isConfigured } from '../lib/supabase.js';

export async function verifyToken(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing auth token' });
  }
  const token = auth.split('Bearer ')[1];

  // Dev bypass — requires DEV_AUTH_BYPASS=true in .env (never set this in staging/prod)
  if (process.env.DEV_AUTH_BYPASS === 'true' && token === 'dev-token') {
    req.user = { uid: 'dev-user-123', email: 'dev@noctus.ai', name: 'Dev User' };
    return next();
  }

  if (!isConfigured()) {
    return res.status(401).json({ error: 'Auth not configured — set SUPABASE_URL and SUPABASE_SERVICE_KEY' });
  }

  try {
    const { data: { user }, error } = await supabase().auth.getUser(token);
    if (error || !user) return res.status(401).json({ error: 'Invalid token' });
    req.user = {
      uid:   user.id,
      email: user.email,
      name:  user.user_metadata?.full_name || user.user_metadata?.name || user.email,
    };
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
}
