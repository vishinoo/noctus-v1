import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase, sendMagicLink, signInWithGoogle } from '../lib/supabase.js';
import { useStore } from '../lib/store.js';
import api from '../lib/api.js';
import toast from 'react-hot-toast';
import NoctusSpinner from '../components/NoctusSpinner.jsx';

// A flat grey fill (the logo's own background color) reads as flat and
// muddy once glass boxes sit on top of it — no light/dark passages for the
// translucency to play against. This washes the same grey in as soft glows
// over a near-black base instead, so the glass boxes actually read as glass.
const AUTH_BG =
  'radial-gradient(1100px 700px at 50% -10%, rgba(64,66,79,0.5), transparent 62%),' +
  'radial-gradient(900px 650px at 100% 105%, rgba(41,42,51,0.42), transparent 65%),' +
  'radial-gradient(700px 500px at 0% 100%, rgba(48,50,61,0.3), transparent 62%),' +
  '#0b0b0f';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// screens: 'landing' | 'confirm'
export default function AuthPage() {
  const [screen, setScreen]   = useState('landing');
  const [email, setEmail]     = useState('');
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const { setUser, setDemoMode } = useStore();
  const navigate = useNavigate();

  useEffect(() => {
    if (!cooldown) return;
    const t = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // A callback signal in the URL means Supabase is mid-exchange (OAuth code
  // or magic-link token) and App.jsx's SIGNED_IN handler is about to navigate
  // us away as soon as it resolves onboarding status. Rendering the login
  // form during that window is what caused the "flashes back to login" bug —
  // render a loading state instead, all the way through to the redirect.
  const hasCallback = window.location.hash.includes('access_token') ||
                      window.location.hash.includes('token_hash') ||
                      new URLSearchParams(window.location.search).has('code');

  // If user lands on /auth already logged in (direct visit, not a callback in
  // progress), send them home. Skip this when the URL carries a callback
  // signal — App.jsx's SIGNED_IN handler owns navigation for those, since it
  // needs to check onboarding status first.
  useEffect(() => {
    if (hasCallback) return;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) navigate('/home', { replace: true });
    });
  }, []);

  async function handleSend(e) {
    e?.preventDefault();
    if (!EMAIL_RE.test(email.trim())) { toast.error('Enter a valid email address'); return; }
    if (!email.trim() || loading) return;
    setLoading(true);
    try {
      await sendMagicLink(email.trim());
      setScreen('confirm');
      setCooldown(60);
    } catch (err) {
      console.error('[auth] sendMagicLink failed', err);
      toast.error(err.message || 'Failed to send link');
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    if (!EMAIL_RE.test(email.trim())) { toast.error('Enter a valid email address'); return; }
    if (cooldown || loading) return;
    setLoading(true);
    try {
      await sendMagicLink(email.trim());
      setCooldown(60);
      toast.success('Link resent');
    } catch (err) {
      console.error('[auth] sendMagicLink resend failed', err);
      toast.error(err.message || 'Failed to resend');
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin() {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/sync', { displayName: 'Demo User' });
      setUser(data.user);
      setDemoMode(true);
      navigate(data.user.onboardingComplete ? '/my-agents' : '/onboarding');
    } catch (err) {
      toast.error('Demo login failed: ' + err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      toast.error(err.message || 'Google sign in failed');
      setLoading(false);
    }
  }

  if (hasCallback) {
    return (
      <div style={{ minHeight: '100vh', background: AUTH_BG, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <NoctusSpinner />
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: AUTH_BG, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ width: '100%', maxWidth: 360, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>

        <img src="/noctus_star.png" style={{ width: 56, height: 56, objectFit: 'contain', marginBottom: 20 }} alt="Noctus" />

        {screen === 'landing' ? (
          <LandingScreen email={email} setEmail={setEmail} loading={loading} onSend={handleSend} onGoogle={handleGoogle} onDemo={handleDemoLogin} />
        ) : (
          <ConfirmScreen email={email} cooldown={cooldown} loading={loading} onResend={handleResend} onBack={() => { setScreen('landing'); setCooldown(0); }} />
        )}

        <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.13)', lineHeight: 1.6, marginTop: 24 }}>
          By continuing you agree to our{' '}
          <a href="/terms" target="_blank" rel="noopener noreferrer" style={{ color: 'rgba(255,255,255,0.3)', textDecoration: 'underline' }}>Terms of Service</a>
          {' '}and{' '}
          <a href="/privacy" target="_blank" rel="noopener noreferrer" style={{ color: 'rgba(255,255,255,0.3)', textDecoration: 'underline' }}>Privacy Policy</a>.
        </p>
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg) } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: translateY(0) } }
        .auth-fade { animation: fadeIn 0.25s ease both }
        input::placeholder { color: rgba(255,255,255,0.2) }
      `}</style>
    </div>
  );
}

function LandingScreen({ email, setEmail, loading, onSend, onGoogle, onDemo }) {
  return (
    <div className="auth-fade" style={{ width: '100%' }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 6, letterSpacing: '-0.03em', color: '#fff' }}>
        Welcome to Noctus
      </h1>
      <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.35)', marginBottom: 28, lineHeight: 1.6 }}>
        Sign in or create your account
      </p>

      <SocialButton onClick={onGoogle} disabled={loading} icon={<GoogleIcon />}>
        Continue with Google
      </SocialButton>

      <Divider />

      <form onSubmit={onSend} style={{ width: '100%' }}>
        <input
          type="email"
          placeholder="your@email.com"
          value={email}
          onChange={e => setEmail(e.target.value)}
          style={emailInputStyle}
          onFocus={e => e.target.style.borderColor = 'rgba(255,255,255,0.3)'}
          onBlur={e => e.target.style.borderColor = 'rgba(255,255,255,0.1)'}
          autoComplete="email"
          required
        />
        <PrimaryButton type="submit" loading={loading} disabled={!email.trim()}>
          {loading ? <Spinner /> : 'Send sign-in link →'}
        </PrimaryButton>
      </form>

      <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.18)', marginTop: 10, lineHeight: 1.5 }}>
        We'll send a link to your email. No password needed.
      </p>

      {import.meta.env.DEV && (
        <div style={{ marginTop: 24, paddingTop: 20, borderTop: '1px solid rgba(255,255,255,0.06)', width: '100%' }}>
          <button
            onClick={onDemo}
            disabled={loading}
            style={{
              width: '100%', padding: '11px', borderRadius: 10, border: '1px dashed rgba(255,255,255,0.12)',
              background: 'rgba(255,255,255,0.03)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)', color: 'rgba(255,255,255,0.35)', fontSize: 12, fontWeight: 500,
              cursor: loading ? 'not-allowed' : 'pointer', fontFamily: 'inherit', transition: 'all 0.15s',
            }}
            onMouseOver={e => { e.currentTarget.style.borderColor='rgba(255,255,255,0.25)'; e.currentTarget.style.color='rgba(255,255,255,0.6)'; }}
            onMouseOut={e => { e.currentTarget.style.borderColor='rgba(255,255,255,0.12)'; e.currentTarget.style.color='rgba(255,255,255,0.35)'; }}
          >
            {loading ? 'Loading…' : 'Continue as Demo  (dev only)'}
          </button>
        </div>
      )}
    </div>
  );
}

function ConfirmScreen({ email, cooldown, loading, onResend, onBack }) {
  const displayEmail = email.length > 30 ? email.slice(0, 26) + '…' : email;
  return (
    <div className="auth-fade" style={{ width: '100%' }}>
      {/* Envelope icon */}
      <div style={{ width: 56, height: 56, borderRadius: 16, background: 'rgba(255,255,255,0.08)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', border: '1px solid rgba(255,255,255,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 7l-10 7L2 7"/>
        </svg>
      </div>

      <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 6, letterSpacing: '-0.03em', color: '#fff' }}>
        Check your email
      </h1>
      <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.35)', marginBottom: 28, lineHeight: 1.6 }}>
        We sent a sign-in link to{' '}
        <span style={{ color: 'rgba(255,255,255,0.7)', fontWeight: 600 }}>{displayEmail}</span>
        <br />
        Click the link in that email to continue.
      </p>

      <div style={{ padding: '14px 18px', borderRadius: 12, background: 'rgba(255,255,255,0.06)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', border: '1px solid rgba(255,255,255,0.1)', marginBottom: 20, textAlign: 'left' }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.06em', marginBottom: 6 }}>WHAT TO DO</div>
        {[
          'Open the email from Noctus',
          'Click "Confirm your email" or similar',
          'You\'ll be signed in automatically',
        ].map((step, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: i < 2 ? 6 : 0 }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.2)', marginTop: 1, width: 14, flexShrink: 0 }}>{i + 1}.</span>
            <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.45)', lineHeight: 1.4 }}>{step}</span>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
        <button
          onClick={onResend}
          disabled={!!cooldown || loading}
          style={{ background: 'none', border: 'none', cursor: cooldown ? 'default' : 'pointer', fontFamily: 'inherit',
            fontSize: 12, color: cooldown ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.5)' }}
        >
          {loading ? 'Sending…' : cooldown ? `Resend in ${cooldown}s` : 'Resend link'}
        </button>
        <span style={{ color: 'rgba(255,255,255,0.1)' }}>·</span>
        <button
          onClick={onBack}
          style={{ background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit',
            fontSize: 12, color: 'rgba(255,255,255,0.35)' }}
        >
          Change email
        </button>
      </div>
    </div>
  );
}

function SocialButton({ onClick, disabled, icon, children }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      onClick={onClick} disabled={disabled}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
        width: '100%', padding: '13px 20px', borderRadius: 10,
        background: hover && !disabled ? '#f0f0f0' : '#fff',
        color: '#111', border: 'none', fontSize: 13, fontWeight: 600,
        cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.7 : 1,
        fontFamily: 'inherit', transition: 'background 0.15s',
      }}
    >
      {disabled ? <Spinner dark /> : icon}
      {children}
    </button>
  );
}

function PrimaryButton({ onClick, type = 'button', loading, disabled, children }) {
  return (
    <button
      type={type} onClick={onClick} disabled={loading || disabled}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        width: '100%', padding: '13px 20px', borderRadius: 10,
        background: loading || disabled ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.12)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)',
        color: loading || disabled ? 'rgba(255,255,255,0.3)' : '#fff',
        border: '1px solid rgba(255,255,255,0.12)', fontSize: 13, fontWeight: 600,
        cursor: loading || disabled ? 'default' : 'pointer', fontFamily: 'inherit',
        transition: 'background 0.15s, color 0.15s',
      }}
      onMouseEnter={e => { if (!loading && !disabled) e.currentTarget.style.background = 'rgba(255,255,255,0.13)'; }}
      onMouseLeave={e => { if (!loading && !disabled) e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; }}
    >
      {children}
    </button>
  );
}

function Divider() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', margin: '14px 0' }}>
      <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.07)' }} />
      <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.18)' }}>or</span>
      <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.07)' }} />
    </div>
  );
}

function Spinner({ dark }) {
  return (
    <div style={{
      width: 15, height: 15, border: `2px solid ${dark ? '#ddd' : 'rgba(255,255,255,0.2)'}`,
      borderTopColor: dark ? '#555' : '#fff', borderRadius: '50%',
      animation: 'spin 0.7s linear infinite', flexShrink: 0,
    }} />
  );
}

function GoogleIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
  );
}

const emailInputStyle = {
  width: '100%', padding: '13px 15px', borderRadius: 10,
  background: 'rgba(255,255,255,0.06)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)', border: '1px solid rgba(255,255,255,0.12)',
  color: '#fff', fontSize: 14, fontFamily: 'inherit', outline: 'none',
  marginBottom: 10, transition: 'border-color 0.15s', boxSizing: 'border-box',
};
