import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import { useStore } from '../lib/store.js';
import toast from 'react-hot-toast';
import { CAT_THEME, DEFAULT_THEME, AgentSvgIcon } from '../lib/agentIcons.jsx';
import { IntegrationIcon } from '../lib/integrationIcons.jsx';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';

// ── Integration icon boxes for the tools step ─────────────────────────────────
// notion and calendly don't have entries in integrationIcons.jsx — handled inline
function ToolIconBox({ iconType, size = 30 }) {
  const r = Math.round(size * 0.26);
  const s = Math.round(size * 0.54);
  if (iconType === 'notion') {
    return (
      <div style={{ width: size, height: size, borderRadius: r, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 2px 8px rgba(255,255,255,0.15)' }}>
        <svg width={s} height={s} viewBox="0 0 24 24" fill="black">
          <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.934z"/>
        </svg>
      </div>
    );
  }
  if (iconType === 'calendly') {
    return (
      <div style={{ width: size, height: size, borderRadius: r, background: '#006BFF', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 2px 8px #006BFF44' }}>
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.6" strokeLinecap="round">
          <rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>
        </svg>
      </div>
    );
  }
  return <IntegrationIcon type={iconType} size={size} />;
}

const INTEGRATIONS = [
  { id: 'email',              name: 'Gmail',           iconType: 'email',              free: true  },
  { id: 'sheets',             name: 'Google Sheets',   iconType: 'sheets',             free: true  },
  { id: 'calendar',           name: 'Google Calendar', iconType: 'calendar',           free: true  },
  { id: 'slack',              name: 'Slack',           iconType: 'slack',              free: true  },
  { id: 'crm',                name: 'HubSpot CRM',     iconType: 'crm',                free: true  },
  { id: 'notion',             name: 'Notion',          iconType: 'notion',             free: true  },
  { id: 'calendly',           name: 'Calendly',        iconType: 'calendly',           free: true  },
  { id: 'ecommerce_platform', name: 'Shopify',         iconType: 'ecommerce_platform', free: false },
  { id: 'phone',              name: 'Twilio SMS',      iconType: 'phone',              free: false },
  { id: 'stripe',             name: 'Stripe',          iconType: 'stripe',             free: false },
  { id: 'quickbooks',         name: 'QuickBooks',      iconType: 'quickbooks',         free: false },
];

// Tiles that map to a real OAuth provider go straight to that provider's own
// login/consent screen and land back on the dashboard when done — the rest
// (Shopify needs a shop domain first, Twilio/Stripe are key-paste-only,
// Notion/Calendly aren't wired up yet) fall back to opening Connections.
const TOOL_OAUTH_MAP = {
  email: 'google', sheets: 'google', calendar: 'google',
  slack: 'slack', crm: 'hubspot', quickbooks: 'quickbooks',
};

const EXAMPLES = [
  "I'm a plumber in Austin starting a residential plumbing company. I do drain clearing, water heater installs, and leak repairs. Just me right now, trying to get my first 20 customers.",
  "I run a marketing agency with 4 employees. We manage social media and paid ads for small businesses. Need to automate client reporting and stop losing leads.",
  "I have a fitness studio in Denver with 200 members. My biggest problem is member churn and no-shows. I also want more Google reviews.",
  "I'm launching an e-commerce store for handmade jewelry. Need to recover abandoned carts and keep customers coming back.",
];

const BRAIN_PHASES = [
  { msg: 'Understanding your business…',          dur: 900  },
  { msg: 'Finding the right agents for you…',     dur: 1100 },
  { msg: 'Assigning roles and responsibilities…', dur: 1000 },
  { msg: 'Building their workflows…',             dur: 900  },
  { msg: 'Your team is almost ready…',            dur: 700  },
];

// ── Analyzing / Building screen ────────────────────────────────────────────────
function BuildingScreen() {
  const [phases,   setPhases]   = useState(BRAIN_PHASES.map(() => 'pending'));
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let i = 0;
    function tick() {
      if (i >= BRAIN_PHASES.length) return;
      const idx = i;
      setPhases(prev => {
        const next = [...prev];
        if (idx > 0) next[idx - 1] = 'done';
        next[idx] = 'active';
        return next;
      });
      setProgress(Math.round(((idx + 1) / BRAIN_PHASES.length) * 95));
      i++;
      setTimeout(tick, BRAIN_PHASES[idx].dur);
    }
    tick();
  }, []);

  return (
    <div style={{ minHeight: '100vh', background: BG_GRADIENT, position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <NightSky />
      <div style={{ textAlign: 'center', width: 400, padding: 32, position: 'relative', zIndex: 1 }}>
        {/* Logo mark in a glass circle */}
        <div style={{ width: 72, height: 72, borderRadius: '50%', background: GT.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${GT.glassLine}`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 28px' }}>
          <img src="/noctusg_logo2.png" alt="Noctus" style={{ width: 34, height: 34, objectFit: 'contain', borderRadius: 8 }} />
        </div>

        <h2 style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em', color: '#fff', margin: '0 0 8px' }}>Hiring your team</h2>
        <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)', margin: '0 0 32px' }}>Building your AI workers — they start immediately</p>

        <div style={{ background: GT.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${GT.glassLine}`, borderRadius: 12, padding: 20, marginBottom: 24 }}>
          {BRAIN_PHASES.map((p, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderBottom: i < BRAIN_PHASES.length - 1 ? '1px solid #111' : 'none' }}>
              <div style={{
                width: 20, height: 20, borderRadius: '50%', flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: phases[i] === 'done' ? '#fff' : 'transparent',
                border: phases[i] === 'active' ? '1.5px solid rgba(255,255,255,0.6)' : phases[i] === 'done' ? 'none' : '1px solid #222',
              }}>
                {phases[i] === 'done'
                  ? <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="#000" strokeWidth="2.5" strokeLinecap="round"><polyline points="1.5 5 4 7.5 8.5 2.5"/></svg>
                  : phases[i] === 'active'
                  ? <div style={{ width: 6, height: 6, borderRadius: '50%', border: '1.5px solid rgba(255,255,255,0.7)', borderTopColor: 'transparent', animation: 'spin 0.7s linear infinite' }} />
                  : null}
              </div>
              <span style={{ fontSize: 12, color: phases[i] === 'active' ? '#fff' : phases[i] === 'done' ? 'rgba(255,255,255,0.5)' : '#2a2a2a', transition: 'color 0.3s' }}>{p.msg}</span>
            </div>
          ))}
        </div>

        <div style={{ height: 3, background: '#111', borderRadius: 4, overflow: 'hidden' }}>
          <div style={{ height: '100%', background: '#fff', borderRadius: 4, width: `${progress}%`, transition: 'width 0.8s ease' }} />
        </div>
      </div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

// ── Spark-style card (wide version with agent previews) ───────────────────────
function SparkStyleCard({ spark, selected, onClick }) {
  const th = CAT_THEME[spark.category] || DEFAULT_THEME;
  const agentCount = spark.agentIds?.length || 0;
  const agentPreviews = spark.agentPreviews || [];
  const chips = (spark.tags || []).slice(0, 3).map(t =>
    t.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
  );

  return (
    <div
      onClick={onClick}
      style={{
        position: 'relative', background: GT.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', borderRadius: 14,
        border: `1.5px solid ${selected ? '#fff' : GT.glassLine}`,
        overflow: 'hidden', cursor: 'pointer',
        boxShadow: selected ? '0 0 0 1px #fff' : 'none',
        transition: 'all 0.2s', display: 'flex', flexDirection: 'column',
      }}
      onMouseOver={e => { if (!selected) e.currentTarget.style.borderColor = GT.glassLineHover; }}
      onMouseOut={e => { if (!selected) e.currentTarget.style.borderColor = GT.glassLine; }}
    >
      {/* Gradient header */}
      <div style={{ position: 'relative', height: 92, background: `linear-gradient(${th.g})`, flexShrink: 0 }}>
        {/* Agent count pill */}
        <div style={{ position: 'absolute', top: 10, left: 10, fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 10, background: 'rgba(0,0,0,0.35)', color: '#fff', backdropFilter: 'blur(4px)' }}>
          {agentCount} agents
        </div>
        {/* SPARK badge */}
        <div style={{ position: 'absolute', top: 10, right: 10, fontSize: 9, fontWeight: 700, padding: '3px 9px', borderRadius: 10, background: 'rgba(0,0,0,0.35)', color: '#fff', letterSpacing: '0.06em', backdropFilter: 'blur(4px)' }}>
          SPARK
        </div>
        {/* Center icon */}
        <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-60%)', width: 38, height: 38, borderRadius: 10, background: 'rgba(255,255,255,0.14)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <AgentSvgIcon category={spark.category} size={18} color="#fff" />
        </div>
        {/* Title overlay */}
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '6px 12px 9px', background: 'linear-gradient(transparent, rgba(0,0,0,0.65))' }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#fff', lineHeight: 1.2 }}>{spark.title}</div>
        </div>
        {/* Selected check */}
        {selected && (
          <div style={{ position: 'absolute', top: 9, right: 66, width: 18, height: 18, borderRadius: 4, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="9" height="9" viewBox="0 0 10 10" fill="none" stroke="#000" strokeWidth="2.5" strokeLinecap="round"><polyline points="1.5 5 4 7.5 8.5 2.5"/></svg>
          </div>
        )}
      </div>

      {/* Outcome — the result this spark actually sells, front and center */}
      {spark.outcome && (
        <div style={{ margin: '12px 14px 0', padding: '11px 13px', borderRadius: 10, background: `linear-gradient(${th.g})` }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 1.5, opacity: 0.9 }}>
              <path d="M13 2L3 14h9l-2 8L21 10h-9z" />
            </svg>
            <p style={{ margin: 0, fontSize: 12.5, fontWeight: 600, color: '#fff', lineHeight: 1.45 }}>{spark.outcome}</p>
          </div>
        </div>
      )}

      {/* KPIs this spark moves — top 2, not a wall of chips */}
      {(spark.kpiLabels || []).length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, margin: '12px 14px 0' }}>
          {spark.kpiLabels.slice(0, 2).map((kpi, i) => (
            <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 600, padding: '5px 12px', borderRadius: 20, background: 'rgba(76,217,122,0.08)', border: '1px solid rgba(76,217,122,0.18)', color: '#4cd97a' }}>
              <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#4cd97a" strokeWidth="3" strokeLinecap="round" style={{ flexShrink: 0 }}><path d="M23 6l-9.5 9.5-5-5L1 18" /><path d="M17 6h6v6" /></svg>
              {kpi}
            </span>
          ))}
        </div>
      )}

      {/* Description */}
      <div style={{ padding: '12px 14px 10px' }}>
        <p style={{ margin: '0 0 9px', fontSize: 12, color: 'rgba(255,255,255,0.35)', lineHeight: 1.55, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {spark.description}
        </p>
        {chips.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 6 }}>
            {chips.map((chip, i) => (
              <span key={i} style={{ fontSize: 10, fontWeight: 600, padding: '3px 9px', borderRadius: 20, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.32)' }}>
                {chip}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Agent previews */}
      {agentPreviews.length > 0 && (
        <div style={{ borderTop: `1px solid ${GT.glassLine}`, padding: '10px 14px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.2)', marginBottom: 2 }}>
            Agents included
          </div>
          {agentPreviews.slice(0, 3).map((agent, i) => {
            const agTh = CAT_THEME[agent.category] || DEFAULT_THEME;
            return (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 20, height: 20, borderRadius: 5, background: agTh.g, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <AgentSvgIcon category={agent.category} size={10} color="#fff" />
                </div>
                <span style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.5)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, minWidth: 0 }}>{agent.title}</span>
                {agent.timeSaved && (
                  <span style={{ fontSize: 10, color: 'rgba(76,217,122,0.6)', flexShrink: 0, whiteSpace: 'nowrap' }}>saves {agent.timeSaved}</span>
                )}
              </div>
            );
          })}
          {agentPreviews.length > 3 && (
            <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.22)', paddingLeft: 28 }}>+{agentPreviews.length - 3} more</div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function OnboardingPage() {
  const [step,           setStep]           = useState(0);
  const [firstName,      setFirstName]      = useState('');
  const [role,           setRole]           = useState('');
  const [description,    setDescription]    = useState('');
  const [building,       setBuilding]       = useState(false);
  const [brain,          setBrain]          = useState(null);
  const [selectedSparks, setSelectedSparks] = useState([]);
  const [selectedTools,  setSelectedTools]  = useState(new Set());
  const [submitting,     setSubmitting]     = useState(false);
  const textareaRef = useRef(null);
  const { setUser } = useStore();
  const navigate = useNavigate();

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
    }
  }, [description]);

  async function handleBuildBrain() {
    if (!firstName.trim()) return toast.error('Enter your first name');
    if (!description.trim()) return toast.error('Describe your business first');
    setBuilding(true);
    try {
      const [{ data }] = await Promise.all([
        api.post('/onboarding/company-brain', { description: description.trim() }),
        new Promise(r => setTimeout(r, 4500)),
      ]);
      setBrain(data.brain);
      setSelectedSparks((data.brain?.sparks || []).map((_, i) => i));
    } catch (err) {
      toast.error('Failed to build your team. Please try again.');
      console.error(err);
    } finally {
      setBuilding(false);
      setStep(1);
    }
  }

  function toggleSpark(idx) {
    setSelectedSparks(prev => prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx]);
  }
  function toggleTool(id) {
    setSelectedTools(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }

  async function handleToolClick(int) {
    const wasSelected = selectedTools.has(int.id);
    toggleTool(int.id);
    if (wasSelected) return; // deselecting — nothing to connect

    const oauthKey = TOOL_OAUTH_MAP[int.id];
    if (!oauthKey) { window.open('/connections', '_blank'); return; }

    try {
      const { data } = await api.get(`/oauth/${oauthKey}/url?returnTo=${encodeURIComponent('/my-agents')}`);
      window.location.href = data.url;
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not start login flow');
      window.open('/connections', '_blank');
    }
  }

  async function handleActivate() {
    setSubmitting(true);
    try {
      const company = brain?.company || {};
      const { data } = await api.post('/onboarding/complete', {
        firstName: firstName.trim(),
        role: role.trim(),
        companyName: company.name,
        companyDescription: description,
        industry: company.industry,
        integrations: {},
        selectedAgentIds: [],
      });
      setUser(data.user);

      const sparks = brain?.sparks || [];
      for (const idx of selectedSparks) {
        const spark = sparks[idx];
        if (!spark) continue;
        try {
          await api.post(`/agents/install-spark/${spark.id}`);
        } catch (err) {
          console.warn(`Failed to install spark ${spark.id}:`, err.message);
        }
      }

      toast.success('Your team is deployed and working!');
      navigate('/my-agents');
    } catch (err) {
      toast.error('Setup failed: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (building) return <BuildingScreen />;

  const sparks = brain?.sparks || [];

  return (
    <div style={{ height: '100vh', background: BG_GRADIENT, position: 'relative', display: 'flex', overflow: 'hidden' }}>
      <NightSky />

      {/* ── LEFT PANEL ──────────────────────────────────────────────────────── */}
      <div style={{ width: '40%', minWidth: 300, position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '40px 44px', overflow: 'hidden', borderRight: `1px solid ${GT.glassLine}` }}>

        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <img src="/noctusg_logo2.png" alt="Noctus" style={{ width: 22, height: 22, objectFit: 'contain', borderRadius: 5, flexShrink: 0 }} />
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.14em', color: 'rgba(255,255,255,0.4)' }}>NOCTUS</span>
        </div>

        {/* Content */}
        <div>
          {step === 0 && (
            <>
              <div style={{ fontSize: 32, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-0.03em', marginBottom: 16, color: '#fff' }}>
                Tell us what you're building —<br />
                <span style={{ color: 'rgba(255,255,255,0.5)' }}>we handle the rest.</span>
              </div>
              <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.3)', lineHeight: 1.7, marginBottom: 28 }}>
                Describe your business and we build a full AI team that runs it. Workers get assigned automatically — leads, customers, ops, all handled.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {[
                  { title: 'Real workers, real tasks', sub: 'Each worker handles a specific job — calls, follow-ups, reviews, bookings', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg> },
                  { title: 'Built for your business', sub: 'Noctus reads your description and picks the right team for your exact situation', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg> },
                  { title: 'Activate and walk away', sub: 'One click deploys your whole team — they run automatically from day one', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L3 14h9l-2 8L21 10h-9z"/></svg> },
                ].map(({ icon, title, sub }) => (
                  <div key={title} style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                    <div style={{ width: 30, height: 30, borderRadius: 8, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.07)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: 'rgba(255,255,255,0.6)' }}>{icon}</div>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,0.8)', marginBottom: 2 }}>{title}</div>
                      <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.28)', lineHeight: 1.4 }}>{sub}</div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {step === 1 && brain && (
            <>
              {brain.company?.name && (
                <div style={{ marginBottom: 10 }}>
                  <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.2)' }}>Team built for</span>
                  <div style={{ fontSize: 20, fontWeight: 800, color: '#fff', marginTop: 4 }}>{brain.company.name}</div>
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
                {brain.company?.industry     && <InfoRow label="Industry"     value={brain.company.industry} />}
                {brain.company?.serviceArea  && <InfoRow label="Service area" value={brain.company.serviceArea} />}
                {brain.company?.targetCustomer && <InfoRow label="Customers"  value={brain.company.targetCustomer} />}
                {brain.company?.avgJobValue  && <InfoRow label="Avg job value" value={`$${brain.company.avgJobValue}`} />}
              </div>
              {brain.insight && (
                <div style={{ marginTop: 20, padding: '12px 14px', background: 'rgba(255,255,255,0.04)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.08)' }}>
                  <p style={{ margin: 0, fontSize: 11, color: 'rgba(255,255,255,0.55)', lineHeight: 1.5, fontStyle: 'italic' }}>"{brain.insight}"</p>
                </div>
              )}
              {brain.initialGoal && (
                <div style={{ marginTop: 12, padding: '10px 14px', background: 'rgba(74,222,128,0.05)', borderRadius: 10, border: '1px solid rgba(74,222,128,0.12)' }}>
                  <div style={{ fontSize: 9, fontWeight: 700, color: '#4ade80', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>First goal suggested</div>
                  <p style={{ margin: 0, fontSize: 11, color: 'rgba(74,222,128,0.7)', lineHeight: 1.5 }}>{brain.initialGoal}</p>
                </div>
              )}
            </>
          )}

          {step === 2 && (
            <>
              <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-0.03em', marginBottom: 12, color: '#fff' }}>Almost there.</div>
              <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.3)', lineHeight: 1.7, marginBottom: 20 }}>
                Connect the tools your business already uses — Noctus will plug into them so your agents can take real action.
              </p>
              <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.18)', lineHeight: 1.7 }}>
                You can connect tools later from the Integrations page. Selecting them now just flags which ones to set up first.
              </p>
            </>
          )}
        </div>

        {/* Step dots */}
        <div style={{ display: 'flex', gap: 6 }}>
          {[0, 1, 2].map(i => (
            <div key={i} style={{
              height: 3, borderRadius: 2, transition: 'all 0.3s',
              background: i === step ? '#fff' : i < step ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.08)',
              width: i === step ? 20 : 8,
            }} />
          ))}
        </div>
      </div>

      {/* ── RIGHT PANEL ─────────────────────────────────────────────────────── */}
      <div style={{ flex: 1, position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: step === 0 ? 'center' : 'flex-start', padding: step === 0 ? '48px 40px' : '48px 40px 80px' }}>
          <div style={{ width: '100%', maxWidth: step === 1 ? 640 : 520 }}>

            {/* ── STEP 0: Describe your business ── */}
            {step === 0 && (
              <div className="step-enter">
                <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.03em', marginBottom: 8, color: '#fff' }}>Tell me about your business</h1>
                <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.3)', lineHeight: 1.6, marginBottom: 24 }}>
                  Describe what you do, where you operate, your services, and your current challenges. The more detail, the better your AI team will be.
                </p>

                {/* Personal info */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 5 }}>Your first name *</label>
                    <input
                      type="text"
                      placeholder="Alex"
                      value={firstName}
                      onChange={e => setFirstName(e.target.value)}
                      style={{ width: '100%', boxSizing: 'border-box', padding: '11px 13px', background: 'rgba(255,255,255,0.05)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, color: '#fff', fontSize: 13, fontFamily: 'inherit', outline: 'none' }}
                      onFocus={e => e.target.style.borderColor='rgba(255,255,255,0.3)'}
                      onBlur={e => e.target.style.borderColor='rgba(255,255,255,0.08)'}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 5 }}>Your role</label>
                    <input
                      type="text"
                      placeholder="Owner, CEO, Manager…"
                      value={role}
                      onChange={e => setRole(e.target.value)}
                      style={{ width: '100%', boxSizing: 'border-box', padding: '11px 13px', background: 'rgba(255,255,255,0.05)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, color: '#fff', fontSize: 13, fontFamily: 'inherit', outline: 'none' }}
                      onFocus={e => e.target.style.borderColor='rgba(255,255,255,0.3)'}
                      onBlur={e => e.target.style.borderColor='rgba(255,255,255,0.08)'}
                    />
                  </div>
                </div>

                <textarea
                  ref={textareaRef}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="e.g. I want to start a plumbing company in Austin. Just me to start, doing drain clearing and water heater installs. I need my first 20 customers and a way to handle leads without missing calls."
                  style={{
                    width: '100%', boxSizing: 'border-box', minHeight: 140, marginBottom: 16,
                    background: 'rgba(255,255,255,0.05)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: 14, padding: '16px', color: '#fff', fontSize: 13,
                    fontFamily: 'inherit', outline: 'none', resize: 'none', lineHeight: 1.7,
                    transition: 'border-color 0.2s',
                  }}
                  onFocus={e => { e.target.style.borderColor = 'rgba(255,255,255,0.3)'; }}
                  onBlur={e => { e.target.style.borderColor = 'rgba(255,255,255,0.08)'; }}
                  onKeyDown={e => { if (e.key === 'Enter' && e.metaKey) handleBuildBrain(); }}
                />

                <div style={{ marginBottom: 20 }}>
                  <div style={{ fontSize: 10, fontWeight: 600, color: 'rgba(255,255,255,0.2)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>Try an example</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {EXAMPLES.map((ex, i) => (
                      <button key={i} onClick={() => setDescription(ex)} style={{
                        padding: '8px 12px', borderRadius: 10, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit',
                        background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)',
                        color: 'rgba(255,255,255,0.38)', fontSize: 11, lineHeight: 1.4, transition: 'all 0.15s',
                        display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                      }}
                        onMouseOver={e => { e.currentTarget.style.borderColor='rgba(255,255,255,0.15)'; e.currentTarget.style.color='rgba(255,255,255,0.65)'; }}
                        onMouseOut={e => { e.currentTarget.style.borderColor='rgba(255,255,255,0.06)'; e.currentTarget.style.color='rgba(255,255,255,0.38)'; }}
                      >
                        {ex.slice(0, 80)}…
                      </button>
                    ))}
                  </div>
                </div>

                <button onClick={handleBuildBrain} disabled={!description.trim()} className="cta-btn" style={{ opacity: !description.trim() ? 0.35 : 1 }}>
                  <span>Build my team</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                  </svg>
                </button>
              </div>
            )}

            {/* ── STEP 1: Meet your sparks ── */}
            {step === 1 && (
              <div className="step-enter">
                <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.03em', marginBottom: 6, color: '#fff' }}>Here's what changes</h1>
                <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.3)', lineHeight: 1.6, marginBottom: 20 }}>
                  {sparks.length} bundle{sparks.length !== 1 ? 's' : ''} picked for your business — each one is a concrete result, not just a list of agents. Deselect anything that doesn't fit.
                </p>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 10, marginBottom: 20 }}>
                  {sparks.map((spark, i) => (
                    <div key={spark.id || i} style={{ animation: `tileIn 0.3s ${i * 0.06}s cubic-bezier(0.16,1,0.3,1) both` }}>
                      <SparkStyleCard
                        spark={spark}
                        selected={selectedSparks.includes(i)}
                        onClick={() => toggleSpark(i)}
                      />
                    </div>
                  ))}
                  {sparks.length === 0 && (
                    <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '40px 0', color: 'rgba(255,255,255,0.2)', fontSize: 13 }}>
                      Could not load recommendations. Your team will be set up from defaults.
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={() => setStep(0)} className="back-btn">← Back</button>
                  <button onClick={() => setStep(2)} className="cta-btn">
                    <span>Deploy {selectedSparks.length} bundle{selectedSparks.length !== 1 ? 's' : ''} →</span>
                  </button>
                </div>
              </div>
            )}

            {/* ── STEP 2: Connect tools ── */}
            {step === 2 && (
              <div className="step-enter">
                <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.03em', marginBottom: 8, color: '#fff' }}>Connect your tools</h1>
                <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.3)', lineHeight: 1.6, marginBottom: 24 }}>Which tools does your business use? We'll guide you to connect them right after.</p>

                <div style={{ marginBottom: 20 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.4)', marginBottom: 10 }}>Free to connect</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 6 }}>
                    {INTEGRATIONS.filter(i => i.free).map((int, i) => {
                      const sel = selectedTools.has(int.id);
                      return (
                        <button key={int.id} onClick={() => handleToolClick(int)} className="tool-tile" style={{ animationDelay: `${i * 0.03}s`, border: `1px solid ${sel ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.07)'}`, background: sel ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.02)' }}>
                          <ToolIconBox iconType={int.iconType} size={28} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 11, fontWeight: 600, color: sel ? '#fff' : 'rgba(255,255,255,0.5)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{int.name}</div>
                          </div>
                          {sel && <div style={{ width: 13, height: 13, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><svg width="7" height="7" viewBox="0 0 10 10" fill="none" stroke="#000" strokeWidth="2.5" strokeLinecap="round"><polyline points="1.5 5 4 7.5 8.5 2.5"/></svg></div>}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ marginBottom: 24 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.18)', marginBottom: 10 }}>Paid subscriptions</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 6, opacity: 0.7 }}>
                    {INTEGRATIONS.filter(i => !i.free).map((int, i) => {
                      const sel = selectedTools.has(int.id);
                      return (
                        <button key={int.id} onClick={() => handleToolClick(int)} className="tool-tile" style={{ animationDelay: `${(7 + i) * 0.03}s`, border: `1px solid ${sel ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.07)'}`, background: sel ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.02)' }}>
                          <ToolIconBox iconType={int.iconType} size={28} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,0.5)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{int.name}</div>
                          </div>
                          {sel && <div style={{ width: 13, height: 13, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><svg width="7" height="7" viewBox="0 0 10 10" fill="none" stroke="#000" strokeWidth="2" strokeLinecap="round"><polyline points="1.5 5 4 7.5 8.5 2.5"/></svg></div>}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={() => setStep(1)} className="back-btn">← Back</button>
                  <button onClick={handleActivate} disabled={submitting} className="cta-btn" style={{ opacity: submitting ? 0.7 : 1 }}>
                    {submitting && <div style={{ width: 13, height: 13, border: '2px solid rgba(0,0,0,0.2)', borderTopColor: '#000', borderRadius: '50%', animation: 'spin .7s linear infinite', flexShrink: 0 }} />}
                    <span>{submitting ? 'Deploying your team…' : 'Start working →'}</span>
                  </button>
                </div>
              </div>
            )}

          </div>
        </div>
      </div>

      <style>{`
        @keyframes spin    { to { transform: rotate(360deg) } }
        @keyframes stepIn  { from { opacity:0; transform:translateY(16px) } to { opacity:1; transform:translateY(0) } }
        @keyframes tileIn  { from { opacity:0; transform:translateY(8px)  } to { opacity:1; transform:translateY(0) } }
        .step-enter { animation: stepIn 0.35s cubic-bezier(0.16,1,0.3,1) both; }
        .tool-tile  { display:flex; align-items:center; gap:8px; padding:10px 11px; border-radius:10px; cursor:pointer; font-family:inherit; transition:all 0.2s; animation:tileIn 0.3s cubic-bezier(0.16,1,0.3,1) both; }
        .cta-btn    { flex:1; display:flex; align-items:center; justify-content:center; gap:8px; padding:13px 20px; border-radius:12px; border:none; cursor:pointer; font-family:inherit; font-size:13px; font-weight:700; color:#000; background:#fff; transition:opacity 0.2s,transform 0.15s; }
        .cta-btn:hover:not(:disabled) { transform:translateY(-1px); opacity:0.92; }
        .back-btn   { padding:13px 18px; border-radius:12px; border:1px solid rgba(255,255,255,0.1); background:rgba(255,255,255,0.05); backdrop-filter:blur(10px); -webkit-backdrop-filter:blur(10px); color:rgba(255,255,255,0.45); cursor:pointer; font-family:inherit; font-size:13px; font-weight:500; transition:all 0.15s; white-space:nowrap; }
        .back-btn:hover { border-color:rgba(255,255,255,0.2); color:rgba(255,255,255,0.8); }
        ::-webkit-scrollbar { width:4px; } ::-webkit-scrollbar-track { background:transparent; } ::-webkit-scrollbar-thumb { background:rgba(255,255,255,0.08); border-radius:2px; }
      `}</style>
    </div>
  );
}

function InfoRow({ label, value }) {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
      <span style={{ fontSize: 10, fontWeight: 600, color: 'rgba(255,255,255,0.2)', textTransform: 'uppercase', letterSpacing: '0.05em', paddingTop: 1, minWidth: 80, flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)', lineHeight: 1.4 }}>{value}</span>
    </div>
  );
}
