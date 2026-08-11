import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import toast from 'react-hot-toast';

const EXAMPLE_PROMPTS = [
  'Monitor my Gmail for inbound leads, score them with AI based on company size and urgency, then add hot leads to my CRM with a follow-up task and a Slack alert.',
  'Daily morning briefing at 8am weekdays — pull my top 3 calendar events, check overdue CRM tasks, send a prioritized action list via Slack.',
  'Watch for abandoned Shopify carts over $150, wait 2 hours, then send a personalized SMS recovery message crafted by AI.',
  'Weekly competitor intelligence — scrape top 5 competitor sites, analyze with AI for pricing or product changes, email me a strategic summary every Monday.',
];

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
    } finally {
      if (!done) setLoading(false);
      setStepMsg('');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: '#000', fontFamily: "system-ui, -apple-system, sans-serif" }}>

      {/* Header */}
      <div style={{ padding: '14px 20px', borderBottom: '1px solid #1a1a1a', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h1 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: '#fff' }}>Create</h1>
            <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 4, background: 'linear-gradient(135deg,#5B8AFF,#a78bfa)', color: '#fff', letterSpacing: '0.05em' }}>PRO</span>
          </div>
          <div style={{ fontSize: 11, color: '#555', marginTop: 2 }}>Describe your automation — AI builds the full wired agent</div>
        </div>
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '36px 24px', display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 680, width: '100%', alignSelf: 'center', boxSizing: 'border-box' }}>

        {/* Prompt */}
        <div>
          <textarea
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            disabled={loading}
            placeholder="Describe what you want your agent to do — the more detail the better. What triggers it? What should it check, decide, or send?"
            style={{
              width: '100%', minHeight: 180, background: '#0a0a0a',
              border: `1px solid ${loading ? '#1a1a1a' : '#252525'}`,
              borderRadius: 14, padding: '18px 20px', color: '#fff', fontSize: 13.5,
              fontFamily: 'inherit', outline: 'none', resize: 'vertical',
              lineHeight: 1.65, boxSizing: 'border-box', transition: 'border-color 0.15s',
              opacity: loading ? 0.5 : 1,
            }}
            onFocus={e => { if (!loading) e.target.style.borderColor = 'rgba(91,138,255,0.35)'; }}
            onBlur={e => { e.target.style.borderColor = loading ? '#1a1a1a' : '#252525'; }}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleCreate(); }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
            <span style={{ fontSize: 11, color: '#333' }}>{prompt.length}/2000</span>
            <span style={{ fontSize: 11, color: '#333' }}>⌘ Enter to create</span>
          </div>
        </div>

        {/* Status / button */}
        {loading ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px 20px', borderRadius: 12, background: 'rgba(91,138,255,0.04)', border: '1px solid rgba(91,138,255,0.15)' }}>
            <div style={{ width: 16, height: 16, border: '2px solid rgba(91,138,255,0.3)', borderTopColor: '#5B8AFF', borderRadius: '50%', animation: 'qcSpin 0.8s linear infinite', flexShrink: 0 }} />
            <span style={{ fontSize: 12.5, color: 'rgba(91,138,255,0.85)' }}>{stepMsg}</span>
          </div>
        ) : done ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '16px 20px', borderRadius: 12, background: 'rgba(74,222,128,0.05)', border: '1px solid rgba(74,222,128,0.2)' }}>
            <svg width="15" height="15" viewBox="0 0 20 20" fill="none">
              <circle cx="10" cy="10" r="8.5" fill="rgba(74,222,128,0.15)" stroke="rgba(74,222,128,0.5)" strokeWidth="1.5"/>
              <path d="M6 10l3 3 5-5" stroke="#4ade80" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <span style={{ fontSize: 12.5, color: '#4ade80', fontWeight: 600 }}>Agent created — opening it now…</span>
          </div>
        ) : (
          <button
            onClick={handleCreate}
            disabled={!prompt.trim()}
            style={{
              padding: '14px', borderRadius: 12, fontSize: 13.5, fontWeight: 700,
              background: prompt.trim() ? 'linear-gradient(135deg,#5B8AFF,#a78bfa)' : '#111',
              color: prompt.trim() ? '#fff' : '#333',
              border: 'none', cursor: prompt.trim() ? 'pointer' : 'not-allowed',
              fontFamily: 'inherit', width: '100%',
              boxShadow: prompt.trim() ? '0 4px 24px rgba(91,138,255,0.28)' : 'none',
              transition: 'all 0.15s',
            }}
            onMouseOver={e => { if (prompt.trim()) e.currentTarget.style.boxShadow = '0 6px 32px rgba(91,138,255,0.42)'; }}
            onMouseOut={e => { if (prompt.trim()) e.currentTarget.style.boxShadow = '0 4px 24px rgba(91,138,255,0.28)'; }}
          >
            Create agent
          </button>
        )}

        {/* Examples */}
        {!loading && !done && (
          <div>
            <div style={{ fontSize: 10, fontWeight: 600, color: '#333', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              Example prompts
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {EXAMPLE_PROMPTS.map((ex, i) => (
                <button key={i} onClick={() => setPrompt(ex)}
                  style={{
                    textAlign: 'left', padding: '11px 14px', borderRadius: 9,
                    background: 'transparent', border: '1px solid #1a1a1a',
                    color: '#555', fontSize: 12, lineHeight: 1.5, cursor: 'pointer',
                    fontFamily: 'inherit', transition: 'all 0.12s',
                  }}
                  onMouseOver={e => { e.currentTarget.style.borderColor='#2a2a2a'; e.currentTarget.style.color='#999'; e.currentTarget.style.background='#080808'; }}
                  onMouseOut={e => { e.currentTarget.style.borderColor='#1a1a1a'; e.currentTarget.style.color='#555'; e.currentTarget.style.background='transparent'; }}
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <style>{`@keyframes qcSpin { to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}
