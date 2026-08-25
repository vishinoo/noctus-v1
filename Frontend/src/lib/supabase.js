import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  {
    auth: {
      flowType: 'pkce',
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true,
    },
  }
);

// ── Magic link (passwordless) ─────────────────────────────────────────────────

export async function sendMagicLink(email) {
  // NOTE: `emailRedirectTo` must be allow-listed in Supabase Dashboard →
  // Authentication → URL Configuration → Redirect URLs, and the Site URL must
  // match this app's origin, or magic-link delivery fails with a 500
  // ("Error sending confirmation email") that is dashboard-side, not app-side.
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: `${window.location.origin}/auth`,
    },
  });
  if (error) throw error;
}

// ── Google OAuth ──────────────────────────────────────────────────────────────

export async function signInWithGoogle() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}/auth` },
  });
  if (error) throw error;
}

// ── Session helpers ───────────────────────────────────────────────────────────

export async function logout() {
  await supabase.auth.signOut();
}

export async function getSession() {
  const { data: { session } } = await supabase.auth.getSession();
  return session;
}
