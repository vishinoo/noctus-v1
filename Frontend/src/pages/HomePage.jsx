import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import { useStore } from '../lib/store.js';
import { CAT_THEME, DEFAULT_THEME, AgentSvgIcon } from '../lib/agentIcons.jsx';

// ── Design tokens — pure black Noctus palette ─────────────────────────────────
const T = {
  bg:      '#000',
  card:    '#0a0a0a',
  card2:   '#111',
  border:  '#1a1a1a',
  muted:   '#0d0d0d',
  text:    '#f8fafc',
  sub:     '#555',
  dim:     '#1e1e1e',
  blue:    '#5B8AFF',
  blueGlow:'rgba(91,138,255,0.12)',
  green:   '#22c55e',
  red:     '#ef4444',
  amber:   '#f59e0b',
  purple:  '#8b5cf6',
  font:    "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
};

// ── Helpers ───────────────────────────────────────────────────────────────────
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

function dayLabel(daysAgo) {
  if (daysAgo === 0) return 'Today';
  if (daysAgo === 1) return 'Yest';
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toLocaleDateString('en', { weekday: 'short' });
}

// ── Smooth cubic-bezier SVG path from array of [x,y] points ──────────────────
function smoothPath(pts) {
  if (!pts.length) return '';
  if (pts.length === 1) return `M ${pts[0][0]} ${pts[0][1]}`;
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], c = pts[i];
    const mx = (p[0] + c[0]) / 2;
    d += ` C ${mx} ${p[1]} ${mx} ${c[1]} ${c[0]} ${c[1]}`;
  }
  return d;
}

// ── Area / Line chart — real data, 0-baseline ─────────────────────────────────
function AreaChart({ data, color = T.blue, gradId = 'ag1', H = 90, showDots = false }) {
  const W = 400;
  const pad = { t: 8, r: 8, b: 4, l: 8 };
  const max = Math.max(...data, 1);
  const pts = data.map((v, i) => [
    pad.l + i * (W - pad.l - pad.r) / Math.max(data.length - 1, 1),
    pad.t + (1 - v / max) * (H - pad.t - pad.b),
  ]);
  const linePath = smoothPath(pts);
  const areaPath = pts.length
    ? `${linePath} L ${pts[pts.length - 1][0]} ${H} L ${pts[0][0]} ${H} Z`
    : '';
  const isEmpty = data.every(v => v === 0);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none"
      style={{ width: '100%', height: H, display: 'block' }}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={isEmpty ? 0 : 0.3} />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {!isEmpty && (
        <>
          <path d={areaPath} fill={`url(#${gradId})`} />
          <path d={linePath} fill="none" stroke={color} strokeWidth="2"
            strokeLinejoin="round" strokeLinecap="round" />
          {showDots && pts.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="3" fill={color} />
          ))}
        </>
      )}
      {isEmpty && (
        <line x1={pad.l} y1={H - pad.b} x2={W - pad.r} y2={H - pad.b}
          stroke={color} strokeWidth="1.5" strokeOpacity="0.2" strokeDasharray="4 4" />
      )}
    </svg>
  );
}

// ── Bar chart — gradient bars, rounded tops ───────────────────────────────────
function GradBarChart({ data, labels, color = T.blue, accentLast = true }) {
  const H = 100, barGap = 4;
  const max = Math.max(...data, 1);
  const n = data.length;
  const barW = (100 / n) - barGap / n;

  return (
    <div style={{ width: '100%' }}>
      <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none"
        style={{ width: '100%', height: H, display: 'block' }}>
        <defs>
          <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.9" />
            <stop offset="100%" stopColor={color} stopOpacity="0.25" />
          </linearGradient>
          <linearGradient id="barGradDim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.35" />
            <stop offset="100%" stopColor={color} stopOpacity="0.08" />
          </linearGradient>
        </defs>
        {data.map((v, i) => {
          const h = Math.max((v / max) * (H - 4), v > 0 ? 3 : 0);
          const x = i * (100 / n) + barGap / 2;
          const isLast = i === n - 1;
          return (
            <rect key={i}
              x={x} y={H - h} width={barW} height={h} rx="2"
              fill={accentLast && isLast ? 'url(#barGrad)' : 'url(#barGradDim)'}
            />
          );
        })}
      </svg>
      <div style={{ display: 'flex', marginTop: 4 }}>
        {labels.map((l, i) => (
          <div key={i} style={{ flex: 1, textAlign: 'center', fontSize: 9,
            fontWeight: i === labels.length - 1 ? 600 : 400, color: i === labels.length - 1 ? T.blue : T.sub }}>
            {l}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Arc gauge for success rate ────────────────────────────────────────────────
function ArcGauge({ pct, color = T.green }) {
  const r = 36, cx = 50, cy = 50, stroke = 7;
  const circ = Math.PI * r; // half circle
  const dash = (pct / 100) * circ;
  return (
    <svg viewBox="0 0 100 58" style={{ width: 120, height: 70 }}>
      <defs>
        <linearGradient id="gaugeGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={T.blue} />
          <stop offset="100%" stopColor={color} />
        </linearGradient>
      </defs>
      {/* Track */}
      <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
        fill="none" stroke={T.dim} strokeWidth={stroke} strokeLinecap="round" />
      {/* Fill */}
      <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
        fill="none" stroke="url(#gaugeGrad)" strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={`${dash} ${circ}`} />
    </svg>
  );
}

// ── Animated number counter ───────────────────────────────────────────────────
function AnimNum({ target, prefix = '', suffix = '', decimals = 0, fmt = false }) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!target) { setVal(0); return; }
    let start = null;
    const dur = 800;
    function step(ts) {
      if (!start) start = ts;
      const p = Math.min((ts - start) / dur, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      const v = target * ease;
      setVal(decimals ? v.toFixed(decimals) : fmt ? Math.round(v).toLocaleString() : Math.round(v));
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }, [target]);
  return <>{prefix}{val}{suffix}</>;
}

// ── Scatter dot chart for KPI card ───────────────────────────────────────────
// Smooth gradient-area trend line — for genuine day-indexed series only
// (a single non-zero point among zeros no longer reads as a jarring spike,
// since the curve eases into it instead of jumping between discrete dots).
function Spark({ data, color, id }) {
  const W = 80, H = 28, pad = 3;
  const isEmpty = data.every(v => v === 0);
  if (isEmpty) return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: W, height: H }}>
      <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke={color} strokeOpacity="0.12" strokeWidth="1" strokeDasharray="3 3" />
    </svg>
  );
  const n = data.length;
  const max = Math.max(...data, 1);
  const pts = data.map((v, i) => [
    (i / Math.max(n - 1, 1)) * (W - pad * 2) + pad,
    H - pad - (v / max) * (H - pad * 2 - 2),
  ]);
  let line = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const mx = (pts[i - 1][0] + pts[i][0]) / 2;
    line += ` C ${mx} ${pts[i - 1][1]}, ${mx} ${pts[i][1]}, ${pts[i][0]} ${pts[i][1]}`;
  }
  const gid = `hpspk-${id}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: W, height: H }} overflow="visible">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L ${pts[n - 1][0]} ${H} L ${pts[0][0]} ${H} Z`} fill={`url(#${gid})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.4" strokeOpacity="0.85" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={pts[n - 1][0]} cy={pts[n - 1][1]} r="2.5" fill={color} />
    </svg>
  );
}

// Fill bar — for ratio/percentage metrics that were never really a time
// series in the first place (active-of-total, success rate); a simple
// honest fill reads cleanly regardless of how sparse the underlying data is.
function RatioBar({ pct, color }) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div style={{ width: 80, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 5 }}>
      <div style={{ width: '100%', height: 5, borderRadius: 3, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${clamped}%`, background: color, borderRadius: 3, transition: 'width 0.6s cubic-bezier(0.16,1,0.3,1)' }} />
      </div>
      <span style={{ fontSize: 8.5, color, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{Math.round(clamped)}%</span>
    </div>
  );
}

// ── Status helpers ────────────────────────────────────────────────────────────
const statusColor = s => s === 'active' ? T.green : s === 'pending_setup' ? T.amber : T.sub;
const statusLabel = s => s === 'active' ? 'Active' : s === 'pending_setup' ? 'Setup' : 'Paused';

// ── Today's Recap — the dashboard's briefing: what got done, and what needs
// you, in plain English, pulled from real execution logs (GET /workflow/recap).
function DailyRecapSection({ recap, navigate }) {
  if (!recap || (!recap.runsToday && !recap.needsAttention?.length)) return null;
  const { runsToday, succeeded, failed, highlights, needsAttention } = recap;

  return (
    <div style={{
      background: `linear-gradient(180deg, ${T.card2}, ${T.card})`,
      border: `1px solid ${T.border}`, borderRadius: 16, padding: '18px 20px 16px',
      display: 'flex', flexDirection: 'column', gap: 14, flexShrink: 0,
    }}>
      <div>
        <div style={{ fontSize: 15, fontWeight: 800, color: T.text, letterSpacing: '-0.02em' }}>Today's Recap</div>
        <div style={{ fontSize: 11.5, color: T.sub, marginTop: 3, lineHeight: 1.5 }}>
          {runsToday > 0 ? (
            <>Your team ran <strong style={{ color: T.text }}>{runsToday}</strong> time{runsToday !== 1 ? 's' : ''} in the last 24 hours
              {' — '}<span style={{ color: T.green, fontWeight: 600 }}>{succeeded} done</span>
              {failed > 0 && <>, <span style={{ color: T.red, fontWeight: 600 }}>{failed} need a look</span></>}.
            </>
          ) : 'Nothing has run in the last 24 hours yet.'}
        </div>
      </div>

      {highlights?.length > 0 && (
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2 }}>
          {highlights.map((h, i) => (
            <div key={i} style={{
              flexShrink: 0, minWidth: 190, maxWidth: 230, background: T.muted, border: `1px solid ${T.border}`,
              borderRadius: 12, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 7,
            }}>
              <div style={{ fontSize: 12, color: T.text, lineHeight: 1.4 }}>{h.text}</div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ fontSize: 10, color: T.sub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.agentTitle}</span>
                <span style={{ fontSize: 10, color: T.sub, flexShrink: 0 }}>{formatRelative(h.timestamp)}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {needsAttention?.length > 0 && (
        <div style={{
          display: 'flex', flexDirection: 'column', gap: 6,
          paddingTop: highlights?.length ? 12 : 0,
          borderTop: highlights?.length ? `1px solid ${T.border}` : 'none',
        }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: T.sub, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            Needs attention
          </div>
          {needsAttention.map((item, i) => (
            <div key={i}
              onClick={() => navigate(item.type === 'setup' ? `/my-agents/${item.instanceId}` : '/my-agents')}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer',
                background: item.type === 'failure' ? 'rgba(239,68,68,0.06)' : 'rgba(245,158,11,0.06)',
                border: `1px solid ${item.type === 'failure' ? 'rgba(239,68,68,0.25)' : 'rgba(245,158,11,0.25)'}`,
                borderRadius: 10, padding: '8px 12px', transition: 'border-color 0.15s',
              }}>
              <div style={{ width: 6, height: 6, borderRadius: '50%', flexShrink: 0,
                background: item.type === 'failure' ? T.red : T.amber }} />
              <span style={{ fontSize: 11.5, color: T.text, flex: 1, lineHeight: 1.4 }}>
                {item.type === 'setup'
                  ? <><strong>{item.agentTitle}</strong> is waiting on {item.bindings.join(', ')}</>
                  : <><strong>{item.agentTitle}</strong> failed {item.count > 1 ? `${item.count} times` : 'once'} today — {item.lastError}</>}
              </span>
              <span style={{ fontSize: 12, color: T.sub, flexShrink: 0 }}>&rarr;</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function HomePage() {
  const [agents,        setAgents]        = useState([]);
  const [activity,      setActivity]      = useState([]);
  const [sparksCatalog, setSparksCatalog] = useState([]);
  const [recap,         setRecap]         = useState(null);
  const [loading,       setLoading]       = useState(true);
  const { user, runningAgents } = useStore();
  const navigate = useNavigate();

  useEffect(() => {
    Promise.all([
      api.get('/agents/my'),
      api.get('/workflow/activity').catch(() => ({ data: { logs: [] } })),
      api.get('/agents/sparks').catch(() => ({ data: { sparks: [] } })),
      api.get('/workflow/recap').catch(() => ({ data: null })),
    ]).then(([ar, actr, sr, rcr]) => {
      setAgents(ar.data.agents || []);
      setActivity(actr.data.logs || []);
      setSparksCatalog(sr.data.sparks || []);
      setRecap(rcr.data);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  // ── Group agents by spark ───────────────────────────────────────────────────
  const { sparkGroups, ungroupedAgents } = useMemo(() => {
    const groups = {};
    const ungrouped = [];
    for (const agent of agents) {
      const sid = agent.bindings?._sparkId;
      if (sid) {
        if (!groups[sid]) groups[sid] = [];
        groups[sid].push(agent);
      } else {
        ungrouped.push(agent);
      }
    }
    return { sparkGroups: groups, ungroupedAgents: ungrouped };
  }, [agents]);

  // ── Real KPIs — 0 when no data ─────────────────────────────────────────────
  const totalExecs  = agents.reduce((s, a) => s + (a.kpiData?.executions || 0), 0);
  const activeCount = agents.filter(a => a.status === 'active').length;
  const avgSuccess  = agents.length
    ? Math.round(agents.reduce((s, a) => s + (a.kpiData?.successRate || 0), 0) / agents.length * 10) / 10
    : 0;
  const estRevenue  = totalExecs * 12;

  // ── Real chart data: last 7 days from activity log ─────────────────────────
  const execsByDay = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const daysAgo = 6 - i;
      const target = new Date();
      target.setDate(target.getDate() - daysAgo);
      const ds = target.toDateString();
      return activity.filter(a => a.timestamp && new Date(a.timestamp).toDateString() === ds).length;
    });
  }, [activity]);

  const dayLabels = Array.from({ length: 7 }, (_, i) => dayLabel(6 - i));

  // ── Per-agent execution sparklines (last 7 days) — all real ───────────────
  const agentList = agents.length > 0 ? agents : [];

  // ── Greeting ───────────────────────────────────────────────────────────────
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const dateStr = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  const hasData = agents.length > 0 || activity.length > 0;

  // ── Highlights: latest run + anything that needs attention ─────────────────
  const latestActivity = activity[0];
  const needsSetupCount = agents.filter(a => a.status === 'pending_setup').length;
  const failedTodayCount = activity.filter(a => a.timestamp && new Date(a.timestamp).toDateString() === new Date().toDateString() && !a.success).length;
  const topAgent = agents.length
    ? agents.reduce((best, a) => (a.kpiData?.executions || 0) > (best.kpiData?.executions || 0) ? a : best, agents[0])
    : null;

  const highlightRows = [];
  if (needsSetupCount > 0) {
    highlightRows.push({ dot: T.amber, label: `${needsSetupCount} agent${needsSetupCount !== 1 ? 's' : ''} need setup` });
  }
  if (failedTodayCount > 0) {
    highlightRows.push({ dot: T.red, label: `${failedTodayCount} run${failedTodayCount !== 1 ? 's' : ''} failed today` });
  }
  if (needsSetupCount === 0 && failedTodayCount === 0) {
    highlightRows.push({ dot: T.green, label: 'No issues to review' });
  }
  if (topAgent && (topAgent.kpiData?.executions || 0) > 0) {
    highlightRows.push({ dot: T.blue, label: `${topAgent.title} leads with ${topAgent.kpiData.executions} run${topAgent.kpiData.executions !== 1 ? 's' : ''}` });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden',
      background: T.bg, fontFamily: T.font }}>

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '13px 20px', borderBottom: `1px solid ${T.border}`, flexShrink: 0,
        background: T.card }}>
        <div>
          <h1 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: T.text }}>
            {greeting}{user?.name ? `, ${user.name.split(' ')[0]}` : ''}
          </h1>
          <div style={{ fontSize: 11, color: T.sub, marginTop: 2 }}>{dateStr}</div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {!hasData && !loading && (
            <span style={{ fontSize: 11, color: T.amber, background: 'rgba(245,158,11,0.08)',
              border: `1px solid rgba(245,158,11,0.2)`, borderRadius: 20, padding: '4px 10px' }}>
              No agents running yet
            </span>
          )}
          <button onClick={() => navigate('/discover')}
            style={{ background: T.blue, color: '#fff', border: 'none', borderRadius: 20,
              padding: '7px 16px', fontSize: 12, fontWeight: 600, cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 14, lineHeight: 1 }}>+</span> Add Agent
          </button>
        </div>
      </div>

      {/* ── Scrollable body ─────────────────────────────────────────────────── */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '14px 16px',
        display: 'flex', flexDirection: 'column', gap: 12 }}>

        {/* ── KPI row ─────────────────────────────────────────────────────── */}
        {loading ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10 }}>
            {[0,1,2,3].map(i => (
              <div key={i} style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 14, padding: '16px 16px 20px', animation: 'skelPulse 1.4s ease-in-out infinite' }}>
                <div style={{ width: '45%', height: 8, background: T.dim, borderRadius: 4, marginBottom: 14 }} />
                <div style={{ width: '65%', height: 22, background: T.dim, borderRadius: 5, marginBottom: 12 }} />
                <div style={{ width: '30%', height: 8, background: T.dim, borderRadius: 4 }} />
              </div>
            ))}
          </div>
        ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10 }}>
          {[
            {
              label: 'Active Workers', value: activeCount,
              sub: `of ${agents.length} deployed`, color: T.blue,
              ratio: agents.length > 0 ? (activeCount / agents.length) * 100 : 0,
              icon: (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="3"/><path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83"/>
                </svg>
              ),
            },
            {
              label: 'Executions', animated: totalExecs,
              sub: 'total runs', color: T.purple,
              spark: execsByDay,
              icon: (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
                </svg>
              ),
            },
            {
              label: 'Success Rate', animated: avgSuccess, suffix: '%', decimals: 1,
              sub: avgSuccess >= 95 ? '↑ On target' : avgSuccess > 0 ? 'Below target' : 'No data yet',
              color: avgSuccess >= 95 ? T.green : avgSuccess > 0 ? T.amber : T.sub,
              ratio: avgSuccess,
              icon: (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
                </svg>
              ),
            },
            {
              label: 'Est. Revenue', animated: estRevenue, prefix: '$', fmt: true,
              sub: 'this month', color: T.amber,
              spark: execsByDay.map(v => v * 12),
              icon: (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
                </svg>
              ),
            },
          ].map((k, i) => (
            <div key={i} style={{
              background: T.card, border: `1px solid ${T.border}`, borderRadius: 14,
              padding: '16px 16px 12px', position: 'relative', overflow: 'hidden',
              cursor: 'default', transition: 'border-color 0.2s',
            }}
              onMouseOver={e => e.currentTarget.style.borderColor = k.color + '55'}
              onMouseOut={e => e.currentTarget.style.borderColor = T.border}
            >
              {/* Glow */}
              <div style={{ position: 'absolute', top: -20, right: -20, width: 80, height: 80,
                borderRadius: '50%', background: k.color, opacity: 0.06, pointerEvents: 'none' }} />

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span style={{ fontSize: 10, fontWeight: 600, color: T.sub, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  {k.label}
                </span>
                <span style={{ color: k.color, opacity: 0.7 }}>{k.icon}</span>
              </div>

              <div style={{ fontSize: 26, fontWeight: 800, color: T.text, letterSpacing: '-0.03em', lineHeight: 1 }}>
                {k.value !== undefined ? k.value : (
                  <AnimNum target={k.animated} prefix={k.prefix} suffix={k.suffix}
                    decimals={k.decimals || 0} fmt={k.fmt} />
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 10 }}>
                <span style={{ fontSize: 10, color: T.sub }}>{k.sub}</span>
                {k.ratio !== undefined
                  ? <RatioBar pct={k.ratio} color={k.color} />
                  : <Spark data={k.spark?.length ? k.spark : [0,0,0,0,0,0,0]} color={k.color} id={i} />}
              </div>
            </div>
          ))}
        </div>
        )}

        {/* ── Today's Recap — plain-English briefing + real problems to fix ──── */}
        <DailyRecapSection recap={recap} navigate={navigate} />

        {/* ── Running Now module ──────────────────────────────────────────────── */}
        <RunningNowModule runningAgents={runningAgents} agents={agents} navigate={navigate} />

        {/* ── Main row: insights card + execution chart ─────────────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 2fr)', gap: 12, minHeight: 200, flexShrink: 0 }}>

          {/* AI Insights card */}
          <div style={{
            background: `radial-gradient(ellipse at top left, rgba(91,138,255,0.18) 0%, ${T.card} 65%)`,
            border: `1px solid ${T.border}`, borderRadius: 14, padding: '18px 18px 14px',
            display: 'flex', flexDirection: 'column', position: 'relative', overflow: 'hidden',
          }}>
            {/* Grid texture overlay */}
            <div style={{ position: 'absolute', inset: 0, opacity: 0.04, pointerEvents: 'none',
              backgroundImage: 'linear-gradient(rgba(91,138,255,1) 1px, transparent 1px), linear-gradient(90deg, rgba(91,138,255,1) 1px, transparent 1px)',
              backgroundSize: '24px 24px' }} />

            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 14, position: 'relative' }}>
              <div style={{ width: 26, height: 26, borderRadius: 8, background: 'rgba(91,138,255,0.2)',
                border: `1px solid rgba(91,138,255,0.3)`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={T.blue} strokeWidth="2">
                  <path d="M12 2a10 10 0 1 0 10 10"/><path d="M12 6v6l4 2"/><path d="M18 2l4 4-4 4"/>
                </svg>
              </div>
              <span style={{ fontSize: 12, fontWeight: 700, color: T.text }}>Highlights</span>
            </div>

            {hasData ? (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, position: 'relative', minHeight: 0 }}>
                {latestActivity ? (
                  <div>
                    <div style={{ fontSize: 10, fontWeight: 600, color: T.sub, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>
                      Latest run
                    </div>
                    <div style={{ fontSize: 18, fontWeight: 800, color: T.text, lineHeight: 1.3, letterSpacing: '-0.02em',
                      overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical' }}>
                      {latestActivity.agentTitle}
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 600, color: latestActivity.success ? T.blue : T.red }}>
                      {latestActivity.success ? 'completed' : 'failed'} {formatRelative(latestActivity.timestamp)}
                    </span>
                  </div>
                ) : (
                  <div style={{ fontSize: 18, fontWeight: 800, color: T.text, lineHeight: 1.3, letterSpacing: '-0.02em' }}>
                    No runs yet —<br /><span style={{ color: T.blue }}>agents are ready</span>
                  </div>
                )}
                <div style={{ flex: 1 }} />
                {highlightRows.map((r, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ width: 5, height: 5, borderRadius: '50%', background: r.dot, flexShrink: 0 }} />
                    <span style={{ fontSize: 11, color: T.sub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.label}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8, position: 'relative' }}>
                <div style={{ fontSize: 18, fontWeight: 700, color: T.text, lineHeight: 1.3 }}>
                  Get started —<br />
                  <span style={{ color: T.blue }}>install your first agent</span>
                </div>
                <div style={{ fontSize: 11, color: T.sub, lineHeight: 1.5 }}>
                  Choose from 76 pre-built agents and connect your tools.
                </div>
                <button onClick={() => navigate('/discover')}
                  style={{ marginTop: 4, padding: '8px 14px', borderRadius: 20, border: 'none',
                    background: T.blue, color: '#fff', fontSize: 11, fontWeight: 600, cursor: 'pointer',
                    width: 'fit-content', fontFamily: T.font }}>
                  Browse agents →
                </button>
              </div>
            )}
          </div>

          {/* Executions chart */}
          <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 14, padding: '18px 18px 12px',
            display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: T.text }}>Executions</div>
                <div style={{ fontSize: 11, color: T.sub, marginTop: 1 }}>Last 7 days</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 22, fontWeight: 800, color: T.text, letterSpacing: '-0.03em' }}>
                  {execsByDay.reduce((a,b)=>a+b,0)}
                </div>
                <div style={{ fontSize: 10, color: T.sub }}>total runs</div>
              </div>
            </div>
            <div style={{ flex: 1 }}>
              <GradBarChart data={execsByDay} labels={dayLabels} color={T.blue} />
            </div>
            {/* Bottom stats */}
            <div style={{ display: 'flex', gap: 16, marginTop: 10, paddingTop: 10, borderTop: `1px solid ${T.border}` }}>
              {[
                { label: 'Today',    val: execsByDay[6] },
                { label: 'This week', val: execsByDay.reduce((a,b)=>a+b,0) },
                { label: 'Agents',   val: agents.length },
              ].map((s, i) => (
                <div key={i}>
                  <div style={{ fontSize: 9, color: T.sub, textTransform: 'uppercase', letterSpacing: '0.07em' }}>{s.label}</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: T.text, marginTop: 1 }}>{s.val}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Bottom row: agent health + activity feed + success gauge ─────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr)', gap: 12, minHeight: 200, flexShrink: 0 }}>

          {/* Your Workers — spark groups */}
          <SparkWorkersPanel
            sparkGroups={sparkGroups}
            ungroupedAgents={ungroupedAgents}
            sparksCatalog={sparksCatalog}
            navigate={navigate}
          />

          {/* Success rate gauge */}
          <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 14, padding: '16px 18px',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: T.text }}>Success Rate</span>
            </div>
            <ArcGauge pct={avgSuccess} color={avgSuccess >= 95 ? T.green : avgSuccess > 0 ? T.amber : T.sub} />
            <div style={{ textAlign: 'center', marginTop: -8 }}>
              <div style={{ fontSize: 28, fontWeight: 800, color: T.text, letterSpacing: '-0.03em' }}>
                {avgSuccess > 0 ? `${avgSuccess.toFixed(1)}%` : '—'}
              </div>
              <div style={{ fontSize: 10, color: T.sub, marginTop: 2 }}>
                {avgSuccess >= 95 ? 'Exceeding target' : avgSuccess > 0 ? 'Below 95% target' : 'No runs yet'}
              </div>
            </div>
            <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', fontSize: 9, color: T.sub }}>
              <span>0%</span><span style={{ color: avgSuccess >= 95 ? T.green : T.sub }}>Target 95%</span><span>100%</span>
            </div>
          </div>

          {/* Activity feed */}
          <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 14, padding: '16px 18px',
            display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: T.text, marginBottom: 10, flexShrink: 0 }}>Activity</div>
            <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1 }}>
              {activity.length === 0 ? (
                <div style={{ fontSize: 11, color: T.sub, paddingTop: 12, lineHeight: 1.6, textAlign: 'center' }}>
                  Activity will appear<br />once agents run
                </div>
              ) : activity.slice(0, 12).map((a, i) => (
                <div key={a.id || i} style={{ padding: '6px 0',
                  borderBottom: i < Math.min(activity.length, 12) - 1 ? `1px solid ${T.border}` : 'none' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 1 }}>
                    <div style={{ width: 5, height: 5, borderRadius: '50%', flexShrink: 0,
                      background: a.success ? T.green : T.red }} />
                    <span style={{ fontSize: 11, fontWeight: 600, flex: 1, minWidth: 0, color: T.text,
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {a.agentTitle}
                    </span>
                    <span style={{ fontSize: 9, color: T.sub, whiteSpace: 'nowrap' }}>{formatRelative(a.timestamp)}</span>
                  </div>
                  <div style={{ fontSize: 10, color: T.sub, paddingLeft: 11 }}>
                    {a.success
                      ? `${a.stepsSucceeded || 0}/${a.stepsTotal || 0} steps`
                      : a.error?.slice(0, 28) || 'failed'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>

      <style>{`
        @keyframes barShimmer     { 0%{transform:translateX(-120%)} 100%{transform:translateX(220%)} }
        @keyframes indeterminate  { 0%{transform:translateX(-100%) scaleX(0.4)} 40%{transform:translateX(30%) scaleX(0.8)} 100%{transform:translateX(200%) scaleX(0.4)} }
        @keyframes runningPulse   { 0%,100%{opacity:1} 50%{opacity:0.4} }
        @keyframes runningBounce  { 0%,100%{transform:scaleY(0.4)} 50%{transform:scaleY(1)} }
        @keyframes runModuleIn    { from{opacity:0;transform:translateY(-8px)} to{opacity:1;transform:translateY(0)} }
        @keyframes skelPulse      { 0%,100%{opacity:1} 50%{opacity:0.45} }
      `}</style>
    </div>
  );
}

// ── Spark Workers Panel ───────────────────────────────────────────────────────
function SparkWorkerCard({ sparkId, members, meta, navigate }) {
  const th = CAT_THEME[meta?.category] || DEFAULT_THEME;
  const activeN = members.filter(a => a.status === 'active').length;
  const totalRuns = members.reduce((s, a) => s + (a.kpiData?.executions || 0), 0);
  const title = meta?.title || sparkId.replace(/^spark-(custom-)?/, '').replace(/-[a-z0-9]{6,}$/, '').replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

  return (
    <div
      onClick={() => navigate(`/my-agents/spark/${sparkId}`, { state: { spark: meta } })}
      style={{
        borderRadius: 12, overflow: 'hidden',
        border: `1px solid ${T.border}`, cursor: 'pointer',
        transition: 'border-color 0.15s, transform 0.15s',
      }}
      onMouseOver={e => { e.currentTarget.style.borderColor = 'rgba(91,138,255,0.35)'; e.currentTarget.style.transform = 'translateY(-1px)'; }}
      onMouseOut={e => { e.currentTarget.style.borderColor = T.border; e.currentTarget.style.transform = 'none'; }}
    >
      {/* Gradient header */}
      <div style={{
        padding: '10px 12px 9px',
        background: `linear-gradient(${th.g})`,
        position: 'relative', overflow: 'hidden',
      }}>
        <div style={{
          position: 'absolute', inset: 0, opacity: 0.15,
          backgroundImage: 'radial-gradient(circle at 80% 50%, rgba(255,255,255,0.4) 0%, transparent 60%)',
          pointerEvents: 'none',
        }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, position: 'relative' }}>
          <span style={{
            width: 20, height: 20, borderRadius: 6, flexShrink: 0,
            background: 'rgba(0,0,0,0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff',
          }}>
            <AgentSvgIcon category={meta?.category} size={11} />
          </span>
          <span style={{ fontSize: 11.5, fontWeight: 700, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, minWidth: 0, marginRight: 8 }}>
            {title}
          </span>
          <span style={{
            fontSize: 9, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase',
            padding: '2px 6px', borderRadius: 4, flexShrink: 0,
            background: 'rgba(0,0,0,0.25)', color: 'rgba(255,255,255,0.85)',
          }}>{meta?.category || 'Custom'}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 5, position: 'relative' }}>
          <span style={{ fontSize: 9.5, color: 'rgba(255,255,255,0.7)' }}>
            <span style={{ fontWeight: 700, color: activeN === members.length ? '#4ade80' : 'rgba(255,255,255,0.9)' }}>{activeN}</span>/{members.length} active
          </span>
          <span style={{ fontSize: 9.5, color: 'rgba(255,255,255,0.7)' }}>
            <span style={{ fontWeight: 700, color: 'rgba(255,255,255,0.9)' }}>{totalRuns}</span> runs
          </span>
        </div>
      </div>

      {/* Worker list — up to 3 */}
      <div style={{ background: T.card, padding: '7px 10px', display: 'flex', flexDirection: 'column', gap: 3 }}>
        {members.slice(0, 3).map(a => (
          <div key={a.instanceId} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <div style={{ width: 5, height: 5, borderRadius: '50%', flexShrink: 0, background: a.status === 'active' ? T.green : T.sub }} />
            <span style={{ fontSize: 10.5, color: 'rgba(255,255,255,0.6)', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {a.title}
            </span>
            <span style={{ fontSize: 9, color: T.sub }}>{a.kpiData?.executions || 0}</span>
          </div>
        ))}
        {members.length > 3 && (
          <div style={{ fontSize: 9.5, color: T.sub, paddingLeft: 12 }}>+{members.length - 3} more workers</div>
        )}
      </div>
    </div>
  );
}

function SparkWorkersPanel({ sparkGroups, ungroupedAgents, sparksCatalog, navigate }) {
  const sparkIds = Object.keys(sparkGroups);
  const hasWorkers = sparkIds.length > 0 || ungroupedAgents.length > 0;

  return (
    <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 14, padding: '16px 18px', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexShrink: 0 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: T.text }}>Your Workers</span>
        <button onClick={() => navigate('/my-agents')}
          style={{ fontSize: 10, color: T.blue, background: 'none', border: 'none', cursor: 'pointer', fontFamily: T.font, fontWeight: 600, padding: 0 }}>
          View all →
        </button>
      </div>

      {!hasWorkers ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, textAlign: 'center' }}>
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="1.5">
            <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
          </svg>
          <div style={{ fontSize: 12, color: T.sub, lineHeight: 1.5 }}>
            No workers deployed yet.<br />
            Tell Indy what you want to build.
          </div>
          <button onClick={() => navigate('/discover')}
            style={{ padding: '7px 14px', borderRadius: 20, background: T.blue, border: 'none', color: '#fff', fontSize: 11, fontWeight: 600, cursor: 'pointer', fontFamily: T.font }}>
            Browse workers →
          </button>
        </div>
      ) : (
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 7 }}>
          {sparkIds.map(sid => {
            const meta = sparksCatalog.find(s => s.id === sid);
            return (
              <SparkWorkerCard key={sid} sparkId={sid} members={sparkGroups[sid]} meta={meta} navigate={navigate} />
            );
          })}
          {ungroupedAgents.length > 0 && (
            <div>
              {sparkIds.length > 0 && (
                <div style={{ fontSize: 9.5, fontWeight: 600, color: T.sub, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 5, marginTop: 4 }}>
                  Individual
                </div>
              )}
              {ungroupedAgents.map((a, i) => (
                <div key={i} onClick={() => navigate(`/my-agents/${a.instanceId}`)}
                  style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 9px', borderRadius: 8,
                    cursor: 'pointer', transition: 'background 0.15s', marginBottom: 2 }}
                  onMouseOver={e => e.currentTarget.style.background = T.dim}
                  onMouseOut={e => e.currentTarget.style.background = 'transparent'}
                >
                  <div style={{ width: 5, height: 5, borderRadius: '50%', flexShrink: 0, background: statusColor(a.status) }} />
                  <span style={{ fontSize: 11.5, flex: 1, minWidth: 0, color: T.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.title}</span>
                  <span style={{ fontSize: 9.5, color: T.sub }}>{a.kpiData?.executions || 0} runs</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Running Now Module ────────────────────────────────────────────────────────
function ElapsedTimer({ startedAt }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 250);
    return () => clearInterval(id);
  }, [startedAt]);
  const m = Math.floor(elapsed / 60);
  const s = elapsed % 60;
  return <>{m > 0 ? `${m}m ${s}s` : `${s}s`}</>;
}

function RunningNowModule({ runningAgents, agents, navigate }) {
  const runningIds  = Object.keys(runningAgents);
  const runningList = runningIds.map(id => {
    const meta  = runningAgents[id];
    const agent = agents.find(a => a.instanceId === id);
    const th    = CAT_THEME[meta.category] || DEFAULT_THEME;
    return { instanceId: id, meta, agent, th };
  });

  if (runningList.length === 0) return null;

  return (
    <div style={{ animation: 'runModuleIn 0.3s cubic-bezier(0.16,1,0.3,1) both' }}>
      <div style={{ background: 'rgba(91,138,255,0.04)', border: '1px solid rgba(91,138,255,0.18)', borderRadius: 14, padding: '14px 16px', boxShadow: '0 0 32px rgba(91,138,255,0.06)' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 14 }}>
              {[0,1,2].map(i => (
                <div key={i} style={{ width: 3, height: '100%', background: '#5B8AFF', borderRadius: 1.5, animation: `runningBounce 1s ease-in-out ${i * 0.15}s infinite` }} />
              ))}
            </div>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#5B8AFF' }}>Running Now</span>
            <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20, background: 'rgba(91,138,255,0.15)', color: '#5B8AFF', border: '1px solid rgba(91,138,255,0.25)' }}>
              {runningList.length}
            </span>
          </div>
          <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', animation: 'runningPulse 2s ease-in-out infinite' }}>Live</span>
        </div>

        {/* Running agent cards — up to 4 per row */}
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(runningList.length, 4)}, 1fr)`, gap: 8 }}>
          {runningList.map(({ instanceId, meta, agent, th }) => (
            <div key={instanceId}
              onClick={() => navigate(`/my-agents/${instanceId}`)}
              style={{ background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 11, overflow: 'hidden', cursor: 'pointer', transition: 'border-color 0.15s, transform 0.15s' }}
              onMouseOver={e => { e.currentTarget.style.borderColor='rgba(91,138,255,0.35)'; e.currentTarget.style.transform='translateY(-1px)'; }}
              onMouseOut={e => { e.currentTarget.style.borderColor='rgba(255,255,255,0.07)'; e.currentTarget.style.transform='none'; }}>

              {/* Shimmer bar — same pattern as MyAgents cards */}
              <div style={{ height: 3, background: `linear-gradient(${th.g})`, position: 'relative', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.9) 50%, transparent 100%)', animation: 'barShimmer 1.4s linear infinite' }} />
              </div>

              <div style={{ padding: '10px 12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <div style={{ width: 28, height: 28, borderRadius: 8, background: `linear-gradient(${th.g})`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="rgba(255,255,255,0.85)" stroke="none">
                      <path d="M12 2a10 10 0 100 20A10 10 0 0012 2zm0 5a1 1 0 110 2 1 1 0 010-2zm0 4a1 1 0 011 1v4a1 1 0 11-2 0v-4a1 1 0 011-1z"/>
                    </svg>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {meta.title || agent?.title || 'Agent'}
                    </div>
                    <div style={{ fontSize: 9, color: 'rgba(91,138,255,0.8)', fontWeight: 600 }}>
                      <ElapsedTimer startedAt={meta.startedAt} /> elapsed
                    </div>
                  </div>
                  <div style={{ width: 7, height: 7, borderRadius: '50%', background: '#5B8AFF', boxShadow: '0 0 6px rgba(91,138,255,0.8)', animation: 'runningPulse 1s ease-in-out infinite', flexShrink: 0 }} />
                </div>
                {/* Indeterminate progress */}
                <div style={{ height: 2, background: 'rgba(91,138,255,0.1)', borderRadius: 1, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: '40%', background: 'linear-gradient(90deg, transparent, #5B8AFF, transparent)', borderRadius: 1, animation: 'indeterminate 1.8s ease-in-out infinite', transformOrigin: 'left' }} />
                </div>
              </div>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}
