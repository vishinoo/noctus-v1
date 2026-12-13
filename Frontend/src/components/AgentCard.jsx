import React, { useState, useEffect, useRef } from 'react';
import { CAT_THEME, DEFAULT_THEME, AgentSvgIcon } from '../lib/agentIcons.jsx';
import { GT } from '../lib/theme.jsx';
import { skillStatus, lastOutcome, OUTCOME_TONE } from '../lib/skillStatus.js';

export function formatRelative(iso) {
  if (!iso) return null;
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function AgentCard({ agent, compact, toggling, removing, isRunning, runMeta, onToggle, onRemove, onRun, onClick, style }) {
  const th       = CAT_THEME[agent.category] || DEFAULT_THEME;
  const status   = skillStatus(agent);
  const isActive = status.live;
  const outcome  = lastOutcome(agent);
  const runs     = agent.kpiData?.executions || 0;
  const [menuOpen,  setMenuOpen]  = useState(false);
  const [elapsed,   setElapsed]   = useState(0);
  const [ripple,    setRipple]    = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!isRunning || !runMeta?.startedAt) { setElapsed(0); return; }
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - runMeta.startedAt) / 1000)), 250);
    return () => clearInterval(id);
  }, [isRunning, runMeta?.startedAt]);

  useEffect(() => {
    if (isRunning) { setRipple(true); const t = setTimeout(() => setRipple(false), 700); return () => clearTimeout(t); }
  }, [isRunning]);

  useEffect(() => {
    if (!menuOpen) return;
    function close(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    }
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menuOpen]);

  return (
    <div
      onClick={onClick}
      style={{
        background: GT.cardSolid,
        border: `1px solid ${isRunning ? 'rgba(91,138,255,0.35)' : GT.glassLine}`, borderRadius: 12, overflow: 'visible', cursor: 'pointer', position: 'relative',
        transition: 'border-color 0.2s, transform 0.15s, box-shadow 0.15s',
        boxShadow: isRunning ? '0 0 20px rgba(91,138,255,0.1), ' + GT.glint : GT.glint,
        ...style,
      }}
      onMouseOver={e => { e.currentTarget.style.borderColor = isRunning ? 'rgba(91,138,255,0.5)' : GT.glassLineHover; if (!compact) e.currentTarget.style.transform='translateY(-2px)'; }}
      onMouseOut={e => { e.currentTarget.style.borderColor = isRunning ? 'rgba(91,138,255,0.35)' : (compact ? 'transparent' : GT.glassLine); e.currentTarget.style.transform='none'; }}
    >
      {/* Gradient top bar */}
      <div style={{ height: isRunning ? 4 : 3, background: `linear-gradient(${th.g})`, borderRadius: compact ? '0' : '12px 12px 0 0', overflow: 'hidden', position: 'relative', transition: 'height 0.25s cubic-bezier(0.16,1,0.3,1)' }}>
        {isRunning && (
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.9) 50%, transparent 100%)', animation: 'barShimmer 1.4s linear infinite', willChange: 'transform' }} />
        )}
      </div>
      {ripple && (
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4, borderRadius: compact ? 0 : '12px 12px 0 0', background: `linear-gradient(${th.g})`, animation: 'runRipple 0.7s cubic-bezier(0.16,1,0.3,1) forwards', pointerEvents: 'none', zIndex: 5 }} />
      )}

      <div style={{ padding: '12px 13px 13px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 10 }}>
          <div style={{ width: 40, height: 40, borderRadius: 11, flexShrink: 0, background: `linear-gradient(${th.g})`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--n-on-brand)', position: 'relative' }}>
            <AgentSvgIcon agentId={agent.agentId} category={agent.category} size={19} />
            {isActive && !isRunning && (
              <div style={{ position: 'absolute', bottom: -2, right: -2, width: 8, height: 8, borderRadius: '50%', background: '#4cd97a', border: '1.5px solid #0a0a0a', boxShadow: '0 0 5px #4cd97a88' }} />
            )}
            {isRunning && (
              <div style={{ position: 'absolute', bottom: -2, right: -2, width: 9, height: 9, borderRadius: '50%', background: '#5B8AFF', border: '1.5px solid #0a0a0a', boxShadow: '0 0 8px rgba(91,138,255,0.8)', animation: 'runningPulse 1s ease-in-out infinite' }} />
            )}
          </div>

          <div style={{ flex: 1, minWidth: 0, paddingTop: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--n-on-surface)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{agent.title}</div>
            {isRunning ? (
              <div style={{ fontSize: 9, color: '#5B8AFF', marginTop: 2, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 3 }}>
                <span style={{ animation: 'runningPulse 1s ease-in-out infinite' }}>●</span>
                Running {elapsed > 0 ? `${elapsed}s` : '…'}
              </div>
            ) : (
              <div style={{ fontSize: 9, color: GT.sub, marginTop: 2, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{agent.category || 'Agent'}</div>
            )}
          </div>

          <div ref={menuRef} style={{ position: 'relative', flexShrink: 0 }} onClick={e => e.stopPropagation()}>
            <button
              onClick={() => setMenuOpen(v => !v)}
              style={{ width: 26, height: 26, borderRadius: 7, border: `1px solid ${menuOpen ? 'var(--n-line-2)' : 'transparent'}`, background: menuOpen ? 'var(--n-card2)' : 'none', color: 'var(--n-on-surface-45)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s' }}
              onMouseOver={e => { e.currentTarget.style.borderColor='var(--n-line-2)'; e.currentTarget.style.background='var(--n-card2)'; e.currentTarget.style.color='#fff'; }}
              onMouseOut={e => { if (!menuOpen) { e.currentTarget.style.borderColor='transparent'; e.currentTarget.style.background='none'; e.currentTarget.style.color='rgba(255,255,255,0.4)'; } }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/>
              </svg>
            </button>
            {menuOpen && (
              <div style={{ position: 'absolute', right: 0, top: 30, zIndex: 200, background: '#0f0f14', border: '1px solid #1e1e24', borderRadius: 9, overflow: 'hidden', boxShadow: '0 10px 30px rgba(0,0,0,0.7)', minWidth: 120 }}>
                <button
                  onClick={e => { setMenuOpen(false); onRemove(e); }} disabled={removing}
                  style={{ width: '100%', padding: '9px 13px', background: 'none', border: 'none', color: '#f06060', fontSize: 11, fontWeight: 600, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 7, transition: 'background 0.1s', opacity: removing ? 0.5 : 1 }}
                  onMouseOver={e => e.currentTarget.style.background = 'rgba(240,96,96,0.08)'}
                  onMouseOut={e => e.currentTarget.style.background = 'none'}>
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="3,6 5,6 21,6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg>
                  {removing ? 'Removing…' : 'Remove'}
                </button>
              </div>
            )}
          </div>
        </div>

        {isRunning && (
          <div style={{ height: 2, background: 'rgba(91,138,255,0.12)', borderRadius: 1, overflow: 'hidden', marginBottom: 10 }}>
            <div style={{ height: '100%', width: '40%', background: 'linear-gradient(90deg, transparent, #5B8AFF, transparent)', borderRadius: 1, animation: 'indeterminate 1.8s ease-in-out infinite', transformOrigin: 'left' }} />
          </div>
        )}

        <div style={{ fontSize: 10, color: GT.sub, lineHeight: 1.5, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', marginBottom: 12 }}>
          {agent.description}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <div title={status.reason || outcome.text}
            style={{ fontSize: 9.5, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                     color: status.reason ? '#f59e0b' : OUTCOME_TONE[outcome.tone] }}>
            {status.reason || outcome.text}
            {!status.reason && agent.lastRunAt && (
              <span style={{ color: 'var(--n-on-surface-30)' }}> · {formatRelative(agent.lastRunAt)}</span>
            )}
          </div>
          <button
            onClick={e => { e.stopPropagation(); if (!isRunning && isActive) onRun(e); }}
            title={isRunning ? 'Running…' : isActive ? 'Run now' : status.reason || 'Draft — not live yet'}
            style={{ width: 24, height: 24, borderRadius: 6, border: `1px solid ${isRunning ? 'rgba(91,138,255,0.3)' : 'var(--n-line)'}`, background: isRunning ? 'rgba(91,138,255,0.1)' : 'var(--n-card2)', color: isRunning ? '#5B8AFF' : 'rgba(255,255,255,0.4)', cursor: isActive && !isRunning ? 'pointer' : 'default', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'all 0.15s', opacity: !isActive ? 0.3 : 1 }}
            onMouseOver={e => { if (isActive && !isRunning) { e.currentTarget.style.borderColor='rgba(91,138,255,0.5)'; e.currentTarget.style.background='rgba(91,138,255,0.12)'; e.currentTarget.style.color='#5B8AFF'; } }}
            onMouseOut={e => { if (!isRunning) { e.currentTarget.style.borderColor='var(--n-line)'; e.currentTarget.style.background='var(--n-card2)'; e.currentTarget.style.color='rgba(255,255,255,0.4)'; } }}>
            {isRunning
              ? <div style={{ width: 10, height: 10, border: '1.5px solid rgba(91,138,255,0.3)', borderTopColor: '#5B8AFF', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
              : <svg width="8" height="9" viewBox="0 0 8 9" fill="currentColor"><path d="M1.5 1.5l5 3-5 3V1.5z"/></svg>
            }
          </button>
          <div
            onClick={e => { e.stopPropagation(); if (!toggling) onToggle(e); }}
            style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: toggling ? 'default' : 'pointer', userSelect: 'none', flexShrink: 0 }}
          >
            <span style={{ fontSize: 9, fontWeight: 600, color: isActive ? '#4cd97a' : 'rgba(255,255,255,0.4)' }}>
              {toggling ? '…' : status.label}
            </span>
            <div style={{ position: 'relative', width: 26, height: 14, borderRadius: 7, background: toggling ? 'var(--n-line-2)' : isActive ? '#4cd97a' : 'var(--n-border)', transition: 'background 0.2s', flexShrink: 0 }}>
              <div style={{ position: 'absolute', top: 2, left: isActive ? 12 : 2, width: 10, height: 10, borderRadius: '50%', background: 'var(--n-cta-bg)', transition: 'left 0.18s ease', boxShadow: '0 1px 2px rgba(0,0,0,0.3)' }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
