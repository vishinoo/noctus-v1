import React, { useState, useEffect } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import { CAT_THEME, DEFAULT_THEME, AgentSvgIcon } from '../lib/agentIcons.jsx';
import { useStore } from '../lib/store.js';
import AgentCard, { formatRelative } from '../components/AgentCard.jsx';
import { CardBrandMark, formatCardLabel } from '../lib/cardBrand.jsx';
import toast from 'react-hot-toast';

function titleFromSparkId(id) {
  const clean = id.replace(/^spark-custom-/, '').replace(/-[0-9a-z]{6,9}$/, '');
  return clean.replace(/^spark-/, '').replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function extractKpis(outcome) {
  if (!outcome) return [];
  return outcome
    .split(/\.\s+/)
    .map(s => s.trim().replace(/\.$/, ''))
    .filter(s => s.length > 8 && s.length < 72)
    .slice(0, 3);
}

function getChips(agent) {
  const ACTION_CHIP = { email:'Gmail', crm:'HubSpot', sms:'SMS', slack:'Slack', sheets:'Sheets', shopify:'Shopify', scrape:'Web', generic:'API' };
  const TRIGGER_CHIP = { missed_call:'Missed Call', cron:'Schedule', email_received:'Email', webhook:'Webhook' };
  const nodes = agent.workflow?.nodes || [];
  const seen = new Set();
  const chips = [];
  const trigger = nodes.find(n => n.type === 'trigger');
  if (trigger) { const l = TRIGGER_CHIP[trigger.triggerType] || 'Trigger'; if (!seen.has(l)) { seen.add(l); chips.push(l); } }
  for (const n of nodes.filter(n => n.type === 'action')) {
    const l = ACTION_CHIP[n.actionType] || null;
    if (l && !seen.has(l)) { seen.add(l); chips.push(l); }
    if (chips.length >= 3) break;
  }
  if (nodes.some(n => n.type === 'ai') && !seen.has('AI') && chips.length < 3) chips.push('AI');
  return chips.slice(0, 3);
}

export default function SparkDetailPage() {
  const { sparkId }  = useParams();
  const location     = useLocation();
  const { state }    = location;
  const navigate     = useNavigate();
  const fromMyTeam   = location.pathname.startsWith('/my-agents');

  const [spark,        setSpark]        = useState(state?.spark || null);
  const [agents,       setAgents]       = useState([]);
  const [installing,   setInstalling]   = useState(false);
  const [showConfirm,  setShowConfirm]  = useState(false);
  const [loading,      setLoading]      = useState(true);
  const [toggling,     setToggling]     = useState(null);
  const [removing,     setRemoving]     = useState(null);
  const [stripeConnected, setStripeConnected] = useState(null);
  const [card, setCard] = useState(null);
  const { runningAgents, markRunning, markDone } = useStore();

  useEffect(() => {
    if (showConfirm && stripeConnected === null) {
      api.get('/billing/status').then(r => {
        setStripeConnected(!!(r.data?.subscription?.hasPaymentMethod));
        setCard(r.data?.card || null);
      }).catch(() => setStripeConnected(false));
    }
  }, [showConfirm]);

  async function connectStripe() {
    try {
      const { data } = await api.post('/billing/setup-card');
      if (data.url) window.location.href = data.url;
    } catch (err) { toast.error(err.response?.data?.error || 'Failed to start Stripe setup'); }
  }

  useEffect(() => {
    loadData();
  }, [sparkId, fromMyTeam]);

  async function loadData() {
    setLoading(true);
    try {
      if (fromMyTeam) {
        const [sparkRes, agentRes] = await Promise.allSettled([
          api.get('/agents/sparks'),
          api.get('/agents/my'),
        ]);
        let catalogSpark = null;
        if (sparkRes.status === 'fulfilled') {
          catalogSpark = sparkRes.value.data.sparks?.find(s => s.id === sparkId) || null;
          if (catalogSpark) setSpark(catalogSpark);
        }
        if (agentRes.status === 'fulfilled') {
          const all = agentRes.value.data.agents || [];
          const matched = all.filter(a => a.bindings?._sparkId === sparkId);
          setAgents(matched);
          // For custom sparks not in catalog, build a virtual spark from agent bindings
          if (!catalogSpark && matched.length > 0) {
            const ref = matched.find(a => a.bindings?._sparkTitle) || matched[0];
            setSpark({
              id: sparkId,
              title: ref.bindings?._sparkTitle || titleFromSparkId(sparkId),
              category: ref.bindings?._sparkCategory || matched[0]?.category || 'Custom',
              description: '',
              agentIds: matched.map(a => a.agentId),
            });
          }
        }
      } else {
        const [sparkRes, agentRes] = await Promise.allSettled([
          api.get('/agents/sparks'),
          api.get('/agents/marketplace'),
        ]);
        let foundSpark = spark;
        if (sparkRes.status === 'fulfilled') {
          const found = sparkRes.value.data.sparks?.find(s => s.id === sparkId);
          if (found) { setSpark(found); foundSpark = found; }
        }
        if (agentRes.status === 'fulfilled' && foundSpark?.agentIds) {
          const ids = new Set(foundSpark.agentIds);
          setAgents(agentRes.value.data.agents?.filter(a => ids.has(a.id)) || []);
        }
      }
    } catch {}
    finally { setLoading(false); }
  }

  async function handleInstall() {
    if (!spark) return;
    setShowConfirm(false);
    setInstalling(true);
    toast.loading(`Adding ${spark.title} to your team…`, { id: 'spark-install' });
    try {
      const { data } = await api.post(`/agents/install-spark/${spark.id}`);
      const newInstalls = data.newInstalls || 0;
      toast.dismiss('spark-install');
      toast.success(newInstalls > 0 ? `${newInstalls} workers added` : 'Already in your team');
      if (data.planCapNote) toast(data.planCapNote, { duration: 6000 });
      window.dispatchEvent(new CustomEvent('noctus:agents-changed'));
      navigate('/my-agents');
    } catch {
      toast.dismiss('spark-install');
      toast.error('Installation failed'); setInstalling(false);
    }
  }

  async function handleToggle(e, agent) {
    e.stopPropagation();
    setToggling(agent.instanceId);
    try {
      const r = await api.patch(`/agents/my/${agent.instanceId}/toggle`);
      setAgents(prev => prev.map(a => a.instanceId === agent.instanceId ? { ...a, status: r.data.agent.status } : a));
    } catch (err) {
      toast.error(err.response?.data?.error || 'Toggle failed');
      if (err.response?.data?.requiresPayment) navigate('/billing');
    }
    finally { setToggling(null); }
  }

  async function handleRemove(e, agent) {
    e.stopPropagation();
    if (!window.confirm(`Uninstall "${agent.title}"? This cannot be undone.`)) return;
    setRemoving(agent.instanceId);
    try {
      await api.delete(`/agents/my/${agent.instanceId}`);
      setAgents(prev => prev.filter(a => a.instanceId !== agent.instanceId));
      toast.success('Agent removed');
    } catch { toast.error('Remove failed'); }
    finally { setRemoving(null); }
  }

  async function handleRun(e, agent) {
    e.stopPropagation();
    if (agent.status !== 'active') return toast.error('Activate the agent first');
    const th = CAT_THEME[agent.category] || DEFAULT_THEME;
    markRunning(agent.instanceId, { title: agent.title, category: agent.category, gradient: th.g });
    try {
      const { data } = await api.post(`/agents/my/${agent.instanceId}/run`);
      if (data.success) toast.success(`${agent.title} done in ${data.duration}ms`);
      else toast.error(data.error || 'Execution failed');
      if (data.requiresPayment) navigate('/billing');
      loadData();
    } catch { toast.error('Run failed'); }
    finally { markDone(agent.instanceId); }
  }

  if (loading && !spark) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', background: '#000' }}>
        <div style={{ width: 20, height: 20, border: '2px solid #1a1a1a', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    );
  }

  if (!spark && !loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', background: '#000', gap: 12 }}>
        <div style={{ fontSize: 14, color: '#555' }}>Spark not found</div>
        <button onClick={() => navigate(fromMyTeam ? '/my-agents' : '/discover')} style={{ padding: '8px 16px', borderRadius: 8, background: '#fff', color: '#000', border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600, fontSize: 12 }}>
          Go Back
        </button>
      </div>
    );
  }

  const th       = CAT_THEME[spark?.category] || DEFAULT_THEME;
  const headerBg = `linear-gradient(${th.g})`;
  const kpis     = extractKpis(spark?.outcome);

  return (
    <div className="page-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: '#000' }}>

      {/* Breadcrumb */}
      <div style={{ padding: '12px 20px', borderBottom: '1px solid #1a1a1a', display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        <button onClick={() => navigate(-1)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: 7, border: '1px solid #222', background: 'transparent', cursor: 'pointer', color: '#666', transition: 'all 0.15s' }}
          onMouseOver={e => { e.currentTarget.style.borderColor='#333'; e.currentTarget.style.color='#fff'; }}
          onMouseOut={e => { e.currentTarget.style.borderColor='#222'; e.currentTarget.style.color='#666'; }}>
          <svg width="12" height="12" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M13 4l-6 6 6 6"/>
          </svg>
        </button>
        <span style={{ fontSize: 11, color: '#333' }}>/</span>
        <button onClick={() => navigate(fromMyTeam ? '/my-agents' : '/discover')}
          style={{ fontSize: 11, color: '#555', background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: 'inherit', transition: 'color 0.15s' }}
          onMouseOver={e => e.currentTarget.style.color='#aaa'}
          onMouseOut={e => e.currentTarget.style.color='#555'}>
          {fromMyTeam ? 'My Team' : 'Discover'}
        </button>
        <span style={{ fontSize: 11, color: '#333' }}>/</span>
        <span style={{ fontSize: 11, color: '#fff', fontWeight: 600 }}>{spark?.title}</span>
        {fromMyTeam && (
          <>
            <span style={{ fontSize: 11, color: '#333', marginLeft: 'auto' }}></span>
            <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 4, background: 'rgba(91,138,255,0.12)', color: '#5B8AFF', letterSpacing: '0.04em' }}>
              {agents.filter(a => a.status === 'active').length}/{agents.length} active
            </span>
          </>
        )}
      </div>

      <div style={{ flex: 1, overflowY: 'auto' }}>
        {/* Hero */}
        <div style={{ position: 'relative', height: fromMyTeam ? 140 : 180, background: headerBg, overflow: 'hidden', flexShrink: 0 }}>
          <svg style={{ position: 'absolute', right: -24, top: -24, opacity: 0.06, pointerEvents: 'none' }}
            width="320" height="320" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="0.5" strokeLinecap="round" strokeLinejoin="round">
            <path d={th.p} />
          </svg>

          <div style={{ position: 'absolute', bottom: 20, left: 24, right: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 6 }}>
              <div style={{ width: 52, height: 52, borderRadius: 14, flexShrink: 0, background: 'rgba(0,0,0,0.3)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.9)' }}>
                <AgentSvgIcon agentId={spark?.id} category={spark?.category} size={26} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 5 }}>
                  <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 4, background: 'rgba(0,0,0,0.4)', color: 'rgba(255,255,255,0.6)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{spark?.category}</span>
                  <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 4, background: 'rgba(91,138,255,0.25)', color: '#a0bfff', display: 'flex', alignItems: 'center', gap: 3, letterSpacing: '0.04em' }}>
                    <svg width="7" height="7" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L3 14h9l-2 8L21 10h-9z"/></svg>
                    SPARK
                  </span>
                </div>
                <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#fff', letterSpacing: '-0.02em', lineHeight: 1.2 }}>{spark?.title}</h1>
              </div>
            </div>
          </div>
        </div>

        {fromMyTeam ? (
          <MyTeamView
            spark={spark}
            agents={agents}
            loading={loading}
            toggling={toggling}
            removing={removing}
            runningAgents={runningAgents}
            onToggle={handleToggle}
            onRemove={handleRemove}
            onRun={handleRun}
            onNavigate={instanceId => navigate(`/my-agents/${instanceId}`)}
          />
        ) : (
          <MarketplaceView
            spark={spark}
            agents={agents}
            kpis={kpis}
            installing={installing}
            showConfirm={showConfirm}
            stripeConnected={stripeConnected}
            card={card}
            onConnectStripe={connectStripe}
            onRequestInstall={() => setShowConfirm(true)}
            onConfirmInstall={handleInstall}
            onCancelInstall={() => setShowConfirm(false)}
          />
        )}
      </div>

      <style>{`
        @keyframes spin   { to { transform: rotate(360deg) } }
        @keyframes cardIn { from { opacity:0; transform:translateY(6px) } to { opacity:1; transform:translateY(0) } }
        @keyframes barShimmer { 0%{transform:translateX(-120%)} 100%{transform:translateX(220%)} }
        @keyframes runRipple  { 0%{transform:scale(1);opacity:0.5} 100%{transform:scale(2.8);opacity:0} }
        @keyframes indeterminate { 0%{transform:translateX(-100%) scaleX(0.4)} 40%{transform:translateX(30%) scaleX(0.8)} 100%{transform:translateX(200%) scaleX(0.4)} }
        @keyframes runningPulse  { 0%,100%{opacity:1} 50%{opacity:0.5} }
        @keyframes barGrow { from{width:0} to{width:var(--w)} }
      `}</style>
    </div>
  );
}

// ── My Team context view ──────────────────────────────────────────────────────
function MyTeamView({ spark, agents, loading, toggling, removing, runningAgents, onToggle, onRemove, onRun, onNavigate }) {
  const totalRuns = agents.reduce((s, a) => s + (a.kpiData?.executions || 0), 0);
  const active    = agents.filter(a => a.status === 'active').length;
  const lastRun   = agents.reduce((best, a) => {
    if (!a.lastRunAt) return best;
    return !best || new Date(a.lastRunAt) > new Date(best) ? a.lastRunAt : best;
  }, null);

  return (
    <div style={{ padding: '20px 20px 40px' }}>

      {/* Stats row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, marginBottom: 20 }}>
        {[
          { label: 'Total Runs', value: totalRuns.toLocaleString(),
            icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><polygon points="5 3 19 12 5 21 5 3"/></svg> },
          { label: 'Active Workers', value: `${active} / ${agents.length}`,
            icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg> },
          { label: 'Last Activity', value: lastRun ? formatRelative(lastRun) : 'No runs yet',
            icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg> },
        ].map(stat => (
          <div key={stat.label} style={{ background: '#080808', border: '1px solid #1a1a1a', borderRadius: 10, padding: '12px 14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6, color: '#444' }}>
              {stat.icon}
              <span style={{ fontSize: 9, fontWeight: 600, color: '#444', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{stat.label}</span>
            </div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#fff', fontVariantNumeric: 'tabular-nums' }}>{stat.value}</div>
          </div>
        ))}
      </div>

      {/* KPI bar chart */}
      {agents.length > 0 && (
        <div style={{ background: '#050505', border: '1px solid #1a1a1a', borderRadius: 10, padding: '14px 16px', marginBottom: 20 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: '#444', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: 6 }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
            </svg>
            Executions per worker
          </div>
          <KpiBarChart agents={agents} />
        </div>
      )}

      {/* Agent grid */}
      <div style={{ fontSize: 11, fontWeight: 600, color: '#444', marginBottom: 12, letterSpacing: '0.04em', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
        </svg>
        Workers
        <span style={{ color: '#2a2a2a', fontWeight: 400 }}>· {agents.length}</span>
      </div>

      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 120 }}>
          <div style={{ width: 18, height: 18, border: '2px solid #1a1a1a', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
        </div>
      ) : agents.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px 0', color: '#444', fontSize: 12 }}>No agents in this spark yet</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(200px,1fr))', gap: 10 }}>
          {agents.map((agent, idx) => (
            <AgentCard
              key={agent.instanceId}
              agent={agent}
              toggling={toggling === agent.instanceId}
              removing={removing === agent.instanceId}
              isRunning={!!runningAgents[agent.instanceId]}
              runMeta={runningAgents[agent.instanceId]}
              onToggle={e => onToggle(e, agent)}
              onRemove={e => onRemove(e, agent)}
              onRun={e => onRun(e, agent)}
              onClick={() => onNavigate(agent.instanceId)}
              style={{ opacity: 0, animation: `cardIn 0.2s ease ${Math.min(idx * 0.04, 0.4)}s forwards` }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ── KPI horizontal bar chart ──────────────────────────────────────────────────
function KpiBarChart({ agents }) {
  const maxRuns = Math.max(...agents.map(a => a.kpiData?.executions || 0), 1);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {agents.map(a => {
        const runs = a.kpiData?.executions || 0;
        const pct  = Math.round((runs / maxRuns) * 100);
        const th   = CAT_THEME[a.category] || DEFAULT_THEME;
        return (
          <div key={a.instanceId} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 88, fontSize: 9.5, color: '#555', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flexShrink: 0 }}>{a.title}</div>
            <div style={{ flex: 1, height: 6, background: '#111', borderRadius: 3, overflow: 'hidden' }}>
              <div style={{
                height: '100%',
                width: `${pct}%`,
                background: `linear-gradient(90deg, ${th.g})`,
                borderRadius: 3,
                transition: 'width 0.8s cubic-bezier(0.16,1,0.3,1)',
                minWidth: runs > 0 ? 3 : 0,
              }} />
            </div>
            <div style={{ width: 30, fontSize: 9, color: '#444', textAlign: 'right', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>{runs}</div>
          </div>
        );
      })}
    </div>
  );
}

// ── Marketplace context view ──────────────────────────────────────────────────
function MarketplaceView({ spark, agents, kpis, installing, showConfirm, stripeConnected, card, onConnectStripe, onRequestInstall, onConfirmInstall, onCancelInstall }) {
  return (
    <div style={{ padding: '24px 24px 40px', position: 'relative' }}>

      {/* Confirmation overlay */}
      {showConfirm && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 200,
          background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{
            background: '#0d0d0d', border: '1px solid #222', borderRadius: 16,
            padding: '28px 28px 24px', width: 340, maxWidth: '90vw',
            boxShadow: '0 24px 64px rgba(0,0,0,0.8)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: `linear-gradient(${(CAT_THEME[spark.category] || DEFAULT_THEME).g})`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', flexShrink: 0 }}>
                <AgentSvgIcon agentId={spark.id} category={spark.category} size={22} />
              </div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: '#fff', lineHeight: 1.2 }}>{spark.title}</div>
                <div style={{ fontSize: 11, color: '#555', marginTop: 2 }}>{spark.agentIds?.length || 0} workers included</div>
              </div>
            </div>
            <p style={{ fontSize: 12, color: '#555', lineHeight: 1.6, margin: '0 0 16px' }}>
              This will add {spark.agentIds?.length || 0} AI workers to your team. Workers activate automatically for tools you've already connected.
            </p>
            {/* Payment method status */}
            <div
              onClick={() => stripeConnected === false && onConnectStripe?.()}
              style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', borderRadius: 8, background: stripeConnected ? 'rgba(52,211,153,0.06)' : 'rgba(255,255,255,0.03)', border: `1px solid ${stripeConnected ? 'rgba(52,211,153,0.18)' : '#1a1a1a'}`, marginBottom: 16, cursor: stripeConnected === false ? 'pointer' : 'default' }}
            >
              {card ? <CardBrandMark brand={card.brand} size={14} /> : (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={stripeConnected === null ? '#333' : stripeConnected ? '#34d399' : '#555'} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>
                </svg>
              )}
              <span style={{ fontSize: 12, color: stripeConnected === null ? '#444' : stripeConnected ? '#34d399' : '#666', fontWeight: 500 }}>
                {card ? formatCardLabel(card) : 'Payment method'}
              </span>
              {stripeConnected === true && (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="2.5" strokeLinecap="round" style={{ marginLeft: 'auto' }}>
                  <path d="M20 6L9 17l-5-5"/>
                </svg>
              )}
              {stripeConnected === false && (
                <span style={{ fontSize: 10, color: '#5B8AFF', fontWeight: 600, marginLeft: 'auto' }}>Connect →</span>
              )}
              {stripeConnected === null && (
                <span style={{ fontSize: 10, color: '#333', marginLeft: 'auto' }}>Checking…</span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={onCancelInstall} style={{ flex: 1, padding: '10px 0', borderRadius: 10, border: '1px solid #222', background: 'transparent', color: '#555', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.15s' }}
                onMouseOver={e => { e.currentTarget.style.borderColor='#333'; e.currentTarget.style.color='#aaa'; }}
                onMouseOut={e => { e.currentTarget.style.borderColor='#222'; e.currentTarget.style.color='#555'; }}>
                Cancel
              </button>
              <button onClick={onConfirmInstall} disabled={installing} style={{ flex: 2, padding: '10px 0', borderRadius: 10, border: 'none', background: 'linear-gradient(135deg, #5B8AFF, #a78bfa)', color: '#fff', fontSize: 12, fontWeight: 700, cursor: installing ? 'not-allowed' : 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, boxShadow: '0 4px 16px rgba(91,138,255,0.35)', transition: 'opacity 0.15s', opacity: installing ? 0.7 : 1 }}>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L3 14h9l-2 8L21 10h-9z"/></svg>
                {installing ? 'Installing…' : 'Activate Spark'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Description + install */}
      <div style={{ display: 'flex', gap: 24, marginBottom: 28, alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}>
          <p style={{ margin: '0 0 14px', fontSize: 13, color: 'rgba(255,255,255,0.45)', lineHeight: 1.7 }}>{spark.description}</p>
          {kpis.length > 0 && (
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 9, fontWeight: 700, color: '#333', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', marginRight: 2 }}>KPIs</span>
              {kpis.map((kpi, i) => (
                <span key={i} style={{ fontSize: 10, fontWeight: 600, padding: '4px 10px', borderRadius: 8, background: 'rgba(74,222,128,0.07)', color: '#4ade80', border: '1px solid rgba(74,222,128,0.15)' }}>{kpi}</span>
              ))}
            </div>
          )}
        </div>
        <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end' }}>
          <div style={{ fontSize: 11, color: '#444' }}>{spark.agentIds?.length || 0} agents in bundle</div>
          <button
            onClick={onRequestInstall} disabled={installing}
            style={{ padding: '11px 22px', borderRadius: 10, border: 'none', cursor: installing ? 'not-allowed' : 'pointer', background: installing ? '#111' : 'linear-gradient(135deg, #5B8AFF, #a78bfa)', color: installing ? '#444' : '#fff', fontSize: 12, fontWeight: 700, fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 7, transition: 'opacity 0.15s', whiteSpace: 'nowrap' }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M13 2L3 14h9l-2 8L21 10h-9z"/></svg>
            {installing ? 'Installing…' : 'Install Spark'}
          </button>
        </div>
      </div>

      {/* Agent flow diagram */}
      {agents.length > 1 && (
        <div style={{ marginBottom: 28 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#fff', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="#555" strokeWidth="1.8" strokeLinecap="round">
              <circle cx="4" cy="10" r="2.5"/><circle cx="16" cy="4" r="2.5"/><circle cx="16" cy="16" r="2.5"/>
              <path d="M6.5 9L13.5 5M6.5 11L13.5 15"/>
            </svg>
            Agent workflow
          </div>
          <AgentFlowGraph agents={agents} />
        </div>
      )}

      {/* Agent cards */}
      <div>
        <div style={{ fontSize: 12, fontWeight: 700, color: '#fff', marginBottom: 12 }}>
          Included Agents
          <span style={{ fontSize: 10, fontWeight: 400, color: '#444', marginLeft: 6 }}>· {spark.agentIds?.length || 0} total</span>
        </div>

        {agents.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 10 }}>
            {agents.map((agent, idx) => (
              <CompactAgentCard key={agent.id} agent={agent} idx={idx} />
            ))}
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(spark.agentIds || []).map(id => (
              <span key={id} style={{ fontSize: 11, padding: '6px 12px', borderRadius: 8, background: '#0a0a0a', border: '1px solid #1a1a1a', color: '#555' }}>
                {id.replace(/^agent-/, '').replace(/-/g, ' ')}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Horizontal agent flow graph ────────────────────────────────────────────────
function AgentFlowGraph({ agents }) {
  const visible = agents.slice(0, 6);
  return (
    <div style={{ background: '#050505', border: '1px solid #1a1a1a', borderRadius: 12, padding: '20px 24px', overflowX: 'auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 0, minWidth: 'max-content' }}>
        {visible.map((agent, i) => {
          const th = CAT_THEME[agent.category] || DEFAULT_THEME;
          return (
            <React.Fragment key={agent.id}>
              <div style={{ width: 130, padding: '12px', borderRadius: 10, border: '1px solid #1e1e1e', background: '#0a0a0a', flexShrink: 0 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, marginBottom: 8, background: `linear-gradient(${th.g})`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.9)' }}>
                  <AgentSvgIcon agentId={agent.id} category={agent.category} size={15} />
                </div>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#fff', lineHeight: 1.3, marginBottom: 3 }}>{agent.title}</div>
                <div style={{ fontSize: 9, color: '#333' }}>{agent.category}</div>
              </div>
              {i < visible.length - 1 && (
                <div style={{ width: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="#2e2e2e" strokeWidth="1.5" strokeLinecap="round">
                    <path d="M4 10h12M13 7l3 3-3 3"/>
                  </svg>
                </div>
              )}
            </React.Fragment>
          );
        })}
        {agents.length > 6 && (
          <div style={{ width: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <span style={{ fontSize: 10, color: '#444' }}>+{agents.length - 6}</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Compact agent card (marketplace preview) ───────────────────────────────────
function CompactAgentCard({ agent, idx }) {
  const th       = CAT_THEME[agent.category] || DEFAULT_THEME;
  const headerBg = `linear-gradient(${th.g})`;
  const isFree   = !agent.price || agent.price === 0;
  const chips    = getChips(agent);

  return (
    <div style={{ background: '#0a0a0a', border: '1px solid #1a1a1a', borderRadius: 12, overflow: 'hidden', opacity: 0, animation: `cardIn 0.2s ease ${Math.min(idx * 0.04, 0.4)}s forwards`, transition: 'border-color 0.15s, transform 0.15s' }}
      onMouseOver={e => { e.currentTarget.style.borderColor='#2e2e2e'; e.currentTarget.style.transform='translateY(-1px)'; }}
      onMouseOut={e => { e.currentTarget.style.borderColor='#1a1a1a'; e.currentTarget.style.transform='none'; }}>
      <div style={{ height: 72, background: headerBg, position: 'relative', flexShrink: 0 }}>
        <svg style={{ position: 'absolute', right: -8, bottom: -8, opacity: 0.07, pointerEvents: 'none' }}
          width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="0.8" strokeLinecap="round">
          <path d={th.p} />
        </svg>
        <span style={{ position: 'absolute', top: 8, left: 8, fontSize: 8, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: 'rgba(0,0,0,0.45)', color: 'rgba(255,255,255,0.65)', textTransform: 'uppercase', letterSpacing: '0.06em', backdropFilter: 'blur(4px)' }}>{agent.category}</span>
        <span style={{ position: 'absolute', top: 8, right: 8, fontSize: 8, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: isFree ? 'rgba(34,197,94,0.18)' : 'rgba(0,0,0,0.45)', color: isFree ? '#4ade80' : 'rgba(255,255,255,0.7)', border: isFree ? '1px solid rgba(34,197,94,0.25)' : 'none', backdropFilter: 'blur(4px)' }}>{isFree ? 'Free' : `$${agent.price}`}</span>
        <div style={{ position: 'absolute', bottom: 8, left: 10, width: 28, height: 28, borderRadius: 8, background: 'rgba(0,0,0,0.3)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.9)' }}>
          <AgentSvgIcon agentId={agent.id} category={agent.category} size={14} />
        </div>
      </div>
      <div style={{ padding: '9px 11px 10px' }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: '#f8fafc', marginBottom: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{agent.title}</div>
        <div style={{ fontSize: 9, color: '#444', lineHeight: 1.4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', marginBottom: 7 }}>{agent.description}</div>
        <div style={{ display: 'flex', gap: 3, flexWrap: 'nowrap', overflow: 'hidden' }}>
          {chips.slice(0,2).map(chip => (
            <span key={chip} style={{ fontSize: 8, fontWeight: 600, padding: '2px 5px', borderRadius: 4, background: '#111', border: '1px solid #1e1e1e', color: '#555', whiteSpace: 'nowrap' }}>{chip}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
