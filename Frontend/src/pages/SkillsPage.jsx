/**
 * Skills — the specific things the agents know how to do.
 *
 * One of the two nouns the product is allowed to use. What used to be called
 * tools, workflows and sparks on three different screens are all the same
 * object and are all called a Skill here; a "spark" is now just a group of
 * skills that were installed together and is labelled by its own name rather
 * than by a word the user has to learn.
 *
 * Cards lead with the last outcome, not a run count. "0 runs" printed four
 * times is an admission of failure; "Never run — needs Gmail" is a next step.
 */
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import toast from 'react-hot-toast';
import { CAT_THEME, DEFAULT_THEME, AgentSvgIcon } from '../lib/agentIcons.jsx';
import { useStore } from '../lib/store.js';
import AgentCard, { formatRelative } from '../components/AgentCard.jsx';
import { titleFromSparkId } from '../lib/sparkDisplay.js';
import { skillStatus, lastOutcome, OUTCOME_TONE } from '../lib/skillStatus.js';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';

function getSparkDisplayInfo(sId, members, sparkMap) {
  if (sparkMap[sId]) return { title: sparkMap[sId].title, category: sparkMap[sId].category };
  const firstWithMeta = members.find(a => a.bindings?._sparkTitle);
  if (firstWithMeta) return {
    title: firstWithMeta.bindings._sparkTitle,
    category: firstWithMeta.bindings._sparkCategory || 'Custom',
  };
  return { title: titleFromSparkId(sId), category: 'Custom' };
}

export default function SkillsPage() {
  const [agents,        setAgents]        = useState([]);
  const [sparks,        setSparks]        = useState([]);
  const [loading,       setLoading]       = useState(true);
  const [toggling,      setToggling]      = useState(null);
  const [removing,      setRemoving]      = useState(null);
  const [openMenu,      setOpenMenu]      = useState(null);
  const [deletingSpark, setDeletingSpark] = useState(null);
  const menuRef = useRef(null);
  const { runningAgents, markRunning, markDone } = useStore();
  const navigate = useNavigate();

  useEffect(() => {
    load();
    const handler = () => load();
    window.addEventListener('noctus:agents-changed', handler);
    return () => window.removeEventListener('noctus:agents-changed', handler);
  }, []);

  // Close menu when clicking outside
  useEffect(() => {
    if (!openMenu) return;
    function onClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpenMenu(null);
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [openMenu]);

  async function load() {
    try {
      const [agentRes, sparkRes] = await Promise.allSettled([
        api.get('/agents/my'),
        api.get('/agents/sparks'),
      ]);
      if (agentRes.status === 'fulfilled') setAgents(agentRes.value.data.agents || []);
      if (sparkRes.status === 'fulfilled') setSparks(sparkRes.value.data.sparks || []);
    } catch {}
    finally { setLoading(false); }
  }

  async function handleToggle(e, agent) {
    e.stopPropagation();
    setToggling(agent.instanceId);
    try {
      const r = await api.patch(`/agents/my/${agent.instanceId}/toggle`);
      setAgents(prev => prev.map(a => a.instanceId === agent.instanceId ? { ...a, status: r.data.agent.status } : a));
    } catch (err) {
      const msg = err.response?.data?.error;
      toast.error(msg || 'Toggle failed');
      if (err.response?.data?.requiresPayment) navigate('/billing');
    }
    finally { setToggling(null); }
  }

  async function handleRemove(e, agent) {
    e.stopPropagation();
    if (!window.confirm(`Remove "${agent.title}"? This cannot be undone.`)) return;
    setRemoving(agent.instanceId);
    try {
      await api.delete(`/agents/my/${agent.instanceId}`);
      setAgents(prev => prev.filter(a => a.instanceId !== agent.instanceId));
      toast.success('Skill removed');
    } catch { toast.error('Remove failed'); }
    finally { setRemoving(null); }
  }

  async function handleRun(e, agent) {
    e.stopPropagation();
    if (agent.status !== 'active') return toast.error('This skill is a draft — finish setup before running it');
    const th = CAT_THEME[agent.category] || DEFAULT_THEME;
    markRunning(agent.instanceId, { title: agent.title, category: agent.category, gradient: th.g });
    try {
      const { data } = await api.post(`/agents/my/${agent.instanceId}/run`);
      // success is null (not false) when the run parked at an approval gate —
      // check that first, or a paused run reads as a failed one.
      if (data.awaitingApproval) toast(`${agent.title} paused — waiting for your approval`, { icon: '\u{1F590}' });
      else if (data.rejected) toast(`${agent.title} stopped — approval rejected`, { icon: '\u{2298}' });
      else if (data.success) toast.success(`${agent.title} done in ${data.duration}ms`);
      else toast.error(data.error || 'Execution failed');
      if (data.requiresPayment) navigate('/billing');
      load();
    } catch { toast.error('Run failed'); }
    finally { markDone(agent.instanceId); }
  }

  async function handleDeleteSpark(sId) {
    const members = sparkGroups[sId] || [];
    setOpenMenu(null);
    setDeletingSpark(sId);
    try {
      await Promise.all(members.map(a => api.delete(`/agents/my/${a.instanceId}`)));
      setAgents(prev => prev.filter(a => a.bindings?._sparkId !== sId));
      toast.success('Skills removed');
    } catch { toast.error('Remove failed'); }
    finally { setDeletingSpark(null); }
  }

  // Group agents by _sparkId
  const sparkGroups = {};
  const ungrouped   = [];
  for (const agent of agents) {
    const sId = agent.bindings?._sparkId;
    if (sId) {
      if (!sparkGroups[sId]) sparkGroups[sId] = [];
      sparkGroups[sId].push(agent);
    } else {
      ungrouped.push(agent);
    }
  }

  const sparkMap = Object.fromEntries(sparks.map(s => [s.id, s]));
  const groupIds = Object.keys(sparkGroups);

  // Two states, and the draft count names what is owed rather than leaving the
  // user to open each card to find out.
  const live    = agents.filter(a => skillStatus(a).live).length;
  const blocked = agents.filter(a => skillStatus(a).tone === 'blocked').length;
  const summaryLine = agents.length === 0
    ? 'Nothing installed yet'
    : `${live} live · ${agents.length - live} draft` + (blocked ? ` · ${blocked} waiting on a connection` : '');

  return (
    <div className="page-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', position: 'relative', background: BG_GRADIENT }}>
      <NightSky />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', borderBottom: '1px solid #1a1a1a', flexShrink: 0, position: 'relative', zIndex: 1 }}>
        <div>
          <h1 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: GT.text }}>Skills</h1>
          <div style={{ fontSize: 11, color: GT.sub, marginTop: 2 }}>
            {loading ? '—' : summaryLine}
          </div>
        </div>
        <button onClick={() => navigate('/discover')}
          style={{ background: 'var(--n-cta-bg)', color: 'var(--n-card2)', border: 'none', borderRadius: 20, padding: '7px 16px', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', transition: 'background 0.15s' }}
          onMouseOver={e => e.currentTarget.style.background = 'var(--n-on-surface)'} onMouseOut={e => e.currentTarget.style.background = '#fff'}>
          + Add More
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 20, position: 'relative', zIndex: 1 }}>
        {loading ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 160 }}>
            <div style={{ width: 20, height: 20, border: '2px solid #1a1a1a', borderTopColor: 'var(--n-on-surface)', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
          </div>
        ) : agents.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '80px 0', textAlign: 'center', gap: 16 }}>
            <div style={{ width: 56, height: 56, borderRadius: 16, border: '1px solid #1a1a1a', display: 'flex', alignItems: 'center', justifyContent: 'center', color: GT.sub }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
            </div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600 }}>No skills yet</div>
              <div style={{ fontSize: 12, color: GT.sub, marginTop: 4 }}>A skill is one thing an agent knows how to do. Add the first one and it can start work.</div>
            </div>
            <button onClick={() => navigate('/discover')}
              style={{ background: 'var(--n-cta-bg)', color: 'var(--n-card2)', border: 'none', borderRadius: 20, padding: '9px 20px', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
              Find a skill
            </button>
          </div>
        ) : (
          <>
            {/* Spark groups */}
            {groupIds.map((sId, gi) => {
              const meta        = sparkMap[sId];
              const displayInfo = getSparkDisplayInfo(sId, sparkGroups[sId], sparkMap);
              const th          = CAT_THEME[displayInfo.category] || CAT_THEME[meta?.category] || DEFAULT_THEME;
              const members     = sparkGroups[sId];
              const activeN     = members.filter(a => a.status === 'active').length;
              const isDeleting  = deletingSpark === sId;
              // Build virtual spark for navigation
              const virtualSpark = meta || {
                id: sId,
                title: displayInfo.title,
                category: displayInfo.category,
                description: '',
                agentIds: members.map(a => a.agentId),
              };
              return (
                <div key={sId} style={{ opacity: isDeleting ? 0.4 : 0, animation: `cardIn 0.22s ease ${gi * 0.04}s forwards`, transition: 'opacity 0.3s', pointerEvents: isDeleting ? 'none' : 'auto' }}>
                  {/* Spark group header */}
                  {(() => {
                    const totalRuns = members.reduce((s, a) => s + (a.kpiData?.executions || 0), 0);
                    const lastRun   = members.reduce((best, a) => {
                      if (!a.lastRunAt) return best;
                      return !best || new Date(a.lastRunAt) > new Date(best) ? a.lastRunAt : best;
                    }, null);
                    return (
                      <div
                        onClick={() => navigate(`/skills/spark/${sId}`, { state: { spark: virtualSpark } })}
                        style={{
                          padding: '12px 14px', borderRadius: '12px 12px 0 0',
                          background: `linear-gradient(${th.g})`,
                          position: 'relative', overflow: 'visible',
                          cursor: 'pointer',
                        }}>
                        <svg style={{ position: 'absolute', right: -8, top: -8, opacity: 0.06, pointerEvents: 'none' }}
                          width="100" height="100" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="0.6">
                          <path d={th.p} />
                        </svg>

                        {/* Row 1: icon + title + 3-dot menu */}
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                          <div style={{
                            width: 34, height: 34, borderRadius: 10, flexShrink: 0,
                            background: 'rgba(0,0,0,0.3)', backdropFilter: 'blur(8px)',
                            border: '1px solid var(--n-lift-10)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            color: 'var(--n-on-brand)',
                          }}>
                            <AgentSvgIcon agentId={sId} category={displayInfo.category} size={16} />
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--n-on-brand)', letterSpacing: '-0.01em', lineHeight: 1.2 }}>
                              {displayInfo.title}
                            </div>
                            {meta?.outcome && (
                              <div style={{ fontSize: 10, color: 'var(--n-on-brand-70)', marginTop: 3, lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {meta.outcome.split('.')[0]}
                              </div>
                            )}
                          </div>
                          {/* 3-dot menu */}
                          <div ref={openMenu === sId ? menuRef : null} style={{ position: 'relative', flexShrink: 0 }}>
                            <button
                              onClick={e => { e.stopPropagation(); setOpenMenu(openMenu === sId ? null : sId); }}
                              style={{
                                width: 26, height: 26, borderRadius: 7, border: 'none',
                                background: 'rgba(0,0,0,0.25)', cursor: 'pointer',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                color: 'var(--n-on-brand-70)', transition: 'background 0.15s, color 0.15s',
                              }}
                              onMouseOver={e => { e.currentTarget.style.background='rgba(0,0,0,0.45)'; e.currentTarget.style.color='#fff'; }}
                              onMouseOut={e => { e.currentTarget.style.background='rgba(0,0,0,0.25)'; e.currentTarget.style.color='var(--n-on-brand-70)'; }}
                            >
                              <svg width="12" height="12" viewBox="0 0 20 20" fill="currentColor">
                                <circle cx="10" cy="4" r="1.5"/><circle cx="10" cy="10" r="1.5"/><circle cx="10" cy="16" r="1.5"/>
                              </svg>
                            </button>
                            {openMenu === sId && (
                              <div onClick={e => e.stopPropagation()} style={{
                                position: 'absolute', top: 30, right: 0, zIndex: 100,
                                background: 'var(--n-card2)', border: '1px solid #222', borderRadius: 10,
                                padding: '4px', minWidth: 148,
                                boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
                              }}>
                                <button
                                  onClick={e => { e.stopPropagation(); handleDeleteSpark(sId); }}
                                  style={{
                                    width: '100%', padding: '7px 10px', borderRadius: 7, border: 'none',
                                    background: 'transparent', cursor: 'pointer', fontFamily: 'inherit',
                                    display: 'flex', alignItems: 'center', gap: 8,
                                    color: '#ef4444', fontSize: 11.5, fontWeight: 500, textAlign: 'left',
                                    transition: 'background 0.12s',
                                  }}
                                  onMouseOver={e => e.currentTarget.style.background='rgba(239,68,68,0.1)'}
                                  onMouseOut={e => e.currentTarget.style.background='transparent'}
                                >
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                                    <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                                  </svg>
                                  Remove these skills
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Row 2: stats */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 10, paddingTop: 9, borderTop: '1px solid var(--n-lift-10)' }}>
                          <span style={{ fontSize: 9.5, color: 'var(--n-on-brand-70)', display: 'flex', alignItems: 'center', gap: 4 }}>
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                            {totalRuns > 0 ? `${totalRuns.toLocaleString()} action${totalRuns !== 1 ? 's' : ''} taken` : 'No actions yet'}
                          </span>
                          {lastRun ? (
                            <span style={{ fontSize: 9.5, color: 'var(--n-on-brand-55)', display: 'flex', alignItems: 'center', gap: 4 }}>
                              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg>
                              Last active {formatRelative(lastRun)}
                            </span>
                          ) : (
                            <span style={{ fontSize: 9.5, color: 'var(--n-on-brand-55)' }}>No runs yet</span>
                          )}
                          <span style={{ fontSize: 9.5, color: activeN === members.length ? '#6ee7a0' : 'var(--n-on-brand-70)', background: 'var(--n-inset)', padding: '2px 7px', borderRadius: 4, fontWeight: 600 }}>
                            {activeN}/{members.length} live
                          </span>
                          <span style={{ fontSize: 9.5, color: 'var(--n-on-brand-55)', display: 'flex', alignItems: 'center', gap: 4, marginLeft: 'auto' }}>
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                            {members.length} skill{members.length !== 1 ? 's' : ''}
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Agent grid inside group */}
                  <div style={{
                    display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: '1px',
                    background: 'var(--n-lift-6)', border: '1px solid var(--n-lift-6)',
                    borderTop: 'none', borderRadius: '0 0 12px 12px', overflow: 'hidden',
                  }}>
                    {members.map(agent => (
                      <AgentCard
                        key={agent.instanceId}
                        agent={agent}
                        compact
                        toggling={toggling === agent.instanceId}
                        removing={removing === agent.instanceId}
                        isRunning={!!runningAgents[agent.instanceId]}
                        runMeta={runningAgents[agent.instanceId]}
                        onToggle={e => handleToggle(e, agent)}
                        onRemove={e => handleRemove(e, agent)}
                        onRun={e => handleRun(e, agent)}
                        onClick={() => navigate(`/skills/${agent.instanceId}`)}
                        style={{ borderRadius: 0, border: 'none', backdropFilter: 'none', WebkitBackdropFilter: 'none', boxShadow: 'none' }}
                      />
                    ))}
                  </div>
                </div>
              );
            })}

            {/* Individual workflows */}
            {ungrouped.length > 0 && (
              <div>
                {groupIds.length > 0 && (
                  <div style={{ fontSize: 11, fontWeight: 600, color: GT.sub, marginBottom: 10, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                    Individual skills
                  </div>
                )}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 10 }}>
                  {ungrouped.map((agent, idx) => (
                    <AgentCard
                      key={agent.instanceId}
                      agent={agent}
                      toggling={toggling === agent.instanceId}
                      removing={removing === agent.instanceId}
                      isRunning={!!runningAgents[agent.instanceId]}
                      runMeta={runningAgents[agent.instanceId]}
                      onToggle={e => handleToggle(e, agent)}
                      onRemove={e => handleRemove(e, agent)}
                      onRun={e => handleRun(e, agent)}
                      onClick={() => navigate(`/skills/${agent.instanceId}`)}
                      style={{ opacity: 0, animation: `cardIn 0.22s ease ${Math.min((groupIds.length + idx) * 0.025, 0.5)}s forwards` }}
                    />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <style>{`
        @keyframes spin       { to { transform: rotate(360deg) } }
        @keyframes cardIn     { from { opacity:0; transform:translateY(8px) } to { opacity:1; transform:translateY(0) } }
        @keyframes barShimmer { 0%{transform:translateX(-120%)} 100%{transform:translateX(220%)} }
        @keyframes runRipple  { 0%{transform:scale(1);opacity:0.5} 100%{transform:scale(2.8);opacity:0} }
        @keyframes indeterminate { 0%{transform:translateX(-100%) scaleX(0.4)} 40%{transform:translateX(30%) scaleX(0.8)} 100%{transform:translateX(200%) scaleX(0.4)} }
        @keyframes runningPulse  { 0%,100%{opacity:1} 50%{opacity:0.5} }
      `}</style>
    </div>
  );
}

