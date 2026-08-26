import React from 'react';
import { useNavigate } from 'react-router-dom';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';

const T = {
  sub: GT.sub, blue: '#5B8AFF', green: '#4ade80', purple: '#a78bfa', amber: '#fbbf24',
};

const PLANS = [
  {
    id: 'free', label: 'Free', price: 0, accent: T.sub,
    tagline: 'Try it out, no commitment.',
    features: ['3 active workers', 'Unlimited executions — pay per run', '2 Indy messages / hour', 'Basic analytics', 'Community support'],
    cta: 'Get started free',
  },
  {
    id: 'starter', label: 'Starter', price: 29, accent: T.blue,
    tagline: 'For solo operators getting traction.',
    features: ['15 active workers', 'Unlimited executions — pay per run', '10 Indy messages / hour', 'Quick-create agents', 'All integrations', 'Email support'],
    cta: 'Start with Starter',
  },
  {
    id: 'pro', label: 'Pro', price: 79, accent: T.purple, popular: true,
    tagline: 'For growing businesses that mean it.',
    features: ['40 active workers', 'Unlimited executions — pay per run', '40 Indy messages / hour', 'Priority support', 'Advanced analytics', 'Custom workflows', 'All integrations'],
    cta: 'Start with Pro',
  },
  {
    id: 'business', label: 'Business', price: 199, accent: T.amber,
    tagline: 'Enterprise-grade, without the enterprise price.',
    features: ['Unlimited workers', 'Unlimited executions', 'Unlimited Indy access', 'Dedicated support', 'White-label option', 'Custom KPIs & SLA', 'All integrations'],
    cta: 'Start with Business',
  },
];

export default function PublicPricingPage() {
  const navigate = useNavigate();

  // Every plan CTA does the same thing here — nothing can actually be
  // purchased without an account. Real plan selection happens on the
  // authenticated Billing page after signing in.
  function choosePlan() {
    navigate('/auth');
  }

  return (
    <div style={{ minHeight: '100vh', background: BG_GRADIENT, position: 'relative' }}>
      <NightSky />

      {/* Minimal header — logo + log in, no sidebar (guest context) */}
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 28px' }}>
        <div onClick={() => navigate('/')} style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer' }}>
          <img src="/noctus_star.png" alt="Noctus" style={{ width: 22, height: 22, objectFit: 'contain' }} />
          <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.12em', color: 'var(--n-on-surface)' }}>NOCTUS</span>
        </div>
        <button onClick={() => navigate('/auth')}
          style={{ fontSize: 13, fontWeight: 600, padding: '9px 20px', borderRadius: 9, background: GT.glass, border: `1px solid ${GT.glassLine}`, color: 'var(--n-on-surface)', cursor: 'pointer', fontFamily: 'inherit', transition: 'border-color 0.15s, background 0.15s' }}
          onMouseOver={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; e.currentTarget.style.borderColor = GT.glassLineHover; }}
          onMouseOut={e => { e.currentTarget.style.background = GT.glass; e.currentTarget.style.borderColor = GT.glassLine; }}>
          Log in
        </button>
      </div>

      {/* Content */}
      <div style={{ position: 'relative', zIndex: 1, maxWidth: 1080, margin: '0 auto', padding: '48px 24px 100px', textAlign: 'center' }}>
        <h1 style={{ fontSize: 'clamp(32px,4.4vw,48px)', fontWeight: 800, letterSpacing: '-0.03em', margin: '0 0 12px', color: 'var(--n-on-surface)' }}>
          Simple, usage-based pricing
        </h1>
        <p style={{ fontSize: 15, color: T.sub, lineHeight: 1.6, margin: '0 auto 48px', maxWidth: 480 }}>
          Pick a plan for how many workers you need. Every plan bills usage the same way — pay for what actually runs, nothing more.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))', gap: 16, textAlign: 'left' }}>
          {PLANS.map(plan => (
            <div key={plan.id} style={{
              position: 'relative', background: plan.popular ? 'rgba(167,139,250,0.06)' : GT.glass,
              backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)',
              border: `1.5px solid ${plan.popular ? 'rgba(167,139,250,0.4)' : GT.glassLine}`,
              borderRadius: 16, padding: 22, display: 'flex', flexDirection: 'column',
              boxShadow: plan.popular ? '0 0 32px rgba(167,139,250,0.1)' : 'none', transition: 'transform 0.15s',
            }}
              onMouseOver={e => e.currentTarget.style.transform = 'translateY(-3px)'}
              onMouseOut={e => e.currentTarget.style.transform = 'none'}>
              {plan.popular && (
                <div style={{ position: 'absolute', top: -12, left: '50%', transform: 'translateX(-50%)', background: 'linear-gradient(135deg,#a78bfa,#5B8AFF)', color: 'var(--n-on-brand)', fontSize: 10, fontWeight: 700, padding: '3px 13px', borderRadius: 20, whiteSpace: 'nowrap', letterSpacing: '0.04em' }}>MOST POPULAR</div>
              )}
              <div style={{ fontSize: 15, fontWeight: 700, color: plan.accent, marginBottom: 3 }}>{plan.label}</div>
              <div style={{ fontSize: 11, color: T.sub, marginBottom: 16, lineHeight: 1.4 }}>{plan.tagline}</div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginBottom: 20 }}>
                <span style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--n-on-surface)' }}>${plan.price}</span>
                {plan.price > 0 && <span style={{ fontSize: 12, color: T.sub }}>/mo + usage</span>}
              </div>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 9, marginBottom: 22 }}>
                {plan.features.map(f => (
                  <div key={f} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--n-on-surface-70)' }}>
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke={plan.accent} strokeWidth="2" strokeLinecap="round" style={{ flexShrink: 0 }}><polyline points="2 6 5 9 10 3" /></svg>
                    {f}
                  </div>
                ))}
              </div>
              <button onClick={choosePlan} style={{
                width: '100%', padding: '11px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', border: 'none', fontFamily: 'inherit',
                background: plan.popular ? 'linear-gradient(135deg,#a78bfa,#5B8AFF)' : 'rgba(255,255,255,0.1)', color: 'var(--n-on-surface)',
                boxShadow: plan.popular ? '0 4px 20px rgba(167,139,250,0.3)' : 'none', transition: 'opacity 0.15s',
              }}
                onMouseOver={e => e.currentTarget.style.opacity = '0.88'}
                onMouseOut={e => e.currentTarget.style.opacity = '1'}>
                {plan.cta}
              </button>
            </div>
          ))}
        </div>

        <p style={{ fontSize: 11, color: T.sub, marginTop: 28 }}>
          No card required to start free. Usage beyond your included runs is billed weekly.
        </p>
      </div>
    </div>
  );
}
