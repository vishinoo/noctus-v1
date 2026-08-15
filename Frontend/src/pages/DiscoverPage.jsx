import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import { CAT_THEME, DEFAULT_THEME, AgentSvgIcon } from '../lib/agentIcons.jsx';
import toast from 'react-hot-toast';

const CATEGORIES = [
  'All','Sales','Communication','Finance','Marketing','Support',
  'E-Commerce','Reputation','HR','Analytics','Strategy','Scheduling',
  'Content','Operations','CX','Healthcare','Legal','Real Estate',
  'Trades','Fitness','Insurance','Research','Productivity','Engineering',
  'Food','Consulting','SaaS',
];

const ACTION_CHIP = {
  email:        'Gmail',
  calendar:     'Calendar',
  crm:          'HubSpot',
  sms:          'SMS',
  slack:        'Slack',
  sheets:       'Sheets',
  shopify:      'Shopify',
  scrape:       'Web',
  save_contact: 'Contacts',
  escalate:     'Human',
  wait:         'Delay',
  generic:      'API',
};
const TRIGGER_CHIP = {
  missed_call:              'Missed Call',
  inbound_voice:            'Inbound Call',
  inbound_message:          'SMS',
  email_received:           'Email',
  cron:                     'Schedule',
  shopify_cart_abandoned:   'Shopify',
  shopify_order_delivered:  'Shopify',
  webhook:                  'Webhook',
};

function getChips(agent) {
  const nodes = agent.workflow?.nodes || [];
  const seen  = new Set();
  const chips = [];

  const trigger = nodes.find(n => n.type === 'trigger');
  if (trigger) {
    const lbl = TRIGGER_CHIP[trigger.triggerType] || 'Trigger';
    if (!seen.has(lbl)) { seen.add(lbl); chips.push(lbl); }
  }
  for (const n of nodes.filter(n => n.type === 'action')) {
    const lbl = ACTION_CHIP[n.actionType] || null;
    if (lbl && !seen.has(lbl)) { seen.add(lbl); chips.push(lbl); }
    if (chips.length >= 3) break;
  }
  if (nodes.some(n => n.type === 'ai') && !seen.has('AI') && chips.length < 3) chips.push('AI');
  return chips.slice(0, 3);
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function DiscoverPage() {
  const [agents,    setAgents]    = useState([]);
  const [sparks,    setSparks]    = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [search,    setSearch]    = useState('');
  const [category,  setCategory]  = useState('All');
  const [soloOnly,  setSoloOnly]  = useState(false);
  const [activeTab, setActiveTab] = useState('agents');
  const [canScrollLeft,  setCanScrollLeft]  = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const navigate = useNavigate();
  const catRefs = useRef({});
  const catScrollRef = useRef(null);

  useEffect(() => { load(); }, [search, category, soloOnly]);

  function updateCatScrollState() {
    const el = catScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }

  useEffect(() => {
    updateCatScrollState();
    window.addEventListener('resize', updateCatScrollState);
    return () => window.removeEventListener('resize', updateCatScrollState);
  }, []);

  function pageCategoryScroll(dir) {
    catScrollRef.current?.scrollBy({ left: dir * 180, behavior: 'smooth' });
  }

  async function load() {
    setLoading(true);
    try {
      const params = {};
      if (search)              params.search   = search;
      if (category !== 'All') params.category = category;
      if (soloOnly)            params.tag      = 'solo';
      const [agentRes, sparkRes] = await Promise.allSettled([
        api.get('/agents/marketplace', { params }),
        api.get('/agents/sparks'),
      ]);
      if (agentRes.status === 'fulfilled') setAgents(agentRes.value.data.agents || []);
      if (sparkRes.status === 'fulfilled') setSparks(sparkRes.value.data.sparks || []);
    } catch {}
    finally { setLoading(false); }
  }

  const visibleSparks = sparks.filter(s => {
    if (soloOnly && !(s.tags || []).some(t => t.toLowerCase() === 'solo')) return false;
    if (search) return (
      s.title.toLowerCase().includes(search.toLowerCase()) ||
      s.description.toLowerCase().includes(search.toLowerCase()) ||
      (s.tags || []).some(t => t.toLowerCase().includes(search.toLowerCase()))
    );
    if (category !== 'All') return s.category === category || (s.tags || []).some(t => t.toLowerCase().includes(category.toLowerCase()));
    return true;
  });

  async function installSpark(spark) {
    toast.loading(`Adding ${spark.title} to your team…`, { id: 'spark-install' });
    try {
      const { data } = await api.post(`/agents/install-spark/${spark.id}`);
      toast.dismiss('spark-install');
      const n = data.newInstalls || 0;
      toast.success(n > 0 ? `${spark.title} — ${n} workers added` : `${spark.title} already in your team`);
      if (data.planCapNote) toast(data.planCapNote, { duration: 6000 });
      navigate('/my-agents');
    } catch (err) {
      toast.dismiss('spark-install');
      toast.error('Installation failed — check your connection');
    }
  }

  function openAgent(agent) {
    navigate(`/discover/${agent.id}`, { state: { agent } });
  }
  function openSpark(spark) {
    navigate(`/discover/spark/${spark.id}`, { state: { spark } });
  }

  // Sparks pinned to top of agents tab when filtering a specific category
  const pinnedSparks = category !== 'All' ? visibleSparks : [];

  return (
    <div className="page-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: '#000' }}>

      {/* Header */}
      <div style={{ padding: '14px 20px 10px', borderBottom: '1px solid #1a1a1a', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div>
            <h1 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Discover</h1>
            <div style={{ fontSize: 11, color: '#555', marginTop: 2 }}>Agents and Spark bundles for your business</div>
          </div>
        </div>

        {/* Search */}
        <div style={{ position: 'relative', maxWidth: 380, marginBottom: 10 }}>
          <svg style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#444', pointerEvents: 'none' }}
            width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="8.5" cy="8.5" r="5"/><path d="M15 15l-3-3" strokeLinecap="round"/>
          </svg>
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search agents and sparks…"
            style={{ width: '100%', background: '#0a0a0a', border: '1px solid #1a1a1a', borderRadius: 20,
              padding: '7px 14px 7px 34px', color: '#fff', fontSize: 12, outline: 'none',
              fontFamily: 'inherit', boxSizing: 'border-box' }}
            onFocus={e => e.target.style.borderColor='#333'}
            onBlur={e => e.target.style.borderColor='#1a1a1a'} />
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
          {[
            { id: 'agents', label: 'Agents', count: agents.length },
            { id: 'sparks', label: 'Sparks', count: visibleSparks.length, badge: 'AI bundles' },
          ].map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '6px 14px', borderRadius: 20, fontSize: 12, fontWeight: 600,
              background: activeTab === tab.id ? '#fff' : 'transparent',
              color: activeTab === tab.id ? '#000' : 'rgba(255,255,255,0.45)',
              border: activeTab === tab.id ? 'none' : '1px solid #222',
              cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.15s',
            }}>
              {tab.label}
              {tab.count > 0 && (
                <span style={{ fontSize: 10, fontWeight: 600, opacity: 0.6 }}>({tab.count})</span>
              )}
              {tab.badge && (
                <span style={{
                  fontSize: 8, fontWeight: 700, padding: '1px 5px', borderRadius: 4,
                  background: activeTab === tab.id ? 'rgba(0,0,0,0.1)' : 'rgba(91,138,255,0.15)',
                  color: activeTab === tab.id ? '#444' : '#5B8AFF',
                  textTransform: 'uppercase', letterSpacing: '0.04em',
                }}>{tab.badge}</span>
              )}
            </button>
          ))}
        </div>

        {/* Category bar — "All" pinned outside the scroll, rest snaps with haptic-style feedback */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            onClick={() => setCategory('All')}
            className="cat-pill"
            style={{
              flexShrink: 0, fontSize: 11, padding: '5px 12px', borderRadius: 20,
              fontFamily: 'inherit', cursor: 'pointer',
              fontWeight: category === 'All' ? 600 : 500,
              border: `1px solid ${category === 'All' ? '#fff' : '#1a1a1a'}`,
              background: category === 'All' ? '#fff' : 'transparent',
              color: category === 'All' ? '#000' : 'rgba(255,255,255,0.45)',
            }}
          >All</button>

          <button
            onClick={() => setSoloOnly(v => !v)}
            className="cat-pill"
            title="Built specifically for one-person businesses and freelancers"
            style={{
              flexShrink: 0, fontSize: 11, padding: '5px 12px', borderRadius: 20,
              fontFamily: 'inherit', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5,
              fontWeight: soloOnly ? 600 : 500,
              border: `1px solid ${soloOnly ? 'rgba(76,217,122,0.4)' : '#1a1a1a'}`,
              background: soloOnly ? 'rgba(76,217,122,0.12)' : 'transparent',
              color: soloOnly ? '#4cd97a' : 'rgba(255,255,255,0.45)',
            }}
          >🌱 Solopreneur</button>

          <div style={{ width: 1, height: 16, background: '#1a1a1a', flexShrink: 0 }} />

          <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
            {canScrollLeft && (
              <>
                <div className="cat-fade cat-fade-left" />
                <button className="cat-nav cat-nav-left" onClick={() => pageCategoryScroll(-1)} aria-label="Scroll categories left">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M15 18l-6-6 6-6"/></svg>
                </button>
              </>
            )}
            <div
              ref={catScrollRef}
              onScroll={updateCatScrollState}
              className="cat-scroll"
              style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2, scrollSnapType: 'x proximity' }}
            >
              {CATEGORIES.filter(c => c !== 'All').map(c => (
                <button
                  key={c}
                  ref={el => catRefs.current[c] = el}
                  className="cat-pill"
                  onClick={() => { setCategory(c); catRefs.current[c]?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }}
                  style={{
                    flexShrink: 0, fontSize: 11, padding: '5px 12px', borderRadius: 20, scrollSnapAlign: 'start',
                    fontFamily: 'inherit', cursor: 'pointer',
                    fontWeight: category === c ? 600 : 500,
                    border: `1px solid ${category === c ? '#fff' : '#1a1a1a'}`,
                    background: category === c ? '#fff' : 'transparent',
                    color: category === c ? '#000' : 'rgba(255,255,255,0.45)',
                  }}
                >{c}</button>
              ))}
            </div>
            {canScrollRight && (
              <>
                <div className="cat-fade cat-fade-right" />
                <button className="cat-nav cat-nav-right" onClick={() => pageCategoryScroll(1)} aria-label="Scroll categories right">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M9 18l6-6-6-6"/></svg>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Main scrollable area */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 16px' }}>
        {loading ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 160 }}>
            <div style={{ width: 20, height: 20, border: '2px solid #1a1a1a', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
          </div>
        ) : activeTab === 'agents' ? (
          <>
            {/* Category Sparks pinned at top when filtering specific category */}
            {pinnedSparks.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="#5B8AFF"><path d="M13 2L3 14h9l-2 8L21 10h-9z"/></svg>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#fff' }}>{category} Sparks</span>
                  <span style={{ fontSize: 9, padding: '2px 6px', borderRadius: 4, background: 'rgba(91,138,255,0.1)', color: '#5B8AFF', border: '1px solid rgba(91,138,255,0.2)', fontWeight: 700 }}>BUNDLES</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 10, marginBottom: 16 }}>
                  {pinnedSparks.slice(0, 4).map((spark, idx) => (
                    <SparkCard key={spark.id} spark={spark} idx={idx}
                      onInstall={() => installSpark(spark)} onViewDetails={() => openSpark(spark)} />
                  ))}
                </div>
                <div style={{ height: 1, background: '#1a1a1a', marginBottom: 14 }} />
              </div>
            )}

            {/* Agent grid */}
            {agents.length === 0 ? (
              <EmptyState icon="search" message="No agents found" sub="Try a different search or category" />
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 10 }}>
                {agents.map((agent, idx) => (
                  <AgentCard key={agent.id} agent={agent} onClick={() => openAgent(agent)}
                    style={{ opacity: 0, animation: `cardIn 0.22s ease ${Math.min(idx * 0.025, 0.4)}s forwards` }} />
                ))}
              </div>
            )}
          </>
        ) : (
          /* Sparks tab */
          visibleSparks.length === 0 ? (
            <EmptyState icon="spark" message="No sparks found" sub="Try a different category" />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 10 }}>
              {visibleSparks.map((spark, idx) => (
                <SparkCard key={spark.id} spark={spark} idx={idx}
                  onInstall={() => installSpark(spark)} onViewDetails={() => openSpark(spark)} />
              ))}
            </div>
          )
        )}
      </div>

      <style>{`
        @keyframes spin   { to { transform: rotate(360deg) } }
        @keyframes cardIn { from { opacity:0; transform:translateY(8px) } to { opacity:1; transform:translateY(0) } }
        .cat-pill { transition: transform 0.08s ease, border-color 0.15s, background 0.15s, color 0.15s; }
        .cat-pill:active { transform: scale(0.92); }
        .cat-scroll { scrollbar-width: none; -ms-overflow-style: none; }
        .cat-scroll::-webkit-scrollbar { display: none; }
        .cat-fade { position: absolute; top: 0; bottom: 2px; width: 28px; pointer-events: none; z-index: 1; }
        .cat-fade-left  { left: 0;  background: linear-gradient(90deg, #000 10%, transparent); }
        .cat-fade-right { right: 0; background: linear-gradient(270deg, #000 10%, transparent); }
        .cat-nav {
          position: absolute; top: 50%; transform: translateY(-50%); z-index: 2;
          width: 20px; height: 20px; border-radius: 50%; border: 1px solid #222;
          background: #0a0a0a; color: rgba(255,255,255,0.6); display: flex; align-items: center; justify-content: center;
          cursor: pointer; transition: transform 0.08s ease, background 0.15s, color 0.15s;
        }
        .cat-nav:hover { background: #161616; color: #fff; }
        .cat-nav:active { transform: translateY(-50%) scale(0.85); }
        .cat-nav-left  { left: 2px; }
        .cat-nav-right { right: 2px; }
      `}</style>
    </div>
  );
}

// ── Spark card — same compact format as AgentCard ────────────────────────────
function SparkCard({ spark, idx, onInstall, onViewDetails }) {
  const [installing, setInstalling] = useState(false);
  const th = CAT_THEME[spark.category] || DEFAULT_THEME;
  const workerCount = spark.agentIds?.length || 0;
  const headerBg = `linear-gradient(${th.g})`;

  const BINDING_CHIP = {
    email: 'Gmail', phone: 'SMS', calendar: 'Calendar', crm: 'CRM',
    sheets: 'Sheets', slack: 'Slack', social_accounts: 'Social',
    accounting: 'QuickBooks', shopify: 'Shopify',
  };
  const chips = (() => {
    const raw = (spark.requiredBindings || []).map(b => BINDING_CHIP[b]).filter(Boolean);
    if (raw.length) return raw.slice(0, 3);
    return (spark.tags || []).slice(0, 3).map(t => t.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()));
  })();

  async function handleInstall(e) {
    e.stopPropagation();
    setInstalling(true);
    try { await onInstall(); } finally { setInstalling(false); }
  }

  return (
    <div
      onClick={onViewDetails}
      style={{
        background: '#0a0a0a', border: '1px solid #1a1a1a', borderRadius: 14,
        overflow: 'hidden', cursor: 'pointer',
        transition: 'border-color 0.15s, transform 0.15s, box-shadow 0.15s',
        display: 'flex', flexDirection: 'column',
        opacity: 0, animation: `cardIn 0.22s ease ${Math.min(idx * 0.025, 0.4)}s forwards`,
      }}
      onMouseOver={e => {
        e.currentTarget.style.borderColor = '#2e2e2e';
        e.currentTarget.style.transform = 'translateY(-2px)';
        e.currentTarget.style.boxShadow = '0 10px 28px rgba(0,0,0,0.6)';
      }}
      onMouseOut={e => {
        e.currentTarget.style.borderColor = '#1a1a1a';
        e.currentTarget.style.transform = 'none';
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      {/* Gradient header — identical proportions to AgentCard */}
      <div style={{ position: 'relative', height: 110, background: headerBg, flexShrink: 0 }}>
        {/* Category watermark */}
        <svg style={{ position: 'absolute', right: -10, bottom: -10, opacity: 0.07, pointerEvents: 'none' }}
          width="120" height="120" viewBox="0 0 24 24" fill="none"
          stroke="#fff" strokeWidth="0.8" strokeLinecap="round" strokeLinejoin="round">
          <path d={th.p} />
        </svg>

        {/* Category pill — top left */}
        <span style={{
          position: 'absolute', top: 10, left: 10,
          fontSize: 9, fontWeight: 700, padding: '3px 8px', borderRadius: 6,
          background: 'rgba(0,0,0,0.45)', color: 'rgba(255,255,255,0.7)',
          textTransform: 'uppercase', letterSpacing: '0.06em', backdropFilter: 'blur(4px)',
        }}>{spark.category}</span>

        {/* Worker count — top right (mirrors price pill) */}
        <span style={{
          position: 'absolute', top: 10, right: 10,
          fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 6,
          background: 'rgba(91,138,255,0.18)', color: 'rgba(91,138,255,0.9)',
          border: '1px solid rgba(91,138,255,0.22)',
          backdropFilter: 'blur(4px)',
        }}>{workerCount} workers</span>

        {/* Icon — bottom left */}
        <div style={{
          position: 'absolute', bottom: 10, left: 12,
          width: 36, height: 36, borderRadius: 10,
          background: 'rgba(0,0,0,0.3)', backdropFilter: 'blur(8px)',
          border: '1px solid rgba(255,255,255,0.15)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: 'rgba(255,255,255,0.95)',
        }}>
          <AgentSvgIcon agentId={spark.id} category={spark.category} size={18} />
        </div>

        {/* Setup time — bottom right */}
        {spark.estimatedSetupTime && (
          <span style={{
            position: 'absolute', bottom: 10, right: 12,
            fontSize: 9, fontWeight: 600, color: 'rgba(255,255,255,0.55)',
            background: 'rgba(0,0,0,0.3)', backdropFilter: 'blur(4px)',
            padding: '3px 7px', borderRadius: 5,
          }}>{spark.estimatedSetupTime}</span>
        )}
      </div>

      {/* Body — identical layout to AgentCard */}
      <div style={{ padding: '11px 13px 12px', display: 'flex', flexDirection: 'column', flex: 1 }}>
        <div style={{
          fontSize: 12, fontWeight: 700, color: '#f8fafc',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          marginBottom: 4,
        }}>{spark.title}</div>

        <div style={{
          fontSize: 10, color: '#555', lineHeight: 1.5,
          overflow: 'hidden', display: '-webkit-box',
          WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
          flex: 1, marginBottom: 8,
        }}>{spark.description}</div>

        {spark.kpiLabels?.length > 0 && (
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>
            {spark.kpiLabels.slice(0, 2).map(kpi => (
              <span key={kpi} style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 8.5, fontWeight: 700, color: '#4cd97a' }}>
                <svg width="7" height="7" viewBox="0 0 24 24" fill="none" stroke="#4cd97a" strokeWidth="3" strokeLinecap="round"><path d="M23 6l-9.5 9.5-5-5L1 18"/><path d="M17 6h6v6"/></svg>
                {kpi}
              </span>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'nowrap', overflow: 'hidden', minWidth: 0 }}>
            {chips.length > 0 ? chips.map(chip => (
              <span key={chip} style={{
                fontSize: 9, fontWeight: 600, padding: '3px 7px', borderRadius: 5,
                background: '#111', border: '1px solid #222', color: '#666',
                whiteSpace: 'nowrap', letterSpacing: '0.02em',
              }}>{chip}</span>
            )) : (
              <span style={{ fontSize: 9, fontWeight: 600, padding: '3px 7px', borderRadius: 5, background: '#111', border: '1px solid #222', color: '#444' }}>AI Bundle</span>
            )}
          </div>
          <button
            onClick={handleInstall}
            disabled={installing}
            style={{
              width: 22, height: 22, borderRadius: 6, flexShrink: 0,
              background: '#141414', border: '1px solid #222',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#555', cursor: installing ? 'not-allowed' : 'pointer',
              transition: 'all 0.15s',
            }}
            onMouseOver={e => { if (!installing) { e.currentTarget.style.background='rgba(91,138,255,0.08)'; e.currentTarget.style.borderColor='rgba(91,138,255,0.3)'; e.currentTarget.style.color='#5B8AFF'; } }}
            onMouseOut={e => { if (!installing) { e.currentTarget.style.background='#141414'; e.currentTarget.style.borderColor='#222'; e.currentTarget.style.color='#555'; } }}
          >
            {installing
              ? <div style={{ width: 8, height: 8, border: '1.5px solid rgba(91,138,255,0.3)', borderTopColor: '#5B8AFF', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
              : <svg width="10" height="10" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M5 10h10M13 7l3 3-3 3"/></svg>
            }
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Agent card ────────────────────────────────────────────────────────────────
function AgentCard({ agent, onClick, style }) {
  const th       = CAT_THEME[agent.category] || DEFAULT_THEME;
  const headerBg = agent.gradient
    ? `linear-gradient(135deg, ${agent.gradient[0]}, ${agent.gradient[1]})`
    : `linear-gradient(${th.g})`;

  const chips     = getChips(agent);
  const nodeCount = agent.workflow?.nodes?.length || 0;
  const isFree    = !agent.price || agent.price === 0;

  return (
    <div
      onClick={onClick}
      style={{
        background: '#0a0a0a', border: '1px solid #1a1a1a', borderRadius: 14,
        overflow: 'hidden', cursor: 'pointer',
        transition: 'border-color 0.15s, transform 0.15s, box-shadow 0.15s',
        display: 'flex', flexDirection: 'column',
        ...style,
      }}
      onMouseOver={e => {
        e.currentTarget.style.borderColor  = '#2e2e2e';
        e.currentTarget.style.transform    = 'translateY(-2px)';
        e.currentTarget.style.boxShadow   = '0 10px 28px rgba(0,0,0,0.6)';
      }}
      onMouseOut={e => {
        e.currentTarget.style.borderColor  = '#1a1a1a';
        e.currentTarget.style.transform    = 'none';
        e.currentTarget.style.boxShadow   = 'none';
      }}
    >
      {/* Gradient header */}
      <div style={{ position: 'relative', height: 110, background: headerBg, flexShrink: 0 }}>
        <svg style={{ position: 'absolute', right: -10, bottom: -10, opacity: 0.07, pointerEvents: 'none' }}
          width="120" height="120" viewBox="0 0 24 24" fill="none"
          stroke="#fff" strokeWidth="0.8" strokeLinecap="round" strokeLinejoin="round">
          <path d={th.p} />
        </svg>

        <span style={{
          position: 'absolute', top: 10, left: 10,
          fontSize: 9, fontWeight: 700, padding: '3px 8px', borderRadius: 6,
          background: 'rgba(0,0,0,0.45)', color: 'rgba(255,255,255,0.7)',
          textTransform: 'uppercase', letterSpacing: '0.06em', backdropFilter: 'blur(4px)',
        }}>{agent.category}</span>

        <span style={{
          position: 'absolute', top: 10, right: 10,
          fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 6,
          background: isFree ? 'rgba(34,197,94,0.18)' : 'rgba(0,0,0,0.45)',
          color: isFree ? '#4ade80' : 'rgba(255,255,255,0.8)',
          border: isFree ? '1px solid rgba(34,197,94,0.25)' : 'none',
          backdropFilter: 'blur(4px)',
        }}>
          {isFree ? 'Free' : `$${agent.price}/run`}
        </span>

        <div style={{
          position: 'absolute', bottom: 10, left: 12,
          width: 36, height: 36, borderRadius: 10,
          background: 'rgba(0,0,0,0.3)', backdropFilter: 'blur(8px)',
          border: '1px solid rgba(255,255,255,0.15)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: 'rgba(255,255,255,0.95)',
        }}>
          <AgentSvgIcon agentId={agent.id} category={agent.category} size={18} />
        </div>

        {nodeCount > 0 && (
          <span style={{
            position: 'absolute', bottom: 10, right: 12,
            fontSize: 9, fontWeight: 600, color: 'rgba(255,255,255,0.55)',
            background: 'rgba(0,0,0,0.3)', backdropFilter: 'blur(4px)',
            padding: '3px 7px', borderRadius: 5,
          }}>{nodeCount} steps</span>
        )}
      </div>

      {/* Body */}
      <div style={{ padding: '11px 13px 12px', display: 'flex', flexDirection: 'column', flex: 1 }}>
        <div style={{
          fontSize: 12, fontWeight: 700, color: '#f8fafc',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          marginBottom: 4,
        }}>{agent.title}</div>

        <div style={{
          fontSize: 10, color: '#555', lineHeight: 1.5,
          overflow: 'hidden', display: '-webkit-box',
          WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
          flex: 1, marginBottom: 10,
        }}>{agent.description}</div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'nowrap', overflow: 'hidden', minWidth: 0 }}>
            {chips.length > 0 ? chips.map(chip => (
              <span key={chip} style={{
                fontSize: 9, fontWeight: 600, padding: '3px 7px', borderRadius: 5,
                background: '#111', border: '1px solid #222', color: '#666',
                whiteSpace: 'nowrap', letterSpacing: '0.02em',
              }}>{chip}</span>
            )) : (
              <span style={{ fontSize: 9, fontWeight: 600, padding: '3px 7px', borderRadius: 5, background: '#111', border: '1px solid #222', color: '#444' }}>Automation</span>
            )}
          </div>
          <div style={{
            width: 22, height: 22, borderRadius: 6, flexShrink: 0,
            background: '#141414', border: '1px solid #222',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#555', transition: 'all 0.15s',
          }}
            onMouseOver={e => { e.currentTarget.style.background='#1e1e1e'; e.currentTarget.style.borderColor='#333'; e.currentTarget.style.color='#aaa'; }}
            onMouseOut={e => { e.currentTarget.style.background='#141414'; e.currentTarget.style.borderColor='#222'; e.currentTarget.style.color='#555'; }}>
            <svg width="10" height="10" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M5 10h10M13 7l3 3-3 3"/>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Empty state ───────────────────────────────────────────────────────────────
function EmptyState({ icon, message, sub }) {
  return (
    <div style={{ textAlign: 'center', padding: '64px 0', color: '#555' }}>
      <div style={{ width: 48, height: 48, borderRadius: 14, border: '1px solid #1a1a1a', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px', color: '#333' }}>
        {icon === 'spark' ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L3 14h9l-2 8L21 10h-9z"/></svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="8.5" cy="8.5" r="5"/><path d="M15 15l-3-3" strokeLinecap="round"/></svg>
        )}
      </div>
      <p style={{ fontSize: 13, margin: '0 0 4px', color: '#666' }}>{message}</p>
      {sub && <p style={{ fontSize: 11, color: '#333', margin: 0 }}>{sub}</p>}
    </div>
  );
}
