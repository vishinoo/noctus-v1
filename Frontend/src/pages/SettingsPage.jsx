import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../lib/store.js';
import { logout } from '../lib/supabase.js';
import toast from 'react-hot-toast';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';
import api from '../lib/api.js';

const PLANS = {
  free:     { label: 'Free',     color: 'rgba(255,255,255,0.38)',   bg: 'var(--n-card2)',    canQuickCreate: false },
  starter:  { label: 'Starter',  color: '#5B8AFF', bg: '#0e1a30', canQuickCreate: false },
  pro:      { label: 'Pro',      color: '#a78bfa', bg: '#1e1232', canQuickCreate: true  },
  business: { label: 'Business', color: '#f59e0b', bg: '#1c1508', canQuickCreate: true  },
};

function Section({ title, children }) {
  return (
    <div style={{ marginBottom: 24 }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--n-on-surface-30)', letterSpacing: '0.09em', textTransform: 'uppercase', marginBottom: 2, padding: '0 4px' }}>{title}</div>
      <div style={{ background: GT.glass, border: `1px solid ${GT.glassLine}`, borderRadius: 14, overflow: 'hidden', position: 'relative', zIndex: 1 }}>
        {children}
      </div>
    </div>
  );
}

function Row({ icon, label, sublabel, right, onClick, danger, last }) {
  const [hov, setHov] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 13, padding: '13px 16px',
        borderBottom: last ? 'none' : '1px solid var(--n-line)',
        cursor: onClick ? 'pointer' : 'default',
        background: hov && onClick ? 'var(--n-lift-2)' : 'transparent',
        transition: 'background 0.12s',
      }}
    >
      {icon && (
        <div style={{ width: 32, height: 32, borderRadius: 8, background: danger ? 'rgba(240,96,96,0.1)' : 'var(--n-glass)', border: `1px solid ${danger ? 'rgba(240,96,96,0.25)' : 'var(--n-glass-line)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: danger ? '#f06060' : 'var(--n-on-surface-80)' }}>
          {icon}
        </div>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 500, color: danger ? '#f06060' : 'var(--n-ink-2)' }}>{label}</div>
        {sublabel && <div style={{ fontSize: 11, color: 'var(--n-on-surface-30)', marginTop: 1, lineHeight: 1.4 }}>{sublabel}</div>}
      </div>
      {right}
      {onClick && !right && (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--n-ink-5)" strokeWidth="2" strokeLinecap="round"><path d="M9 18l6-6-6-6"/></svg>
      )}
    </div>
  );
}

function Toggle({ on, onToggle }) {
  return (
    <button
      onClick={e => { e.stopPropagation(); onToggle(); }}
      style={{
        width: 36, height: 20, borderRadius: 10, border: 'none', cursor: 'pointer', padding: 2,
        background: on ? 'var(--n-cta-bg)' : 'var(--n-border)', transition: 'background 0.2s', position: 'relative', flexShrink: 0,
      }}
    >
      <div style={{
        width: 16, height: 16, borderRadius: '50%',
        background: on ? '#000' : 'var(--n-ink-7)',
        position: 'absolute', top: 2, left: on ? 18 : 2,
        transition: 'left 0.2s, background 0.2s',
      }} />
    </button>
  );
}

// ─── Inline billing panel shown when "Billing & invoices" is expanded ─────────
// Full plan ladder, moved here from the old standalone /billing page so that
// everything about money lives in one place instead of a separate sidebar tab.
const BILLING_PLANS = [
  { id:'free',     label:'Free',     price:0,   accent:'rgba(255,255,255,0.38)', tagline:'Try it out, no commitment.',
    features:['3 active workers','Unlimited executions — pay per run','2 Indy messages / hour','Basic analytics','Community support'] },
  { id:'starter',  label:'Starter',  price:29,  accent:'#5B8AFF', tagline:'For solo operators getting traction.',
    features:['15 active workers','Unlimited executions — pay per run','10 Indy messages / hour','Quick-create agents','All integrations','Email support'] },
  { id:'pro',      label:'Pro',      price:79,  accent:'#a78bfa', popular:true, tagline:'For growing businesses that mean it.',
    features:['40 active workers','Unlimited executions — pay per run','40 Indy messages / hour','Priority support','Advanced analytics','Custom workflows'] },
  { id:'business', label:'Business', price:199, accent:'#f59e0b', tagline:'Enterprise-grade, without the enterprise price.',
    features:['Unlimited workers','Unlimited executions','Unlimited Indy access','Dedicated support','White-label option','Custom KPIs & SLA'] },
];

// Seven-day run cost, drawn as bars. Deliberately CSS-only — no chart library
// and no canvas, so it costs nothing to render inside an accordion that most
// visits never open.
function UsageBars({ data }) {
  const days = data?.daily || [];
  if (!days.length) return null;
  const max = Math.max(...days.map(d => d.cents || 0), 1);
  return (
    <div style={{ display:'flex', alignItems:'flex-end', gap:6, height:64, marginTop:12 }}>
      {days.map((d,i) => (
        <div key={i} style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', gap:5 }}>
          <div title={`$${((d.cents||0)/100).toFixed(2)}`}
            style={{ width:'100%', height:`${Math.max(3,((d.cents||0)/max)*48)}px`, borderRadius:3,
                     background:(d.cents||0)>0?'linear-gradient(180deg,#5B8AFF,#3a5fd0)':'var(--n-border)' }} />
          <div style={{ fontSize:8.5, color:'var(--n-ink-6)' }}>{d.label || ''}</div>
        </div>
      ))}
    </div>
  );
}

function PlanLadder({ currentPlanId, onChoose, busyPlanId }) {
  return (
    <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(148px,1fr))', gap:10, marginTop:14 }}>
      {BILLING_PLANS.map(plan => {
        const current = plan.id === (currentPlanId || 'free');
        return (
          <div key={plan.id} style={{ position:'relative', padding:'13px 13px 14px', borderRadius:11,
            border:`1px solid ${current ? plan.accent+'66' : GT.glassLine}`,
            background: current ? plan.accent+'0F' : 'rgba(255,255,255,0.015)' }}>
            {plan.popular && !current && (
              <div style={{ position:'absolute', top:-7, right:10, fontSize:8, fontWeight:800, letterSpacing:'0.06em',
                padding:'2px 6px', borderRadius:4, background:plan.accent, color:'var(--n-card)' }}>POPULAR</div>
            )}
            <div style={{ fontSize:12, fontWeight:800, color:plan.accent }}>{plan.label}</div>
            <div style={{ fontSize:18, fontWeight:800, color:'var(--n-ink)', margin:'3px 0 2px' }}>
              ${plan.price}<span style={{ fontSize:10, fontWeight:600, color:'var(--n-ink-6)' }}>/mo</span>
            </div>
            <div style={{ fontSize:10, color:'var(--n-ink-5)', lineHeight:1.45, minHeight:26 }}>{plan.tagline}</div>
            <ul style={{ listStyle:'none', padding:0, margin:'9px 0 11px', display:'flex', flexDirection:'column', gap:4 }}>
              {plan.features.map((f,i) => (
                <li key={i} style={{ fontSize:10, color:'#8a8a8a', lineHeight:1.45, display:'flex', gap:5 }}>
                  <span style={{ color:plan.accent, flexShrink:0 }}>·</span>{f}
                </li>
              ))}
            </ul>
            {current ? (
              <div style={{ fontSize:10, fontWeight:700, textAlign:'center', padding:'7px 0', borderRadius:7,
                background:'var(--n-lift-4)', color:'var(--n-ink-5)' }}>Current plan</div>
            ) : (
              <button onClick={() => onChoose(plan)} disabled={!!busyPlanId}
                style={{ width:'100%', fontSize:10.5, fontWeight:700, padding:'7px 0', borderRadius:7, cursor:busyPlanId?'default':'pointer',
                  border:`1px solid ${plan.accent}44`, background:plan.accent+'14', color:plan.accent,
                  fontFamily:'inherit', opacity:busyPlanId===plan.id?0.6:1 }}>
                {busyPlanId===plan.id ? 'Opening…' : plan.price===0 ? 'Downgrade' : `Switch to ${plan.label}`}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function BillingPanel() {
  const navigate = useNavigate();
  const [loading,      setLoading]      = useState(true);
  const [subscription, setSubscription] = useState(null);
  const [usage,        setUsage]        = useState(null);
  const [invoices,     setInvoices]     = useState([]);
  const [cancelOpen,   setCancelOpen]   = useState(false);
  const [advBilling,   setAdvBilling]   = useState(false);
  const [cancelMode,   setCancelMode]   = useState('period_end'); // 'period_end' | 'immediate'
  const [cancelling,   setCancelling]   = useState(false);
  const [resuming,     setResuming]     = useState(false);
  const [busyPlan,     setBusyPlan]     = useState(null);

  // Plan switching used to live on the standalone /billing page. Same endpoint,
  // same Stripe redirect — it just happens from inside Settings now.
  async function handleChoosePlan(plan) {
    setBusyPlan(plan.id);
    try {
      const { data } = await api.post('/billing/change-plan', { planId: plan.id });
      if (data?.url) { window.location.href = data.url; return; }
      toast.success(`Switched to ${plan.label}.`);
      await loadBillingStatus();
    } catch (e) {
      toast.error(e?.response?.data?.error || 'Could not change plan.');
    } finally {
      setBusyPlan(null);
    }
  }

  async function loadBillingStatus() {
    const { data } = await api.get('/billing/status');
    setSubscription(data.subscription);
  }

  React.useEffect(() => {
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

  async function handleCancel() {
    setCancelling(true);
    try {
      const { data } = await api.post('/billing/cancel', { immediate: cancelMode === 'immediate' });
      if (data.immediate) {
        toast.success("Subscription cancelled — you're back on the Free plan.");
      } else {
        const when = data.effectiveAt ? new Date(data.effectiveAt * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'the end of this billing cycle';
        toast.success(`Your plan will cancel on ${when}. You'll keep access until then.`);
      }
      setCancelOpen(false);
      setCancelMode('period_end');
      await loadBillingStatus();
    } catch (err) {
      toast.error(err.response?.data?.error || err.message);
    } finally {
      setCancelling(false);
    }
  }

  async function handleResume() {
    setResuming(true);
    try {
      await api.post('/billing/resume');
      toast.success('Cancellation undone — your plan continues as normal.');
      await loadBillingStatus();
    } catch (err) {
      toast.error(err.response?.data?.error || err.message);
    } finally {
      setResuming(false);
    }
  }

  const weekTotal = usage?.totalCents || 0;
  const weekRuns  = usage?.totalRuns  || 0;
  const canCancel = subscription?.stripeSubscriptionId && subscription?.planId && subscription.planId !== 'free' && subscription?.status === 'active';

  return (
    <div style={{ borderTop: '1px solid #0e0e0e', padding: '16px 16px 4px' }}>
      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 60 }}>
          <div style={{ width: 16, height: 16, border: '2px solid #1a1a1a', borderTopColor: '#5B8AFF', borderRadius: '50%', animation: 'settingsSpin 0.7s linear infinite' }} />
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>

          {/* Summary pills */}
          <div style={{ display: 'grid', gridTemplateColumns: subscription ? '1fr 1fr 1fr' : '1fr 1fr', gap: 8 }}>
            {subscription && (
              <div style={{ background: 'rgba(167,139,250,0.05)', border: '1px solid rgba(167,139,250,0.15)', borderRadius: 10, padding: '10px 12px' }}>
                <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: GT.sub, marginBottom: 4 }}>Plan</div>
                <div style={{ fontSize: 13, fontWeight: 700, textTransform: 'capitalize', color: 'var(--n-ink-2)' }}>{subscription.planName || subscription.planId}</div>
                <div style={{ fontSize: 9, color: 'var(--n-on-surface-30)', marginTop: 2, textTransform: 'capitalize' }}>{subscription.status || 'active'}</div>
              </div>
            )}
            <div style={{ background: 'rgba(91,138,255,0.05)', border: '1px solid rgba(91,138,255,0.12)', borderRadius: 10, padding: '10px 12px' }}>
              <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: GT.sub, marginBottom: 4 }}>This week</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--n-ink-2)', fontVariantNumeric: 'tabular-nums' }}>${(weekTotal / 100).toFixed(2)}</div>
              <div style={{ fontSize: 9, color: 'var(--n-on-surface-30)', marginTop: 2 }}>{weekRuns} executions</div>
            </div>
            <div style={{ background: 'rgba(251,191,36,0.04)', border: '1px solid rgba(251,191,36,0.1)', borderRadius: 10, padding: '10px 12px' }}>
              <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: GT.sub, marginBottom: 4 }}>Invoices</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--n-ink-2)' }}>{invoices.length}</div>
              <div style={{ fontSize: 9, color: 'var(--n-on-surface-30)', marginTop: 2 }}>total issued</div>
            </div>
          </div>

          {/* Invoice list */}
          <div style={{ background: GT.glass, border: `1px solid ${GT.glassLine}`, borderRadius: 10, overflow: 'hidden', position: 'relative', zIndex: 1 }}>
            <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--n-on-surface-30)', padding: '10px 14px', borderBottom: '1px solid #0a0a0a' }}>Charges & invoices</div>
            {invoices.length === 0 ? (
              <div style={{ padding: '20px 14px', fontSize: 11, color: 'var(--n-on-surface-30)', textAlign: 'center' }}>No invoices yet — appears after first billing cycle</div>
            ) : (
              <div>
                {invoices.slice(0, 6).map((inv, i) => {
                  const statusColor = inv.status === 'paid' ? '#4ade80' : inv.status === 'open' ? '#fbbf24' : '#f87171';
                  return (
                    <div key={inv.id || i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 14px', borderBottom: i < Math.min(invoices.length, 6) - 1 ? '1px solid #0a0a0a' : 'none' }}>
                      <div style={{ width: 6, height: 6, borderRadius: '50%', background: statusColor, flexShrink: 0 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 11, color: 'var(--n-ink-3)', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {inv.number || inv.description || 'Agent executions'}
                        </div>
                        <div style={{ fontSize: 9, color: 'var(--n-on-surface-30)', marginTop: 1 }}>
                          {new Date(inv.created * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </div>
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--n-ink-2)', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
                        ${((inv.amount_paid || inv.total || 0) / 100).toFixed(2)}
                      </div>
                      {inv.hosted_invoice_url ? (
                        <a href={inv.hosted_invoice_url} target="_blank" rel="noopener noreferrer"
                          style={{ fontSize: 9, color: '#5B8AFF', textDecoration: 'none', padding: '3px 7px', borderRadius: 5, border: '1px solid rgba(91,138,255,0.2)', background: 'rgba(91,138,255,0.06)', flexShrink: 0 }}>PDF</a>
                      ) : (
                        <span style={{ width: 30 }} />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer actions */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 6 }}>
            <button onClick={() => navigate('/billing?tab=invoices')} style={{ fontSize: 11, color: '#5B8AFF', background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: 'inherit' }}>View all charges →</button>
            <button onClick={() => navigate('/billing')} style={{ fontSize: 11, color: GT.sub, background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: 'inherit' }}>Manage billing →</button>
          </div>

          {/* Cancel / resume plan — this is the only place the cancel action lives */}
          {subscription?.cancelAtPeriodEnd ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 10, background: 'rgba(251,191,36,0.05)', border: '1px solid rgba(251,191,36,0.15)' }}>
              <div style={{ flex: 1, fontSize: 11, color: '#d0a030', lineHeight: 1.5 }}>
                Cancels {subscription.pendingPlanEffectiveAt ? `on ${new Date(subscription.pendingPlanEffectiveAt * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : 'at the end of this billing cycle'} — you'll keep access until then.
              </div>
              <button onClick={handleResume} disabled={resuming}
                style={{ fontSize: 11, fontWeight: 600, padding: '6px 12px', borderRadius: 7, border: '1px solid #2a2a2a', background: 'var(--n-raised)', color: 'var(--n-ink-2)', cursor: resuming ? 'default' : 'pointer', fontFamily: 'inherit', flexShrink: 0, opacity: resuming ? 0.6 : 1 }}>
                {resuming ? 'Resuming…' : 'Resume plan'}
              </button>
            </div>
          ) : null}
        </div>
      )}

      {/* Usage over the last week */}
      {usage?.daily?.length > 0 && (
        <div style={{ marginTop: 18 }}>
          <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: GT.sub }}>Run cost, last 7 days</div>
          <UsageBars data={usage} />
        </div>
      )}

      {/* Plan ladder — no heading. The cards already say what they are, and
          the label was a second "Plans" sitting under a panel opened from a
          row that says Billing. */}
      <div style={{ marginTop: 20 }}>
        <PlanLadder currentPlanId={subscription?.planId} onChoose={handleChoosePlan} busyPlanId={busyPlan} />
      </div>

      {/* Advanced — collapsed by default and deliberately the last thing here.
          Cancelling is destructive enough that it should take two deliberate
          clicks to even see the options, but it shouldn't be buried behind a
          support email either. */}
      {canCancel && (
        <div style={{ marginTop: 20, paddingTop: 16, borderTop: `1px solid ${GT.glassLine}` }}>
          <button
            onClick={() => { setAdvBilling(v => !v); if (advBilling) setCancelOpen(false); }}
            style={{ display: 'flex', alignItems: 'center', gap: 7, width: '100%', padding: '4px 0',
              background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke={GT.sub} strokeWidth="2.5" strokeLinecap="round"
              style={{ transition: 'transform 0.18s', transform: advBilling ? 'rotate(90deg)' : 'none', flexShrink: 0 }}>
              <path d="M9 18l6-6-6-6" />
            </svg>
            <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: GT.sub }}>Advanced</span>
          </button>

          {advBilling && (
            <div style={{ marginTop: 12 }}>
              <Row
                icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><path d="M15 9l-6 6M9 9l6 6"/></svg>}
                label="Cancel membership"
                sublabel="End your plan at the end of the cycle, or straight away"
                danger
                last={!cancelOpen}
                right={
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#7a3030" strokeWidth="2" strokeLinecap="round"
                    style={{ transition: 'transform 0.2s', transform: cancelOpen ? 'rotate(90deg)' : 'none' }}>
                    <path d="M9 18l6-6-6-6"/>
                  </svg>
                }
                onClick={() => setCancelOpen(v => !v)}
              />
            </div>
          )}
        </div>
      )}

      {advBilling && cancelOpen && (
        <div style={{ marginTop: 18, paddingTop: 18, borderTop: `1px solid ${GT.glassLine}` }}>
          <div style={{ border: '1px solid rgba(240,96,96,0.22)', background: 'rgba(240,96,96,0.035)', borderRadius: 12, padding: 18 }}>
            <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 4, color: 'var(--n-ink)' }}>End your membership</div>
            <div style={{ fontSize: 11.5, color: 'var(--n-ink-5)', marginBottom: 16, lineHeight: 1.5 }}>Choose when this takes effect. You can resume any time before it does.</div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: cancelMode === 'immediate' ? 14 : 20 }}>
              <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '11px 12px', borderRadius: 10, border: `1px solid ${cancelMode === 'period_end' ? '#5B8AFF55' : 'var(--n-border)'}`, background: cancelMode === 'period_end' ? 'rgba(91,138,255,0.06)' : 'transparent', cursor: 'pointer' }}>
                <input type="radio" checked={cancelMode === 'period_end'} onChange={() => setCancelMode('period_end')} style={{ marginTop: 2 }} />
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--n-ink)' }}>Cancel at end of billing cycle <span style={{ fontSize: 9, fontWeight: 700, color: '#4ade80', marginLeft: 4 }}>RECOMMENDED</span></div>
                  <div style={{ fontSize: 11, color: 'var(--n-ink-5)', marginTop: 2, lineHeight: 1.5 }}>Keep full access until your current period ends. You won't be charged again after that.</div>
                </div>
              </label>
              <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '11px 12px', borderRadius: 10, border: `1px solid ${cancelMode === 'immediate' ? '#f0606055' : 'var(--n-border)'}`, background: cancelMode === 'immediate' ? 'rgba(240,96,96,0.06)' : 'transparent', cursor: 'pointer' }}>
                <input type="radio" checked={cancelMode === 'immediate'} onChange={() => setCancelMode('immediate')} style={{ marginTop: 2 }} />
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--n-ink)' }}>Cancel immediately</div>
                  <div style={{ fontSize: 11, color: 'var(--n-ink-5)', marginTop: 2, lineHeight: 1.5 }}>Access ends right now.</div>
                </div>
              </label>
            </div>

            {cancelMode === 'immediate' && (
              <div style={{ display: 'flex', gap: 8, padding: '10px 12px', borderRadius: 10, background: 'rgba(240,96,96,0.08)', border: '1px solid rgba(240,96,96,0.25)', marginBottom: 20 }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f06060" strokeWidth="2" strokeLinecap="round" style={{ flexShrink: 0, marginTop: 1 }}><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                <div style={{ fontSize: 11, color: '#f0a0a0', lineHeight: 1.5 }}>
                  You'll lose access to all workers and features immediately, and you're still charged for this billing period — there's no refund.
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={() => setCancelOpen(false)} disabled={cancelling}
                style={{ flex: 1, padding: '10px 0', borderRadius: 10, border: '1px solid #1e1e1e', background: 'transparent', color: 'var(--n-ink-4)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                Keep my plan
              </button>
              <button onClick={handleCancel} disabled={cancelling}
                style={{ flex: 1, padding: '10px 0', borderRadius: 10, border: `1px solid ${cancelMode === 'immediate' ? '#f0606033' : 'var(--n-raised-2)'}`, background: cancelMode === 'immediate' ? '#1a0808' : 'var(--n-border)', color: cancelMode === 'immediate' ? '#f06060' : '#fff', fontSize: 13, fontWeight: 700, cursor: cancelling ? 'default' : 'pointer', fontFamily: 'inherit', opacity: cancelling ? 0.6 : 1 }}>
                {cancelling ? 'Cancelling…' : cancelMode === 'immediate' ? 'Yes, cancel now' : 'Confirm cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`@keyframes settingsSpin { to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}

function PromoAdminSection() {
  const [redemptions, setRedemptions] = useState(null);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);

  async function load() {
    if (redemptions !== null) { setExpanded(v => !v); return; }
    setLoading(true);
    try {
      const { data } = await api.get('/promo/list');
      setRedemptions(data.redemptions || []);
      setExpanded(true);
    } catch {
      setRedemptions(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Section title="Admin — Promo Redemptions">
      <div style={{ padding: '12px 16px' }}>
        <button
          onClick={load}
          style={{ fontSize: 12, color: '#5B8AFF', background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: 'inherit' }}
        >
          {loading ? 'Loading...' : expanded ? 'Hide list' : 'View redemptions'}
        </button>
        {expanded && Array.isArray(redemptions) && (
          <div style={{ marginTop: 10 }}>
            {redemptions.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--n-on-surface-30)' }}>No redemptions yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {redemptions.map((r, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, color: 'var(--n-ink-4)', padding: '6px 0', borderBottom: i < redemptions.length - 1 ? '1px solid #0e0e0e' : 'none' }}>
                    <span style={{ color: 'var(--n-ink-2)', minWidth: 180 }}>{r.email || r.uid}</span>
                    <span style={{ color: '#a78bfa', fontWeight: 600 }}>{r.code}</span>
                    <span style={{ color: GT.sub }}>{r.redeemed_at ? new Date(r.redeemed_at).toLocaleDateString() : '—'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Section>
  );
}

export default function SettingsPage() {
  const theme    = useStore(s => s.theme);
  const setTheme = useStore(s => s.setTheme);
  const { user, setUser } = useStore();
  const navigate = useNavigate();

  const [emailDigest,    setEmailDigest]    = useState(() => JSON.parse(localStorage.getItem('pref_email_digest') ?? 'true'));
  const [agentAlerts,    setAgentAlerts]    = useState(() => JSON.parse(localStorage.getItem('pref_agent_alerts') ?? 'true'));
  const [mktEmails,      setMktEmails]      = useState(() => JSON.parse(localStorage.getItem('pref_mkt_emails') ?? 'false'));
  const [showConfirm,    setShowConfirm]    = useState(false);
  const [deleting,       setDeleting]       = useState(false);
  const [billingExpanded, setBillingExpanded] = useState(false);
  const [promoCode,      setPromoCode]      = useState('');
  const [promoLoading,   setPromoLoading]   = useState(false);
  const [promoResult,    setPromoResult]    = useState(null);

  function setPref(key, setter) {
    return (val) => { setter(val); localStorage.setItem(key, JSON.stringify(val)); };
  }

  const plan = user?.plan || 'free';
  const planDef = PLANS[plan] || PLANS.free;

  async function handleSignOut() {
    await logout();
    navigate('/auth');
    toast.success('Signed out');
  }

  async function handlePromoRedeem() {
    if (!promoCode.trim()) return;
    setPromoLoading(true);
    setPromoResult(null);
    try {
      const { data } = await api.post('/promo/redeem', { code: promoCode.trim() });
      setPromoResult({ ok: true, msg: `${data.description} activated! Enjoy your ${data.trialDays}-day trial.` });
      setPromoCode('');
      toast.success(`${data.description} activated!`);
    } catch (err) {
      setPromoResult({ ok: false, msg: err.response?.data?.error || 'Invalid code' });
    } finally {
      setPromoLoading(false);
    }
  }

  return (
    <div style={{ height: '100%', overflowY: 'auto', position: 'relative', background: BG_GRADIENT }}>
      <NightSky />
      <div style={{ maxWidth: 560, margin: '0 auto', padding: '28px 24px 60px' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
          <button onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.38)', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M19 12H5M12 5l-7 7 7 7"/></svg>
          </button>
          <div style={{ flex: 1 }}>
            <h1 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Settings</h1>
            {user?.name && !user.name.includes('@') && (
              <div style={{ fontSize: 11, color: 'var(--n-on-surface-30)', marginTop: 2 }}>{user.name}</div>
            )}
          </div>
          {(user?.avatar || user?.name) && (
            <div
              onClick={() => navigate('/profile')}
              style={{ width: 32, height: 32, borderRadius: '50%', overflow: 'hidden', cursor: 'pointer', flexShrink: 0 }}
            >
              {user?.avatar
                ? <img src={user.avatar} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" />
                : <div style={{ width: '100%', height: '100%', background: 'var(--n-line)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: 'var(--n-on-surface)' }}>
                    {(user?.name || '?')[0].toUpperCase()}
                  </div>
              }
            </div>
          )}
        </div>

        {/* Account */}
        <Section title="Account">
          <Row
            icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>}
            label={user?.email || 'Email'}
            sublabel="Your login address"
            right={<span style={{ fontSize: 11, color: 'var(--n-line-2)' }}>Read-only</span>}
          />
          <Row
            icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>}
            label="Plan"
            sublabel={`Current plan: ${planDef.label}`}
            right={
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 20, background: planDef.bg, color: planDef.color, border: `1px solid ${planDef.color}33` }}>
                  {planDef.label}
                </span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--n-ink-5)" strokeWidth="2" strokeLinecap="round"><path d="M9 18l6-6-6-6"/></svg>
              </div>
            }
            onClick={() => navigate('/billing')}
          />
          <Row
            icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M11 2L3 12h7l-1 6 9-10h-7l1-6z"/></svg>}
            label="Quick Create"
            sublabel={planDef.canQuickCreate ? 'AI builds full custom agents from a prompt' : 'Upgrade to Pro to build AI-generated agents'}
            right={
              planDef.canQuickCreate ? (
                <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20, background: 'rgba(167,139,250,0.12)', color: '#a78bfa', border: '1px solid rgba(167,139,250,0.2)' }}>Active</span>
              ) : (
                <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20, background: 'rgba(91,138,255,0.08)', color: '#5B8AFF', border: '1px solid rgba(91,138,255,0.2)' }}>Pro only</span>
              )
            }
            onClick={() => planDef.canQuickCreate ? navigate('/quick-create') : navigate('/billing')}
          />
          <div>
            <Row
              icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>}
              label="Billing & invoices"
              sublabel="Charges, invoices, payment method"
              right={
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--n-ink-5)" strokeWidth="2" strokeLinecap="round" style={{ transition: 'transform 0.2s', transform: billingExpanded ? 'rotate(90deg)' : 'none' }}>
                  <path d="M9 18l6-6-6-6"/>
                </svg>
              }
              onClick={() => setBillingExpanded(v => !v)}
              last={!billingExpanded}
            />
            {billingExpanded && <BillingPanel />}
          </div>
        </Section>

        {/* Promo Code */}
        <Section title="Promo Code">
          <div style={{ padding: '14px 16px' }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                placeholder="Enter promo code"
                value={promoCode}
                onChange={e => { setPromoCode(e.target.value.toUpperCase()); setPromoResult(null); }}
                onKeyDown={e => e.key === 'Enter' && handlePromoRedeem()}
                style={{
                  flex: 1, background: GT.glass, border: `1px solid ${GT.glassLine}`, borderRadius: 8,
                  color: 'var(--n-ink-2)', fontSize: 13, padding: '9px 12px', outline: 'none',
                  fontFamily: 'inherit', letterSpacing: '0.04em',
                }}
              />
              <button
                onClick={handlePromoRedeem}
                disabled={promoLoading || !promoCode.trim()}
                style={{
                  padding: '9px 16px', borderRadius: 8, border: 'none', cursor: 'pointer',
                  background: promoLoading || !promoCode.trim() ? 'var(--n-border)' : 'var(--n-cta-bg)',
                  color: promoLoading || !promoCode.trim() ? 'var(--n-ink-7)' : 'var(--n-cta-fg)',
                  fontSize: 13, fontWeight: 600, fontFamily: 'inherit', flexShrink: 0,
                  transition: 'background 0.15s, color 0.15s',
                }}
              >
                {promoLoading ? 'Applying...' : 'Apply'}
              </button>
            </div>
            {promoResult && (
              <div style={{
                marginTop: 8, fontSize: 12, padding: '7px 10px', borderRadius: 7,
                background: promoResult.ok ? 'rgba(52,211,153,0.08)' : 'rgba(240,96,96,0.08)',
                color: promoResult.ok ? '#34d399' : '#f06060',
                border: `1px solid ${promoResult.ok ? 'rgba(52,211,153,0.2)' : 'rgba(240,96,96,0.2)'}`,
                display: 'flex', alignItems: 'center', gap: 6,
              }}>
                {promoResult.ok ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M20 6L9 17l-5-5"/></svg>
                ) : (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
                )}
                {promoResult.msg}
              </div>
            )}
          </div>
        </Section>

        {/* Admin: Promo redemptions — owner only */}
        {user?.isOwner && <PromoAdminSection />}

        {/* Profile */}
        <Section title="Profile">
          <Row
            icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>}
            label="Edit Profile"
            sublabel="Name, avatar, company info"
            onClick={() => navigate('/profile')}
          />
          <Row
            icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>}
            label="Marketplace presence"
            sublabel="Agents you've published are public on Discover"
            onClick={() => navigate('/discover')}
            last
          />
        </Section>

        {/* Notifications */}
        <Section title="Appearance">
          <Row
            icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>}
            label="Light mode"
            sublabel={theme === 'light' ? 'Clear day — blue sky and drifting cloud' : 'Storm night — the dark default'}
            right={<Toggle on={theme === 'light'} onToggle={() => setTheme(theme === 'light' ? 'dark' : 'light')} />}
            last
          />
        </Section>

        <Section title="Notifications">
          <Row
            icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>}
            label="Weekly digest"
            sublabel="Summary of your agent activity each Monday"
            right={<Toggle on={emailDigest} onToggle={() => setPref('pref_email_digest', setEmailDigest)(!emailDigest)} />}
          />
          <Row
            icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/></svg>}
            label="Agent alerts"
            sublabel="Notify when an agent fails or needs attention"
            right={<Toggle on={agentAlerts} onToggle={() => setPref('pref_agent_alerts', setAgentAlerts)(!agentAlerts)} />}
          />
          <Row
            icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>}
            label="Product updates"
            sublabel="News about new features and marketplace agents"
            right={<Toggle on={mktEmails} onToggle={() => setPref('pref_mkt_emails', setMktEmails)(!mktEmails)} />}
            last
          />
        </Section>

        {/* Security */}
        <Section title="Security">
          <Row
            icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>}
            label="Authentication"
            sublabel="You sign in via magic link — no password needed"
            right={<span style={{ fontSize: 11, color: 'var(--n-line-2)' }}>Magic link</span>}
          />
          <Row
            icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>}
            label="Active sessions"
            sublabel="You're currently signed in on this device"
            right={<span style={{ fontSize: 11, fontWeight: 600, padding: '3px 8px', borderRadius: 20, background: '#0a1a0a', color: '#4ade80', border: '1px solid #14381433' }}>Active</span>}
            last
          />
        </Section>

        {/* Danger zone */}
        <Section title="Danger zone">
          <Row
            icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>}
            label="Sign out"
            sublabel="Sign out of this device"
            onClick={handleSignOut}
            danger
          />
          <Row
            icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>}
            label="Delete account"
            sublabel="Permanently remove your account and all data"
            onClick={() => setShowConfirm(true)}
            danger
            last
          />
        </Section>

        {/* App info */}
        <div style={{ textAlign: 'center', marginTop: 32 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 6 }}>
            <img src="/noctusg_logo2.png" style={{ width: 16, height: 16, objectFit: 'contain', opacity: 0.4 }} alt="" />
            <span style={{ fontSize: 11, color: '#252525', fontWeight: 700, letterSpacing: '0.05em' }}>NOCTUS</span>
          </div>
          <div style={{ fontSize: 10, color: 'var(--n-raised-2)' }}>Version 1.0.0 · © 2026 Noctus</div>
        </div>
      </div>

      {/* Delete confirm modal */}
      {showConfirm && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20 }}
          onClick={() => setShowConfirm(false)}>
          <div style={{ background: 'var(--n-panel)', border: `1px solid ${GT.glassLine}`, borderRadius: 16, padding: 28, maxWidth: 360, width: '100%' }}
            onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: '#1a0808', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f06060' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#f06060' }}>Delete account?</div>
                <div style={{ fontSize: 11, color: GT.sub, marginTop: 1 }}>This cannot be undone.</div>
              </div>
            </div>
            <p style={{ fontSize: 12, color: 'var(--n-on-surface-30)', lineHeight: 1.6, marginBottom: 22 }}>
              All your agents, connections, and data will be permanently deleted. This action is irreversible.
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={() => setShowConfirm(false)}
                style={{ flex: 1, padding: '10px 0', borderRadius: 10, border: '1px solid #1e1e1e', background: 'transparent', color: 'var(--n-ink-4)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', transition: 'color 0.15s' }}
                onMouseEnter={e => e.currentTarget.style.color = '#fff'}
                onMouseLeave={e => e.currentTarget.style.color = 'var(--n-ink-4)'}>
                Cancel
              </button>
              <button
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    await api.delete('/auth/account');
                    await logout();
                    setUser(null);
                    navigate('/auth', { replace: true });
                    toast.success('Account deleted');
                  } catch (err) {
                    toast.error(err?.response?.data?.error || 'Deletion failed — try again');
                    setDeleting(false);
                  }
                }}
                style={{ flex: 1, padding: '10px 0', borderRadius: 10, border: '1px solid #f0606033', background: '#1a0808', color: '#f06060', fontSize: 13, fontWeight: 700, cursor: deleting ? 'default' : 'pointer', fontFamily: 'inherit', transition: 'background 0.15s', opacity: deleting ? 0.6 : 1 }}
                onMouseEnter={e => { if (!deleting) e.currentTarget.style.background = '#260a0a'; }}
                onMouseLeave={e => e.currentTarget.style.background = '#1a0808'}>
                {deleting ? 'Deleting…' : 'Delete account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
