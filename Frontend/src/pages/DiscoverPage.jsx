import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import { CAT_THEME, DEFAULT_THEME, AgentSvgIcon } from '../lib/agentIcons.jsx';
import { getChips } from '../lib/sparkDisplay.js';
import AgentGlyph from '../lib/agentGlyph.jsx';
import toast from 'react-hot-toast';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';

// Only categories the catalog actually has agents in, ordered by how many.
// The old list carried 14 chips that matched nothing — HR, Healthcare, Legal,
// Real Estate, Trades, Fitness, Insurance, Engineering, Food, Consulting,
// SaaS, Scheduling — every one of them a filter that returned an empty grid.
// Reputation, Communication and Analytics are dropped too: one live agent
// each, and all three stay reachable from All and from search.
const CATEGORIES = [
  'All','Solopreneur','Marketing','Finance','Operations','E-Commerce',
  'Strategy','Sales','CX','Support','Research','Productivity','Content',
];

const hiddenNote = {
  display: 'block', width: '100%', marginTop: 14, padding: '10px 0',
  background: 'none', border: 'none', cursor: 'pointer',
  fontSize: 11, color: 'rgba(255,255,255,0.32)', fontFamily: 'inherit',
  textAlign: 'center', transition: 'color 0.15s',
};

// ── Main page ─────────────────────────────────────────────────────────────────
export default function DiscoverPage() {
  const [agents,    setAgents]    = useState([]);
  const [starters,  setStarters]  = useState([]);
  const [hiring,    setHiring]    = useState(null);
  // Template ids already on the user's team. Discover is a catalog of what you
  // *could* hire, so anything already hired is filtered out of it.
  const [ownedIds,  setOwnedIds]  = useState(() => new Set());
  const [loading,   setLoading]   = useState(true);
  const [search,    setSearch]    = useState('');
  const [category,  setCategory]  = useState('All');
  const [activeTab, setActiveTab] = useState('agents');
  const [canScrollLeft,  setCanScrollLeft]  = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const navigate = useNavigate();
  const catRefs = useRef({});
  const catScrollRef = useRef(null);
  const loadSeq = useRef(0);

  useEffect(() => { load(); }, [search, category]);

  // Indy can hire an agent or install a tool without leaving this page —
  // without this the newly-hired workers would sit in the catalog until a
  // manual refresh, which is exactly what the filter is meant to prevent.
  useEffect(() => {
    const onChange = () => load();
    window.addEventListener('noctus:agents-changed', onChange);
    return () => window.removeEventListener('noctus:agents-changed', onChange);
  }, [search, category]);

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
    // Every keystroke re-triggers this via the effect above with no debounce,
    // so an earlier (shorter) query's response can resolve after a later
    // one's and overwrite fresher results with stale ones. Tag each call with
    // a sequence number and only commit state if it's still the latest.
    const seq = ++loadSeq.current;
    setLoading(true);
    try {
      const params = {};
      if (search) params.search = search;
      if (category === 'Solopreneur') params.tag = 'solopreneur';
      else if (category !== 'All') params.category = category;
      const [agentRes, starterRes, mineRes] = await Promise.allSettled([
        api.get('/agents/marketplace', { params }),
        api.get('/workers/starters'),
        // Discover is browsable signed-out (guest browsing), where this 401s.
        // A rejected promise just means "owns nothing", which is correct.
        api.get('/agents/my'),
      ]);
      if (seq !== loadSeq.current) return; // a newer request has since started
      if (agentRes.status === 'fulfilled') setAgents(agentRes.value.data.agents || []);
      if (starterRes.status === 'fulfilled') setStarters(starterRes.value.data.starters || []);
      setOwnedIds(mineRes.status === 'fulfilled'
        ? new Set((mineRes.value.data.agents || []).map(a => a.agentId).filter(Boolean))
        : new Set());
    } catch {}
    finally { if (seq === loadSeq.current) setLoading(false); }
  }

  // An installed agent's `agentId` is the marketplace template's `id`.
  const visibleAgents = agents.filter(a => !ownedIds.has(a.id));
  const hiddenAgentCount = agents.length - visibleAgents.length;


  // Discover's second tab hires a worker rather than installing a bundle.
  // Sparks used to install several workflows at once; a starter puts someone
  // on the team who already knows the job and can reach the right tools.
  async function hireStarter(starter) {
    setHiring(starter.id);
    try {
      const { data } = await api.post('/workers', { starterId: starter.id });
      toast.success(`${data.worker.name} is on the team`);
      navigate(`/my-agents/${data.worker.workerId}`);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not hire that agent');
    } finally { setHiring(null); }
  }

  function openAgent(agent) {
    navigate(`/discover/${agent.id}`, { state: { agent } });
  }

  return (
    <div className="page-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', position: 'relative', background: BG_GRADIENT }}>
      <NightSky />

      {/* Header */}
      <div style={{ padding: '14px 20px 10px', borderBottom: '1px solid #1a1a1a', flexShrink: 0, position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div>
            <h1 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: GT.text }}>Discover</h1>
            <div style={{ fontSize: 11, color: GT.sub, marginTop: 2 }}>Tools and ready-made agents for your business</div>
          </div>
        </div>

        {/* Search */}
        <div style={{ position: 'relative', maxWidth: 380, marginBottom: 10 }}>
          <svg style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--n-on-surface-30)', pointerEvents: 'none' }}
            width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="8.5" cy="8.5" r="5"/><path d="M15 15l-3-3" strokeLinecap="round"/>
          </svg>
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search tools…"
            style={{ width: '100%', background: GT.glass, border: `1px solid ${GT.glassLine}`, borderRadius: 20,
              padding: '7px 14px 7px 34px', color: 'var(--n-on-surface)', fontSize: 12, outline: 'none',
              fontFamily: 'inherit', boxSizing: 'border-box' }}
            onFocus={e => e.target.style.borderColor=GT.glassLineHover}
            onBlur={e => e.target.style.borderColor=GT.glassLine} />
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
          {[
            { id: 'agents', label: 'Tools', count: agents.length },
            { id: 'sparks', label: 'Agents', count: starters.length, badge: 'ready to hire' },
          ].map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '6px 14px', borderRadius: 20, fontSize: 12, fontWeight: 600,
              background: activeTab === tab.id ? 'var(--n-cta-bg)' : 'transparent',
              color: activeTab === tab.id ? 'var(--n-cta-fg)' : 'var(--n-on-surface-45)',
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
                  color: activeTab === tab.id ? 'var(--n-ink-7)' : '#5B8AFF',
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
              border: `1px solid ${category === 'All' ? '#fff' : 'var(--n-border)'}`,
              background: category === 'All' ? 'var(--n-cta-bg)' : 'transparent',
              color: category === 'All' ? 'var(--n-cta-fg)' : 'var(--n-on-surface-45)',
            }}
          >All</button>

          <div style={{ width: 1, height: 16, background: 'var(--n-border)', flexShrink: 0 }} />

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
                  title={c === 'Solopreneur' ? 'Built specifically for one-person businesses and freelancers' : undefined}
                  onClick={() => { setCategory(c); catRefs.current[c]?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }}
                  style={{
                    flexShrink: 0, fontSize: 11, padding: '5px 12px', borderRadius: 20, scrollSnapAlign: 'start',
                    fontFamily: 'inherit', cursor: 'pointer',
                    fontWeight: category === c ? 600 : 500,
                    border: `1px solid ${category === c ? '#fff' : 'var(--n-border)'}`,
                    background: category === c ? 'var(--n-cta-bg)' : 'transparent',
                    color: category === c ? 'var(--n-cta-fg)' : 'var(--n-on-surface-45)',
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
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 16px', position: 'relative', zIndex: 1 }}>
        {loading ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 160 }}>
            <div style={{ width: 20, height: 20, border: '2px solid #1a1a1a', borderTopColor: 'var(--n-on-surface)', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
          </div>
        ) : activeTab === 'agents' ? (
          <>
            {/* Tools tab shows only tools. The tab id stays 'agents': it keys
                off the same catalog the backend still calls agents, and
                renaming it would touch the fetch, the filters and the deep
                links for a label change. */}
            {visibleAgents.length === 0 ? (
              <EmptyState icon="search"
                message={hiddenAgentCount > 0 ? 'Nothing new here' : 'No tools found'}
                sub={hiddenAgentCount > 0
                  ? 'Every match is already on your team'
                  : 'Try a different search or category'} />
            ) : (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 10 }}>
                  {visibleAgents.map((agent, idx) => (
                    <AgentCard key={agent.id} agent={agent} onClick={() => openAgent(agent)}
                      style={{ opacity: 0, animation: `cardIn 0.22s ease ${Math.min(idx * 0.025, 0.4)}s forwards` }} />
                  ))}
                </div>
                {/* Without this the catalog just silently shrinks and it looks
                    like results went missing. */}
                {hiddenAgentCount > 0 && (
                  <button onClick={() => navigate('/skills')} style={hiddenNote}
                    onMouseOver={e => e.currentTarget.style.color = 'rgba(255,255,255,0.6)'}
                    onMouseOut={e => e.currentTarget.style.color = 'rgba(255,255,255,0.32)'}>
                    {hiddenAgentCount} already on your team — hidden · View team →
                  </button>
                )}
              </>
            )}
          </>
        ) : (
          /* Agents tab — ready-made workers you hire in one click. Not
             filtered by the category pills: those describe tools, and a
             starter spans several of them. */
          starters.length === 0 ? (
            <EmptyState icon="spark" message="No starter agents" sub="Try again in a moment" />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(320px,1fr))', gap: 12 }}>
              {starters.map((st, idx) => (
                <StarterCard key={st.id} starter={st} idx={idx}
                  hiring={hiring === st.id} onHire={() => hireStarter(st)} />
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

// ── Starter agent card ───────────────────────────────────────────────────────
function StarterCard({ starter, idx, onHire, hiring }) {
  return (
    <div style={{
      background: 'var(--n-card-solid)', border: `1px solid ${starter.accent}30`, borderRadius: 18,
      padding: 18, display: 'flex', flexDirection: 'column', gap: 12, minHeight: 190,
      opacity: 0, animation: `cardIn 0.22s ease ${idx * 0.04}s forwards`,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{
          width: 54, height: 54, borderRadius: 16, flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: `${starter.accent}14`, border: `1px solid ${starter.accent}38`,
        }}>
          <AgentGlyph id={starter.id} accent={starter.accent} size={40} title={starter.name} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: GT.text, letterSpacing: '-0.015em' }}>{starter.name}</div>
          <div style={{ fontSize: 11, color: starter.accent, fontWeight: 600, marginTop: 1 }}>{starter.role}</div>
        </div>
      </div>

      <div style={{ fontSize: 12, color: GT.sub, lineHeight: 1.55, flex: 1 }}>{starter.blurb}</div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, borderTop: '1px solid var(--n-lift-6)', paddingTop: 12 }}>
        <div style={{ fontSize: 10.5, color: 'var(--n-on-surface-30)' }}>
          {/* Says up front whether this starter would arrive able to do
              anything, rather than hiring someone with no tools to run. */}
          {starter.toolCount > 0
            ? <><strong style={{ color: GT.text, fontWeight: 700 }}>{starter.toolCount}</strong> of your tools</>
            : 'No matching tools yet'}
        </div>
        <button onClick={onHire} disabled={hiring} style={{
          marginLeft: 'auto', fontSize: 11.5, fontWeight: 600, padding: '7px 14px', borderRadius: 8,
          cursor: hiring ? 'wait' : 'pointer', fontFamily: 'inherit', border: 'none',
          background: starter.accent, color: 'var(--n-on-brand)',
        }}>{hiring ? 'Hiring…' : 'Hire'}</button>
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
        background: GT.cardSolid, border: `1px solid ${GT.glassLine}`, borderRadius: 14,
        overflow: 'hidden', cursor: 'pointer',
        transition: 'border-color 0.15s, transform 0.15s, box-shadow 0.15s',
        display: 'flex', flexDirection: 'column',
        ...style,
      }}
      onMouseOver={e => {
        e.currentTarget.style.borderColor  = GT.glassLineHover;
        e.currentTarget.style.transform    = 'translateY(-2px)';
        e.currentTarget.style.boxShadow   = '0 10px 28px rgba(0,0,0,0.6)';
      }}
      onMouseOut={e => {
        e.currentTarget.style.borderColor  = GT.glassLine;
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
          background: 'rgba(0,0,0,0.45)', color: 'var(--n-on-brand-70)',
          textTransform: 'uppercase', letterSpacing: '0.06em',
        }}>{agent.category}</span>

        <span style={{
          position: 'absolute', top: 10, right: 10,
          fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 6,
          background: isFree ? 'rgba(34,197,94,0.18)' : 'rgba(0,0,0,0.45)',
          color: isFree ? '#4ade80' : 'rgba(255,255,255,0.8)',
          border: isFree ? '1px solid rgba(34,197,94,0.25)' : 'none',
        }}>
          {isFree ? 'Free' : `$${agent.price}/run`}
        </span>

        <div style={{
          position: 'absolute', bottom: 10, left: 12,
          width: 36, height: 36, borderRadius: 10,
          background: 'rgba(0,0,0,0.42)',
          border: '1px solid var(--n-lift-15)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: 'rgba(255,255,255,0.95)',
        }}>
          <AgentSvgIcon agentId={agent.id} category={agent.category} size={18} />
        </div>

        {nodeCount > 0 && (
          <span style={{
            position: 'absolute', bottom: 10, right: 12,
            fontSize: 9, fontWeight: 600, color: 'rgba(255,255,255,0.55)',
            background: 'rgba(0,0,0,0.42)',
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
          fontSize: 10, color: GT.sub, lineHeight: 1.5,
          overflow: 'hidden', display: '-webkit-box',
          WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
          flex: 1, marginBottom: 10,
        }}>{agent.description}</div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'nowrap', overflow: 'hidden', minWidth: 0 }}>
            {chips.length > 0 ? chips.map(chip => (
              <span key={chip} style={{
                fontSize: 9, fontWeight: 600, padding: '3px 7px', borderRadius: 5,
                background: 'var(--n-lift-6)', border: '1px solid var(--n-lift-7)', color: 'rgba(255,255,255,0.5)',
                whiteSpace: 'nowrap', letterSpacing: '0.02em',
              }}>{chip}</span>
            )) : (
              <span style={{ fontSize: 9, fontWeight: 600, padding: '3px 7px', borderRadius: 5, background: 'var(--n-lift-6)', border: '1px solid var(--n-lift-7)', color: 'rgba(255,255,255,0.35)' }}>Automation</span>
            )}
          </div>
          <div style={{
            width: 22, height: 22, borderRadius: 6, flexShrink: 0,
            background: 'var(--n-raised)', border: '1px solid #222',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--n-on-surface-45)', transition: 'all 0.15s',
          }}
            onMouseOver={e => { e.currentTarget.style.background='var(--n-raised-2)'; e.currentTarget.style.borderColor='var(--n-ink-7)'; e.currentTarget.style.color='var(--n-ink-3)'; }}
            onMouseOut={e => { e.currentTarget.style.background='var(--n-raised)'; e.currentTarget.style.borderColor='var(--n-line)'; e.currentTarget.style.color='rgba(255,255,255,0.4)'; }}>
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
    <div style={{ textAlign: 'center', padding: '64px 0', color: GT.sub }}>
      <div style={{ width: 48, height: 48, borderRadius: 14, border: '1px solid #1a1a1a', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px', color: GT.sub }}>
        {icon === 'spark' ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L3 14h9l-2 8L21 10h-9z"/></svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="8.5" cy="8.5" r="5"/><path d="M15 15l-3-3" strokeLinecap="round"/></svg>
        )}
      </div>
      <p style={{ fontSize: 13, margin: '0 0 4px', color: 'var(--n-on-surface-70)' }}>{message}</p>
      {sub && <p style={{ fontSize: 11, color: GT.sub, margin: 0 }}>{sub}</p>}
    </div>
  );
}
