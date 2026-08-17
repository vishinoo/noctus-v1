import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import toast from 'react-hot-toast';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';

export default function QuickCreatePage() {
  const [prompt, setPrompt]   = useState('');
  const [loading, setLoading] = useState(false);
  const [stepMsg, setStepMsg] = useState('');
  const [done, setDone]       = useState(false);
  const navigate = useNavigate();

  async function handleCreate() {
    if (!prompt.trim() || loading) return;
    setLoading(true);

    const steps = [
      'Reading your requirements…',
      'Designing workflow architecture…',
      'Wiring nodes and logic…',
      'Finalising your agent…',
    ];
    let si = 0;
    setStepMsg(steps[si]);
    const iv = setInterval(() => {
      si = Math.min(si + 1, steps.length - 1);
      setStepMsg(steps[si]);
    }, 2200);

    try {
      const { data } = await api.post('/agents/quick-create', { prompt: prompt.trim() });
      clearInterval(iv);
      setDone(true);
      toast.success(`${data.agentDef?.title || 'Agent'} created`);
      setTimeout(() => navigate(`/my-agents/${data.instance.instanceId}`), 600);
    } catch (err) {
      clearInterval(iv);
      const msg = err.response?.data?.error || err.message || 'Failed to create agent';
      if (msg.includes('Pro') || msg.includes('upgrade')) {
        toast.error('Quick Create requires Pro — upgrade in Billing');
      } else {
        toast.error(msg);
      }
      setLoading(false);
    }
    setStepMsg('');
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: BG_GRADIENT, position: 'relative', fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <NightSky />

      {/* Header bar */}
      <div style={{ padding: '14px 20px', borderBottom: `1px solid ${GT.glassLine}`, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, position: 'relative', zIndex: 1 }}>
        <h1 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: '#fff' }}>Create</h1>
        <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 4, background: 'linear-gradient(135deg,#5B8AFF,#a78bfa)', color: '#fff', letterSpacing: '0.05em' }}>PRO</span>
      </div>

      {/* Scrollable body */}
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '40px 24px 32px', gap: 32, position: 'relative', zIndex: 1 }}>
        <div style={{ width: '100%', maxWidth: 620 }}>

          {/* Hero explainer */}
          <div style={{ textAlign: 'center', marginBottom: 36 }}>
            {/* Icon cluster */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 22 }}>
              <NodePill color="#5B8AFF" icon={<TriggerIcon />} label="Trigger" />
              <Arrow />
              <NodePill color="#8b5cf6" icon={<AiIcon />} label="AI Step" />
              <Arrow />
              <NodePill color="#22c55e" icon={<ActionIcon />} label="Action" />
              <Arrow />
              <NodePill color="#f59e0b" icon={<ConditionIcon />} label="Decision" />
            </div>

            <h2 style={{ fontSize: 22, fontWeight: 800, color: '#fff', margin: '0 0 10px', letterSpacing: '-0.03em', lineHeight: 1.2 }}>
              Describe it. We build it.
            </h2>
            <p style={{ fontSize: 13, color: GT.sub, margin: 0, lineHeight: 1.6, maxWidth: 440, marginInline: 'auto' }}>
              Write what you want your agent to do in plain language. A powerful AI model designs the full workflow — triggers, logic, and actions — wired together and ready to configure.
            </p>
          </div>

          {/* Prompt textarea */}
          <textarea
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            disabled={loading}
            placeholder="Example: Monitor my Gmail for inbound leads, score them with AI based on company size and urgency, add qualified leads to my CRM, and send me a Slack alert with a summary of each one…"
            style={{
              width: '100%', minHeight: 160, background: GT.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)',
              border: `1px solid ${loading ? GT.glassLine : GT.glassLineHover}`,
              borderRadius: 14, padding: '18px 20px', color: '#fff', fontSize: 13,
              fontFamily: 'inherit', outline: 'none', resize: 'vertical',
              lineHeight: 1.65, boxSizing: 'border-box', transition: 'border-color 0.15s',
              opacity: loading ? 0.5 : 1, display: 'block',
            }}
            onFocus={e => { if (!loading) e.target.style.borderColor = 'rgba(91,138,255,0.4)'; }}
            onBlur={e => { e.target.style.borderColor = loading ? GT.glassLine : GT.glassLineHover; }}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleCreate(); }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, marginBottom: 16 }}>
            <span style={{ fontSize: 11, color: GT.sub }}>{prompt.length}/2000</span>
            <span style={{ fontSize: 11, color: GT.sub }}>⌘ Enter</span>
          </div>

          {/* Action area */}
          {loading ? (
            <BuildingBar stepMsg={stepMsg} />
          ) : done ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '15px 18px', borderRadius: 11, background: 'rgba(74,222,128,0.05)', border: '1px solid rgba(74,222,128,0.18)' }}>
              <svg width="15" height="15" viewBox="0 0 20 20" fill="none">
                <circle cx="10" cy="10" r="8.5" fill="rgba(74,222,128,0.15)" stroke="rgba(74,222,128,0.45)" strokeWidth="1.5"/>
                <path d="M6 10l3 3 5-5" stroke="#4ade80" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              <span style={{ fontSize: 12.5, color: '#4ade80', fontWeight: 600 }}>Agent created — opening it now…</span>
            </div>
          ) : (
            <button
              onClick={handleCreate}
              disabled={!prompt.trim()}
              style={{
                width: '100%', padding: '14px', borderRadius: 11, fontSize: 13.5, fontWeight: 700,
                background: prompt.trim() ? 'linear-gradient(135deg,#5B8AFF,#a78bfa)' : 'rgba(255,255,255,0.08)',
                color: prompt.trim() ? '#fff' : GT.sub,
                border: 'none', cursor: prompt.trim() ? 'pointer' : 'not-allowed',
                fontFamily: 'inherit',
                boxShadow: prompt.trim() ? '0 4px 28px rgba(91,138,255,0.28)' : 'none',
                transition: 'all 0.15s', letterSpacing: '-0.01em',
              }}
              onMouseOver={e => { if (prompt.trim()) e.currentTarget.style.boxShadow = '0 6px 36px rgba(91,138,255,0.42)'; }}
              onMouseOut={e => { if (prompt.trim()) e.currentTarget.style.boxShadow = '0 4px 28px rgba(91,138,255,0.28)'; }}
            >
              Create agent
            </button>
          )}

          {/* Feature strips */}
          {!loading && !done && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginTop: 28 }}>
              {[
                {
                  icon: <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="#5B8AFF" strokeWidth="1.8" strokeLinecap="round"><circle cx="10" cy="10" r="7"/><path d="M10 6v4l2.5 2.5"/></svg>,
                  title: 'Full workflow',
                  sub: '4–8 wired nodes designed for your exact use case',
                },
                {
                  icon: <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="#8b5cf6" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9.5 2L2 12h7l-1 6 9-10h-7l1-6z"/></svg>,
                  title: 'Powerful model',
                  sub: 'Uses Claude to generate smart, context-aware logic',
                },
                {
                  icon: <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="#22c55e" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 10l4 4 8-8"/></svg>,
                  title: 'Instantly ready',
                  sub: 'Appears in My Agents — just connect your tools',
                },
              ].map((f, i) => (
                <div key={i} style={{ padding: '14px 14px', borderRadius: 11, background: GT.glass, backdropFilter: 'blur(14px) saturate(150%)', WebkitBackdropFilter: 'blur(14px) saturate(150%)', border: `1px solid ${GT.glassLine}` }}>
                  <div style={{ marginBottom: 8 }}>{f.icon}</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#ccc', marginBottom: 4 }}>{f.title}</div>
                  <div style={{ fontSize: 11, color: GT.sub, lineHeight: 1.5 }}>{f.sub}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <style>{`@keyframes qcSpin { to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}

function NodePill({ color, icon, label }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <div style={{
        width: 44, height: 44, borderRadius: 12,
        background: `${color}14`,
        border: `1px solid ${color}40`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        boxShadow: `0 0 20px ${color}18`,
      }}>
        {icon}
      </div>
      <span style={{ fontSize: 9.5, fontWeight: 600, color: GT.sub, letterSpacing: '0.04em', textTransform: 'uppercase' }}>{label}</span>
    </div>
  );
}

function Arrow() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', paddingBottom: 18 }}>
      <div style={{ width: 20, height: 1, background: GT.glassLine }} />
      <svg width="6" height="9" viewBox="0 0 6 9" fill="none">
        <path d="M1 1l4 3.5L1 8" stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </div>
  );
}

function BuildingBar({ stepMsg }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '15px 18px', borderRadius: 11, background: 'rgba(91,138,255,0.04)', border: '1px solid rgba(91,138,255,0.14)' }}>
      <div style={{ width: 15, height: 15, border: '2px solid rgba(91,138,255,0.25)', borderTopColor: '#5B8AFF', borderRadius: '50%', animation: 'qcSpin 0.8s linear infinite', flexShrink: 0 }} />
      <span style={{ fontSize: 12.5, color: 'rgba(91,138,255,0.8)' }}>{stepMsg}</span>
    </div>
  );
}

function TriggerIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="#5B8AFF" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="10" cy="10" r="7"/><path d="M10 6v4l2.5 2.5"/>
    </svg>
  );
}
function AiIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="#8b5cf6" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9.5 2L2 12h7l-1 6 9-10h-7l1-6z"/>
    </svg>
  );
}
function ActionIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="#22c55e" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="6" width="14" height="10" rx="2"/><path d="M3 9h14"/><path d="M7 3l3 3 3-3"/>
    </svg>
  );
}
function ConditionIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="#f59e0b" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 3l7 7-7 7-7-7 7-7z"/>
    </svg>
  );
}
