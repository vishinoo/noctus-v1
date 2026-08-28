import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../lib/api.js';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';

const T = GT;

function formatRelative(iso) {
  if (!iso) return '—';
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function dayHeading(iso) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
}

// A run's outcome is four-valued now that approvals exist — 'rejected' is
// deliberately not folded into 'failed', because the user stopping a run is
// not the agent breaking.
function outcomeOf(entry) {
  if (entry.status === 'running')            return { key: 'running',  label: 'Running',       color: T.blue,  glyph: '◍' };
  if (entry.status === 'awaiting_approval')  return { key: 'running',  label: 'Needs approval', color: T.amber, glyph: '⏸' };
  if (entry.status === 'rejected')           return { key: 'rejected', label: 'Rejected',      color: T.amber, glyph: '⊘' };
  if (entry.success)                         return { key: 'success',  label: 'Completed',     color: T.green, glyph: '✓' };
  return { key: 'failed', label: 'Failed', color: T.red, glyph: '✕' };
}

const FILTERS = [
  { key: 'all',      label: 'All' },
  { key: 'failed',   label: 'Failed' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'running',  label: 'In flight' },
];

export default function ActivityPage() {
  const [logs, setLogs]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [params, setParams]   = useSearchParams();
  const navigate  = useNavigate();
  const filter    = params.get('filter') || 'all';
  const [expanded, setExpanded] = useState(null);

  useEffect(() => {
    Promise.all([
      api.get('/workflow/activity?limit=200').catch(() => ({ data: { logs: [] } })),
      api.get('/workflow/active').catch(() => ({ data: { runs: [] } })),
    ]).then(([actr, runr]) => {
      // In-flight runs live in the same table but the activity query is
      // ordered by timestamp, so merge and de-dupe on id rather than assuming
      // one list is a superset of the other.
      const byId = new Map();
      for (const r of runr.data.runs || []) byId.set(r.id, r);
      for (const l of actr.data.logs || []) if (!byId.has(l.id)) byId.set(l.id, l);
      setLogs([...byId.values()].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)));
    }).finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(
    () => filter === 'all' ? logs : logs.filter(l => outcomeOf(l).key === filter),
    [logs, filter],
  );

  const grouped = useMemo(() => {
    const out = [];
    let currentDay = null;
    for (const entry of filtered) {
      const day = dayHeading(entry.timestamp);
      if (day !== currentDay) { out.push({ heading: day }); currentDay = day; }
      out.push({ entry });
    }
    return out;
  }, [filtered]);

  const counts = useMemo(() => {
    const c = { all: logs.length };
    for (const l of logs) { const k = outcomeOf(l).key; c[k] = (c[k] || 0) + 1; }
    return c;
  }, [logs]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden',
      position: 'relative', background: BG_GRADIENT, fontFamily: T.font }}>
      <NightSky />

      <div style={{ padding: '13px 22px', borderBottom: `1px solid ${T.border}`, flexShrink: 0,
        position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', gap: 14,
        background: 'rgba(10,10,10,0.6)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' }}>
        <h1 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: T.text }}>Activity</h1>
        <span style={{ fontSize: 11, color: T.sub }}>
          {loading ? 'Loading…' : `${logs.length} recent run${logs.length !== 1 ? 's' : ''}`}
        </span>
      </div>

      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', position: 'relative', zIndex: 1,
        padding: '22px 22px 40px' }}>
        <div style={{ maxWidth: 1500, margin: '0 auto' }}>

          {/* Filters */}
          <div style={{ display: 'flex', gap: 7, marginBottom: 18, flexWrap: 'wrap' }}>
            {FILTERS.map(f => {
              const active = filter === f.key;
              const n = counts[f.key] || 0;
              if (f.key !== 'all' && n === 0) return null;
              return (
                <button key={f.key}
                  onClick={() => setParams(f.key === 'all' ? {} : { filter: f.key })}
                  style={{
                    border: `1px solid ${active ? 'transparent' : T.border}`,
                    background: active ? 'var(--n-cta-bg)' : 'transparent',
                    color: active ? 'var(--n-cta-fg)' : T.sub,
                    borderRadius: 18, padding: '5px 13px', fontSize: 11.5, fontWeight: 600,
                    cursor: 'pointer', fontFamily: T.font, transition: 'background 0.15s, color 0.15s',
                  }}>
                  {f.label} <span style={{ opacity: 0.55 }}>{n}</span>
                </button>
              );
            })}
          </div>

          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[0, 1, 2, 3, 4].map(i => (
                <div key={i} style={{ height: 46, borderRadius: 10, background: T.card,
                  border: `1px solid ${T.border}`, animation: 'actSkel 1.4s ease-in-out infinite' }} />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ fontSize: 12.5, color: T.sub, padding: '30px 0', textAlign: 'center', lineHeight: 1.7 }}>
              {logs.length === 0
                ? <>No runs recorded yet.<br />Activity appears here as your workers execute.</>
                : <>Nothing matches this filter.</>}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {grouped.map((row, i) => {
                if (row.heading) return (
                  <div key={`h${i}`} style={{ fontSize: 10, fontWeight: 700, color: T.sub,
                    textTransform: 'uppercase', letterSpacing: '0.12em',
                    marginTop: i === 0 ? 0 : 20, marginBottom: 8 }}>
                    {row.heading}
                  </div>
                );

                const entry = row.entry;
                const o = outcomeOf(entry);
                const isOpen = expanded === entry.id;
                const steps = Array.isArray(entry.steps) ? entry.steps : [];

                return (
                  <div key={entry.id || i} style={{ background: T.cardSolid,
                    border: `1px solid ${isOpen ? 'rgba(255,255,255,0.16)' : T.border}`,
                    borderRadius: 11, overflow: 'hidden', transition: 'border-color 0.15s' }}>
                    <button
                      onClick={() => setExpanded(isOpen ? null : entry.id)}
                      style={{ display: 'flex', alignItems: 'center', gap: 11, width: '100%',
                        textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer',
                        padding: '11px 14px', fontFamily: T.font }}>
                      <span style={{ color: o.color, fontSize: 12, width: 14, flexShrink: 0, textAlign: 'center' }}>
                        {o.glyph}
                      </span>
                      <span style={{ fontSize: 12.5, fontWeight: 600, color: T.text, flexShrink: 0,
                        maxWidth: '34%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {entry.agentTitle}
                      </span>
                      <span style={{ fontSize: 11, color: o.color, flexShrink: 0 }}>{o.label}</span>
                      <span style={{ fontSize: 11, color: T.sub, flex: 1, minWidth: 0,
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {entry.error
                          ? entry.error
                          : entry.stepsTotal
                            ? `${entry.stepsSucceeded || 0}/${entry.stepsTotal} steps${entry.duration ? ` · ${(entry.duration / 1000).toFixed(1)}s` : ''}`
                            : ''}
                      </span>
                      <span style={{ fontSize: 10, color: T.sub, flexShrink: 0, whiteSpace: 'nowrap' }}>
                        {formatRelative(entry.timestamp)}
                      </span>
                    </button>

                    {isOpen && (
                      <div style={{ borderTop: `1px solid ${T.border}`, padding: '10px 14px 12px',
                        display: 'flex', flexDirection: 'column', gap: 5 }}>
                        {steps.length === 0 ? (
                          <div style={{ fontSize: 11, color: T.sub }}>No step detail recorded.</div>
                        ) : steps.map((s, si) => {
                          const sc = s.status === 'success' ? T.green
                            : s.status === 'error' ? T.red
                            : s.status === 'pending' ? T.amber : T.sub;
                          return (
                            <div key={si} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
                              <span style={{ width: 5, height: 5, borderRadius: '50%', background: sc, flexShrink: 0 }} />
                              <span style={{ color: T.text, flexShrink: 0 }}>{s.label || s.nodeId}</span>
                              <span style={{ color: T.sub, flex: 1, minWidth: 0,
                                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {s.error || s.reason || s.status}
                              </span>
                            </div>
                          );
                        })}
                        <button onClick={() => navigate(`/my-agents/${entry.instanceId}`)}
                          style={{ alignSelf: 'flex-start', marginTop: 6, background: 'none',
                            border: `1px solid ${T.border}`, borderRadius: 16, padding: '4px 12px',
                            fontSize: 10.5, color: T.sub, cursor: 'pointer', fontFamily: T.font }}>
                          Open worker →
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <style>{`@keyframes actSkel { 0%,100%{opacity:1} 50%{opacity:0.45} }`}</style>
    </div>
  );
}
