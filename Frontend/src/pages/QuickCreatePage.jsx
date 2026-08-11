import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import toast from 'react-hot-toast';

const EXAMPLE_PROMPTS = [
  'Build me an agent that monitors my Gmail for inbound leads, extracts their name and business, scores them with AI, and automatically adds hot leads to my CRM with a follow-up task.',
  'Create a daily morning briefing agent that pulls my top 3 calendar events, checks for any overdue CRM tasks, and sends me a prioritized action list via Slack every weekday at 8am.',
  'I run a restaurant. Build an agent that tracks our daily reservation volume, compares it to last week, and emails me a summary with recommendations for staffing adjustments.',
  'Build an e-commerce agent that watches for abandoned Shopify carts over $150, waits 2 hours, then sends a personalized SMS recovery message using AI to craft the copy.',
];

export default function QuickCreatePage() {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState('idle'); // idle | building | done
  const [stepMsg, setStepMsg] = useState('');
  const navigate = useNavigate();

  async function handleCreate() {
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setStep('building');

    const steps = [
      'Reading your requirements…',
      'Designing workflow architecture…',
      'Wiring nodes and logic…',
      'Finalizing your agent…',
    ];
    let si = 0;
    setStepMsg(steps[si]);
    const interval = setInterval(() => {
      si = Math.min(si + 1, steps.length - 1);
      setStepMsg(steps[si]);
    }, 2200);

    try {
      const { data } = await api.post('/agents/quick-create', { prompt: prompt.trim() });
      clearInterval(interval);
      setStep('done');
      toast.success(`${data.agentDef?.title || 'Agent'} created and ready`);
      setTimeout(() => navigate(`/my-agents/${data.instance.instanceId}`), 600);
    } catch (err) {
      clearInterval(interval);
      setStep('idle');
      const msg = err.response?.data?.error || err.message || 'Failed to create agent';
      if (msg.includes('Pro feature') || msg.includes('upgrade')) {
        toast.error('Quick Create requires a Pro plan');
      } else {
        toast.error(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden',
      background: '#000', fontFamily: "system-ui, -apple-system, sans-serif",
    }}>
      {/* Header */}
      <div style={{
        padding: '14px 20px', borderBottom: '1px solid #1a1a1a', flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h1 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: '#fff' }}>Quick Create</h1>
            <span style={{
              fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 4,
              background: 'linear-gradient(135deg,#5B8AFF,#a78bfa)', color: '#fff', letterSpacing: '0.05em',
            }}>PRO</span>
          </div>
          <div style={{ fontSize: 11, color: '#555', marginTop: 2 }}>
            Describe your automation in plain language — AI builds the full agent
          </div>
        </div>
        <button
          onClick={() => navigate('/publish')}
          style={{
            fontSize: 11, padding: '6px 14px', borderRadius: 8,
            background: 'transparent', border: '1px solid #222', color: '#666',
            cursor: 'pointer', fontFamily: 'inherit',
          }}
          onMouseOver={e => { e.currentTarget.style.borderColor='#333'; e.currentTarget.style.color='#aaa'; }}
          onMouseOut={e => { e.currentTarget.style.borderColor='#222'; e.currentTarget.style.color='#666'; }}
        >
          Publish an agent
        </button>
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '32px 24px', display: 'flex', flexDirection: 'column', gap: 28, maxWidth: 720, width: '100%', alignSelf: 'center', boxSizing: 'border-box' }}>

        {/* Main prompt area */}
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#555', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            Describe your agent
          </div>
          <textarea
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            disabled={loading}
            placeholder="Example: Build me an agent that monitors my Gmail for inbound leads, scores them with AI based on company size and urgency, then automatically adds qualified leads to my CRM and sends a Slack alert with a summary…"
            style={{
              width: '100%', minHeight: 160, background: '#0a0a0a',
              border: `1px solid ${loading ? '#1a1a1a' : '#222'}`,
              borderRadius: 14, padding: '16px 18px', color: '#fff', fontSize: 13.5,
              fontFamily: 'inherit', outline: 'none', resize: 'vertical',
              lineHeight: 1.6, boxSizing: 'border-box', transition: 'border-color 0.15s',
              opacity: loading ? 0.5 : 1,
            }}
            onFocus={e => { if (!loading) e.target.style.borderColor = '#5B8AFF44'; }}
            onBlur={e => e.target.style.borderColor = loading ? '#1a1a1a' : '#222'}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleCreate(); }}
          />
          <div style={{ fontSize: 11, color: '#333', marginTop: 6, textAlign: 'right' }}>
            {prompt.length}/2000 · ⌘Enter to create
          </div>
        </div>

        {/* Build button / status */}
        {step === 'building' ? (
          <BuildingState stepMsg={stepMsg} />
        ) : step === 'done' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '16px 20px', borderRadius: 12, background: 'rgba(74,222,128,0.06)', border: '1px solid rgba(74,222,128,0.2)' }}>
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
              <circle cx="10" cy="10" r="9" fill="rgba(74,222,128,0.2)" stroke="rgba(74,222,128,0.6)" strokeWidth="1.5"/>
              <path d="M6 10l3 3 5-5" stroke="#4ade80" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <span style={{ fontSize: 12.5, color: '#4ade80', fontWeight: 600 }}>Agent created — taking you there…</span>
          </div>
        ) : (
          <button
            onClick={handleCreate}
            disabled={!prompt.trim() || loading}
            style={{
              padding: '14px 28px', borderRadius: 12, fontSize: 13.5, fontWeight: 700,
              background: !prompt.trim() ? '#111' : 'linear-gradient(135deg, #5B8AFF, #a78bfa)',
              color: !prompt.trim() ? '#333' : '#fff',
              border: 'none', cursor: !prompt.trim() ? 'not-allowed' : 'pointer',
              fontFamily: 'inherit', width: '100%',
              boxShadow: prompt.trim() ? '0 4px 24px rgba(91,138,255,0.3)' : 'none',
              transition: 'all 0.15s', letterSpacing: '-0.01em',
            }}
            onMouseOver={e => { if (prompt.trim()) e.currentTarget.style.boxShadow = '0 6px 32px rgba(91,138,255,0.45)'; }}
            onMouseOut={e => { if (prompt.trim()) e.currentTarget.style.boxShadow = '0 4px 24px rgba(91,138,255,0.3)'; }}
          >
            Build my agent
            <span style={{ marginLeft: 8, opacity: 0.7, fontSize: 12 }}>→</span>
          </button>
        )}

        {/* How it works */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, color: '#333', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            How it works
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {[
              { icon: '✍', title: 'You describe', sub: 'Write what you want your agent to do in plain language' },
              { icon: '⚡', title: 'AI architects it', sub: 'A powerful model designs the full workflow with connected nodes' },
              { icon: '🔗', title: 'Nodes are wired', sub: 'Every trigger, AI step, condition, and action is connected' },
              { icon: '🚀', title: 'Ready to configure', sub: 'Your agent appears in My Agents — just connect your tools' },
            ].map((item, i) => (
              <div key={i} style={{
                background: '#0a0a0a', border: '1px solid #1a1a1a', borderRadius: 12, padding: '14px 16px',
                display: 'flex', gap: 12, alignItems: 'flex-start',
              }}>
                <span style={{ fontSize: 18, flexShrink: 0, lineHeight: 1.3 }}>{item.icon}</span>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#fff', marginBottom: 3 }}>{item.title}</div>
                  <div style={{ fontSize: 11, color: '#555', lineHeight: 1.5 }}>{item.sub}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Example prompts */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, color: '#333', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            Try an example
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {EXAMPLE_PROMPTS.map((ex, i) => (
              <button
                key={i}
                onClick={() => setPrompt(ex)}
                disabled={loading}
                style={{
                  textAlign: 'left', padding: '12px 16px', borderRadius: 10,
                  background: 'transparent', border: '1px solid #1a1a1a',
                  color: '#555', fontSize: 12, lineHeight: 1.5, cursor: 'pointer',
                  fontFamily: 'inherit', transition: 'all 0.15s',
                }}
                onMouseOver={e => { e.currentTarget.style.borderColor='#2a2a2a'; e.currentTarget.style.color='#aaa'; e.currentTarget.style.background='#0a0a0a'; }}
                onMouseOut={e => { e.currentTarget.style.borderColor='#1a1a1a'; e.currentTarget.style.color='#555'; e.currentTarget.style.background='transparent'; }}
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function BuildingState({ stepMsg }) {
  return (
    <div style={{
      padding: '20px 24px', borderRadius: 14,
      background: 'rgba(91,138,255,0.04)',
      border: '1px solid rgba(91,138,255,0.15)',
      display: 'flex', alignItems: 'center', gap: 16,
    }}>
      <div style={{
        width: 36, height: 36, borderRadius: 10,
        background: 'linear-gradient(135deg, rgba(91,138,255,0.2), rgba(167,139,250,0.2))',
        border: '1px solid rgba(91,138,255,0.3)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
      }}>
        <div style={{
          width: 16, height: 16, border: '2px solid rgba(91,138,255,0.3)',
          borderTopColor: '#5B8AFF', borderRadius: '50%',
          animation: 'qcSpin 0.8s linear infinite',
        }} />
      </div>
      <div>
        <div style={{ fontSize: 13, fontWeight: 600, color: '#fff', marginBottom: 2 }}>Building your agent…</div>
        <div style={{ fontSize: 11.5, color: 'rgba(91,138,255,0.8)', transition: 'all 0.3s' }}>{stepMsg}</div>
      </div>
      <style>{`@keyframes qcSpin { to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}
