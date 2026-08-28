/**
 * My Agents — the workers you hire, name and talk to.
 *
 * Agents only. The installed workflows they call live on Tools now; the two
 * lists were competing for one page and the workers always lost.
 *
 * Bento to match Home: cardSolid tiles, radius 18, uppercase letterspaced
 * heads. Cards are deliberately large — an agent is someone you manage, not a
 * row in a list.
 */
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import toast from 'react-hot-toast';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';
import AgentGlyph from '../lib/agentGlyph.jsx';

const T = GT;

export default function MyAgentsPage() {
  const [agents, setAgents]   = useState([]);
  const [roles, setRoles]     = useState([]);
  const [tools, setTools]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy]       = useState(false);
  const [brief, setBrief]     = useState('');
  const [openMenu, setOpenMenu] = useState(null);
  const [removing, setRemoving] = useState(null);
  const menuRef = useRef(null);
  const navigate = useNavigate();

  // Same dismiss behaviour as the Tools page menu — click anywhere else and
  // it closes, rather than leaving a stray popover open behind you.
  useEffect(() => {
    if (!openMenu) return;
    function onClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpenMenu(null);
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [openMenu]);

  async function remove(agent) {
    setRemoving(agent.workerId);
    setOpenMenu(null);
    try {
      await api.delete(`/workers/${agent.workerId}`);
      setAgents(list => list.filter(a => a.workerId !== agent.workerId));
      toast.success(`${agent.name} removed from the team`);
    } catch (e) {
      toast.error(e.response?.data?.error || 'Could not remove that agent');
      setRemoving(null);
    }
  }

  useEffect(() => { load(); }, []);

  async function load() {
    try {
      const [w, a] = await Promise.all([
        api.get('/workers'),
        api.get('/agents/my').catch(() => ({ data: { agents: [] } })),
      ]);
      setAgents(w.data.workers || []);
      // /workers carries the bare role list; /starters carries the same roles
      // with their default name, blurb and accent — which is what the picker
      // renders, so read them from there.
      const st = await api.get('/workers/starters').catch(() => null);
      setRoles(st?.data.starters || w.data.roles || []);
      setTools(a.data.agents || (Array.isArray(a.data) ? a.data : []));
    } catch {
      toast.error('Could not load your agents');
    } finally { setLoading(false); }
  }

  async function hire(role) {
    setBusy(true);
    try {
      const { data } = await api.post('/workers', role.id ? { starterId: role.id } : { role: role.role });
      toast.success(`${data.worker.name} hired`);
      navigate(`/my-agents/${data.worker.workerId}`);
    } catch (e) {
      toast.error(e.response?.data?.error || 'Could not hire that agent');
    } finally { setBusy(false); }
  }

  // Free-text hire: describe the job, the server names the agent, picks its
  // role and authorizes the tools that fit. Same endpoint Indy calls.
  async function generate() {
    const task = brief.trim();
    if (!task || busy) return;
    setBusy(true);
    try {
      const { data } = await api.post('/workers/generate', { task });
      toast.success(`${data.worker.name} is on it`);
      navigate(`/my-agents/${data.worker.workerId}`);
    } catch (e) {
      toast.error(e.response?.data?.error || 'Could not build that agent');
    } finally { setBusy(false); }
  }

  const toolCount = tools.length;

  return (
    <div className="page-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', position: 'relative', background: BG_GRADIENT }}>
      <NightSky />

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', borderBottom: '1px solid #1a1a1a', flexShrink: 0, position: 'relative', zIndex: 1 }}>
        <div>
          <h1 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: T.text }}>My Agents</h1>
          <div style={{ fontSize: 11, color: T.sub, marginTop: 2 }}>
            {loading ? '—' : `${agents.length} agent${agents.length === 1 ? '' : 's'} · ${toolCount} tool${toolCount === 1 ? '' : 's'} between them`}
          </div>
        </div>
        <button onClick={() => setPicking(p => !p)}
          style={{ background: 'var(--n-cta-bg)', color: 'var(--n-card2)', border: 'none', borderRadius: 20, padding: '7px 16px', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
          {picking ? 'Cancel' : '+ New agent'}
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 14, position: 'relative', zIndex: 1 }}>

        {picking && (
          <div style={{ background: T.cardSolid, border: `1px solid ${T.border}`, borderRadius: 18, padding: 18, marginBottom: 12 }}>
            <Head label="Describe the job" />
            <div style={{ display: 'flex', gap: 8, marginBottom: 18 }}>
              <input
                value={brief}
                onChange={e => setBrief(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') generate(); }}
                placeholder="e.g. chase down every abandoned cart and win the sale back"
                style={{
                  flex: 1, padding: '11px 14px', borderRadius: 10, fontSize: 12.5, fontFamily: 'inherit',
                  background: 'var(--n-lift-2)', border: '1px solid var(--n-lift-10)', color: T.text, outline: 'none',
                }}
              />
              <button onClick={generate} disabled={busy || !brief.trim()} style={{
                padding: '11px 18px', borderRadius: 10, fontSize: 12.5, fontWeight: 600, fontFamily: 'inherit',
                border: 'none', cursor: busy || !brief.trim() ? 'default' : 'pointer',
                background: busy || !brief.trim() ? 'var(--n-lift-6)' : T.blue,
                color: busy || !brief.trim() ? T.sub : 'var(--n-on-brand)',
              }}>{busy ? 'Building…' : 'Build it'}</button>
            </div>

            <Head label="Or start from a role" />
            {/* One scrollable row, not a wrapping grid. Eight roles wrapped
                onto two rows pushed the whole picker down the page and made
                the panel feel like a form; a single track keeps it a shelf you
                skim. */}
            <div className="role-rail" style={{ display: 'flex', gap: 9, overflowX: 'auto', paddingBottom: 4, scrollSnapType: 'x proximity' }}>
              {roles.map(r => (
                <button key={r.role} disabled={busy} onClick={() => hire(r)} style={{
                  flex: '0 0 auto', width: 218, scrollSnapAlign: 'start',
                  textAlign: 'left', padding: '13px 14px', borderRadius: 13,
                  cursor: busy ? 'wait' : 'pointer', fontFamily: 'inherit',
                  border: `1px solid ${r.accent}2e`, background: `${r.accent}0a`, color: T.text,
                  transition: 'border-color 0.15s, transform 0.15s',
                }}
                  onMouseOver={e => { e.currentTarget.style.borderColor = `${r.accent}70`; e.currentTarget.style.transform = 'translateY(-2px)'; }}
                  onMouseOut={e => { e.currentTarget.style.borderColor = `${r.accent}2e`; e.currentTarget.style.transform = 'none'; }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 8 }}>
                    <div style={{
                      width: 34, height: 34, borderRadius: 11, flexShrink: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      background: `${r.accent}14`, border: `1px solid ${r.accent}38`,
                    }}>
                      <AgentGlyph id={r.id || r.role} accent={r.accent} size={24} title={r.role} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.role}</div>
                      <div style={{ fontSize: 9.5, color: r.accent, fontWeight: 600 }}>{r.name}</div>
                    </div>
                  </div>
                  <div style={{ fontSize: 10.5, color: T.sub, lineHeight: 1.45 }}>{r.blurb || r.objective}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {loading ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 200 }}>
            <div style={{ width: 20, height: 20, border: '2px solid #1a1a1a', borderTopColor: 'var(--n-on-surface)', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
          </div>
        ) : !agents.length && !picking ? (
          <div style={{ background: T.cardSolid, border: `1px solid ${T.border}`, borderRadius: 18, padding: '56px 24px', textAlign: 'center' }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: T.text }}>No agents yet</div>
            <div style={{ fontSize: 12, color: T.sub, marginTop: 6, lineHeight: 1.6, maxWidth: 420, margin: '6px auto 0' }}>
              An agent is a worker you hire, name and talk to. It reads your business context
              and calls whichever of your {toolCount} tool{toolCount === 1 ? '' : 's'} the job needs.
            </div>
            <button onClick={() => setPicking(true)} style={{
              marginTop: 18, background: 'var(--n-cta-bg)', color: 'var(--n-card2)', border: 'none',
              borderRadius: 20, padding: '9px 20px', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
            }}>Hire your first agent</button>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(340px,1fr))', gap: 12 }}>
            {agents.map((a, i) => (
              <AgentTile
                key={a.workerId} agent={a} index={i}
                onOpen={() => navigate(`/my-agents/${a.workerId}`)}
                menuOpen={openMenu === a.workerId}
                onMenu={() => setOpenMenu(m => (m === a.workerId ? null : a.workerId))}
                onRemove={() => remove(a)}
                removing={removing === a.workerId}
                menuRef={openMenu === a.workerId ? menuRef : null}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Head({ label }) {
  return (
    <h2 style={{ margin: '0 0 10px', fontSize: 10.5, fontWeight: 700, color: T.sub, textTransform: 'uppercase', letterSpacing: '0.13em' }}>
      {label}
    </h2>
  );
}

function AgentTile({ agent, index, onOpen, menuOpen, onMenu, onRemove, removing, menuRef }) {
  const runs = Object.values(agent.affinity || {})
    .reduce((n, byId) => n + Object.values(byId).reduce((m, c) => m + c, 0), 0);

  return (
    // Was a <button>; the manage menu is a button too and nesting them is
    // invalid HTML (the inner one stops receiving clicks in some browsers).
    // A div with role/tabIndex keeps it keyboard-reachable.
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }}
      style={{
        textAlign: 'left', fontFamily: 'inherit', cursor: 'pointer', position: 'relative',
        background: T.cardSolid, border: `1px solid ${agent.accent}30`, borderRadius: 18,
        padding: 18, color: T.text, display: 'flex', flexDirection: 'column', gap: 13,
        minHeight: 196, opacity: removing ? 0.35 : 0,
        animation: `cardIn 0.22s ease ${index * 0.04}s forwards`,
        pointerEvents: removing ? 'none' : 'auto',
        transition: 'border-color 0.15s, transform 0.15s, opacity 0.25s',
      }}
      onMouseOver={e => { e.currentTarget.style.borderColor = `${agent.accent}70`; e.currentTarget.style.transform = 'translateY(-2px)'; }}
      onMouseOut={e => { e.currentTarget.style.borderColor = `${agent.accent}30`; e.currentTarget.style.transform = 'none'; }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{
          width: 56, height: 56, borderRadius: 16, flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: `${agent.accent}14`, border: `1px solid ${agent.accent}38`,
        }}>
          <AgentGlyph id={agent.workerId} accent={agent.accent} size={42} title={agent.name} />
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: '-0.015em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {agent.name}
          </div>
          <div style={{ fontSize: 11, color: agent.accent, fontWeight: 600, marginTop: 1 }}>{agent.role}</div>
        </div>

        <div ref={menuRef} style={{ position: 'relative', flexShrink: 0, alignSelf: 'flex-start' }}>
          <button
            onClick={e => { e.stopPropagation(); onMenu(); }}
            title="Manage"
            style={{
              background: 'none', border: 'none', cursor: 'pointer', padding: '4px 6px',
              color: T.sub, fontFamily: 'inherit', lineHeight: 0, borderRadius: 6,
            }}
            onMouseOver={e => e.currentTarget.style.color = T.text}
            onMouseOut={e => e.currentTarget.style.color = T.sub}
          >
            <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor">
              <circle cx="10" cy="4" r="1.6" /><circle cx="10" cy="10" r="1.6" /><circle cx="10" cy="16" r="1.6" />
            </svg>
          </button>
          {menuOpen && (
            <div onClick={e => e.stopPropagation()} style={{
              position: 'absolute', top: 26, right: 0, minWidth: 150, zIndex: 20,
              borderRadius: 10, overflow: 'hidden', background: 'var(--n-panel)',
              border: '1px solid var(--n-lift-15)', boxShadow: '0 8px 30px rgba(0,0,0,0.55)',
            }}>
              <button onClick={onRemove} style={{
                display: 'block', width: '100%', textAlign: 'left', padding: '10px 12px',
                fontSize: 12, border: 'none', background: 'transparent', color: '#f06060',
                cursor: 'pointer', fontFamily: 'inherit',
              }}>Remove from team</button>
            </div>
          )}
        </div>
      </div>

      <div style={{ fontSize: 12, color: T.sub, lineHeight: 1.55, flex: 1 }}>{agent.objective}</div>

      <div style={{ display: 'flex', gap: 18, fontSize: 10.5, color: 'var(--n-on-surface-30)', borderTop: '1px solid var(--n-lift-6)', paddingTop: 11 }}>
        <Stat n={(agent.authorized || []).length} label="tools" />
        <Stat n={(agent.messages || []).length} label="messages" />
        <Stat n={runs} label="runs" />
      </div>
    </div>
  );
}

function Stat({ n, label }) {
  return (
    <span>
      <strong style={{ color: T.text, fontSize: 12.5, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{n}</strong>
      {' '}{label}
    </span>
  );
}
