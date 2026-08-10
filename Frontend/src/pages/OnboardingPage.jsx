import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import { useStore } from '../lib/store.js';
import toast from 'react-hot-toast';
import { CAT_THEME, DEFAULT_THEME } from '../lib/agentIcons.jsx';

// ─── Integration brand icons ──────────────────────────────────────────────────
const IntIcon = ({ id, size = 16 }) => {
  const icons = {
    gmail:           <svg width={size} height={size} viewBox="0 0 24 24"><path d="M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L5.455 4.64 12 9.548l6.545-4.91 1.528-1.145C21.69 2.28 24 3.434 24 5.457z" fill="#EA4335"/></svg>,
    google_sheets:   <svg width={size} height={size} viewBox="0 0 24 24"><path d="M11.318 0H3.27C2.219 0 1.364.854 1.364 1.909v20.182C1.364 23.146 2.219 24 3.273 24h17.454c1.055 0 1.91-.854 1.91-1.91V7.636L11.317 0z" fill="#23A566"/><path d="M11.318 0v7.636h7.319L11.318 0z" fill="#1C8C55"/></svg>,
    google_calendar: <svg width={size} height={size} viewBox="0 0 24 24"><rect width="24" height="24" rx="3" fill="#4285F4"/><rect x="3" y="6" width="18" height="15" rx="1" fill="white"/><path d="M3 9h18v2H3z" fill="#4285F4"/></svg>,
    slack:           <svg width={size} height={size} viewBox="0 0 24 24"><path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zm1.271 0a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313zm2.521-10.123a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834z" fill="#E01E5A"/></svg>,
    hubspot:         <svg width={size} height={size} viewBox="0 0 24 24"><path d="M22.55 12.34c-.2-2.18-1.33-4.14-3.05-5.44V4.27a2.29 2.29 0 1 0-2.79 0v2.6c-.98.53-1.81 1.3-2.42 2.22L9.13 7.2a2.56 2.56 0 1 0-.39 1.57l5.13 1.9a6.54 6.54 0 0 0-.14 1.33c0 .64.1 1.26.27 1.84l-4.2 2.63a2.56 2.56 0 1 0 .83 1.36l4.21-2.63a6.57 6.57 0 0 0 5.93 1.22 6.53 6.53 0 0 0 1.78-4.08z" fill="#FF7A59"/></svg>,
    twilio:          <svg width={size} height={size} viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#F22F46"/><circle cx="8.5" cy="8.5" r="2" fill="white"/><circle cx="15.5" cy="8.5" r="2" fill="white"/><circle cx="8.5" cy="15.5" r="2" fill="white"/><circle cx="15.5" cy="15.5" r="2" fill="white"/></svg>,
    stripe:          <svg width={size} height={size} viewBox="0 0 24 24"><path d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.591-7.305z" fill="#6772E5"/></svg>,
    shopify:         <svg width={size} height={size} viewBox="0 0 24 24"><path d="M15.337.97c-.06 0-.12.02-.17.06-.58.17-1.22.52-1.87 1.02A7.28 7.28 0 0 0 11.6 1C9.55 1 7.8 2.47 6.94 4.64c-1.27.4-2.16.66-2.21.68C4.27 5.5 4.26 5.54 4.24 6L3 21.4l13 2.47V.97h-.663z" fill="#96BF48"/></svg>,
    quickbooks:      <svg width={size} height={size} viewBox="0 0 24 24"><rect width="24" height="24" rx="4" fill="#2CA01C"/><path d="M12 4a8 8 0 1 0 0 16A8 8 0 0 0 12 4zm0 2a6 6 0 1 1 0 12A6 6 0 0 1 12 6zm-1 2v8l6-4-6-4z" fill="white"/></svg>,
    calendly:        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>,
    notion:          <svg width={size} height={size} viewBox="0 0 24 24"><path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.934z" fill="currentColor"/></svg>,
  };
  return <span style={{ display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
    {icons[id] || <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>}
  </span>;
};

const INTEGRATIONS = [
  { id: 'gmail',           name: 'Gmail',           category: 'Email',       free: true  },
  { id: 'google_sheets',   name: 'Google Sheets',   category: 'Data',        free: true  },
  { id: 'google_calendar', name: 'Google Calendar', category: 'Calendar',    free: true  },
  { id: 'slack',           name: 'Slack',           category: 'Messaging',   free: true  },
  { id: 'hubspot',         name: 'HubSpot CRM',     category: 'CRM',         free: true  },
  { id: 'notion',          name: 'Notion',          category: 'Productivity',free: true  },
  { id: 'calendly',        name: 'Calendly',        category: 'Scheduling',  free: true  },
  { id: 'shopify',         name: 'Shopify',         category: 'E-Commerce',  free: false },
  { id: 'twilio',          name: 'Twilio SMS',      category: 'Messaging',   free: false },
  { id: 'stripe',          name: 'Stripe',          category: 'Payments',    free: false },
  { id: 'quickbooks',      name: 'QuickBooks',      category: 'Finance',     free: false },
];

const EXAMPLES = [
  "I'm a plumber in Austin starting a residential plumbing company. I do drain clearing, water heater installs, and leak repairs. Just me right now, trying to get my first 20 customers.",
  "I run a marketing agency with 4 employees. We manage social media and paid ads for small businesses. Need to automate client reporting and stop losing leads.",
  "I have a fitness studio in Denver with 200 members. My biggest problem is member churn and no-shows. I also want more Google reviews.",
  "I'm launching an e-commerce store for handmade jewelry. Need to recover abandoned carts and keep customers coming back.",
];

const BRAIN_PHASES = [
  { msg: 'Understanding your business…',         dur: 900 },
  { msg: 'Finding the right workers for you…',   dur: 1100 },
  { msg: 'Assigning roles and responsibilities…', dur: 1000 },
  { msg: 'Building their workflows…',            dur: 900 },
  { msg: 'Your team is almost ready…',           dur: 700 },
];

// ── Analyzing / Building Brain screen ─────────────────────────────────────────
function BuildingScreen() {
  const [phases, setPhases] = useState(BRAIN_PHASES.map(() => 'pending'));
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
    <div style={{ minHeight: '100vh', background: '#050506', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ textAlign: 'center', width: 400, padding: 32 }}>
        <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'linear-gradient(135deg,#5B8AFF,#a78bfa)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 28px', color: '#fff' }}>
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2C8.5 2 6 4.5 6 7c0 1.5.7 2.8 1.7 3.7C6.7 11.2 6 12.5 6 14c0 2.5 2.5 4 6 4s6-1.5 6-4c0-1.5-.7-2.8-1.7-3.3C17.3 9.8 18 8.5 18 7c0-2.5-2.5-5-6-5z"/>
            <path d="M9 12h6M9 9h.01M15 9h.01"/>
          </svg>
        </div>
        <h2 style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em', color: '#fff', margin: '0 0 8px' }}>Hiring your team</h2>
        <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)', margin: '0 0 32px' }}>Building your AI workers — they start immediately</p>

        <div style={{ background: '#0a0a0a', border: '1px solid #1a1a1a', borderRadius: 12, padding: 20, marginBottom: 24 }}>
          {BRAIN_PHASES.map((p, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderBottom: i < BRAIN_PHASES.length - 1 ? '1px solid #111' : 'none' }}>
              <div style={{ width: 20, height: 20, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: phases[i] === 'done' ? '#4ade80' : phases[i] === 'active' ? 'rgba(91,138,255,0.2)' : 'transparent',
                border: phases[i] === 'active' ? '1.5px solid #5B8AFF' : phases[i] === 'done' ? 'none' : '1px solid #222',
              }}>
                {phases[i] === 'done'
                  ? <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="#000" strokeWidth="2.5" strokeLinecap="round"><polyline points="1.5 5 4 7.5 8.5 2.5"/></svg>
                  : phases[i] === 'active'
                  ? <div style={{ width: 6, height: 6, borderRadius: '50%', border: '1.5px solid #5B8AFF', borderTopColor: 'transparent', animation: 'spin 0.7s linear infinite' }} />
                  : null}
              </div>
              <span style={{ fontSize: 12, color: phases[i] === 'active' ? '#fff' : phases[i] === 'done' ? '#4ade80' : '#333', transition: 'color 0.3s' }}>{p.msg}</span>
            </div>
          ))}
        </div>

        <div style={{ height: 4, background: '#111', borderRadius: 4, overflow: 'hidden' }}>
          <div style={{ height: '100%', background: 'linear-gradient(90deg,#5B8AFF,#a78bfa)', borderRadius: 4, width: `${progress}%`, transition: 'width 0.8s ease' }} />
        </div>
      </div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

// ── Worker SVG icon based on role keyword ─────────────────────────────────────
function WorkerSvgIcon({ role = '', size = 20 }) {
  const r = role.toLowerCase();
  const s = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };
  if (r.includes('sales') || r.includes('lead') || r.includes('closer'))
    return <svg {...s}><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>;
  if (r.includes('market') || r.includes('content') || r.includes('social'))
    return <svg {...s}><path d="M18 20V10M12 20V4M6 20v-6"/></svg>;
  if (r.includes('support') || r.includes('desk') || r.includes('cx'))
    return <svg {...s}><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>;
  if (r.includes('finance') || r.includes('ledger') || r.includes('account'))
    return <svg {...s}><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>;
  if (r.includes('hr') || r.includes('hire') || r.includes('recruit'))
    return <svg {...s}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>;
  if (r.includes('ops') || r.includes('operat') || r.includes('schedule'))
    return <svg {...s}><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>;
  if (r.includes('intel') || r.includes('research') || r.includes('analyst') || r.includes('scout'))
    return <svg {...s}><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>;
  if (r.includes('reputation') || r.includes('review') || r.includes('brand'))
    return <svg {...s}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>;
  // Default: person/agent
  return <svg {...s}><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>;
}

// ── Workforce card ────────────────────────────────────────────────────────────
function WorkerCard({ worker, selected, onClick }) {
  const taskCount = (worker.agentIds || []).length;
  const tasks = worker.tasks || worker.workflows || [];

  return (
    <button onClick={onClick} style={{
      width: '100%', padding: '14px 16px', borderRadius: 14, textAlign: 'left', cursor: 'pointer',
      fontFamily: 'inherit', transition: 'all 0.2s',
      background: selected ? 'rgba(91,138,255,0.08)' : 'rgba(255,255,255,0.02)',
      border: `1.5px solid ${selected ? 'rgba(91,138,255,0.5)' : 'rgba(255,255,255,0.07)'}`,
      boxShadow: selected ? '0 0 20px rgba(91,138,255,0.1)' : 'none',
    }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        {/* Icon */}
        <div style={{
          width: 40, height: 40, borderRadius: 12, flexShrink: 0,
          background: selected ? 'linear-gradient(135deg,#5B8AFF,#a78bfa)' : 'rgba(255,255,255,0.05)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          border: selected ? 'none' : '1px solid rgba(255,255,255,0.1)',
          transition: 'background 0.2s', color: 'rgba(255,255,255,0.9)',
        }}>
          <WorkerSvgIcon role={worker.role} size={19} />
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          {/* Name + role pill */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={{ fontSize: 13.5, fontWeight: 700, color: '#fff' }}>{worker.name}</span>
            <span style={{ fontSize: 8.5, padding: '2px 8px', borderRadius: 20, background: 'rgba(91,138,255,0.12)', color: 'rgba(91,138,255,0.85)', border: '1px solid rgba(91,138,255,0.2)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{worker.role}</span>
          </div>

          {/* Description */}
          <p style={{ margin: '0 0 10px', fontSize: 11, color: 'rgba(255,255,255,0.45)', lineHeight: 1.55 }}>{worker.description}</p>

          {/* Tasks row */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {tasks.slice(0, 3).map((t, i) => (
              <span key={i} style={{
                fontSize: 9, fontWeight: 600, padding: '2px 8px', borderRadius: 20,
                background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
                color: 'rgba(255,255,255,0.35)', whiteSpace: 'nowrap',
              }}>{t}</span>
            ))}
            {tasks.length === 0 && (
              <span style={{ fontSize: 9, color: 'rgba(255,255,255,0.25)', fontWeight: 600 }}>
                {taskCount} automated workflow{taskCount !== 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>

        {/* Check box */}
        <div style={{
          width: 20, height: 20, borderRadius: 6, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: selected ? '#5B8AFF' : 'transparent',
          border: `1.5px solid ${selected ? '#5B8AFF' : 'rgba(255,255,255,0.15)'}`,
          transition: 'all 0.2s', marginTop: 2,
        }}>
          {selected && <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round"><polyline points="1.5 5 4 7.5 8.5 2.5"/></svg>}
        </div>
      </div>
    </button>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function OnboardingPage() {
  const [step,             setStep]           = useState(0);
  const [description,      setDescription]    = useState('');
  const [building,         setBuilding]       = useState(false);
  const [brain,            setBrain]          = useState(null);
  const [selectedWorkers,  setSelectedWorkers] = useState([]);
  const [selectedTools,    setSelectedTools]   = useState(new Set());
  const [submitting,       setSubmitting]      = useState(false);
  const textareaRef = useRef(null);
  const { setUser } = useStore();
  const navigate = useNavigate();

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
    }
  }, [description]);

  async function handleBuildBrain() {
    if (!description.trim()) return toast.error('Describe your business first');
    setBuilding(true);
    try {
      const [{ data }] = await Promise.all([
        api.post('/onboarding/company-brain', { description: description.trim() }),
        new Promise(r => setTimeout(r, 4500)),
      ]);
      setBrain(data.brain);
      // Pre-select all workers
      setSelectedWorkers((data.brain?.workforce || []).map((_, i) => i));
    } catch (err) {
      toast.error('Failed to build Company Brain. Please try again.');
      console.error(err);
    } finally {
      setBuilding(false);
      setStep(1);
    }
  }

  function toggleWorker(idx) {
    setSelectedWorkers(prev => prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx]);
  }
  function toggleTool(id) {
    setSelectedTools(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }

  async function handleActivate() {
    setSubmitting(true);
    try {
      // Complete onboarding (save company data)
      const company = brain?.company || {};
      const { data } = await api.post('/onboarding/complete', {
        companyName: company.name,
        companyDescription: description,
        industry: company.industry,
        integrations: {},
        selectedAgentIds: [],
      });
      setUser(data.user);

      // Install agents for each selected worker, tagging with a spark-like group ID
      const workforce = brain?.workforce || [];
      for (const idx of selectedWorkers) {
        const worker = workforce[idx];
        if (!worker) continue;
        const sparkId = 'spark-' + (worker.role || worker.name || `worker-${idx}`)
          .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        for (const agentId of (worker.agentIds || [])) {
          try {
            const r = await api.post(`/agents/install/${agentId}`);
            const instanceId = r.data.instance?.instanceId;
            if (instanceId) {
              await api.patch(`/agents/my/${instanceId}/binding`, { bindings: { _sparkId: sparkId } });
            }
          } catch (err) {
            // If already installed (409), still tag it
            const instanceId = err.response?.data?.instanceId;
            if (instanceId) {
              try { await api.patch(`/agents/my/${instanceId}/binding`, { bindings: { _sparkId: sparkId } }); } catch {}
            }
          }
        }
      }

      toast.success('Your team is deployed and working!');
      navigate(selectedTools.size > 0 ? '/connections?setup=true' : '/home');
    } catch (err) {
      toast.error('Setup failed: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (building) return <BuildingScreen />;

  const workforce = brain?.workforce || [];

  return (
    <div style={{ height: '100vh', background: '#050506', display: 'flex', overflow: 'hidden' }}>

      {/* ── LEFT PANEL ──────────────────────────────────────────────────────── */}
      <div style={{ width: '40%', minWidth: 300, position: 'relative', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '40px 44px', overflow: 'hidden', background: 'linear-gradient(160deg, #050506 0%, #0a0a12 100%)' }}>
        <div className="blob blob1" /><div className="blob blob2" /><div className="blob blob3" />

        <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: 10 }}>
          <img src="/Noctus_logo.png" style={{ width: 26, height: 26, objectFit: 'contain' }} alt="" />
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.14em', color: 'rgba(255,255,255,0.5)' }}>NOCTUS</span>
        </div>

        <div style={{ position: 'relative', zIndex: 1 }}>
          {step === 0 && (
            <>
              <div style={{ fontSize: 32, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-0.03em', marginBottom: 16, color: '#fff' }}>
                Tell us what you're building —<br />
                <span style={{ background: 'linear-gradient(135deg, #5B8AFF, #a78bfa)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' }}>we handle the rest.</span>
              </div>
              <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.35)', lineHeight: 1.7, marginBottom: 24 }}>
                Describe your business and we build a full AI team that runs it. Workers get assigned automatically — leads, customers, ops, all handled.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {[
                  { title: 'Real workers, real tasks', sub: 'Each worker handles a specific job — calls, follow-ups, reviews, bookings', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg> },
                  { title: 'Built for your business', sub: 'Noctus reads your description and picks the right team for your exact situation', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M12 2C8.5 2 6 4.5 6 7c0 1.5.7 2.8 1.7 3.7C6.7 11.2 6 12.5 6 14c0 2.5 2.5 4 6 4s6-1.5 6-4c0-1.5-.7-2.8-1.7-3.3C17.3 9.8 18 8.5 18 7c0-2.5-2.5-5-6-5z"/></svg> },
                  { title: 'Activate and walk away', sub: 'One click deploys your whole team — they run automatically from day one', icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M13 2L3 14h9l-2 8L21 10h-9z"/></svg> },
                ].map(({ icon, title, sub }) => (
                  <div key={title} style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                    <div style={{ width: 32, height: 32, borderRadius: 9, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: 'rgba(255,255,255,0.7)' }}>{icon}</div>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,0.85)', marginBottom: 2 }}>{title}</div>
                      <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', lineHeight: 1.4 }}>{sub}</div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {step === 1 && brain && (
            <>
              {brain.company?.name && (
                <div style={{ marginBottom: 8 }}>
                  <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.25)' }}>Team built for</span>
                  <div style={{ fontSize: 20, fontWeight: 800, color: '#fff', marginTop: 4 }}>{brain.company.name}</div>
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
                {brain.company?.industry && <InfoRow label="Industry" value={brain.company.industry} />}
                {brain.company?.serviceArea && <InfoRow label="Service area" value={brain.company.serviceArea} />}
                {brain.company?.targetCustomer && <InfoRow label="Customers" value={brain.company.targetCustomer} />}
                {brain.company?.avgJobValue && <InfoRow label="Avg job value" value={`$${brain.company.avgJobValue}`} />}
              </div>
              {brain.insight && (
                <div style={{ marginTop: 20, padding: '12px 14px', background: 'rgba(91,138,255,0.07)', borderRadius: 10, border: '1px solid rgba(91,138,255,0.15)' }}>
                  <p style={{ margin: 0, fontSize: 11, color: 'rgba(91,138,255,0.9)', lineHeight: 1.5, fontStyle: 'italic' }}>"{brain.insight}"</p>
                </div>
              )}
              {brain.initialGoal && (
                <div style={{ marginTop: 12, padding: '10px 14px', background: 'rgba(74,222,128,0.06)', borderRadius: 10, border: '1px solid rgba(74,222,128,0.15)' }}>
                  <div style={{ fontSize: 9, fontWeight: 700, color: '#4ade80', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>First goal suggested</div>
                  <p style={{ margin: 0, fontSize: 11, color: 'rgba(74,222,128,0.8)', lineHeight: 1.5 }}>{brain.initialGoal}</p>
                </div>
              )}
            </>
          )}

          {step === 2 && (
            <>
              <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-0.03em', marginBottom: 12, color: '#fff' }}>Almost there.</div>
              <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.35)', lineHeight: 1.7, marginBottom: 24 }}>
                Connect the tools your business already uses — Noctus will plug into them so your agents can take real action.
              </p>
              <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.2)', lineHeight: 1.7 }}>
                You can connect tools later from the Integrations page. Selecting them now just flags which ones to set up first.
              </p>
            </>
          )}
        </div>

        <div style={{ position: 'relative', zIndex: 1 }}>
          {/* Step dots */}
          <div style={{ display: 'flex', gap: 6 }}>
            {[0,1,2].map(i => (
              <div key={i} style={{ height: 3, borderRadius: 2, transition: 'all 0.3s', background: i === step ? '#5B8AFF' : i < step ? 'rgba(91,138,255,0.3)' : 'rgba(255,255,255,0.1)', width: i === step ? 20 : 8 }} />
            ))}
          </div>
        </div>
      </div>

      {/* ── RIGHT PANEL ─────────────────────────────────────────────────────── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflowY: 'auto', borderLeft: '1px solid rgba(255,255,255,0.06)', background: '#050506' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: step === 0 ? 'center' : 'flex-start', padding: step === 0 ? '48px 40px' : '48px 40px 80px' }}>
          <div style={{ width: '100%', maxWidth: 520 }}>

            {/* ── STEP 0: Tell us about your business ── */}
            {step === 0 && (
              <div className="step-enter">
                <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.03em', marginBottom: 8, color: '#fff' }}>Tell me about your business</h1>
                <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.35)', lineHeight: 1.6, marginBottom: 28 }}>
                  Describe what you do, where you operate, your services, and your current challenges. The more detail, the better your AI team will be.
                </p>

                <div style={{ marginBottom: 16 }}>
                  <textarea
                    ref={textareaRef}
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    placeholder="e.g. I want to start a plumbing company in Austin. Just me to start, doing drain clearing and water heater installs. I need my first 20 customers and a way to handle leads without missing calls."
                    style={{
                      width: '100%', boxSizing: 'border-box', minHeight: 140,
                      background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)',
                      borderRadius: 14, padding: '16px 16px', color: '#fff', fontSize: 13,
                      fontFamily: 'inherit', outline: 'none', resize: 'none', lineHeight: 1.7,
                      transition: 'border-color 0.2s, box-shadow 0.2s',
                    }}
                    onFocus={e => { e.target.style.borderColor='rgba(91,138,255,0.5)'; e.target.style.boxShadow='0 0 0 3px rgba(91,138,255,0.1)'; }}
                    onBlur={e => { e.target.style.borderColor='rgba(255,255,255,0.1)'; e.target.style.boxShadow='none'; }}
                    onKeyDown={e => { if (e.key === 'Enter' && e.metaKey) handleBuildBrain(); }}
                  />
                </div>

                <div style={{ marginBottom: 20 }}>
                  <div style={{ fontSize: 10, fontWeight: 600, color: 'rgba(255,255,255,0.25)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>Try an example</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {EXAMPLES.map((ex, i) => (
                      <button key={i} onClick={() => setDescription(ex)} style={{
                        padding: '8px 12px', borderRadius: 10, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit',
                        background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.07)',
                        color: 'rgba(255,255,255,0.45)', fontSize: 11, lineHeight: 1.4, transition: 'all 0.15s',
                        display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                      }}
                        onMouseOver={e => { e.currentTarget.style.borderColor='rgba(255,255,255,0.15)'; e.currentTarget.style.color='rgba(255,255,255,0.7)'; }}
                        onMouseOut={e => { e.currentTarget.style.borderColor='rgba(255,255,255,0.07)'; e.currentTarget.style.color='rgba(255,255,255,0.45)'; }}
                      >
                        {ex.slice(0, 80)}…
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  onClick={handleBuildBrain}
                  disabled={!description.trim()}
                  className="cta-btn"
                  style={{ opacity: !description.trim() ? 0.4 : 1 }}
                >
                  <span>Build my team</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                  </svg>
                </button>
              </div>
            )}

            {/* ── STEP 1: Your AI Workforce ── */}
            {step === 1 && (
              <div className="step-enter">
                <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.03em', marginBottom: 6, color: '#fff' }}>Meet your team</h1>
                <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.35)', lineHeight: 1.6, marginBottom: 24 }}>
                  {workforce.length} workers assigned to your business. They start the moment you activate.
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20, maxHeight: 440, overflowY: 'auto', paddingRight: 2 }}>
                  {workforce.map((worker, i) => (
                    <div key={i} style={{ animation: `tileIn 0.3s ${i * 0.06}s cubic-bezier(0.16,1,0.3,1) both` }}>
                      <WorkerCard
                        worker={worker}
                        selected={selectedWorkers.includes(i)}
                        onClick={() => toggleWorker(i)}
                      />
                    </div>
                  ))}
                  {workforce.length === 0 && (
                    <div style={{ textAlign: 'center', padding: '40px 0', color: 'rgba(255,255,255,0.2)', fontSize: 13 }}>
                      Something went wrong. Your agents will be set up from default recommendations.
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={() => setStep(0)} className="back-btn">← Back</button>
                  <button onClick={() => setStep(2)} className="cta-btn">
                    <span>Deploy {selectedWorkers.length} worker{selectedWorkers.length !== 1 ? 's' : ''} →</span>
                  </button>
                </div>
              </div>
            )}

            {/* ── STEP 2: Connect tools ── */}
            {step === 2 && (
              <div className="step-enter">
                <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.03em', marginBottom: 8, color: '#fff' }}>Connect your tools</h1>
                <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.35)', lineHeight: 1.6, marginBottom: 24 }}>Which tools does your business use? We'll guide you to connect them right after.</p>

                <div style={{ marginBottom: 20 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#4ade80', marginBottom: 10 }}>Free to connect</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 6 }}>
                    {INTEGRATIONS.filter(i => i.free).map((int, i) => {
                      const sel = selectedTools.has(int.id);
                      return (
                        <button key={int.id} onClick={() => toggleTool(int.id)} className="tool-tile" style={{ animationDelay: `${i * 0.03}s`, border: `1px solid ${sel ? 'rgba(74,222,128,0.4)' : 'rgba(255,255,255,0.07)'}`, background: sel ? 'rgba(74,222,128,0.06)' : 'rgba(255,255,255,0.02)' }}>
                          <IntIcon id={int.id} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 11, fontWeight: 600, color: sel ? '#fff' : 'rgba(255,255,255,0.6)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{int.name}</div>
                          </div>
                          {sel && <div style={{ width: 13, height: 13, borderRadius: '50%', background: '#4ade80', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><svg width="7" height="7" viewBox="0 0 10 10" fill="none" stroke="#000" strokeWidth="2.5" strokeLinecap="round"><polyline points="1.5 5 4 7.5 8.5 2.5"/></svg></div>}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ marginBottom: 24 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.2)', marginBottom: 10 }}>Paid subscriptions</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 6, opacity: 0.7 }}>
                    {INTEGRATIONS.filter(i => !i.free).map((int, i) => {
                      const sel = selectedTools.has(int.id);
                      return (
                        <button key={int.id} onClick={() => toggleTool(int.id)} className="tool-tile" style={{ animationDelay: `${(7+i) * 0.03}s`, border: `1px solid ${sel ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.07)'}`, background: sel ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.02)' }}>
                          <IntIcon id={int.id} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,0.6)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{int.name}</div>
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
                    {submitting && <div style={{ width: 13, height: 13, border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin .7s linear infinite', flexShrink: 0 }} />}
                    <span>{submitting ? 'Deploying your team…' : 'Start working →'}</span>
                  </button>
                </div>
              </div>
            )}

          </div>
        </div>
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg) } }
        @keyframes stepIn { from { opacity:0; transform:translateY(16px) } to { opacity:1; transform:translateY(0) } }
        @keyframes tileIn { from { opacity:0; transform:translateY(8px) } to { opacity:1; transform:translateY(0) } }
        @keyframes drift1 { 0%,100%{transform:translate(0,0)} 50%{transform:translate(30px,-40px)} }
        @keyframes drift2 { 0%,100%{transform:translate(0,0)} 50%{transform:translate(-40px,30px)} }
        @keyframes drift3 { 0%,100%{transform:translate(0,0)} 50%{transform:translate(20px,40px)} }
        .blob { position:absolute; border-radius:50%; filter:blur(70px); pointer-events:none; z-index:0; }
        .blob1 { width:380px; height:380px; top:-80px; left:-80px; background:radial-gradient(circle,rgba(91,138,255,0.18),transparent 70%); animation:drift1 18s ease-in-out infinite; }
        .blob2 { width:320px; height:320px; bottom:-60px; right:-40px; background:radial-gradient(circle,rgba(167,139,250,0.16),transparent 70%); animation:drift2 22s ease-in-out infinite; }
        .blob3 { width:220px; height:220px; top:45%; left:30%; background:radial-gradient(circle,rgba(99,102,241,0.1),transparent 70%); animation:drift3 14s ease-in-out infinite; }
        .step-enter { animation: stepIn 0.35s cubic-bezier(0.16,1,0.3,1) both; }
        .tool-tile { display:flex; align-items:center; gap:8px; padding:10px 11px; border-radius:10px; cursor:pointer; font-family:inherit; transition:all 0.2s; animation:tileIn 0.3s cubic-bezier(0.16,1,0.3,1) both; }
        .cta-btn { flex:1; display:flex; align-items:center; justify-content:center; gap:8px; padding:13px 20px; border-radius:12px; border:none; cursor:pointer; font-family:inherit; font-size:13px; font-weight:700; color:#fff; background:linear-gradient(135deg,#5B8AFF 0%,#a78bfa 100%); box-shadow:0 4px 24px rgba(91,138,255,0.3); transition:opacity 0.2s,transform 0.15s,box-shadow 0.2s; }
        .cta-btn:hover:not(:disabled) { transform:translateY(-1px); box-shadow:0 8px 32px rgba(91,138,255,0.45); }
        .back-btn { padding:13px 18px; border-radius:12px; border:1px solid rgba(255,255,255,0.1); background:rgba(255,255,255,0.04); color:rgba(255,255,255,0.5); cursor:pointer; font-family:inherit; font-size:13px; font-weight:500; transition:all 0.15s; white-space:nowrap; }
        .back-btn:hover { border-color:rgba(255,255,255,0.2); color:rgba(255,255,255,0.8); }
        ::-webkit-scrollbar { width:4px; } ::-webkit-scrollbar-track { background:transparent; } ::-webkit-scrollbar-thumb { background:rgba(255,255,255,0.1); border-radius:2px; }
      `}</style>
    </div>
  );
}

function InfoRow({ label, value }) {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
      <span style={{ fontSize: 10, fontWeight: 600, color: 'rgba(255,255,255,0.25)', textTransform: 'uppercase', letterSpacing: '0.05em', paddingTop: 1, minWidth: 80, flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)', lineHeight: 1.4 }}>{value}</span>
    </div>
  );
}
