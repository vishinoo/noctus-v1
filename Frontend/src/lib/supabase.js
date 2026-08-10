import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

// ── Magic link (passwordless) ─────────────────────────────────────────────────

export async function sendMagicLink(email) {
  // Flag so App.jsx knows the next SIGNED_IN is a real first login
  sessionStorage.setItem('noctus_auth_flow', '1');
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: `${window.location.origin}/`,
    },
  });
  if (error) { sessionStorage.removeItem('noctus_auth_flow'); throw error; }
}

// ── Google OAuth ──────────────────────────────────────────────────────────────

export async function signInWithGoogle() {
  sessionStorage.setItem('noctus_auth_flow', '1');
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}/` },
  });
  if (error) { sessionStorage.removeItem('noctus_auth_flow'); throw error; }
}

// ── Session helpers ───────────────────────────────────────────────────────────

export async function logout() {
  await supabase.auth.signOut();
}

export async function getSession() {
  const { data: { session } } = await supabase.auth.getSession();
  return session;
}
