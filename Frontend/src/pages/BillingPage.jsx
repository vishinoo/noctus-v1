import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../lib/api.js';
import toast from 'react-hot-toast';

// ─── Design tokens ────────────────────────────────────────────────────────────
const T = {
  bg:     '#050506',
  card:   'rgba(255,255,255,0.03)',
  border: 'rgba(255,255,255,0.08)',
  hover:  'rgba(255,255,255,0.05)',
  text:   '#fff',
  sub:    'rgba(255,255,255,0.38)',
  dim:    'rgba(255,255,255,0.12)',
  blue:   '#5B8AFF',
  green:  '#4ade80',
  purple: '#a78bfa',
  amber:  '#fbbf24',
  red:    '#f87171',
  r:      '14px',
  pad:    '18px 20px',
};

const CARD = {
  background: T.card,
  border: `1px solid ${T.border}`,
  borderRadius: T.r,
  padding: T.pad,
};

const PLAN_FEATURES = {
  starter:  ['3 active agents', '1,000 executions/mo', 'Email support', 'Basic analytics', '5 integrations'],
  pro:      ['10 active agents', '10,000 executions/mo', 'Priority support', 'Advanced analytics', 'All integrations', 'Custom workflows'],
  business: ['Unlimited agents', 'Unlimited executions', 'Dedicated support', 'Custom KPIs', 'All integrations', 'White-label', 'SLA guarantee'],
};

const PLANS = [
  { id: 'starter',  label: 'Starter',  price: 29,  fullPrice: 49,  desc: 'Perfect for solo operators.' },
  { id: 'pro',      label: 'Pro',      price: 79,  fullPrice: 99,  desc: 'For growing businesses.' },
  { id: 'business', label: 'Business', price: 199, fullPrice: 249, desc: 'Enterprise-grade.' },
];

// ─── Gradient bar chart ───────────────────────────────────────────────────────
function DailyChart({ data }) {
  const maxCents  = Math.max(...data.map(d => d.costCents), 1);
  const todayStr  = new Date().toISOString().slice(0, 10);
  const [hovered, setHovered] = useState(null);

  return (
    <div style={{ position: 'relative' }}>
      {/* Tooltip */}
      {hovered !== null && data[hovered] && (
        <div style={{
          position: 'absolute', top: -8, left: `calc(${(hovered / data.length) * 100}% + 8px)`,
          background: '#0a0a0a', border: `1px solid ${T.border}`, borderRadius: 8,
          padding: '6px 10px', fontSize: 10, color: T.text, whiteSpace: 'nowrap',
          pointerEvents: 'none', zIndex: 10,
        }}>
          <div style={{ fontWeight: 700, marginBottom: 2 }}>${(data[hovered].costCents / 100).toFixed(3)}</div>
          <div style={{ color: T.sub }}>{data[hovered].runs} runs</div>
        </div>
      )}
      {/* Bars + labels */}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 72 }}>
        {data.map((d, i) => {
          const h       = Math.max(3, (d.costCents / maxCents) * 64);
          const isToday = d.date === todayStr;
          const active  = d.costCents > 0;
          const label   = new Date(d.date + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short' });
          return (
            <div key={d.date} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, cursor: active ? 'pointer' : 'default' }}
              onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)}>
              <div style={{
                width: '100%', height: h, borderRadius: 4,
                background: active
                  ? isToday
                    ? `linear-gradient(180deg, ${T.blue}, rgba(91,138,255,0.3))`
                    : `linear-gradient(180deg, rgba(255,255,255,0.6), rgba(255,255,255,0.15))`
                  : T.dim,
                transition: 'height 0.4s cubic-bezier(0.16,1,0.3,1)',
                opacity: hovered === i ? 1 : active ? 0.85 : 0.25,
                boxShadow: isToday && active ? `0 0 12px rgba(91,138,255,0.35)` : 'none',
              }} />
              <div style={{ fontSize: 9, color: isToday ? T.blue : T.sub, fontWeight: isToday ? 700 : 400, transition: 'color 0.2s' }}>{label}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Stat pill / KPI card ─────────────────────────────────────────────────────
function KpiCard({ label, value, sub, accent }) {
  return (
    <div style={{ ...CARD, display: 'flex', flexDirection: 'column', gap: 6, position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg, ${accent}, transparent)` }} />
      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: T.sub }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.03em', color: T.text, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: T.sub }}>{sub}</div>}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function BillingPage() {
  const [subscription, setSubscription] = useState(null);
  const [usage,        setUsage]        = useState(null);
  const [invoices,     setInvoices]     = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [checkingOut,  setCheckingOut]  = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab,    setActiveTab]    = useState(searchParams.get('tab') === 'invoices' ? 'invoices' : 'overview');

  useEffect(() => {
    if (searchParams.get('success') === '1') {
      toast.success('Subscription activated! Welcome to Noctus.');
      setSearchParams({}, { replace: true });
    }
  }, []);

  useEffect(() => {
    Promise.all([
      api.get('/billing/status'),
      api.get('/billing/usage'),
      api.get('/billing/invoices'),
    ])
      .then(([s, u, inv]) => {
        setSubscription(s.data.subscription);
        setUsage(u.data.usage);
        setInvoices(inv.data.invoices || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function handleCheckout(planId) {
    setCheckingOut(planId);
    try {
      const { data } = await api.post('/billing/checkout', { planId });
      if (data.demo) toast.success(`Demo: Opens Stripe Checkout for ${data.plan.name} ($${data.plan.price}/mo)`);
      else if (data.url) window.location.href = data.url;
    } catch (err) { toast.error('Checkout failed: ' + err.message); }
    finally { setCheckingOut(null); }
  }

  async function handlePortal() {
    try {
      const { data } = await api.post('/billing/portal');
      if (data.demo) toast.success('Demo: Opens Stripe Customer Portal');
      else if (data.url) window.location.href = data.url;
    } catch (err) { toast.error(err.message); }
  }

  const currentPlanId = subscription?.planId;
  const weekTotal     = usage?.totalCents || 0;
  const weekRuns      = usage?.totalRuns  || 0;

  return (
    <div className="page-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: T.bg }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', borderBottom: `1px solid ${T.border}`, flexShrink: 0, gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Billing</h1>
          <div style={{ fontSize: 11, color: T.sub, marginTop: 2 }}>Usage-based · billed weekly · no hidden fees</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {/* Tabs */}
          {['overview', 'invoices'].map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)} style={{
              fontSize: 12, padding: '6px 14px', borderRadius: 20, border: `1px solid ${activeTab === tab ? 'rgba(91,138,255,0.5)' : T.border}`,
              background: activeTab === tab ? 'rgba(91,138,255,0.1)' : 'transparent',
              color: activeTab === tab ? T.blue : T.sub, cursor: 'pointer', fontFamily: 'inherit', fontWeight: activeTab === tab ? 600 : 400,
              transition: 'all 0.15s', textTransform: 'capitalize',
            }}>{tab}</button>
          ))}
          {subscription && (
            <button onClick={handlePortal} style={{
              fontSize: 12, padding: '6px 14px', borderRadius: 20, border: `1px solid ${T.border}`,
              background: 'transparent', color: T.sub, cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.15s',
            }}
              onMouseOver={e => { e.currentTarget.style.borderColor='rgba(255,255,255,0.2)'; e.currentTarget.style.color='#fff'; }}
              onMouseOut={e => { e.currentTarget.style.borderColor=T.border; e.currentTarget.style.color=T.sub; }}>
              Manage billing
            </button>
          )}
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 18px' }}>
        {loading ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 160 }}>
            <div style={{ width: 20, height: 20, border: `2px solid ${T.dim}`, borderTopColor: T.blue, borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
          </div>
        ) : (

          /* ── OVERVIEW TAB ─────────────────────────────────────────────────── */
          activeTab === 'overview' ? (
            <div style={{ maxWidth: 900, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>

              {/* KPI row */}
              <div style={{ display: 'grid', gridTemplateColumns: subscription ? '1fr 1fr 1fr' : '1fr 1fr', gap: 12 }}>
                {subscription && (
                  <div style={{ ...CARD, position: 'relative', overflow: 'hidden' }}>
                    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg, ${T.purple}, transparent)` }} />
                    <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: T.sub, marginBottom: 8 }}>Current plan</div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ fontSize: 20, fontWeight: 800, textTransform: 'capitalize' }}>{subscription.planName || subscription.planId}</div>
                      <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 20, background: 'rgba(74,222,128,0.1)', color: T.green, border: '1px solid rgba(74,222,128,0.2)', textTransform: 'capitalize' }}>
                        {subscription.status || 'active'}
                      </span>
                    </div>
                    {subscription.currentPeriodEnd && (
                      <div style={{ fontSize: 11, color: T.sub, marginTop: 6 }}>
                        Renews {new Date(subscription.currentPeriodEnd * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </div>
                    )}
                  </div>
                )}
                <KpiCard label="This week's spend" value={`$${(weekTotal / 100).toFixed(2)}`} sub="billed end of week" accent={T.blue} />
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
                              <span style={{ fontVariantNumeric: 'tabular-nums', color: 'rgba(255,255,255,0.6)' }}>${(a.costCents / 100).toFixed(4)}</span>
                              <span style={{ color: accent, fontWeight: 600, minWidth: 30, textAlign: 'right' }}>{pct}%</span>
                            </div>
                          </div>
                          <div style={{ height: 4, background: T.dim, borderRadius: 3 }}>
                            <div style={{ height: '100%', width: `${pct}%`, background: `linear-gradient(90deg, ${accent}, ${accent}aa)`, borderRadius: 3, transition: 'width 0.5s cubic-bezier(0.16,1,0.3,1)' }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Plan cards */}
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 14, marginTop: 4 }}>Choose a plan</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 12 }}>
                  {PLANS.map(plan => {
                    const isCurrent = plan.id === currentPlanId;
                    const isPro     = plan.id === 'pro';
                    return (
                      <div key={plan.id} style={{
                        position: 'relative',
                        background: isPro ? 'rgba(91,138,255,0.04)' : T.card,
                        border: `1.5px solid ${isCurrent ? T.green : isPro ? 'rgba(91,138,255,0.35)' : T.border}`,
                        borderRadius: T.r, padding: 18,
                        display: 'flex', flexDirection: 'column',
                        transition: 'transform 0.15s, border-color 0.2s',
                        boxShadow: isPro ? '0 0 32px rgba(91,138,255,0.08)' : 'none',
                      }}
                        onMouseOver={e => e.currentTarget.style.transform='translateY(-2px)'}
                        onMouseOut={e => e.currentTarget.style.transform='none'}
                      >
                        {isPro && (
                          <div style={{ position: 'absolute', top: -11, left: '50%', transform: 'translateX(-50%)', background: 'linear-gradient(135deg,#5B8AFF,#a78bfa)', color: '#fff', fontSize: 9, fontWeight: 700, padding: '3px 12px', borderRadius: 20, whiteSpace: 'nowrap', letterSpacing: '0.04em' }}>MOST POPULAR</div>
                        )}
                        {isCurrent && (
                          <div style={{ position: 'absolute', top: -11, left: '50%', transform: 'translateX(-50%)', background: 'rgba(74,222,128,0.15)', color: T.green, border: '1px solid rgba(74,222,128,0.3)', fontSize: 9, fontWeight: 700, padding: '3px 12px', borderRadius: 20, whiteSpace: 'nowrap', letterSpacing: '0.04em' }}>CURRENT</div>
                        )}

                        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 3, color: T.text }}>{plan.label}</div>
                        <div style={{ fontSize: 11, color: T.sub, marginBottom: 14 }}>{plan.desc}</div>

                        <div style={{ marginBottom: 16 }}>
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
                            <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em' }}>${plan.price}</span>
                            <span style={{ fontSize: 12, color: T.sub, textDecoration: 'line-through', fontWeight: 400 }}>${plan.fullPrice}</span>
                          </div>
                          <div style={{ fontSize: 10, color: T.sub, marginTop: 1 }}>/month + usage</div>
                        </div>

                        <div style={{ flex: 1, marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {(PLAN_FEATURES[plan.id] || []).map(f => (
                            <div key={f} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 11, color: 'rgba(255,255,255,0.6)' }}>
                              <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke={isPro ? T.blue : T.dim} strokeWidth="2" strokeLinecap="round" style={{ flexShrink: 0 }}><polyline points="2 6 5 9 10 3"/></svg>
                              {f}
                            </div>
                          ))}
                        </div>

                        <button
                          onClick={() => !isCurrent && handleCheckout(plan.id)}
                          disabled={isCurrent || checkingOut === plan.id}
                          style={{
                            width: '100%', padding: '9px', borderRadius: 10, fontSize: 12, fontWeight: 600,
                            cursor: isCurrent ? 'default' : 'pointer', border: 'none', fontFamily: 'inherit',
                            transition: 'opacity 0.15s, transform 0.1s',
                            background: isCurrent
                              ? T.dim
                              : isPro
                                ? 'linear-gradient(135deg,#5B8AFF,#a78bfa)'
                                : 'rgba(255,255,255,0.1)',
                            color: isCurrent ? T.sub : '#fff',
                            boxShadow: isPro && !isCurrent ? '0 4px 20px rgba(91,138,255,0.3)' : 'none',
                            opacity: checkingOut === plan.id ? 0.6 : 1,
                          }}
                          onMouseOver={e => { if (!isCurrent) e.currentTarget.style.opacity = '0.88'; }}
                          onMouseOut={e => { e.currentTarget.style.opacity = checkingOut === plan.id ? '0.6' : '1'; }}
                        >
                          {isCurrent ? 'Current plan' : checkingOut === plan.id ? 'Redirecting…' : `Get ${plan.label}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Recent executions */}
              {usage?.rows?.length > 0 && (
                <div style={CARD}>
                  <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: T.sub, marginBottom: 16 }}>Recent executions</div>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        {['Agent', 'Status', 'Cost', 'Date'].map(h => (
                          <th key={h} style={{ textAlign: 'left', fontSize: 9, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: T.sub, paddingBottom: 10, fontFamily: 'inherit' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {usage.rows.slice(0, 20).map((r, i) => (
                        <tr key={r.id || i} style={{ borderTop: `1px solid ${T.dim}` }}>
                          <td style={{ padding: '8px 0', fontSize: 11, color: 'rgba(255,255,255,0.7)', maxWidth: 200 }}>
                            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.agentTitle || r.agentId}</div>
                          </td>
                          <td style={{ padding: '8px 8px 8px 0' }}>
                            <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 6, background: r.success ? 'rgba(74,222,128,0.1)' : 'rgba(248,113,113,0.1)', color: r.success ? T.green : T.red, border: `1px solid ${r.success ? 'rgba(74,222,128,0.2)' : 'rgba(248,113,113,0.2)'}` }}>
                              {r.success ? 'OK' : 'FAIL'}
                            </span>
                          </td>
                          <td style={{ padding: '8px 8px 8px 0', fontSize: 11, fontVariantNumeric: 'tabular-nums', color: 'rgba(255,255,255,0.5)' }}>${(r.costCents / 100).toFixed(4)}</td>
                          <td style={{ padding: '8px 0', fontSize: 10, color: T.sub, textAlign: 'right', whiteSpace: 'nowrap' }}>
                            {new Date(r.executedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <p style={{ textAlign: 'center', fontSize: 10, color: T.sub, paddingBottom: 8 }}>
                Payments secured by Stripe · Invoiced weekly · Cancel anytime
              </p>
            </div>

          /* ── INVOICES TAB ──────────────────────────────────────────────────── */
          ) : (
            <div style={{ maxWidth: 780, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>

              {/* Summary row */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <KpiCard label="This week's spend" value={`$${(weekTotal / 100).toFixed(2)}`} sub={`${weekRuns} executions`} accent={T.blue} />
                <KpiCard label="Total invoices" value={invoices.length.toString()} sub="all time" accent={T.purple} />
              </div>

              <div style={CARD}>
                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: T.sub, marginBottom: 16 }}>Invoice history</div>

                {invoices.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '40px 0', color: T.sub }}>
                    <div style={{ fontSize: 28, marginBottom: 10 }}>📄</div>
                    <div style={{ fontSize: 13, marginBottom: 4 }}>No invoices yet</div>
                    <div style={{ fontSize: 11 }}>Invoices appear here once your first billing cycle completes.</div>
                  </div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        {['Invoice', 'Description', 'Period', 'Amount', 'Status', ''].map(h => (
                          <th key={h} style={{ textAlign: 'left', fontSize: 9, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: T.sub, paddingBottom: 12, fontFamily: 'inherit' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {invoices.map((inv, i) => {
                        const statusColor = inv.status === 'paid' ? T.green : inv.status === 'open' ? T.amber : T.red;
                        const statusBg    = inv.status === 'paid' ? 'rgba(74,222,128,0.1)' : inv.status === 'open' ? 'rgba(251,191,36,0.1)' : 'rgba(248,113,113,0.1)';
                        const statusBdr   = inv.status === 'paid' ? 'rgba(74,222,128,0.2)' : inv.status === 'open' ? 'rgba(251,191,36,0.2)' : 'rgba(248,113,113,0.2)';
                        return (
                          <tr key={inv.id || i} style={{ borderTop: `1px solid ${T.dim}` }}>
                            <td style={{ padding: '11px 0', fontSize: 11, color: 'rgba(255,255,255,0.7)', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                              {inv.number || inv.id?.slice(0, 12) || `—`}
                            </td>
                            <td style={{ padding: '11px 12px 11px 0', fontSize: 11, color: T.sub, maxWidth: 220 }}>
                              <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {inv.description || 'Agent executions'}
                              </div>
                            </td>
                            <td style={{ padding: '11px 12px 11px 0', fontSize: 10, color: T.sub, whiteSpace: 'nowrap' }}>
                              {inv.period_start && inv.period_end
                                ? `${new Date(inv.period_start * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${new Date(inv.period_end * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
                                : new Date(inv.created * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                            </td>
                            <td style={{ padding: '11px 12px 11px 0', fontSize: 12, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: T.text, whiteSpace: 'nowrap' }}>
                              ${((inv.amount_paid || inv.total || 0) / 100).toFixed(2)}
                            </td>
                            <td style={{ padding: '11px 12px 11px 0' }}>
                              <span style={{ fontSize: 9, fontWeight: 700, padding: '3px 8px', borderRadius: 6, background: statusBg, color: statusColor, border: `1px solid ${statusBdr}`, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                {inv.status || 'paid'}
                              </span>
                            </td>
                            <td style={{ padding: '11px 0', textAlign: 'right' }}>
                              {inv.hosted_invoice_url ? (
                                <a href={inv.hosted_invoice_url} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, color: T.blue, textDecoration: 'none', padding: '4px 10px', borderRadius: 7, border: `1px solid rgba(91,138,255,0.2)`, background: 'rgba(91,138,255,0.06)', transition: 'all 0.15s' }}
                                  onMouseOver={e => { e.currentTarget.style.background='rgba(91,138,255,0.12)'; }}
                                  onMouseOut={e => { e.currentTarget.style.background='rgba(91,138,255,0.06)'; }}>
                                  <svg width="10" height="10" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 17h12M10 3v10M7 10l3 3 3-3"/></svg>
                                  PDF
                                </a>
                              ) : (
                                <span style={{ fontSize: 10, color: T.sub }}>—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              <p style={{ textAlign: 'center', fontSize: 10, color: T.sub, paddingBottom: 8 }}>
                Payments secured by Stripe · Invoice archive updated in real-time
              </p>
            </div>
          )
        )}
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}
