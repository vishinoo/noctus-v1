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

const TABS = ['Overview', 'Knowledge', 'Node Editor'];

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
              {sH > 0 && <div style={{ width: '100%', height: sH, background: isEmpty ? '#1a1a1a' : isToday ? T.green : `${T.green}55`, borderRadius: fH > 0 ? '0' : '3px 3px 0 0', flexShrink: 0 }} />}
              {isEmpty && <div style={{ width: '100%', height: 2, background: '#1a1a1a', borderRadius: '1px 1px 0 0', flexShrink: 0 }} />}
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
              background: i === peak && v > 0 ? T.blue : v === 0 ? '#111' : `${T.blue}44` }} />
          {LABEL[i] && <span style={{ fontSize: 6, color: 'rgba(255,255,255,0.28)', lineHeight: 1 }}>{LABEL[i]}</span>}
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
            <div style={{ flex: 1, height: 5, background: '#111', borderRadius: 3 }}>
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
  for (let i = log.steps.length - 1; i >= 0; i--) {
    const step = log.steps[i];
    if (step.type === 'ai' && typeof step.output?.text === 'string' && step.output.text.trim()) {
      return step.output.text.trim();
    }
  }
  return null;
}

// ─── Page ─────────────────────────────────────────────────────────────────────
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
  const [pendingTab,     setPendingTab]     = useState(null);
  const isWorkflowDirty = tab === 'Node Editor' && savedWorkflowRef.current !== null &&
    JSON.stringify(workflow) !== savedWorkflowRef.current;

  function requestTab(t) {
    if (isWorkflowDirty && t !== tab) setPendingTab(t);
    else setTab(t);
  }
  async function confirmSaveAndLeave() {
    const ok = await nodeEditorRef.current?.save();
    if (!ok) return; // save failed — stay put so the edit isn't lost
    setTab(pendingTab);
    setPendingTab(null);
  }
  function confirmDiscardAndLeave() {
    if (savedWorkflowRef.current) setWorkflow(JSON.parse(savedWorkflowRef.current));
    setTab(pendingTab);
    setPendingTab(null);
  }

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
      if (data.success) toast.success(`Done in ${data.duration}ms`);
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
        <button onClick={() => navigate('/my-agents')}
          style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: T.sub, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', transition: 'color .15s' }}
          onMouseOver={e => e.currentTarget.style.color='#fff'} onMouseOut={e => e.currentTarget.style.color=T.sub}>
          <svg width="12" height="12" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M13 16l-6-6 6-6"/></svg>
          My Agents
        </button>
        <div style={{ flex: 1 }} />
        <button onClick={handleRun} disabled={running || !isActive || missB.length > 0}
          title={missB.length > 0 ? `Connect ${missB.map(b => BINDING_META[b]?.label || b).join(', ')} first` : undefined}
          style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 16px', borderRadius: 20,
            background: running || !isActive || missB.length > 0 ? '#111' : '#fff',
            color: running || !isActive || missB.length > 0 ? T.sub : '#000',
            border: 'none', fontSize: 12, fontWeight: 600,
            cursor: running || !isActive || missB.length > 0 ? 'default' : 'pointer', fontFamily: 'inherit' }}>
          {running
            ? <div style={{ width: 10, height: 10, border: '1.5px solid #444', borderTopColor: '#888', borderRadius: '50%', animation: 'spin .7s linear infinite' }} />
            : <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>}
          {running ? 'Running…' : 'Run now'}
        </button>
        <button onClick={handleExport}
          style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '7px 12px', borderRadius: 20, border: `1px solid ${T.glassLine}`, background: T.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', color: T.sub, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit', transition: 'all .15s' }}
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

      {/* ── Missing connections banner ── */}
      {missB.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 20px', background: 'rgba(251,191,36,0.05)', borderBottom: '1px solid rgba(251,191,36,0.12)', flexShrink: 0, position: 'relative', zIndex: 1 }}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round">
            <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
            <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
          <span style={{ fontSize: 11, color: '#fbbf24', flex: 1 }}>
            Connect {missB.map(b => BINDING_META[b]?.label || b).join(' and ')} to enable runs
          </span>
          <button onClick={goToConnections}
            style={{ fontSize: 10, padding: '4px 11px', borderRadius: 6, background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.22)', color: '#fbbf24', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600, flexShrink: 0 }}>
            Set up →
          </button>
        </div>
      )}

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
          <button key={t} onClick={() => requestTab(t)} style={{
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

            {/* ── HERO BANNER ─────────────────────────────────────────────────── */}
            <div style={{ borderRadius: T.r, overflow: 'hidden', border: `1px solid ${T.glassLine}` }}>
              <div style={{ position: 'relative', height: 130, background: gradStyle }}>
                {/* Watermark */}
                <svg style={{ position: 'absolute', right: -18, top: -18, opacity: 0.06, pointerEvents: 'none' }}
                  width="200" height="200" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="0.6" strokeLinecap="round">
                  <path d={th.p} />
                </svg>
                {/* Category + price */}
                <span style={{ position: 'absolute', top: 12, left: 16, fontSize: 9, fontWeight: 700,
                  padding: '3px 9px', borderRadius: 6, background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(6px)',
                  color: 'rgba(255,255,255,0.75)', textTransform: 'uppercase', letterSpacing: '.07em' }}>{cat || 'Agent'}</span>
                {template && (
                  <span style={{ position: 'absolute', top: 12, right: 16, fontSize: 9, fontWeight: 700,
                    padding: '3px 9px', borderRadius: 6, backdropFilter: 'blur(6px)',
                    background: !template.price ? 'rgba(74,222,128,0.15)' : 'rgba(0,0,0,0.4)',
                    color: !template.price ? T.green : 'rgba(255,255,255,0.8)',
                    border: !template.price ? '1px solid rgba(74,222,128,0.22)' : 'none' }}>
                    {template.price ? `$${template.price}/run` : 'Free'}
                  </span>
                )}
                {/* Bottom: icon + name + toggle */}
                <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '0 18px 16px', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12 }}>
                    <div style={{ width: 48, height: 48, borderRadius: 14, flexShrink: 0,
                      background: 'rgba(0,0,0,0.35)', backdropFilter: 'blur(12px)',
                      border: '1px solid rgba(255,255,255,0.18)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                      <AgentSvgIcon agentId={agent.agentId} category={cat} size={22} />
                    </div>
                    <div style={{ paddingBottom: 2 }}>
                      <div style={{ fontSize: 17, fontWeight: 700, color: '#fff', lineHeight: 1.2, marginBottom: 3 }}>{agent.title}</div>
                      {template?.description && (
                        <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.5)', lineHeight: 1.4, maxWidth: 420, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
                          {template.description}
                        </div>
                      )}
                    </div>
                  </div>
                  {/* Status toggle */}
                  <div onClick={handleToggle} style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer',
                    padding: '7px 12px', borderRadius: 20, background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(8px)',
                    border: `1px solid ${isActive ? 'rgba(74,222,128,0.3)' : 'rgba(255,255,255,0.08)'}`,
                    transition: 'all .2s', userSelect: 'none' }}>
                    {isActive && <div style={{ width: 6, height: 6, borderRadius: '50%', background: T.green, boxShadow: `0 0 8px ${T.green}`, animation: 'pulse 2s ease infinite' }} />}
                    <div style={{ position: 'relative', width: 28, height: 15, borderRadius: 8, background: isActive ? T.green : '#2a2a2a', transition: 'background .2s' }}>
                      <div style={{ position: 'absolute', top: 2.5, left: isActive ? 13 : 2.5, width: 10, height: 10, borderRadius: '50%', background: '#fff', transition: 'left .18s ease', boxShadow: '0 1px 3px rgba(0,0,0,0.5)' }} />
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 600, color: isActive ? T.green : 'rgba(255,255,255,0.4)' }}>{isActive ? 'Active' : 'Paused'}</span>
                  </div>
                </div>
              </div>
              {/* Tags row */}
              {template?.tags?.length > 0 && (
                <div style={{ background: T.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', padding: '10px 18px', display: 'flex', gap: 5, flexWrap: 'wrap', borderTop: `1px solid ${T.glassLine}` }}>
                  {template.tags.slice(0, 8).map(tag => (
                    <span key={tag} style={{ fontSize: 9, padding: '2px 8px', borderRadius: 12, background: '#111', border: `1px solid ${T.glassLine}`, color: T.sub }}>#{tag}</span>
                  ))}
                </div>
              )}
            </div>

            {/* ── INPUT / OUTPUT — manual-run form + latest result, bento-style ── */}
            {(inputSchema?.length > 0 || latestOutput || logs.length > 0) && (
              <div style={{ display: 'grid', gridTemplateColumns: inputSchema?.length > 0 ? '1fr 1fr' : '1fr', gap: T.gap, alignItems: 'start' }}>
                {inputSchema?.length > 0 && (
                  <AgentInputForm
                    schema={inputSchema}
                    instanceId={instanceId}
                    onRun={handleRun}
                    running={running}
                    disabled={!isActive || missB.length > 0}
                    disabledTitle={!isActive ? 'Activate the agent first' : missB.length > 0 ? `Connect ${missB.map(b => BINDING_META[b]?.label || b).join(', ')} first` : undefined}
                    T={T}
                  />
                )}
                <div style={{ background: T.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${T.glassLine}`, borderRadius: T.r, padding: T.pad, display: 'flex', flexDirection: 'column', gap: 10, minHeight: inputSchema?.length > 0 ? undefined : 0 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: T.text }}>Output</div>
                    {logs[0] && <span style={{ fontSize: 9.5, color: T.sub }}>{formatRel(logs[0].timestamp)}</span>}
                  </div>
                  {latestOutput ? (
                    <div style={{ fontSize: 12, color: '#ccc', lineHeight: 1.6, whiteSpace: 'pre-wrap', maxHeight: 260, overflowY: 'auto' }}>
                      {latestOutput}
                    </div>
                  ) : (
                    <div style={{ fontSize: 11.5, color: T.sub }}>
                      {logs.length > 0 ? "This run didn't produce written content — check the run log below for what it did." : 'Run the agent to see its output here.'}
                    </div>
                  )}
                  {logs.length > 0 && (
                    <a href="#run-log" onClick={e => { e.preventDefault(); document.getElementById('run-log')?.scrollIntoView({ behavior: 'smooth' }); }}
                      style={{ fontSize: 10.5, color: T.blue, textDecoration: 'none', marginTop: 'auto', cursor: 'pointer' }}>
                      View full run history ↓
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* ── KPI CARDS — 4 cards, bento-style ────────────────────────────── */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: T.gap }}>

              {/* Total Runs */}
              <div style={{ background: T.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${T.glassLine}`, borderRadius: T.r, padding: T.pad, position: 'relative', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', bottom: -20, right: -10, width: 80, height: 80, borderRadius: '50%', background: T.blue, opacity: .06, filter: 'blur(22px)' }} />
                <div style={{ fontSize: 9, fontWeight: 600, color: T.sub, letterSpacing: '.04em', marginBottom: 10, textTransform: 'uppercase' }}>Total Runs</div>
                <div style={{ fontSize: 32, fontWeight: 800, lineHeight: 1, marginBottom: 10 }}>{totalRuns.toLocaleString()}</div>
                <Spark data={totCounts.slice(-7)} color={T.blue} height={26} />
                <div style={{ fontSize: 10, color: T.sub, marginTop: 8 }}>{thisWeek} this week</div>
              </div>

              {/* Success Rate */}
              <div style={{ background: T.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${T.glassLine}`, borderRadius: T.r, padding: T.pad, position: 'relative', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', bottom: -20, right: -10, width: 80, height: 80, borderRadius: '50%', background: srColor, opacity: .07, filter: 'blur(22px)' }} />
                <div style={{ fontSize: 9, fontWeight: 600, color: T.sub, letterSpacing: '.04em', marginBottom: 10, textTransform: 'uppercase' }}>Success Rate</div>
                <div style={{ fontSize: 32, fontWeight: 800, lineHeight: 1, color: srColor, marginBottom: 10 }}>{sr}%</div>
                <div style={{ height: 3, background: T.border, borderRadius: 2, marginBottom: 8 }}>
                  <div style={{ width: `${sr}%`, height: '100%', background: srColor, borderRadius: 2, transition: 'width .7s ease' }} />
                </div>
                <div style={{ fontSize: 10, color: T.sub }}>{succCount} ok · {failCount} failed</div>
              </div>

              {/* Avg Duration */}
              <div style={{ background: T.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${T.glassLine}`, borderRadius: T.r, padding: T.pad, position: 'relative', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', bottom: -20, right: -10, width: 80, height: 80, borderRadius: '50%', background: T.purple, opacity: .06, filter: 'blur(22px)' }} />
                <div style={{ fontSize: 9, fontWeight: 600, color: T.sub, letterSpacing: '.04em', marginBottom: 10, textTransform: 'uppercase' }}>Avg Duration</div>
                <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1, fontFamily: 'monospace', marginBottom: 10 }}>
                  {avgDur ? fmtDur(avgDur) : '—'}
                </div>
                <Spark data={logs.filter(l=>l.duration).slice(-7).map(l=>l.duration)} color={T.purple} height={26} />
                <div style={{ fontSize: 10, color: T.sub, marginTop: 8 }}>per execution</div>
              </div>

              {/* Week delta */}
              <div style={{ background: T.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${T.glassLine}`, borderRadius: T.r, padding: T.pad, position: 'relative', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', bottom: -20, right: -10, width: 80, height: 80, borderRadius: '50%', background: T.amber, opacity: .06, filter: 'blur(22px)' }} />
                <div style={{ fontSize: 9, fontWeight: 600, color: T.sub, letterSpacing: '.04em', marginBottom: 10, textTransform: 'uppercase' }}>This Week</div>
                <div style={{ fontSize: 32, fontWeight: 800, lineHeight: 1, marginBottom: 10 }}>{thisWeek}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                  {weekDelta !== null ? (
                    <span style={{ fontSize: 11, fontWeight: 700, color: weekDelta >= 0 ? T.green : T.red }}>
                      {weekDelta >= 0 ? '↑' : '↓'}{Math.abs(weekDelta)}%
                    </span>
                  ) : <span style={{ fontSize: 10, color: T.sub }}>—</span>}
                  <span style={{ fontSize: 10, color: T.sub }}>vs last week</span>
                </div>
                <div style={{ fontSize: 10, color: T.sub }}>~${thisWeek * 12} est. saved</div>
              </div>

            </div>

            {/* ── MAIN BENTO GRID: Execution chart + Gauge (spans 2 rows) ──────── */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gridTemplateRows: 'auto auto', gap: T.gap,
              gridTemplateAreas: '"exec exec gauge" "hour dur gauge"' }}>

              {/* Execution timeline — wide card */}
              <div style={{ gridArea: 'exec', background: T.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${T.glassLine}`, borderRadius: T.r, padding: T.pad }}>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 16 }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: T.text }}>Execution Timeline</div>
                    <div style={{ fontSize: 10, color: T.sub, marginTop: 3 }}>14 days · successes + failures</div>
                  </div>
                  <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                    {[[T.green, 'Success'], [T.red, 'Failed']].map(([c, l]) => (
                      <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 9, color: T.sub }}>
                        <div style={{ width: 16, height: 3, background: c, borderRadius: 2 }} />{l}
                      </div>
                    ))}
                    <button onClick={loadLogs} title="Refresh"
                      style={{ fontSize: 12, color: 'rgba(255,255,255,0.3)', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', lineHeight: 1, transition: 'color .1s' }}
                      onMouseOver={e => e.currentTarget.style.color=T.sub} onMouseOut={e => e.currentTarget.style.color='rgba(255,255,255,0.3)'}>↻</button>
                  </div>
                </div>
                <StackedBars successData={sCounts} failData={fCounts} labels={dayLabels} height={110} />
              </div>

              {/* Reliability gauge — tall, spans 2 rows */}
              <div style={{ gridArea: 'gauge', background: T.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${T.glassLine}`, borderRadius: T.r, padding: T.pad,
                display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <div style={{ width: '100%', marginBottom: 8 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: T.text }}>Reliability</div>
                  <div style={{ fontSize: 10, color: T.sub, marginTop: 3 }}>Overall success rate</div>
                </div>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 0 }}>
                  <SemiGauge pct={sr} color={srColor} />
                  <div style={{ fontSize: 36, fontWeight: 800, color: srColor, lineHeight: 1, marginTop: 4 }}>{sr}%</div>
                  <div style={{ fontSize: 10, color: T.sub, marginTop: 6, textAlign: 'center' }}>
                    {sr >= 90 ? 'Excellent reliability' : sr >= 70 ? 'Needs attention' : 'Critical — check errors'}
                  </div>
                </div>
                <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16, paddingTop: 16, borderTop: `1px solid ${T.glassLine}` }}>
                  {[
                    [T.green,  succCount.toLocaleString(),   'Successful runs'],
                    [T.red,    failCount.toLocaleString(),   'Failed runs'],
                    [T.blue,   thisWeek.toLocaleString(),    'This week'],
                    [T.sub,    fmtDur(avgDur),               'Avg duration'],
                  ].map(([color, val, label]) => (
                    <div key={label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ width: 6, height: 6, borderRadius: '50%', background: color, flexShrink: 0 }} />
                        <span style={{ fontSize: 11, color: T.sub }}>{label}</span>
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{val}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Hourly activity */}
              <div style={{ gridArea: 'hour', background: T.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${T.glassLine}`, borderRadius: T.r, padding: T.pad }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: T.text, marginBottom: 4 }}>Hourly Pattern</div>
                <div style={{ fontSize: 10, color: T.sub, marginBottom: 14 }}>When this agent runs</div>
                {logs.length > 0
                  ? <HourlyBars logs={logs} height={60} />
                  : <div style={{ height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', color: T.sub, fontSize: 11 }}>No runs yet</div>}
              </div>

              {/* Duration bars */}
              <div style={{ gridArea: 'dur', background: T.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${T.glassLine}`, borderRadius: T.r, padding: T.pad }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: T.text, marginBottom: 4 }}>Execution Speed</div>
                <div style={{ fontSize: 10, color: T.sub, marginBottom: 14 }}>
                  Last runs{avgDur ? <span style={{ marginLeft: 6, color: 'rgba(255,255,255,0.3)' }}>avg {fmtDur(avgDur)}</span> : ''}
                </div>
                <DurationBars logs={logs} n={14} />
              </div>

            </div>

            {/* ── RUN LOG + RIGHT COLUMN ───────────────────────────────────────── */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 280px', gap: T.gap }}>

              {/* Run Log — stretches to match right column height */}
              <div id="run-log" style={{ background: T.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${T.glassLine}`, borderRadius: T.r, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                <div style={{ padding: '14px 20px', borderBottom: `1px solid ${T.glassLine}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: T.text }}>Run Log</div>
                  {logs.length > 0 && <span style={{ fontSize: 10, color: T.sub }}>{logs.length} entries</span>}
                </div>
                <div style={{ flex: 1, overflowY: 'auto' }}>
                {logs.length === 0 ? (
                  <div style={{ padding: '36px 20px', textAlign: 'center', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ width: 40, height: 40, borderRadius: 12, background: '#111', border: `1px dashed ${T.dim}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#333" strokeWidth="1.5" strokeLinecap="round">
                        <polygon points="5 3 19 12 5 21 5 3"/>
                      </svg>
                    </div>
                    <div style={{ fontSize: 12, color: T.sub }}>No runs yet</div>
                    <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', marginTop: 4 }}>Hit "Run now" above to trigger manually</div>
                  </div>
                ) : logs.slice(0, 20).map((log, i) => (
                  <div key={log.id || i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 20px',
                    borderBottom: i < Math.min(19, logs.length-1) ? `1px solid #0d0d0d` : 'none' }}>
                    {/* Status icon */}
                    <div style={{ width: 28, height: 28, borderRadius: 9, flexShrink: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      background: log.success ? 'rgba(74,222,128,0.08)' : 'rgba(248,113,113,0.08)',
                      border: `1px solid ${log.success ? 'rgba(74,222,128,0.14)' : 'rgba(248,113,113,0.14)'}` }}>
                      {log.success
                        ? <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke={T.green} strokeWidth="2.5" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>
                        : <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke={T.red} strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>}
                    </div>
                    {/* Body */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 11.5, color: log.success ? '#ccc' : '#c06060',
                        overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', marginBottom: 3 }}>
                        {log.error ? log.error.slice(0, 70) : log.stepsTotal ? `${log.stepsSucceeded}/${log.stepsTotal} steps completed` : 'Completed successfully'}
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span style={{ fontSize: 9.5, color: T.sub }}>{formatRel(log.timestamp)}</span>
                        {log.stepsTotal && (
                          <div style={{ width: 60, height: 2, background: '#1a1a1a', borderRadius: 2 }}>
                            <div style={{ width: `${(log.stepsSucceeded/log.stepsTotal)*100}%`, height: '100%', borderRadius: 2,
                              background: log.success ? T.green : T.amber }} />
                          </div>
                        )}
                      </div>
                    </div>
                    {log.duration && (
                      <span style={{ fontSize: 9.5, color: 'rgba(255,255,255,0.35)', fontFamily: 'monospace', flexShrink: 0 }}>{fmtDur(log.duration)}</span>
                    )}
                  </div>
                ))}
                </div>
              </div>

              {/* Right column */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: T.gap }}>

                {/* Error panel — only when failures exist */}
                {failCount > 0 && (
                  <div style={{ background: T.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: '1px solid rgba(248,113,113,0.14)', borderRadius: T.r, overflow: 'hidden' }}>
                    <div style={{ padding: '13px 16px', borderBottom: '1px solid rgba(248,113,113,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#c06060' }}>Errors</div>
                      <span style={{ fontSize: 9, color: '#7a3030' }}>{failCount} failed</span>
                    </div>
                    {logs.filter(l => !l.success).slice(0, 3).map((log, i, arr) => (
                      <div key={log.id || i} style={{ padding: '10px 16px', borderBottom: i < arr.length-1 ? `1px solid #0d0d0d` : 'none' }}>
                        <div style={{ fontSize: 10.5, color: '#c06060', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 2 }}>
                          {log.error || 'Execution failed'}
                        </div>
                        <span style={{ fontSize: 9, color: '#5a2a2a' }}>{formatRel(log.timestamp)}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Integrations */}
                <div style={{ background: T.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${T.glassLine}`, borderRadius: T.r, overflow: 'hidden' }}>
                  <div style={{ padding: '13px 16px', borderBottom: `1px solid ${T.glassLine}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: T.text }}>Integrations</div>
                    <span style={{ fontSize: 9, color: missB.length === 0 && reqB.length > 0 ? '#2a6a3a' : missB.length > 0 ? '#c06060' : T.sub }}>
                      {reqB.length === 0 ? 'Built-in' : missB.length === 0 ? 'All connected' : `${missB.length} missing`}
                    </span>
                  </div>
                  {reqB.length === 0 ? (
                    <div style={{ padding: '14px 16px', fontSize: 11, color: T.sub, display: 'flex', alignItems: 'center', gap: 7 }}>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#2a6a3a" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="20 6 9 17 4 12"/></svg>
                      Runs on Noctus compute
                    </div>
                  ) : reqB.map((b, i) => {
                    const m      = BINDING_META[b];
                    const isConn = !!agent.bindings?.[b];
                    return (
                      <div key={b} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 16px', borderBottom: i < reqB.length-1 ? `1px solid #0d0d0d` : 'none' }}>
                        <IntegrationIcon type={b} size={13} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 11, fontWeight: 600, color: isConn ? '#ccc' : '#999' }}>{m?.label || b}</div>
                          <div style={{ fontSize: 9, marginTop: 2, color: isConn ? '#2a6a3a' : '#7a3030' }}>
                            {isConn ? '✓ Connected' : ['email', 'calendar', 'sheets'].includes(b) ? '✗ Not connected — different from signing in with Google' : '✗ Not connected'}
                          </div>
                        </div>
                        {!isConn && (
                          <button onClick={goToConnections}
                            style={{ fontSize: 9, padding: '4px 10px', borderRadius: 8, background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.2)', color: T.red, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600, flexShrink: 0, transition: 'background .15s' }}
                            onMouseOver={e => e.currentTarget.style.background='rgba(248,113,113,0.16)'}
                            onMouseOut={e => e.currentTarget.style.background='rgba(248,113,113,0.08)'}>
                            Connect
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Agent details */}
                <div style={{ background: T.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${T.glassLine}`, borderRadius: T.r, padding: T.pad }}>
                  <div style={{ fontSize: 9, fontWeight: 700, color: T.sub, textTransform: 'uppercase', letterSpacing: '.07em', marginBottom: 14 }}>Details</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                    {[
                      ['Installed',       agent.installedAt ? new Date(agent.installedAt).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}) : '—'],
                      ['Cost per run',    template?.price > 0 ? `$${template.price}` : 'Free'],
                      ['Workflow steps',  workflow?.nodes?.length ? `${workflow.nodes.length} nodes` : '—'],
                      ['Connections',     `${reqB.length - missB.length} / ${reqB.length} linked`],
                      ['Est. saved',      `$${(totalRuns * 12).toLocaleString()}`],
                    ].map(([label, value]) => (
                      <div key={label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: 10.5, color: T.sub }}>{label}</span>
                        <span style={{ fontSize: 10.5, fontWeight: 600, color: '#bbb' }}>{value}</span>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            </div>
          </div>
        )}

        {/* ════════════════════════════════ KNOWLEDGE ═════════════════════════════ */}
        {tab === 'Knowledge' && (
          <div style={{ padding: '20px', maxWidth: 640 }}>
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 5 }}>Agent knowledge</div>
              <div style={{ fontSize: 11, color: T.sub, lineHeight: 1.6 }}>Upload files this agent will reference when generating responses — product info, FAQs, pricing sheets, scripts.</div>
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '32px 20px', borderRadius: T.r,
              cursor: uploading ? 'default' : 'pointer', border: `1px dashed ${T.glassLine}`, background: T.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', transition: 'border-color .15s', opacity: uploading ? 0.6 : 1 }}
              onMouseOver={e => { if (!uploading) e.currentTarget.style.borderColor = T.dim; }}
              onMouseOut={e => e.currentTarget.style.borderColor = T.glassLine}>
              <input type="file" accept=".txt,.md,.csv,.json,.pdf,.docx,.xlsx,.xls" onChange={handleFileUpload} style={{ display: 'none' }} disabled={uploading} />
              {uploading
                ? <div style={{ width: 18, height: 18, border: `2px solid ${T.glassLine}`, borderTopColor: '#fff', borderRadius: '50%', animation: 'spin .7s linear infinite' }} />
                : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#333" strokeWidth="1.5" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>}
              <div style={{ fontSize: 12, fontWeight: 600, color: uploading ? T.sub : '#fff' }}>{uploading ? 'Uploading…' : 'Click to upload'}</div>
              <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)' }}>.txt · .md · .csv · .json · .pdf · .docx · .xlsx</div>
            </label>
            {knowledgeFiles.length > 0 && (
              <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {knowledgeFiles.map(f => (
                  <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 12, background: T.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${T.glassLine}` }}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#444" strokeWidth="1.8" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</div>
                      <div style={{ fontSize: 10, color: T.sub, marginTop: 1 }}>{(f.sizeChars/1000).toFixed(1)}K chars{f.uploadedAt && ` · ${new Date(f.uploadedAt).toLocaleDateString()}`}</div>
                    </div>
                    <button onClick={() => handleDeleteFile(f.id, f.name)} disabled={deletingFile === f.id}
                      style={{ fontSize: 11, padding: '4px 10px', borderRadius: 8, border: '1px solid rgba(248,113,113,0.2)', background: 'rgba(248,113,113,0.04)', color: T.red, cursor: 'pointer', fontFamily: 'inherit', opacity: deletingFile === f.id ? 0.5 : 1 }}>
                      {deletingFile === f.id ? '…' : 'Remove'}
                    </button>
                  </div>
                ))}
              </div>
            )}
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

      {/* ── Unsaved workflow changes — confirm before leaving the tab ── */}
      {pendingTab && (
        <div onClick={() => setPendingTab(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999 }}>
          <div onClick={e => e.stopPropagation()} style={{ width: 360, maxWidth: '90vw', background: 'linear-gradient(165deg, #16171f, #0a0a0e)', backdropFilter: 'blur(24px) saturate(150%)', WebkitBackdropFilter: 'blur(24px) saturate(150%)', border: `1px solid ${T.glassLine}`, borderRadius: 16, padding: '22px 24px' }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#fff', marginBottom: 6 }}>Unsaved changes</div>
            <div style={{ fontSize: 12.5, color: T.sub, lineHeight: 1.6, marginBottom: 20 }}>
              You've made changes in the Node Editor that haven't been saved. Save them before leaving, or discard and continue to {pendingTab}?
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => setPendingTab(null)}
                style={{ padding: '9px 14px', borderRadius: 9, border: `1px solid ${T.glassLine}`, background: 'transparent', color: T.sub, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                Cancel
              </button>
              <button onClick={confirmDiscardAndLeave}
                style={{ padding: '9px 14px', borderRadius: 9, border: `1px solid rgba(240,96,96,0.3)`, background: 'rgba(240,96,96,0.08)', color: '#f06060', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                Discard & leave
              </button>
              <button onClick={confirmSaveAndLeave}
                style={{ marginLeft: 'auto', padding: '9px 18px', borderRadius: 9, border: 'none', background: '#fff', color: '#000', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                Save & leave
              </button>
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
