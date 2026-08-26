import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import api from '../lib/api.js';
import toast from 'react-hot-toast';
import NodeEditor from '../components/NodeEditor.jsx';
import AgentInputForm from '../components/AgentInputForm.jsx';
import ErrorBoundary from '../components/ErrorBoundary.jsx';
import { CAT_THEME, DEFAULT_THEME, AgentSvgIcon } from '../lib/agentIcons.jsx';
import { IntegrationIcon } from '../lib/integrationIcons.jsx';
import { useStore } from '../lib/store.js';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';

// Knowledge is a module inside Overview now — it's part of what the agent
// has to work with, not a separate destination.
const TABS = ['Overview', 'Node Editor'];

const BINDING_META = {
  email:              { label: 'Gmail / Email',     color: '#4285F4' },
  phone:              { label: 'Phone / Twilio',    color: '#F22F46' },
  calendar:           { label: 'Google Calendar',   color: '#1A73E8' },
  slack:              { label: 'Slack',             color: '#9B59B6' },
  crm:                { label: 'CRM / HubSpot',     color: '#FF7A59' },
  ecommerce_platform: { label: 'Shopify',           color: '#96BF48' },
  knowledge_base:     { label: 'Knowledge Base',    color: '#6B7280' },
  hr_system:          { label: 'HR System',         color: '#EC4899' },
  accounting:         { label: 'Accounting',        color: '#2CA01C' },
  data_sources:       { label: 'Data Sources',      color: '#3B82F6' },
  social_accounts:    { label: 'Social Accounts',   color: '#1DA1F2' },
  review_platforms:   { label: 'Review Platforms',  color: '#F59E0B' },
  content_source:     { label: 'Content Source',    color: '#8B5CF6' },
  inventory_system:   { label: 'Inventory',         color: '#10B981' },
  sheets:             { label: 'Google Sheets',     color: '#34A853' },
  competitor_urls:    { label: 'Competitor URLs',   color: '#6366F1' },
};

// ─── Design tokens — shared glass/night-sky set, plus this page's own layout
// tokens (r/pad/gap) and a couple of accent colors tuned slightly brighter
// than GT's for the charts below (green/red/amber/purple already existed
// here before the shared module did, kept as-is so the charts don't shift). ──
const T = {
  ...GT,
  green:  '#4ade80',
  red:    '#f87171',
  amber:  '#fbbf24',
  purple: '#a78bfa',
  r:      '16px',
  pad:    '18px 20px',
  gap:    16,
};

// ─── Smooth cubic-bezier SVG path ─────────────────────────────────────────────
function smoothPath(pts) {
  if (pts.length < 2) return '';
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const cx = (pts[i-1][0] + pts[i][0]) / 2;
    d += ` C ${cx} ${pts[i-1][1]}, ${cx} ${pts[i][1]}, ${pts[i][0]} ${pts[i][1]}`;
  }
  return d;
}

// ─── Area chart ───────────────────────────────────────────────────────────────
function AreaChart({ data, color = T.blue, height = 100, uid }) {
  const W = 500, H = height;
  const max = Math.max(...data, 1);
  const pts = data.map((v, i) => [(i / Math.max(data.length - 1, 1)) * W, H - (v / max) * (H - 6) - 3]);
  const line = smoothPath(pts);
  const gid  = `area-${uid}`;
  return (
    <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ display: 'block' }}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%"   stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      {pts.length > 1 && (
        <>
          <path d={`${line} L ${pts[pts.length-1][0]} ${H} L 0 ${H} Z`} fill={`url(#${gid})`} />
          <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={pts[pts.length-1][0]} cy={pts[pts.length-1][1]} r="3.5" fill={color} />
        </>
      )}
    </svg>
  );
}

// ─── Stacked bar chart (success / fail per day) ───────────────────────────────
function StackedBars({ successData, failData, labels, height = 110 }) {
  const max = Math.max(...successData.map((s, i) => s + failData[i]), 1);
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 5, height: height + 18 }}>
      {successData.map((s, i) => {
        const f      = failData[i];
        const total  = s + f;
        const sH     = Math.max(total === 0 ? 2 : 0, (s / max) * height);
        const fH     = total === 0 ? 0 : Math.max(f > 0 ? 3 : 0, (f / max) * height);
        const isEmpty = total === 0;
        const isToday = i === successData.length - 1;
        return (
          <div key={i} title={`${labels?.[i]}: ${total} run${total !== 1 ? 's' : ''} (${s} ok, ${f} fail)`}
            style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0, cursor: 'default' }}>
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height }}>
              {fH > 0 && <div style={{ width: '100%', height: fH, background: isToday ? T.red : `${T.red}66`, borderRadius: f > 0 && s === 0 ? '3px 3px 0 0' : '3px 3px 0 0', flexShrink: 0 }} />}
              {sH > 0 && <div style={{ width: '100%', height: sH, background: isEmpty ? 'var(--n-border)' : isToday ? T.green : `${T.green}55`, borderRadius: fH > 0 ? '0' : '3px 3px 0 0', flexShrink: 0 }} />}
              {isEmpty && <div style={{ width: '100%', height: 2, background: 'var(--n-border)', borderRadius: '1px 1px 0 0', flexShrink: 0 }} />}
            </div>
            <span style={{ fontSize: 7, color: isToday ? T.sub : 'rgba(255,255,255,0.28)', marginTop: 5, lineHeight: 1 }}>{labels?.[i] || ''}</span>
          </div>
        );
      })}
    </div>
  );
}

// ─── Semicircle reliability gauge ─────────────────────────────────────────────
function SemiGauge({ pct, color }) {
  const r   = 52, cx = 70, arc = Math.PI * r;
  const fill = (Math.max(0, Math.min(pct, 100)) / 100) * arc;
  return (
    <svg width="140" height="86" viewBox="0 0 140 86" style={{ overflow: 'visible' }}>
      <path d={`M ${cx - r} 76 A ${r} ${r} 0 0 1 ${cx + r} 76`} fill="none" stroke="#1a1a1a" strokeWidth="10" strokeLinecap="round" />
      <path d={`M ${cx - r} 76 A ${r} ${r} 0 0 1 ${cx + r} 76`} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round"
        strokeDasharray={`${fill} ${arc}`} style={{ transition: 'stroke-dasharray 1s ease' }} />
    </svg>
  );
}

// ─── Mini sparkline (bars) ────────────────────────────────────────────────────
function Spark({ data, color = T.blue, height = 28 }) {
  const max = Math.max(...data, 1);
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height }}>
      {data.map((v, i) => (
        <div key={i} style={{ flex: 1, borderRadius: 2,
          height: `${Math.max(2, (v / max) * height)}px`,
          background: i === data.length - 1 ? color : `${color}44`,
          transition: 'height 0.4s ease',
        }} />
      ))}
    </div>
  );
}

// ─── Hourly activity (24 bars) ────────────────────────────────────────────────
function HourlyBars({ logs, height = 60 }) {
  const h24 = Array(24).fill(0);
  for (const l of logs) h24[new Date(l.timestamp).getHours()]++;
  const max  = Math.max(...h24, 1);
  const peak = h24.indexOf(max);
  const LABEL = { 0:'12a', 6:'6a', 12:'12p', 18:'6p', 23:'11p' };
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2 }}>
      {h24.map((v, i) => (
        <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
          <div title={`${i}:00 — ${v} runs`}
            style={{ width: '100%', height: Math.max(v === 0 ? 2 : 3, (v / max) * height),
              borderRadius: '2px 2px 0 0', transition: 'height 0.4s ease',
              background: i === peak && v > 0 ? T.blue : v === 0 ? 'var(--n-card2)' : `${T.blue}44` }} />
          {LABEL[i] && <span style={{ fontSize: 6, color: 'var(--n-on-surface-30)', lineHeight: 1 }}>{LABEL[i]}</span>}
        </div>
      ))}
    </div>
  );
}

// ─── Duration bars (last N runs) ─────────────────────────────────────────────
function DurationBars({ logs, n = 14 }) {
  const items = logs.filter(l => l.duration).slice(0, n).reverse();
  if (!items.length) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 60, color: T.sub, fontSize: 11 }}>
      No data yet
    </div>
  );
  const max = Math.max(...items.map(l => l.duration));
  const avg = items.reduce((s, l) => s + l.duration, 0) / items.length;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {items.slice(-10).map((l, i) => {
        const pct   = (l.duration / max) * 100;
        const color = l.duration > avg * 2 ? T.amber : l.duration > avg * 1.4 ? '#f0c040' : T.blue;
        const ms    = l.duration < 1000 ? `${l.duration}ms` : `${(l.duration/1000).toFixed(1)}s`;
        return (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ flex: 1, height: 5, background: 'var(--n-card2)', borderRadius: 3 }}>
              <div style={{ width: `${pct}%`, height: '100%', borderRadius: 3, background: color, transition: 'width 0.5s ease' }} />
            </div>
            <span style={{ fontSize: 8, color: T.sub, fontFamily: 'monospace', width: 34, textAlign: 'right', flexShrink: 0 }}>{ms}</span>
          </div>
        );
      })}
    </div>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function formatRel(iso) {
  if (!iso) return '—';
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1)  return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function fmtDur(ms) {
  if (!ms) return '—';
  return ms < 1000 ? `${ms}ms` : `${(ms/1000).toFixed(1)}s`;
}

// Walk a run's steps in reverse for the last AI-generated text — that's
// almost always the actual content the agent produced (a written email,
// a draft, a report) as opposed to a downstream action node's status.
function latestOutputText(log) {
  if (!log?.steps?.length) return null;
  const steps = log.steps;
  // AI text first — it's the written artefact, the thing a person actually
  // wanted. Falling back matters though: a run whose useful output came from
  // a Sheets read or an HTTP fetch used to show "No output recorded", which
  // is the opposite of a page about what the agent accomplished.
  for (let i = steps.length - 1; i >= 0; i--) {
    const o = steps[i].output;
    if (steps[i].type === 'ai' && typeof o?.text === 'string' && o.text.trim()) return o.text.trim();
  }
  for (let i = steps.length - 1; i >= 0; i--) {
    const o = steps[i].output;
    if (!o || typeof o !== 'object') continue;
    for (const k of ['text', 'summary', 'message', 'body', 'content', 'result']) {
      if (typeof o[k] === 'string' && o[k].trim()) return o[k].trim();
    }
  }
  for (let i = steps.length - 1; i >= 0; i--) {
    const st = steps[i];
    if (st.status !== 'success' || !st.output || typeof st.output !== 'object') continue;
    const compact = Object.entries(st.output)
      .filter(([k, v]) => !k.startsWith('__') && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'))
      .map(([k, v]) => `${k}: ${v}`).join(' · ');
    if (compact) return `${st.label || st.nodeId} → ${compact}`;
  }
  return null;
}

// ─── Page ─────────────────────────────────────────────────────────────────────
const dlgBtn = {
  padding: '8px 18px', borderRadius: 9, border: `1px solid rgba(255,255,255,0.14)`,
  background: 'transparent', color: 'rgba(255,255,255,0.75)',
  fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
};

export default function AgentDetailPage() {
  const { instanceId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { markRunning, markDone, setNodeEditorCtx } = useStore();

  const [agent,          setAgent]          = useState(null);
  const [template,       setTemplate]       = useState(null);
  const [logs,           setLogs]           = useState([]);
  const [tab,            setTab]            = useState('Overview');
  const [running,        setRunning]        = useState(false);
  const [workflow,       setWorkflow]       = useState(null);
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [knowledgeFiles, setKnowledgeFiles] = useState([]);
  const [openLog, setOpenLog] = useState(null);
  const [uploading,      setUploading]      = useState(false);
  const [deletingFile,   setDeletingFile]   = useState(null);

  // Unsaved-changes guard for the Node Editor tab — NodeEditor updates
  // `workflow` locally on every edit (see its commitDebounced), it doesn't
  // persist to the backend until Save is clicked. savedWorkflowRef is the
  // last-persisted snapshot; if the live workflow drifts from it and you try
  // to switch away from the Node Editor tab, hold the switch and ask first
  // instead of silently leaving the edit un-persisted.
  const savedWorkflowRef = useRef(null);
  const nodeEditorRef    = useRef(null);
  const [pendingLeave, setPendingLeave] = useState(null);
  // Dirty regardless of which tab is showing — switching Overview <-> Node
  // Editor never loses an edit, so it never asks. Only actually leaving the
  // agent does, which is the only moment the edit is at risk.
  const isWorkflowDirty = savedWorkflowRef.current !== null &&
    JSON.stringify(workflow) !== savedWorkflowRef.current;

  function requestLeave(to) {
    if (isWorkflowDirty) setPendingLeave(to);
    else navigate(to);
  }
  async function confirmSaveAndLeave() {
    const ok = await nodeEditorRef.current?.save();
    if (!ok) return; // save failed — stay put so the edit isn't lost
    navigate(pendingLeave);
    setPendingLeave(null);
  }
  function confirmDiscardAndLeave() {
    if (savedWorkflowRef.current) setWorkflow(JSON.parse(savedWorkflowRef.current));
    navigate(pendingLeave);
    setPendingLeave(null);
  }

  // Closing the tab or hitting browser-back is the other way out.
  useEffect(() => {
    if (!isWorkflowDirty) return;
    const warn = e => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isWorkflowDirty]);

  useEffect(() => { loadAgent(); loadLogs(); loadFiles(); }, [instanceId]);

  // Let Indy see (and edit) the workflow currently open in the Node Editor —
  // only while that tab is actually showing, and only this agent's.
  useEffect(() => {
    if (tab === 'Node Editor' && workflow) {
      setNodeEditorCtx({ instanceId, agentTitle: agent?.title || '', workflow, selectedNodeId, setWorkflow });
    } else {
      setNodeEditorCtx(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, workflow, selectedNodeId, instanceId, agent?.title]);
  useEffect(() => () => setNodeEditorCtx(null), []);

  // Land here after being sent to Connections mid-setup — surface the result
  // and refresh so the newly-connected binding shows up right away.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const success = params.get('success');
    const error   = params.get('error');
    if (!success && !error) return;
    if (success) { toast.success('Connected! Your agent is ready.'); loadAgent(); }
    if (error)   toast.error('Connection was cancelled or failed — try again from the Connections page.');
    navigate(location.pathname, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  async function loadAgent() {
    try {
      const [{ data: inst }, { data: bi }] = await Promise.all([
        api.get(`/agents/my/${instanceId}`),
        api.get('/agents/builtin'),
      ]);
      const found = inst.agent;
      if (!found) return navigate('/my-agents');
      setAgent(found);
      const tmpl = bi.agents.find(a => a.id === found.agentId);
      setTemplate(tmpl);
      const wf = found.workflow?.nodes?.length ? found.workflow : tmpl?.workflow || { nodes: [], edges: [] };
      setWorkflow(wf);
      savedWorkflowRef.current = JSON.stringify(wf);
    } catch { toast.error('Failed to load agent'); }
  }

  async function loadLogs() {
    try {
      const { data } = await api.get(`/workflow/logs/${instanceId}`);
      setLogs(data.logs || []);
    } catch {}
  }

  async function loadFiles() {
    try {
      const { data } = await api.get(`/agents/my/${instanceId}/files`);
      setKnowledgeFiles(data.files || []);
    } catch {}
  }

  async function handleFileUpload(e) {
    const file = e.target.files?.[0]; if (!file) return;
    setUploading(true);
    try {
      const form = new FormData(); form.append('file', file);
      await api.post(`/agents/my/${instanceId}/files`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success(`${file.name} added`); await loadFiles();
    } catch (err) { toast.error(err.response?.data?.error || err.message); }
    finally { setUploading(false); e.target.value = ''; }
  }

  async function handleDeleteFile(id, name) {
    if (!confirm(`Remove "${name}"?`)) return;
    setDeletingFile(id);
    try {
      await api.delete(`/agents/my/${instanceId}/files/${id}`);
      toast.success('File removed'); await loadFiles();
    } catch (err) { toast.error(err.response?.data?.error || err.message); }
    finally { setDeletingFile(null); }
  }

  async function handleToggle() {
    const next = agent.status === 'active' ? 'paused' : 'active';
    setAgent(a => ({ ...a, status: next }));
    try {
      await api.patch(`/agents/my/${instanceId}/toggle`);
      toast.success(next === 'active' ? 'Agent activated' : 'Agent paused');
    } catch (err) {
      setAgent(a => ({ ...a, status: agent.status }));
      toast.error(err.response?.data?.error || 'Toggle failed');
      if (err.response?.data?.requiresPayment) navigate('/billing');
    }
  }

  async function handleRun(inputValues) {
    if (agent.status !== 'active') return toast.error('Activate the agent first');
    const reqBindings = template?.requiredBindings || [];
    const missing = reqBindings.filter(b => !agent.bindings?.[b]);
    if (missing.length > 0) {
      toast.error(
        `Connect ${missing.map(b => BINDING_META[b]?.label || b).join(' and ')} before running`,
        { duration: 5000 }
      );
      return;
    }
    setRunning(true);
    markRunning(instanceId, { title: agent.title, category: agent.category, gradient: (CAT_THEME[agent.category] || DEFAULT_THEME).g });
    try {
      const { data } = await api.post(`/agents/my/${instanceId}/run`, inputValues && Object.keys(inputValues).length ? { triggerPayload: inputValues } : undefined);
      // success is null (not false) when the run parked at an approval gate —
      // check that first, or a paused run reads as a failed one.
      if (data.awaitingApproval) toast('Paused — waiting for your approval', { icon: '\u{1F590}' });
      else if (data.rejected) toast('Run stopped — approval rejected', { icon: '\u{2298}' });
      else if (data.success) toast.success(`Done in ${data.duration}ms`);
      else toast.error(data.error || 'Execution failed');
      if (data.requiresPayment) {
        navigate('/billing');
      } else {
        setAgent(a => ({ ...a, kpiData: { ...a.kpiData, executions: (a.kpiData?.executions || 0) + 1 } }));
        loadLogs();
      }
    } catch { toast.error('Run failed'); }
    finally { setRunning(false); markDone(instanceId); }
  }

  async function handleDelete() {
    if (!confirm('Delete this agent? Cannot be undone.')) return;
    try {
      await api.delete(`/agents/my/${instanceId}`);
      toast.success('Agent deleted'); navigate('/my-agents');
    } catch { toast.error('Delete failed'); }
  }

  function handleExport() {
    if (!workflow) return;
    const blob = new Blob([JSON.stringify({ title: agent.title, ...workflow }, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = `${(agent.title || 'agent').replace(/\s+/g,'-').toLowerCase()}.json`;
    a.click(); URL.revokeObjectURL(url);
    toast.success('Workflow exported');
  }

  if (!agent) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, background: BG_GRADIENT }}>
      <div style={{ width: 20, height: 20, border: '2px solid #1a1a1a', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin .7s linear infinite' }} />
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  // ── Derived ───────────────────────────────────────────────────────────────
  const isActive  = agent.status === 'active';
  const cat       = agent.category || template?.category || '';
  const th        = CAT_THEME[cat] || DEFAULT_THEME;
  const reqB      = template?.requiredBindings || [];
  const missB     = reqB.filter(b => !agent.bindings?.[b]);
  const triggerNode  = workflow?.nodes?.find(n => n.type === 'trigger');
  const inputSchema  = triggerNode?.config?.inputSchema;
  const latestOutput = latestOutputText(logs[0]);

  // Sends the user to Connections and back here automatically once they're
  // done — instead of stranding them on a generic page they have to navigate
  // away from manually.
  function goToConnections() {
    const params = new URLSearchParams({
      returnTo: `/my-agents/${instanceId}`,
      returnLabel: agent.title || 'this agent',
    });
    navigate(`/connections?${params.toString()}`);
  }
  const totalRuns = agent.kpiData?.executions || 0;
  const succCount = logs.filter(l => l.success).length;
  const failCount = logs.filter(l => !l.success).length;
  const sr        = logs.length ? Math.round(succCount / logs.length * 100) : (agent.kpiData?.successRate ?? 100);
  const srColor   = sr >= 90 ? T.green : sr >= 70 ? T.amber : T.red;
  const avgDur    = (() => { const dl = logs.filter(l => l.duration); return dl.length ? Math.round(dl.reduce((s,l) => s+l.duration, 0)/dl.length) : null; })();

  const NOW   = Date.now();
  const days14 = Array(14).fill(null).map((_, i) => {
    const d = new Date(NOW - (13 - i) * 86400000);
    return { label: d.toLocaleDateString('en',{weekday:'short'}).slice(0,1), s: 0, f: 0 };
  });
  for (const l of logs) {
    const di = Math.floor((NOW - new Date(l.timestamp).getTime()) / 86400000);
    if (di >= 0 && di < 14) { days14[13-di][l.success ? 's' : 'f']++; }
  }
  const sCounts   = days14.map(d => d.s);
  const fCounts   = days14.map(d => d.f);
  const totCounts = days14.map(d => d.s + d.f);
  const dayLabels = days14.map(d => d.label);
  const thisWeek  = totCounts.slice(7).reduce((a,b) => a+b, 0);
  const prevWeek  = totCounts.slice(0,7).reduce((a,b) => a+b, 0);
  const weekDelta = prevWeek > 0 ? Math.round(((thisWeek - prevWeek) / prevWeek) * 100) : null;
  const gradStyle = `linear-gradient(135deg, ${th.g.replace('135deg,', '')})`;

  return (
    <div className="page-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', position: 'relative', background: BG_GRADIENT }}>
      <NightSky />

      {/* ── Top bar ── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px', borderBottom: `1px solid ${T.glassLine}`, flexShrink: 0, position: 'relative', zIndex: 1 }}>
        <button onClick={() => requestLeave('/my-agents')}
          style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: T.sub, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', transition: 'color .15s' }}
          onMouseOver={e => e.currentTarget.style.color='#fff'} onMouseOut={e => e.currentTarget.style.color=T.sub}>
          <svg width="12" height="12" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M13 16l-6-6 6-6"/></svg>
          My Agents
        </button>
        <div style={{ flex: 1 }} />
        <button onClick={handleRun} disabled={running || !isActive || missB.length > 0}
          title={missB.length > 0 ? `Connect ${missB.map(b => BINDING_META[b]?.label || b).join(', ')} first` : undefined}
          style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 16px', borderRadius: 20,
            background: running || !isActive || missB.length > 0 ? 'var(--n-card2)' : '#fff',
            color: running || !isActive || missB.length > 0 ? T.sub : '#000',
            border: 'none', fontSize: 12, fontWeight: 600,
            cursor: running || !isActive || missB.length > 0 ? 'default' : 'pointer', fontFamily: 'inherit' }}>
          {running
            ? <div style={{ width: 10, height: 10, border: '1.5px solid #444', borderTopColor: 'var(--n-ink-4)', borderRadius: '50%', animation: 'spin .7s linear infinite' }} />
            : <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>}
          {running ? 'Running…' : 'Run now'}
        </button>
        <button onClick={handleExport}
          style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '7px 12px', borderRadius: 20, border: `1px solid ${T.glassLine}`, background: T.glass, color: T.sub, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit', transition: 'all .15s' }}
          onMouseOver={e => { e.currentTarget.style.color='#fff'; e.currentTarget.style.borderColor=T.dim; }}
          onMouseOut={e => { e.currentTarget.style.color=T.sub; e.currentTarget.style.borderColor=T.glassLine; }}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8M16 6l-4-4-4 4M12 2v13"/></svg>
          Export
        </button>
        <button onClick={handleDelete}
          style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '7px 12px', borderRadius: 20, border: '1px solid rgba(248,113,113,0.2)', background: 'rgba(248,113,113,0.05)', color: T.red, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit', transition: 'background .15s' }}
          onMouseOver={e => e.currentTarget.style.background='rgba(248,113,113,0.1)'}
          onMouseOut={e => e.currentTarget.style.background='rgba(248,113,113,0.05)'}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="3,6 5,6 21,6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg>
          Delete
        </button>
      </div>

      {/* ── Agent title header ── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 20px', borderBottom: `1px solid ${T.glassLine}`, flexShrink: 0, position: 'relative', zIndex: 1 }}>
        <div style={{ width: 28, height: 28, borderRadius: 7, background: th.g, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <AgentSvgIcon category={cat} size={14} color="#fff" />
        </div>
        <span style={{ fontSize: 14, fontWeight: 700, color: '#e8e8e8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{agent.title}</span>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ width: 6, height: 6, borderRadius: '50%', background: isActive ? T.green : T.amber, flexShrink: 0 }} />
          <span style={{ fontSize: 10, color: T.sub }}>{isActive ? 'Active' : agent.status === 'paused' ? 'Paused' : 'Setup needed'}</span>
        </div>
      </div>

      {/* ── Tabs ── */}
      <div style={{ display: 'flex', padding: '0 20px', borderBottom: `1px solid ${T.glassLine}`, flexShrink: 0, position: 'relative', zIndex: 1 }}>
        {TABS.map(t => (
          <button key={t} onClick={() => setTab(t)} style={{
            padding: '10px 14px', fontSize: 12, fontWeight: tab === t ? 600 : 400,
            background: 'none', border: 'none', borderBottom: `2px solid ${tab === t ? '#fff' : 'transparent'}`,
            color: tab === t ? '#fff' : T.sub, cursor: 'pointer', fontFamily: 'inherit', marginBottom: -1, transition: 'color .15s',
          }}>{t}</button>
        ))}
      </div>

      {/* ── Content ── */}
      <div style={{ flex: 1, overflow: tab === 'Node Editor' ? 'hidden' : 'auto', position: 'relative', zIndex: 1 }}>

        {/* ════════════════════════════════ OVERVIEW ══════════════════════════════ */}
        {tab === 'Overview' && (
          <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: T.gap }}>

            {/* This page answers "what has this agent done", so the record of its
                work leads and the configuration sits underneath it. The old
                layout opened with a hero banner, four KPI cards and three
                charts before a single result appeared. */}

            {/* ── What it's done ─────────────────────────────────────────── */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
              {[
                { label: 'Runs completed', value: succCount, tone: T.green },
                { label: 'Failed',         value: failCount, tone: failCount ? T.red : T.sub },
                { label: 'Last run',       value: logs[0] ? formatRel(logs[0].timestamp) : 'Never', tone: T.sub, small: true },
                ...(missB.length ? [{ label: 'Needs connecting', value: missB.map(x => BINDING_META[x]?.label || x).join(', '), tone: T.amber, small: true, action: goToConnections }] : []),
              ].map((k, i) => (
                <div key={i} onClick={k.action}
                  style={{ background: T.cardSolid, border: `1px solid ${k.action ? T.amber + '40' : T.glassLine}`,
                    borderRadius: 14, padding: '13px 15px', cursor: k.action ? 'pointer' : 'default', minWidth: 0 }}>
                  <div style={{ fontSize: 9.5, fontWeight: 700, color: T.sub, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 7 }}>{k.label}</div>
                  <div style={{ fontSize: k.small ? 13 : 24, fontWeight: k.small ? 600 : 800, color: k.tone,
                    letterSpacing: '-0.02em', lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {k.value}{k.action ? ' →' : ''}
                  </div>
                </div>
              ))}
            </div>

            {/* Timeline shares the row rather than owning the full width —
                it was running long enough to push everything else off-screen. */}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.9fr) minmax(280px,1fr)', gap: 12, alignItems: 'start' }}>

            <div style={{ background: T.cardSolid, border: `1px solid ${T.glassLine}`, borderRadius: 16, overflow: 'hidden' }}>
              <div style={{ padding: '14px 18px', borderBottom: `1px solid ${T.glassLine}`, display: 'flex', alignItems: 'center', gap: 9 }}>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: T.text }}>Execution timeline</span>
                {logs.length > 0 && <span style={{ fontSize: 10.5, color: T.sub }}>{logs.length} runs</span>}
                <button onClick={handleRun} disabled={running || !isActive || missB.length > 0}
                  style={{ marginLeft: 'auto', padding: '6px 14px', borderRadius: 18, border: 'none',
                    background: (running || !isActive || missB.length) ? 'var(--n-lift-7)' : '#fff',
                    color: (running || !isActive || missB.length) ? T.sub : '#000',
                    fontSize: 11.5, fontWeight: 700, fontFamily: 'inherit',
                    cursor: (running || !isActive || missB.length) ? 'not-allowed' : 'pointer' }}>
                  {running ? 'Running…' : 'Run now'}
                </button>
              </div>

              {logs.length === 0 ? (
                <div style={{ padding: '44px 20px', textAlign: 'center', fontSize: 12, color: T.sub, lineHeight: 1.7 }}>
                  Nothing yet.<br />Results appear here each time this agent runs.
                </div>
              ) : (
                <div style={{ maxHeight: 420, overflowY: 'auto' }}>
                  {logs.map((log, i) => {
                    const rejected = log.status === 'rejected';
                    const tone = rejected ? T.amber : log.success ? T.green : T.red;
                    const out = latestOutputText(log);
                    const open = openLog === (log.id || i);
                    return (
                      <div key={log.id || i} style={{ borderBottom: i < logs.length - 1 ? `1px solid ${T.glassLine}` : 'none' }}>
                        <button onClick={() => setOpenLog(open ? null : (log.id || i))}
                          style={{ display: 'flex', alignItems: 'flex-start', gap: 11, width: '100%', textAlign: 'left',
                            background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', padding: '12px 18px' }}
                          onMouseOver={e => e.currentTarget.style.background = 'rgba(255,255,255,0.025)'}
                          onMouseOut={e => e.currentTarget.style.background = 'none'}>
                          {/* The rail is what makes this read as a timeline rather than a table. */}
                          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0, alignSelf: 'stretch' }}>
                            <span style={{ width: 8, height: 8, borderRadius: '50%', background: tone, marginTop: 4, flexShrink: 0 }} />
                            {i < logs.length - 1 && <span style={{ flex: 1, width: 1, background: T.glassLine, marginTop: 4 }} />}
                          </span>
                          <span style={{ flex: 1, minWidth: 0 }}>
                            <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                              <span style={{ fontSize: 12, fontWeight: 600, color: tone }}>
                                {rejected ? 'Rejected' : log.success ? 'Completed' : 'Failed'}
                              </span>
                              <span style={{ fontSize: 10.5, color: T.sub }}>
                                {log.stepsSucceeded ?? 0}/{log.stepsTotal ?? 0} steps{log.duration ? ` · ${fmtDur(log.duration)}` : ''}
                              </span>
                              <span style={{ marginLeft: 'auto', fontSize: 10, color: T.sub, whiteSpace: 'nowrap' }}>{formatRel(log.timestamp)}</span>
                            </span>
                            {/* The output is the point of the whole page — shown inline, not hidden behind a click. */}
                            <span style={{ display: 'block', fontSize: 11.5, color: log.error ? T.red : 'rgba(255,255,255,0.72)',
                              marginTop: 4, lineHeight: 1.55,
                              overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box',
                              WebkitLineClamp: open ? 'unset' : 2, WebkitBoxOrient: 'vertical' }}>
                              {log.error || out || 'No output recorded'}
                            </span>
                          </span>
                        </button>
                        {open && Array.isArray(log.steps) && log.steps.length > 0 && (
                          <div style={{ padding: '2px 18px 14px 37px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {log.steps.map((st, si) => (
                              <div key={si} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 11 }}>
                                <span style={{ width: 5, height: 5, borderRadius: '50%', flexShrink: 0, marginTop: 5,
                                  background: st.status === 'success' ? T.green : st.status === 'error' ? T.red : st.status === 'pending' ? T.amber : T.sub }} />
                                <span style={{ color: T.text, flexShrink: 0 }}>{st.label || st.nodeId}</span>
                                <span style={{ color: T.sub, flex: 1, minWidth: 0, wordBreak: 'break-word' }}>
                                  {st.error || st.reason || (st.output ? JSON.stringify(st.output).slice(0, 220) : st.status)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* ── Right rail ─────────────────────────────────────────────── */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>

              {/* Connections — icon, name, action. The old version spelled the
                  same thing out in a sentence and a banner. */}
              {(agent.requiredBindings || []).length > 0 && (
                <div style={{ background: T.cardSolid, border: `1px solid ${missB.length ? T.amber + '38' : T.glassLine}`,
                  borderRadius: 16, padding: '14px 16px 15px' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: missB.length ? T.amber : T.sub,
                    textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 12 }}>
                    {missB.length ? 'Needs connecting' : 'Connected'}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                    {(agent.requiredBindings || []).map(bk => {
                      const ok = !missB.includes(bk);
                      return (
                        <div key={bk} style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                          <IntegrationIcon type={bk} size={26} />
                          <span style={{ fontSize: 12, fontWeight: 600, color: T.text, flex: 1, minWidth: 0,
                            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {BINDING_META[bk]?.label || bk}
                          </span>
                          {ok ? (
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={T.green} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          ) : (
                            <button onClick={goToConnections}
                              style={{ flexShrink: 0, padding: '4px 11px', borderRadius: 14, border: 'none',
                                background: T.amber, color: '#1a1200', fontSize: 10.5, fontWeight: 700,
                                cursor: 'pointer', fontFamily: 'inherit' }}>
                              Connect
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Knowledge — files stack in the box, the add control sits under
                  them so the list is what you read first. */}
              <div style={{ background: T.cardSolid, border: `1px solid ${T.glassLine}`, borderRadius: 16, padding: '14px 16px 16px' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: T.sub, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 12 }}>
                  Knowledge
                </div>
                {knowledgeFiles.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: T.sub, lineHeight: 1.6, marginBottom: 12 }}>
                    Nothing yet. Add product info, FAQs or pricing for this agent to reference.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 12 }}>
                    {knowledgeFiles.map(f => (
                      <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '10px 12px',
                        borderRadius: 11, background: 'rgba(255,255,255,0.035)', border: `1px solid ${T.glassLine}` }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={T.sub} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                          <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><polyline points="14 2 14 8 20 8" />
                        </svg>
                        <span style={{ fontSize: 11.5, color: T.text, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                        <button onClick={() => handleDeleteFile(f.id, f.name)} disabled={deletingFile === f.id}
                          title="Remove"
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: T.sub, padding: 2, lineHeight: 0, flexShrink: 0 }}>
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
                  padding: '11px', borderRadius: 11, cursor: uploading ? 'default' : 'pointer',
                  border: `1px dashed ${T.glassLine}`, opacity: uploading ? 0.6 : 1 }}>
                  <input type="file" accept=".txt,.md,.csv,.json,.pdf,.docx,.xlsx,.xls" onChange={handleFileUpload} style={{ display: 'none' }} disabled={uploading} />
                  <span style={{ fontSize: 15, lineHeight: 1, color: T.sub }}>+</span>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: uploading ? T.sub : T.text }}>
                    {uploading ? 'Uploading…' : 'Add a file'}
                  </span>
                </label>
              </div>
            </div>
            </div>

            {/* ── Outputs ────────────────────────────────────────────────── */}
            {/* Replaces the old Setup panel. The timeline is chronology; this
                is the work itself, so it only lists runs that produced one. */}
            <div style={{ background: T.cardSolid, border: `1px solid ${T.glassLine}`, borderRadius: 16, overflow: 'hidden' }}>
              <div style={{ padding: '14px 18px', borderBottom: `1px solid ${T.glassLine}`, display: 'flex', alignItems: 'center', gap: 9 }}>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: T.text }}>Outputs</span>
                <span style={{ fontSize: 10.5, color: T.sub }}>what this agent produced</span>
              </div>
              {(() => {
                const produced = logs.map(l => ({ log: l, out: latestOutputText(l) })).filter(x => x.out);
                if (!produced.length) return (
                  <div style={{ padding: '34px 20px', textAlign: 'center', fontSize: 12, color: T.sub, lineHeight: 1.7 }}>
                    No output yet.<br />Anything this agent writes or returns shows up here.
                  </div>
                );
                return (
                  <div style={{ maxHeight: 420, overflowY: 'auto', padding: '4px 0' }}>
                    {produced.map(({ log, out }, i) => (
                      <div key={log.id || i} style={{ padding: '13px 18px',
                        borderBottom: i < produced.length - 1 ? `1px solid ${T.glassLine}` : 'none' }}>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 6 }}>
                          <span style={{ width: 6, height: 6, borderRadius: '50%', flexShrink: 0,
                            background: log.success ? T.green : T.red }} />
                          <span style={{ fontSize: 10.5, color: T.sub }}>{formatRel(log.timestamp)}</span>
                          <span style={{ fontSize: 10.5, color: T.sub, marginLeft: 'auto' }}>
                            {log.stepsSucceeded ?? 0}/{log.stepsTotal ?? 0} steps
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.82)', lineHeight: 1.65,
                          whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{out}</div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* ════════════════════════════════ NODE EDITOR ═══════════════════════════ */}
        {tab === 'Node Editor' && (
          <div style={{ height: '100%' }}>
            {workflow
              ? (
                <ErrorBoundary
                  message="The node editor hit an error. Your last saved workflow is safe — reopening will reload it fresh."
                  onReset={() => loadAgent()}
                >
                  <NodeEditor ref={nodeEditorRef} workflow={workflow} onWorkflowChange={setWorkflow} instanceId={instanceId} knowledgeFiles={knowledgeFiles} bindings={agent?.bindings || {}} agentTitle={agent?.title || ''} onSelectionChange={setSelectedNodeId} onSaved={wf => { savedWorkflowRef.current = JSON.stringify(wf); }} />
                </ErrorBoundary>
              )
              : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: T.sub }}>Loading…</div>}
          </div>
        )}
      </div>

      {/* Asked only when leaving the agent — the second reference in the
          brief: one line of explanation, three plain buttons, no colour
          shouting at you before you've decided anything. */}
      {pendingLeave && (
        <div onClick={() => setPendingLeave(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.66)', backdropFilter: 'blur(3px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999, padding: 24 }}>
          <div onClick={e => e.stopPropagation()}
            style={{ width: 'min(420px, 100%)', background: 'linear-gradient(180deg, #16171f, #0c0d12)',
              border: `1px solid ${T.glassLine}`, borderRadius: 14, padding: '20px 22px' }}>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--n-on-surface)', marginBottom: 7 }}>Review changes</div>
            <div style={{ fontSize: 12.5, color: T.sub, lineHeight: 1.6, marginBottom: 18 }}>
              You have unsaved workflow changes. Discard them or save before leaving?
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button onClick={() => setPendingLeave(null)} style={dlgBtn}>Cancel</button>
              <button onClick={confirmDiscardAndLeave} style={{ ...dlgBtn, marginLeft: 'auto' }}>Discard</button>
              <button onClick={confirmSaveAndLeave}
                style={{ ...dlgBtn, border: 'none', background: '#fff', color: '#000', fontWeight: 700 }}>Save</button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes spin  { to { transform: rotate(360deg) } }
        @keyframes pulse { 0%,100% { opacity:1 } 50% { opacity:.35 } }
      `}</style>
    </div>
  );
}
