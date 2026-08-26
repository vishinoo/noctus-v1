import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import toast from 'react-hot-toast';
import { CardBrandMark, formatCardLabel } from '../lib/cardBrand.jsx';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';

const T = {
  bg: BG_GRADIENT, card: GT.glass, border: GT.glassLine,
  text: '#fff', sub: GT.sub, dim: 'rgba(255,255,255,0.10)',
  blue: '#5B8AFF', green: '#4ade80', purple: '#a78bfa', amber: '#fbbf24', red: '#f87171',
  r: '14px', pad: '18px 20px',
};
const CARD = { background: T.card, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${T.border}`, borderRadius: T.r, padding: T.pad };

// ─── Plan catalog (mirrors backend) ──────────────────────────────────────────
const PLANS = [
  {
    id: 'free', label: 'Free', price: 0, accent: T.sub,
    tagline: 'Try it out, no commitment.',
    features: [
      '3 active workers',
      'Unlimited executions — pay per run',
      '2 Indy messages / hour',
      'Basic analytics',
      'Community support',
    ],
    limits: { agents: 3, executions: 'Unlimited', indy: '2 msg/hr' },
    cta: 'Get started free',
  },
  {
    id: 'starter', label: 'Starter', price: 29, accent: T.blue,
    tagline: 'For solo operators getting traction.',
    features: [
      '15 active workers',
      'Unlimited executions — pay per run',
      '10 Indy messages / hour',
      'Quick-create agents',
      'All integrations',
      'Email support',
    ],
    limits: { agents: 15, executions: 'Unlimited', indy: '10 msg/hr' },
    cta: 'Upgrade to Starter',
  },
  {
    id: 'pro', label: 'Pro', price: 79, accent: T.purple, popular: true,
    tagline: 'For growing businesses that mean it.',
    features: [
      '40 active workers',
      'Unlimited executions — pay per run',
      '40 Indy messages / hour',
      'Priority support',
      'Advanced analytics',
      'Custom workflows',
      'All integrations',
    ],
    limits: { agents: 40, executions: 'Unlimited', indy: '40 msg/hr' },
    cta: 'Upgrade to Pro',
  },
  {
    id: 'business', label: 'Business', price: 199, accent: T.amber,
    tagline: 'Enterprise-grade, without the enterprise price.',
    features: [
      'Unlimited workers',
      'Unlimited executions',
      'Unlimited Indy access',
      'Dedicated support',
      'White-label option',
      'Custom KPIs & SLA',
      'All integrations',
    ],
    limits: { agents: 'Unlimited', executions: 'Unlimited', indy: 'Unlimited' },
    cta: 'Upgrade to Business',
  },
];

// ─── Daily chart ──────────────────────────────────────────────────────────────
function DailyChart({ data }) {
  const maxCents = Math.max(...data.map(d => d.costCents), 1);
  const todayStr = new Date().toISOString().slice(0, 10);
  const [hovered, setHovered] = useState(null);
  return (
    <div style={{ position: 'relative' }}>
      {hovered !== null && data[hovered] && (
        <div style={{ position: 'absolute', top: -8, left: `calc(${(hovered / data.length) * 100}% + 8px)`, background: 'linear-gradient(165deg, #16171f, #0a0a0e)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', border: `1px solid ${T.border}`, borderRadius: 8, padding: '6px 10px', fontSize: 10, color: T.text, whiteSpace: 'nowrap', pointerEvents: 'none', zIndex: 10 }}>
          <div style={{ fontWeight: 700, marginBottom: 2 }}>${(data[hovered].costCents / 100).toFixed(3)}</div>
          <div style={{ color: T.sub }}>{data[hovered].runs} runs</div>
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 72 }}>
        {data.map((d, i) => {
          const h = Math.max(3, (d.costCents / maxCents) * 64);
          const isToday = d.date === todayStr;
          const active = d.costCents > 0;
          const label = new Date(d.date + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short' });
          return (
            <div key={d.date} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, cursor: active ? 'pointer' : 'default' }}
              onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)}>
              <div style={{ width: '100%', height: h, borderRadius: 4, background: active ? isToday ? `linear-gradient(180deg,${T.blue},rgba(91,138,255,0.3))` : `linear-gradient(180deg,rgba(255,255,255,0.6),rgba(255,255,255,0.15))` : T.dim, transition: 'height 0.4s cubic-bezier(0.16,1,0.3,1)', opacity: hovered === i ? 1 : active ? 0.85 : 0.25, boxShadow: isToday && active ? `0 0 12px rgba(91,138,255,0.35)` : 'none' }} />
              <div style={{ fontSize: 9, color: isToday ? T.blue : T.sub, fontWeight: isToday ? 700 : 400 }}>{label}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function KpiCard({ label, value, sub, accent }) {
  return (
    <div style={{ ...CARD, display: 'flex', flexDirection: 'column', gap: 6, position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg,${accent},transparent)` }} />
      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: T.sub }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.03em', color: T.text, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: T.sub }}>{sub}</div>}
    </div>
  );
}

// ─── Plan card ────────────────────────────────────────────────────────────────
function PlanCard({ plan, isCurrent, isPending, checkingOut, onCheckout }) {
  const isFree = plan.id === 'free';
  return (
    <div style={{ position: 'relative', background: plan.popular ? 'rgba(167,139,250,0.06)' : T.card, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1.5px solid ${isCurrent ? T.green : plan.popular ? 'rgba(167,139,250,0.4)' : T.border}`, borderRadius: T.r, padding: 18, display: 'flex', flexDirection: 'column', transition: 'transform 0.15s', boxShadow: plan.popular ? '0 0 32px rgba(167,139,250,0.08)' : 'none' }}
      onMouseOver={e => e.currentTarget.style.transform = 'translateY(-2px)'}
      onMouseOut={e => e.currentTarget.style.transform = 'none'}
    >
      {plan.popular && !isCurrent && (
        <div style={{ position: 'absolute', top: -11, left: '50%', transform: 'translateX(-50%)', background: 'linear-gradient(135deg,#a78bfa,#5B8AFF)', color: 'var(--n-on-brand)', fontSize: 9, fontWeight: 700, padding: '3px 12px', borderRadius: 20, whiteSpace: 'nowrap', letterSpacing: '0.04em' }}>MOST POPULAR</div>
      )}
      {isCurrent && (
        <div style={{ position: 'absolute', top: -11, left: '50%', transform: 'translateX(-50%)', background: 'linear-gradient(135deg,#4ade80,#16a34a)', color: 'var(--n-on-brand)', fontSize: 9, fontWeight: 700, padding: '3px 12px', borderRadius: 20, whiteSpace: 'nowrap', letterSpacing: '0.04em', boxShadow: '0 2px 8px rgba(74,222,128,0.35)' }}>YOUR PLAN</div>
      )}

      <div style={{ fontSize: 14, fontWeight: 700, color: plan.accent, marginBottom: 2 }}>{plan.label}</div>
      <div style={{ fontSize: 10, color: T.sub, marginBottom: 14, lineHeight: 1.4 }}>{plan.tagline}</div>

      <div style={{ marginBottom: 16 }}>
        {isFree ? (
          <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em' }}>$0</div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
            <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em' }}>${plan.price}</span>
            <span style={{ fontSize: 11, color: T.sub }}>/mo</span>
          </div>
        )}
        <div style={{ fontSize: 10, color: T.sub, marginTop: 2 }}>
          {isFree ? 'always free' : '+ usage billing'}
        </div>
      </div>

      <div style={{ flex: 1, marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 7 }}>
        {plan.features.map(f => (
          <div key={f} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 11, color: 'var(--n-on-surface-55)' }}>
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke={plan.accent} strokeWidth="2" strokeLinecap="round" style={{ flexShrink: 0 }}><polyline points="2 6 5 9 10 3" /></svg>
            {f}
          </div>
        ))}
        {!plan.popular && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 11, color: T.dim }}>
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke={T.dim} strokeWidth="2" strokeLinecap="round" style={{ flexShrink: 0 }}><polyline points="2 6 5 9 10 3" /></svg>
            + usage billed weekly via Stripe
          </div>
        )}
      </div>

      <button
        onClick={() => !isCurrent && onCheckout(plan.id)}
        disabled={isCurrent || checkingOut === plan.id}
        style={{ width: '100%', padding: '9px', borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: isCurrent ? 'default' : 'pointer', border: 'none', fontFamily: 'inherit', transition: 'opacity 0.15s', background: isCurrent ? T.dim : plan.popular ? `linear-gradient(135deg,#a78bfa,#5B8AFF)` : isFree ? 'var(--n-tint-8)' : `rgba(255,255,255,0.1)`, color: isCurrent ? T.sub : '#fff', boxShadow: plan.popular && !isCurrent ? '0 4px 20px rgba(167,139,250,0.3)' : 'none', opacity: checkingOut === plan.id ? 0.6 : 1 }}
        onMouseOver={e => { if (!isCurrent) e.currentTarget.style.opacity = '0.85'; }}
        onMouseOut={e => { e.currentTarget.style.opacity = checkingOut === plan.id ? '0.6' : '1'; }}
      >
        {isCurrent ? 'Current plan' : checkingOut === plan.id ? 'Loading…' : plan.cta}
      </button>
      {isPending && (
        <div style={{ fontSize: 9, color: T.amber, textAlign: 'center', marginTop: 8, lineHeight: 1.4 }}>
          Switching here at your next billing date
        </div>
      )}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function BillingPage() {
  const [subscription, setSubscription] = useState(null);
  const [card,         setCard]         = useState(null);
  const [planId,       setPlanId]       = useState('free');
  const [usage,        setUsage]        = useState(null);
  const [invoices,     setInvoices]     = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [checkingOut,  setCheckingOut]  = useState(null);
  const [confirmPlanId, setConfirmPlanId] = useState(null);
  const [settingUpCard, setSettingUpCard] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  // Deep-linkable: Settings links straight to ?tab=invoices, so landing on
  // the overview tab and making the user click again defeats the link.
  const [activeTab,    setActiveTab]    = useState(
    () => searchParams.get('tab') === 'invoices' ? 'invoices' : 'overview',
  );
  const navigate = useNavigate();

  useEffect(() => {
    const success = searchParams.get('success');
    const plan = searchParams.get('plan');
    const cardSetup = searchParams.get('card_setup');
    if (success === '1') {
      toast.success(plan ? `${plan.charAt(0).toUpperCase() + plan.slice(1)} plan activated! You're all set.` : 'Subscription activated!');
      setSearchParams({}, { replace: true });
    } else if (cardSetup === '1') {
      toast.success('Card connected! Your agents can now activate.');
      setSearchParams({}, { replace: true });
    }
  }, []);

  useEffect(() => {
    Promise.all([
      api.get('/billing/status'),
      api.get('/billing/usage'),
      api.get('/billing/invoices'),
    ]).then(([s, u, inv]) => {
      setSubscription(s.data.subscription);
      setCard(s.data.card || null);
      setPlanId(s.data.planId || 'free');
      setUsage(u.data.usage);
      setInvoices(inv.data.invoices || []);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  async function refreshStatus() {
    try {
      const { data } = await api.get('/billing/status');
      setSubscription(data.subscription);
      setCard(data.card || null);
      setPlanId(data.planId || 'free');
    } catch {}
  }

  // Clicking a plan card opens the confirmation modal — it never checks out directly.
  function openPlanConfirm(id) {
    setConfirmPlanId(id);
  }

  async function handleConfirmPlanChange() {
    const id = confirmPlanId;
    if (!id) return;
    setCheckingOut(id);
    try {
      const { data } = await api.post('/billing/change-plan', { planId: id });
      if (data.url) {
        window.location.href = data.url;
        return; // leaving the page — checkingOut stays true until redirect completes
      }
      if (data.activated) {
        setPlanId('free');
        toast.success('Free plan activated.');
      } else if (data.upgraded) {
        toast.success(`Upgraded to ${PLANS.find(p => p.id === id)?.label || id}.`);
      } else if (data.scheduled) {
        const when = data.effectiveAt ? new Date(data.effectiveAt * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'your next billing date';
        toast.success(`Switching to ${PLANS.find(p => p.id === id)?.label || id} on ${when}.`);
      } else if (data.changed === false) {
        toast('Already on this plan.');
      }
      await refreshStatus();
      setConfirmPlanId(null);
    } catch (err) {
      toast.error(err.response?.data?.error || err.message);
    } finally {
      setCheckingOut(null);
    }
  }

  async function handlePortal() {
    try {
      const { data } = await api.post('/billing/portal');
      if (data.url) window.location.href = data.url;
    } catch (err) { toast.error(err.response?.data?.error || err.message); }
  }

  async function handleSetupCard() {
    setSettingUpCard(true);
    try {
      const { data } = await api.post('/billing/setup-card');
      if (data.url) window.location.href = data.url;
    } catch (err) {
      toast.error(err.response?.data?.error || err.message);
      setSettingUpCard(false);
    }
  }

  const weekTotal = usage?.totalCents || 0;
  const weekRuns  = usage?.totalRuns  || 0;

  // ── Plan-switch confirmation modal state ────────────────────────────────────
  const confirmPlanDef = confirmPlanId ? PLANS.find(p => p.id === confirmPlanId) : null;
  const currentPlanDef = PLANS.find(p => p.id === planId) || PLANS[0];
  const currentIdx = PLANS.findIndex(p => p.id === planId);
  const targetIdx  = confirmPlanId ? PLANS.findIndex(p => p.id === confirmPlanId) : -1;
  const hasActiveSub = !!(subscription?.stripeSubscriptionId && subscription?.status === 'active' && !subscription?.cancelAtPeriodEnd);
  const isFirstSubscribe = confirmPlanId ? !hasActiveSub : false;
  const isUpgrade   = confirmPlanId ? hasActiveSub && targetIdx > currentIdx : false;
  const isDowngrade = confirmPlanId ? hasActiveSub && targetIdx < currentIdx : false;
  const periodEndLabel = subscription?.currentPeriodEnd
    ? new Date(subscription.currentPeriodEnd * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : 'your next billing date';

  return (
    <div className="page-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: T.bg, position: 'relative' }}>
      <NightSky />

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', borderBottom: `1px solid ${T.border}`, flexShrink: 0, gap: 12, position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          {/* Billing isn't in the sidebar — Settings is the only way in, so
              it needs its own way back out. navigate('/settings') rather than
              history.back(): the entry point is known, and a deep link or a
              reload would otherwise leave this button with nowhere to go. */}
          <button
            onClick={() => navigate('/settings')}
            title="Back to Settings"
            style={{
              display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0,
              padding: '6px 12px 6px 9px', borderRadius: 20,
              border: `1px solid ${T.border}`, background: 'transparent',
              color: T.sub, fontSize: 12, fontFamily: 'inherit', cursor: 'pointer',
              transition: 'color 0.15s, border-color 0.15s',
            }}
            onMouseOver={e => { e.currentTarget.style.color = T.text; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.22)'; }}
            onMouseOut={e => { e.currentTarget.style.color = T.sub; e.currentTarget.style.borderColor = T.border; }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 18l-6-6 6-6" />
            </svg>
            Settings
          </button>
          <div style={{ minWidth: 0 }}>
            <h1 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Billing</h1>
            <div style={{ fontSize: 11, color: T.sub, marginTop: 2 }}>Usage-based · billed weekly · no hidden fees</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {['overview', 'invoices'].map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)} style={{ fontSize: 12, padding: '6px 14px', borderRadius: 20, border: `1px solid ${activeTab === tab ? 'rgba(91,138,255,0.5)' : T.border}`, background: activeTab === tab ? 'rgba(91,138,255,0.1)' : 'transparent', color: activeTab === tab ? T.blue : T.sub, cursor: 'pointer', fontFamily: 'inherit', fontWeight: activeTab === tab ? 600 : 400, textTransform: 'capitalize' }}>{tab}</button>
          ))}
          {subscription?.stripeCustomerId && (
            <button onClick={handlePortal} style={{ fontSize: 12, padding: '6px 14px', borderRadius: 20, border: `1px solid ${T.border}`, background: 'transparent', color: T.sub, cursor: 'pointer', fontFamily: 'inherit' }}
              onMouseOver={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)'; e.currentTarget.style.color = '#fff'; }}
              onMouseOut={e => { e.currentTarget.style.borderColor = T.border; e.currentTarget.style.color = T.sub; }}>
              Manage billing
            </button>
          )}
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 18px', position: 'relative', zIndex: 1 }}>
        {loading ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 160 }}>
            <div style={{ width: 20, height: 20, border: `2px solid ${T.dim}`, borderTopColor: T.blue, borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
          </div>
        ) : activeTab === 'overview' ? (
          <div style={{ maxWidth: 960, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>

            {/* Current plan banner */}
            <div style={{ ...CARD, display: 'flex', alignItems: 'center', gap: 16, position: 'relative', overflow: 'hidden' }}>
              <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg,${(PLANS.find(p => p.id === planId) || PLANS[0]).accent},transparent)` }} />
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: T.sub, marginBottom: 4 }}>Current plan</div>
                <div style={{ fontSize: 20, fontWeight: 800 }}>{(PLANS.find(p => p.id === planId) || PLANS[0]).label}</div>
                <div style={{ fontSize: 11, color: T.sub, marginTop: 2 }}>{(PLANS.find(p => p.id === planId) || PLANS[0]).tagline}</div>
              </div>
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 20 }}>
                {[
                  { k: 'Workers', v: (PLANS.find(p => p.id === planId) || PLANS[0]).limits.agents },
                  { k: 'Runs/mo', v: (PLANS.find(p => p.id === planId) || PLANS[0]).limits.executions },
                  { k: 'Indy', v: (PLANS.find(p => p.id === planId) || PLANS[0]).limits.indy },
                ].map(({ k, v }) => (
                  <div key={k} style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 14, fontWeight: 800, color: (PLANS.find(p => p.id === planId) || PLANS[0]).accent }}>{v}</div>
                    <div style={{ fontSize: 9, color: T.sub, marginTop: 2, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{k}</div>
                  </div>
                ))}
              </div>
              {subscription?.currentPeriodEnd && !subscription?.cancelAtPeriodEnd && (
                <div style={{ fontSize: 10, color: T.sub, marginLeft: 8 }}>
                  Renews {new Date(subscription.currentPeriodEnd * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                </div>
              )}
            </div>

            {/* Scheduled downgrade / cancellation notice — read-only here; the
                cancel action itself lives in Settings → Billing & invoices. */}
            {subscription?.pendingPlanId && subscription?.pendingPlanEffectiveAt && (
              <div style={{ ...CARD, display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(251,191,36,0.05)', border: `1px solid rgba(251,191,36,0.2)` }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={T.amber} strokeWidth="2" strokeLinecap="round" style={{ flexShrink: 0 }}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)' }}>
                  {subscription.cancelAtPeriodEnd && subscription.pendingPlanId === 'free'
                    ? <>Your plan is set to <b>cancel</b> on {new Date(subscription.pendingPlanEffectiveAt * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} — you'll keep full access until then.</>
                    : <>Switching to <b>{PLANS.find(p => p.id === subscription.pendingPlanId)?.label || subscription.pendingPlanId}</b> on {new Date(subscription.pendingPlanEffectiveAt * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} — you'll keep your current plan's access until then.</>}
                </div>
              </div>
            )}

            {/* Payment method */}
            <div
              onClick={() => !subscription?.hasPaymentMethod && handleSetupCard()}
              style={{
                ...CARD, display: 'flex', alignItems: 'center', gap: 14, position: 'relative', overflow: 'hidden',
                cursor: subscription?.hasPaymentMethod ? 'default' : 'pointer',
                border: `1px solid ${subscription?.hasPaymentMethod ? 'rgba(74,222,128,0.25)' : T.border}`,
                background: subscription?.hasPaymentMethod ? 'rgba(74,222,128,0.04)' : T.card, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)',
              }}
            >
              <div style={{
                width: 38, height: 38, borderRadius: 10, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: subscription?.hasPaymentMethod ? 'rgba(74,222,128,0.1)' : 'var(--n-tint-5)',
              }}>
                {card ? <CardBrandMark brand={card.brand} size={18} /> : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={subscription?.hasPaymentMethod ? T.green : T.sub} strokeWidth="1.8" strokeLinecap="round">
                    <rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>
                  </svg>
                )}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: T.text }}>
                  {card ? formatCardLabel(card) : subscription?.hasPaymentMethod ? 'Payment method connected' : 'No payment method on file'}
                </div>
                <div style={{ fontSize: 11, color: T.sub, marginTop: 2 }}>
                  {subscription?.hasPaymentMethod
                    ? card ? `Expires ${String(card.expMonth).padStart(2, '0')}/${card.expYear} · charged automatically every Sunday.` : 'Weekly usage is charged automatically every Sunday.'
                    : 'Add a card to activate agents — required before any agent can run.'}
                </div>
              </div>
              {subscription?.hasPaymentMethod ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={T.green} strokeWidth="2.5" strokeLinecap="round"><path d="M20 6L9 17l-5-5"/></svg>
              ) : (
                <button
                  onClick={e => { e.stopPropagation(); handleSetupCard(); }}
                  disabled={settingUpCard}
                  style={{ padding: '8px 16px', borderRadius: 9, border: 'none', fontSize: 12, fontWeight: 700, cursor: settingUpCard ? 'default' : 'pointer', fontFamily: 'inherit', background: T.blue, color: 'var(--n-on-surface)', opacity: settingUpCard ? 0.6 : 1, whiteSpace: 'nowrap' }}
                >
                  {settingUpCard ? 'Loading…' : 'Add card'}
                </button>
              )}
            </div>

            {/* Usage KPIs */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <KpiCard label="This week's spend" value={`$${(weekTotal / 100).toFixed(2)}`} sub="billed end of week via Stripe" accent={T.blue} />
              <KpiCard label="Executions" value={weekRuns.toLocaleString()} sub={weekRuns > 0 ? `avg $${(weekTotal / weekRuns / 100).toFixed(4)}/run` : 'no runs yet'} accent={T.amber} />
            </div>

            {/* Daily chart */}
            {usage?.daily?.length > 0 && (
              <div style={CARD}>
                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: T.sub, marginBottom: 16 }}>Daily spend — last 7 days</div>
                <DailyChart data={usage.daily} />
              </div>
            )}

            {/* Per-agent breakdown */}
            {usage?.byAgent?.length > 0 && (
              <div style={CARD}>
                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: T.sub, marginBottom: 16 }}>Cost by agent</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {usage.byAgent.map((a, i) => {
                    const pct = weekTotal > 0 ? Math.round((a.costCents / weekTotal) * 100) : 0;
                    const colors = [T.blue, T.purple, T.green, T.amber, T.red];
                    const accent = colors[i % colors.length];
                    return (
                      <div key={a.agentId}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <span style={{ fontSize: 12, color: T.text, fontWeight: 500 }}>{a.agentTitle || a.agentId}</span>
                          <div style={{ display: 'flex', gap: 14, fontSize: 10, color: T.sub }}>
                            <span>{a.runs} runs</span>
                            <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--n-on-surface-55)' }}>${(a.costCents / 100).toFixed(4)}</span>
                            <span style={{ color: accent, fontWeight: 600, minWidth: 30, textAlign: 'right' }}>{pct}%</span>
                          </div>
                        </div>
                        <div style={{ height: 4, background: T.dim, borderRadius: 3 }}>
                          <div style={{ height: '100%', width: `${pct}%`, background: `linear-gradient(90deg,${accent},${accent}aa)`, borderRadius: 3, transition: 'width 0.5s cubic-bezier(0.16,1,0.3,1)' }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Plan grid */}
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 14, marginTop: 4 }}>Plans</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 12 }}>
                {PLANS.map(plan => (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    isCurrent={plan.id === planId}
                    isPending={subscription?.pendingPlanId === plan.id}
                    checkingOut={checkingOut}
                    onCheckout={openPlanConfirm}
                  />
                ))}
              </div>
              <p style={{ textAlign: 'center', fontSize: 10, color: T.sub, marginTop: 14 }}>
                Paid plans are billed monthly via Stripe. Usage (executions beyond your included runs) is billed weekly at the end of each cycle.
              </p>
            </div>

            {/* Recent executions */}
            {usage?.rows?.length > 0 && (
              <div style={CARD}>
                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: T.sub, marginBottom: 16 }}>Recent executions</div>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>{['Agent', 'Status', 'Cost', 'Date'].map(h => <th key={h} style={{ textAlign: 'left', fontSize: 9, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: T.sub, paddingBottom: 10, fontFamily: 'inherit' }}>{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {usage.rows.slice(0, 20).map((r, i) => (
                      <tr key={r.id || i} style={{ borderTop: `1px solid ${T.dim}` }}>
                        <td style={{ padding: '8px 0', fontSize: 11, color: 'var(--n-on-surface-70)', maxWidth: 200 }}>
                          <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.agentTitle || r.agentId}</div>
                        </td>
                        <td style={{ padding: '8px 8px 8px 0' }}>
                          <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 6, background: r.success ? 'rgba(74,222,128,0.1)' : 'rgba(248,113,113,0.1)', color: r.success ? T.green : T.red, border: `1px solid ${r.success ? 'rgba(74,222,128,0.2)' : 'rgba(248,113,113,0.2)'}` }}>
                            {r.success ? 'OK' : 'FAIL'}
                          </span>
                        </td>
                        <td style={{ padding: '8px 8px 8px 0', fontSize: 11, fontVariantNumeric: 'tabular-nums', color: 'var(--n-on-surface-55)' }}>${(r.costCents / 100).toFixed(4)}</td>
                        <td style={{ padding: '8px 0', fontSize: 10, color: T.sub, textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {new Date(r.executedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        ) : (
          /* ── INVOICES TAB ────────────────────────────────────────────────── */
          <div style={{ maxWidth: 780, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <KpiCard label="This week's spend" value={`$${(weekTotal / 100).toFixed(2)}`} sub={`${weekRuns} executions`} accent={T.blue} />
              <KpiCard label="Total invoices" value={invoices.length.toString()} sub="all time" accent={T.purple} />
            </div>
            <div style={CARD}>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: T.sub, marginBottom: 16 }}>Invoice history</div>
              {invoices.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px 0', color: T.sub }}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.3, marginBottom: 12 }}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                  <div style={{ fontSize: 13, marginBottom: 4 }}>No invoices yet</div>
                  <div style={{ fontSize: 11 }}>Invoices appear once your first billing cycle completes.</div>
                </div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>{['Invoice', 'Description', 'Period', 'Amount', 'Status', ''].map(h => <th key={h} style={{ textAlign: 'left', fontSize: 9, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: T.sub, paddingBottom: 12, fontFamily: 'inherit' }}>{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {invoices.map((inv, i) => {
                      const sColor = inv.status === 'paid' ? T.green : inv.status === 'open' ? T.amber : T.red;
                      const sBg    = inv.status === 'paid' ? 'rgba(74,222,128,0.1)' : inv.status === 'open' ? 'rgba(251,191,36,0.1)' : 'rgba(248,113,113,0.1)';
                      const sBdr   = inv.status === 'paid' ? 'rgba(74,222,128,0.2)' : inv.status === 'open' ? 'rgba(251,191,36,0.2)' : 'rgba(248,113,113,0.2)';
                      return (
                        <tr key={inv.id || i} style={{ borderTop: `1px solid ${T.dim}` }}>
                          <td style={{ padding: '11px 0', fontSize: 11, color: 'var(--n-on-surface-70)', fontWeight: 600 }}>{inv.number || inv.id?.slice(0, 12)}</td>
                          <td style={{ padding: '11px 12px 11px 0', fontSize: 11, color: T.sub, maxWidth: 220 }}>
                            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{inv.description || 'Agent executions'}</div>
                          </td>
                          <td style={{ padding: '11px 12px 11px 0', fontSize: 10, color: T.sub, whiteSpace: 'nowrap' }}>
                            {inv.period_start && inv.period_end ? `${new Date(inv.period_start * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${new Date(inv.period_end * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : new Date(inv.created * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                          </td>
                          <td style={{ padding: '11px 12px 11px 0', fontSize: 12, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: T.text }}>${((inv.amount_paid || inv.total || 0) / 100).toFixed(2)}</td>
                          <td style={{ padding: '11px 12px 11px 0' }}>
                            <span style={{ fontSize: 9, fontWeight: 700, padding: '3px 8px', borderRadius: 6, background: sBg, color: sColor, border: `1px solid ${sBdr}`, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{inv.status || 'paid'}</span>
                          </td>
                          <td style={{ padding: '11px 0', textAlign: 'right' }}>
                            {inv.hosted_invoice_url ? (
                              <a href={inv.hosted_invoice_url} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, color: T.blue, textDecoration: 'none', padding: '4px 10px', borderRadius: 7, border: `1px solid rgba(91,138,255,0.2)`, background: 'rgba(91,138,255,0.06)' }}>
                                <svg width="10" height="10" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 17h12M10 3v10M7 10l3 3 3-3" /></svg>
                                PDF
                              </a>
                            ) : <span style={{ fontSize: 10, color: T.sub }}>—</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── Plan change confirmation modal ── */}
      {confirmPlanDef && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20 }}
          onClick={() => !checkingOut && setConfirmPlanId(null)}>
          <div style={{ background: 'linear-gradient(165deg, #16171f, #0a0a0e)', backdropFilter: 'blur(24px) saturate(150%)', WebkitBackdropFilter: 'blur(24px) saturate(150%)', border: `1px solid ${T.border}`, borderRadius: 16, padding: 26, maxWidth: 400, width: '100%' }}
            onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 4 }}>
              {isFirstSubscribe ? `Start ${confirmPlanDef.label}` : isUpgrade ? `Upgrade to ${confirmPlanDef.label}` : `Switch to ${confirmPlanDef.label}`}
            </div>
            <div style={{ fontSize: 12, color: T.sub, marginBottom: 18, lineHeight: 1.6 }}>
              {isFirstSubscribe && confirmPlanDef.id !== 'free' && (
                <>You'll be taken to secure checkout to start <b style={{ color: 'var(--n-on-surface)' }}>{confirmPlanDef.label}</b> at ${confirmPlanDef.price}/mo, billed immediately.</>
              )}
              {isFirstSubscribe && confirmPlanDef.id === 'free' && (
                <>Your plan will switch to <b style={{ color: 'var(--n-on-surface)' }}>Free</b> right away.</>
              )}
              {isUpgrade && (
                <>You'll be switched to <b style={{ color: 'var(--n-on-surface)' }}>{confirmPlanDef.label}</b> (${confirmPlanDef.price}/mo) immediately, and charged the prorated difference for the rest of this billing cycle today.</>
              )}
              {isDowngrade && (
                <>You'll keep your current <b style={{ color: 'var(--n-on-surface)' }}>{currentPlanDef.label}</b> plan and access until <b style={{ color: 'var(--n-on-surface)' }}>{periodEndLabel}</b>. After that, you'll move to <b style={{ color: 'var(--n-on-surface)' }}>{confirmPlanDef.label}</b>{confirmPlanDef.id !== 'free' ? ` ($${confirmPlanDef.price}/mo)` : ''} — nothing is charged today.</>
              )}
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={() => setConfirmPlanId(null)} disabled={checkingOut === confirmPlanId}
                style={{ flex: 1, padding: '10px 0', borderRadius: 10, border: `1px solid ${T.border}`, background: 'transparent', color: T.sub, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                Cancel
              </button>
              <button onClick={handleConfirmPlanChange} disabled={checkingOut === confirmPlanId}
                style={{ flex: 1, padding: '10px 0', borderRadius: 10, border: 'none', background: T.blue, color: 'var(--n-on-surface)', fontSize: 13, fontWeight: 700, cursor: checkingOut === confirmPlanId ? 'default' : 'pointer', fontFamily: 'inherit', opacity: checkingOut === confirmPlanId ? 0.6 : 1 }}>
                {checkingOut === confirmPlanId ? 'Working…' : isDowngrade ? 'Confirm switch' : isUpgrade ? 'Confirm upgrade' : 'Continue'}
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}
