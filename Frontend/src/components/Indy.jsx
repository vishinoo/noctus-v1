/**
 * Indy — AI Chief of Staff floating chat panel.
 */
import React, { useState, useRef, useEffect, useCallback } from 'react';
import api from '../lib/api.js';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useStore } from '../lib/store.js';
import { GT } from '../lib/theme.jsx';

const GREETINGS = [
  "Your team is working. What's the priority?",
  "What do you want your workers to handle next?",
  "I'm watching your team. Anything urgent?",
  "Ready to grow. What's the goal today?",
];

const THINKING_STEPS = [
  "Reading your business context…",
  "Scanning your active workers…",
  "Analyzing your goals and pipeline…",
  "Crafting your response…",
];

// Each step's individual duration in ms — varied so it feels alive
const STEP_DURATIONS = [820, 1150, 980, 860];
// Total time before response renders (sum + brief "all done" pause)
const TOTAL_THINK_MS = STEP_DURATIONS.reduce((a, b) => a + b, 0) + 380;

const QUICK_PROMPTS = [
  "How's my team performing?",
  "What workers should I add?",
  "How do I get more clients?",
  "What should I automate next?",
];

function useAutoScroll(ref, dep) {
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [dep]);
}

function useThinkingProgress(loading) {
  const [step, setStep] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const timersRef = useRef([]);

  useEffect(() => {
    if (!loading) {
      timersRef.current.forEach(id => { clearTimeout(id); clearInterval(id); });
      timersRef.current = [];
      setStep(0);
      setElapsed(0);
      return;
    }
    setStep(0);
    setElapsed(0);
    timersRef.current.forEach(id => { clearTimeout(id); clearInterval(id); });
    timersRef.current = [];

    // Schedule each step with its own timeout (varied timing)
    let cumulative = 0;
    for (let i = 0; i < STEP_DURATIONS.length; i++) {
      cumulative += STEP_DURATIONS[i];
      const nextStep = i + 1;
      const t = setTimeout(() => setStep(nextStep), cumulative);
      timersRef.current.push(t);
    }

    // Elapsed seconds counter
    let e = 0;
    const eInterval = setInterval(() => { e++; setElapsed(e); }, 1000);
    timersRef.current.push(eInterval);

    return () => { timersRef.current.forEach(id => { clearTimeout(id); clearInterval(id); }); };
  }, [loading]);

  return { step, elapsed };
}

function MessageBubble({ msg, onUpgrade }) {
  const isUser = msg.role === 'user';
  const isLimit = msg.rateLimited;
  return (
    <div style={{ display: 'flex', justifyContent: isUser ? 'flex-end' : 'flex-start', marginBottom: 10, alignItems: 'flex-end', gap: 7 }}>
      {!isUser && (
        <div style={{ width: 24, height: 24, borderRadius: '50%', background: 'linear-gradient(135deg, #5B8AFF, #a78bfa)', overflow: 'hidden', flexShrink: 0, border: '1px solid rgba(255,255,255,0.1)' }}>
          <img src="/Indy.png" alt="Indy" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center', display: 'block' }} />
        </div>
      )}
      <div style={{ maxWidth: '85%' }}>
        <div style={{ padding: '9px 13px', borderRadius: isUser ? '14px 14px 4px 14px' : '14px 14px 14px 4px', background: isUser ? 'rgba(91,138,255,0.15)' : isLimit ? 'rgba(251,191,36,0.06)' : 'rgba(255,255,255,0.05)', color: isUser ? '#c8d8ff' : isLimit ? '#fbbf24' : '#ddd', fontSize: 12.5, lineHeight: 1.55, border: `1px solid ${isUser ? 'rgba(91,138,255,0.25)' : isLimit ? 'rgba(251,191,36,0.2)' : 'rgba(255,255,255,0.07)'}`, backdropFilter: 'blur(8px)' }}>
          {msg.content}
        </div>
        {isLimit && (
          <button onClick={onUpgrade} style={{ marginTop: 6, width: '100%', padding: '7px 12px', borderRadius: 8, fontSize: 11, fontWeight: 700, background: 'linear-gradient(135deg,#5B8AFF,#a78bfa)', border: 'none', color: '#fff', cursor: 'pointer', fontFamily: 'inherit' }}>
            Upgrade plan
          </button>
        )}
      </div>
    </div>
  );
}

function ThinkingBubble({ step, elapsed }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7, marginBottom: 10 }}>
      <div style={{
        width: 24, height: 24, borderRadius: '50%',
        background: 'linear-gradient(135deg, #5B8AFF, #a78bfa)',
        overflow: 'hidden', flexShrink: 0, border: '1px solid rgba(255,255,255,0.1)',
      }}>
        <img src="/Indy.png" alt="Indy" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center', display: 'block' }} />
      </div>

      <div style={{
        background: 'rgba(255,255,255,0.04)',
        border: '1px solid rgba(255,255,255,0.07)',
        borderRadius: '14px 14px 14px 4px',
        padding: '10px 14px', minWidth: 180,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
          {step < THINKING_STEPS.length ? (
            <div style={{
              width: 12, height: 12, border: '1.5px solid rgba(91,138,255,0.6)',
              borderTopColor: '#5B8AFF', borderRadius: '50%',
              animation: 'indySpin 0.8s linear infinite', flexShrink: 0,
            }} />
          ) : (
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ flexShrink: 0 }}>
              <circle cx="6" cy="6" r="5.5" fill="rgba(74,222,128,0.2)" stroke="rgba(74,222,128,0.6)" />
              <path d="M3 6l2 2 4-4" stroke="#4ade80" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          <span style={{ fontSize: 11, color: step >= THINKING_STEPS.length ? 'rgba(74,222,128,0.7)' : 'rgba(255,255,255,0.4)', letterSpacing: '0.02em', transition: 'color 0.3s' }}>
            {step >= THINKING_STEPS.length ? 'Ready' : `Thinking${elapsed > 0 ? ` · ${elapsed}s` : '…'}`}
          </span>
        </div>

        {THINKING_STEPS.map((s, i) => {
          const allDone = step >= THINKING_STEPS.length;
          const isDone  = allDone || i < step;
          const isActive = !allDone && i === step;
          return (
            <div key={i} style={{
              display: 'flex', alignItems: 'center', gap: 7, marginBottom: i < THINKING_STEPS.length - 1 ? 5 : 0,
              opacity: isDone || isActive ? 1 : 0.2,
              transition: 'opacity 0.4s ease',
            }}>
              {isDone ? (
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ flexShrink: 0 }}>
                  <circle cx="6" cy="6" r="5.5" fill="rgba(74,222,128,0.15)" stroke="rgba(74,222,128,0.5)" />
                  <path d="M3.5 6l1.8 1.8L8.5 4.2" stroke="#4ade80" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : isActive ? (
                <div style={{
                  width: 12, height: 12, borderRadius: '50%', flexShrink: 0,
                  background: 'rgba(91,138,255,0.2)', border: '1px solid rgba(91,138,255,0.6)',
                  animation: 'indyStepPulse 1.2s ease-in-out infinite',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <div style={{ width: 4, height: 4, borderRadius: '50%', background: '#5B8AFF' }} />
                </div>
              ) : (
                <div style={{
                  width: 12, height: 12, borderRadius: '50%', flexShrink: 0,
                  border: '1px solid rgba(255,255,255,0.12)',
                }} />
              )}
              <span style={{
                fontSize: 11, lineHeight: 1.3,
                color: isDone ? 'rgba(74,222,128,0.6)' : isActive ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.2)',
                transition: 'color 0.4s ease',
              }}>
                {s}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AgentPill({ agentId }) {
  const label = agentId.replace(/^agent-/, '').replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  return (
    <span style={{
      padding: '2px 8px', borderRadius: 20, fontSize: 10, fontWeight: 500,
      background: 'rgba(91,138,255,0.1)', border: '1px solid rgba(91,138,255,0.2)',
      color: 'rgba(91,138,255,0.85)', whiteSpace: 'nowrap',
    }}>{label}</span>
  );
}

function SparkPreviewCard({ action, onDeploy, deploying }) {
  const agentCount = action.agentIds?.length || 0;
  return (
    <div style={{
      marginTop: 8, borderRadius: 12,
      background: 'rgba(91,138,255,0.06)',
      border: '1px solid rgba(91,138,255,0.2)',
      overflow: 'hidden',
    }}>
      <div style={{
        padding: '10px 12px 8px',
        background: 'linear-gradient(135deg, rgba(91,138,255,0.12), rgba(167,139,250,0.08))',
        borderBottom: '1px solid rgba(91,138,255,0.12)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 4 }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" fill="rgba(91,138,255,0.6)" stroke="#5B8AFF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: '#fff' }}>{action.title || 'Custom Worker'}</span>
          <span style={{
            marginLeft: 'auto', fontSize: 9, fontWeight: 600, letterSpacing: '0.06em',
            padding: '2px 6px', borderRadius: 4,
            background: 'rgba(91,138,255,0.15)', color: 'rgba(91,138,255,0.9)',
            textTransform: 'uppercase',
          }}>{action.category || 'Custom'}</span>
        </div>
        {action.description && (
          <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)', margin: 0, lineHeight: 1.4 }}>
            {action.description}
          </p>
        )}
      </div>
      <div style={{ padding: '8px 12px 10px' }}>
        <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', marginBottom: 6, fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
          {agentCount} workers included
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 10 }}>
          {(action.agentIds || []).map(id => <AgentPill key={id} agentId={id} />)}
        </div>
        <button
          onClick={onDeploy}
          disabled={deploying}
          style={{
            width: '100%', padding: '8px 14px', borderRadius: 8, fontSize: 12, fontWeight: 700,
            background: deploying ? 'rgba(255,255,255,0.06)' : 'linear-gradient(135deg, #5B8AFF, #a78bfa)',
            border: 'none', color: deploying ? 'rgba(255,255,255,0.3)' : '#fff',
            cursor: deploying ? 'not-allowed' : 'pointer', fontFamily: 'inherit',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            boxShadow: deploying ? 'none' : '0 2px 12px rgba(91,138,255,0.3)',
            transition: 'all 0.15s',
          }}
        >
          {deploying ? (
            <>
              <div style={{ width: 10, height: 10, border: '1.5px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'indySpin 0.8s linear infinite' }} />
              Deploying workers…
            </>
          ) : (
            <>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M12 5l7 7-7 7"/>
              </svg>
              Deploy {agentCount} workers
            </>
          )}
        </button>
      </div>
    </div>
  );
}

function ActionChip({ action, onExecute }) {
  const sparkName = action.sparkId?.replace(/^spark-/, '').replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  const LABELS = {
    install_spark: `Activate ${sparkName} workers`,
    create_goal: 'Set this as a goal',
    navigate: `Go to ${action.to?.replace(/^\//, '') || 'page'}`,
    run_agent: 'Run worker now',
    quick_create: 'Build this agent with AI',
  };
  return (
    <button onClick={() => onExecute(action)} style={{
      padding: '5px 11px', borderRadius: 20, fontSize: 11, fontWeight: 600,
      background: 'rgba(91,138,255,0.08)', border: '1px solid rgba(91,138,255,0.3)',
      color: 'rgba(91,138,255,0.9)', cursor: 'pointer', fontFamily: 'inherit',
      transition: 'background 0.15s, color 0.15s, border-color 0.15s',
      backdropFilter: 'blur(8px)',
    }}
      onMouseOver={e => {
        e.currentTarget.style.background = 'rgba(91,138,255,0.2)';
        e.currentTarget.style.color = '#fff';
        e.currentTarget.style.borderColor = 'rgba(91,138,255,0.6)';
      }}
      onMouseOut={e => {
        e.currentTarget.style.background = 'rgba(91,138,255,0.08)';
        e.currentTarget.style.color = 'rgba(91,138,255,0.9)';
        e.currentTarget.style.borderColor = 'rgba(91,138,255,0.3)';
      }}
    >
      {LABELS[action.type] || action.type}
    </button>
  );
}

export default function Indy() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [pendingActions, setPendingActions] = useState([]);
  const [deploying, setDeploying] = useState(false);
  const [pulse, setPulse] = useState(true);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const { step: thinkStep, elapsed: thinkElapsed } = useThinkingProgress(loading);
  const nodeEditorCtx = useStore(s => s.nodeEditorCtx);

  useAutoScroll(scrollRef, [messages, loading]);

  useEffect(() => { if (open) setPulse(false); }, [open]);
  useEffect(() => {
    if (open && inputRef.current) setTimeout(() => inputRef.current?.focus(), 120);
  }, [open]);

  const sendMessage = useCallback(async (text) => {
    const content = text || input.trim();
    // Guards every call site (button click, Enter key, suggested-prompt
    // buttons) — without this, hitting Enter twice quickly before the first
    // reply lands fires two overlapping requests and can produce out-of-
    // order or duplicated assistant replies.
    if (!content || loading) return;
    setInput('');
    setPendingActions([]);

    const newMessages = [...messages, { role: 'user', content }];
    setMessages(newMessages);
    setLoading(true);

    const startTime = Date.now();
    try {
      const context = nodeEditorCtx ? {
        openAgent: {
          instanceId: nodeEditorCtx.instanceId,
          agentTitle: nodeEditorCtx.agentTitle,
          selectedNodeId: nodeEditorCtx.selectedNodeId,
          nodes: (nodeEditorCtx.workflow?.nodes || []).map(n => ({
            id: n.id, type: n.type, label: n.label,
            promptType: n.promptType, actionType: n.actionType, conditionType: n.conditionType, triggerType: n.triggerType,
            config: n.config,
          })),
        },
      } : undefined;
      const { data } = await api.post('/indy/chat', { messages: newMessages, context });
      const elapsed = Date.now() - startTime;
      if (elapsed < TOTAL_THINK_MS) await new Promise(r => setTimeout(r, TOTAL_THINK_MS - elapsed));
      setMessages(prev => [...prev, { role: 'assistant', content: data.reply, rateLimited: data.rateLimited }]);
      if (data.actions?.length && !data.rateLimited) setPendingActions(data.actions);
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: "Something went wrong. Check your API keys." }]);
    } finally {
      setLoading(false);
    }
  }, [messages, input, nodeEditorCtx, loading]);

  async function executeAction(action) {
    setPendingActions([]);
    switch (action.type) {
      case 'navigate':
        navigate(action.to); setOpen(false); break;
      case 'create_goal':
        try {
          await api.post('/goals', { objective: action.objective });
          toast.success('Goal created!'); navigate('/goals'); setOpen(false);
        } catch { toast.error('Failed to create goal'); }
        break;
      case 'install_spark':
        try {
          const { data } = await api.post(`/agents/install-spark/${action.sparkId}`);
          const n = data.newInstalls || 0;
          toast.success(n > 0 ? `${n} workers added` : 'Already in your team');
          if (data.planCapNote) toast(data.planCapNote, { duration: 6000 });
          window.dispatchEvent(new CustomEvent('noctus:agents-changed'));
          navigate('/my-agents'); setOpen(false);
        } catch { toast.error('Failed to activate workers'); }
        break;
      case 'run_agent':
        try {
          const { data } = await api.post(`/agents/my/${action.instanceId}/run`);
          if (data.success) toast.success('Agent triggered');
          else toast.error(data.error || 'Run failed');
          if (data.requiresPayment) navigate('/billing');
        } catch { toast.error('Failed to run agent'); }
        break;
      case 'create_spark':
        try {
          setDeploying(true);
          const { data } = await api.post('/agents/create-custom-spark', {
            title: action.title,
            description: action.description,
            category: action.category,
            agentIds: action.agentIds,
          });
          const n = data.newInstalls || 0;
          toast.success(n > 0 ? `${n} workers deployed to your team` : 'Workers already in your team');
          if (data.planCapNote) toast(data.planCapNote, { duration: 6000 });
          window.dispatchEvent(new CustomEvent('noctus:agents-changed'));
          navigate('/my-agents'); setOpen(false);
        } catch (err) { toast.error(err.response?.data?.error || 'Failed to deploy workers'); }
        finally { setDeploying(false); }
        break;
      case 'edit_node': {
        const ctx = useStore.getState().nodeEditorCtx;
        if (!ctx || ctx.instanceId !== action.instanceId) {
          toast.error('Open that agent\'s Node Editor first, then ask again');
          break;
        }
        ctx.setWorkflow(wf => ({
          ...wf,
          nodes: (wf.nodes || []).map(n => n.id !== action.nodeId ? n : {
            ...n,
            ...(action.label !== undefined ? { label: action.label } : {}),
            config: { ...n.config, ...(action.config || {}) },
          }),
        }));
        toast.success('Node updated — hit Save when you\'re happy with it');
        break;
      }
      case 'quick_create':
        try {
          setDeploying(true);
          const { data } = await api.post('/agents/quick-create', { prompt: action.prompt });
          toast.success(`Agent "${data.agentDef?.title || 'Custom Agent'}" created!`);
          window.dispatchEvent(new CustomEvent('noctus:agents-changed'));
          navigate(`/my-agents/${data.instance.instanceId}`); setOpen(false);
        } catch (err) {
          toast.error(err.response?.data?.error || 'Failed to create agent');
        }
        finally { setDeploying(false); }
        break;
    }
  }

  return (
    <>
      {/* Floating button */}
      <button
        onClick={() => setOpen(v => !v)}
        style={{
          position: 'fixed', bottom: 24, right: 24, zIndex: 1000,
          width: 48, height: 48, borderRadius: '50%',
          background: 'linear-gradient(135deg, #5B8AFF, #a78bfa)',
          border: 'none', cursor: 'pointer', color: '#fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 4px 24px rgba(91,138,255,0.45)',
          transition: 'transform 0.15s, box-shadow 0.15s',
          overflow: 'hidden', padding: 0,
        }}
        onMouseOver={e => { e.currentTarget.style.transform = 'scale(1.08)'; e.currentTarget.style.boxShadow = '0 6px 32px rgba(91,138,255,0.6)'; }}
        onMouseOut={e => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.boxShadow = '0 4px 24px rgba(91,138,255,0.45)'; }}
        title="Ask Indy"
      >
        {open
          ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
          : <img src="/Indy.png" alt="Indy" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center', display: 'block', borderRadius: '50%' }} />
        }
        {pulse && !open && (
          <span style={{
            position: 'absolute', top: -2, right: -2,
            width: 10, height: 10, borderRadius: '50%',
            background: '#4ade80', border: '2px solid #000',
            animation: 'indyPulse 2s ease-in-out infinite',
          }} />
        )}
      </button>

      {/* Click-outside backdrop */}
      {open && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 998 }}
          onClick={() => setOpen(false)}
        />
      )}

      {/* Chat panel */}
      {open && (
        <div style={{
          position: 'fixed', bottom: 84, right: 24, zIndex: 999,
          width: 380,
          height: 'min(620px, calc(100vh - 110px))',
          // GT.glass alone (the same faint tint every page card uses) reads
          // as flat here — those cards sit over NightSky's colored clouds,
          // this panel floats over whatever's on screen behind it, so it
          // needs a touch more of its own tint to actually look like glass.
          background: 'linear-gradient(165deg, rgba(255,255,255,0.1), rgba(255,255,255,0.035))',
          backdropFilter: 'blur(24px) saturate(150%)',
          WebkitBackdropFilter: 'blur(24px) saturate(150%)',
          border: `1px solid ${GT.glassLine}`,
          borderRadius: 18,
          display: 'flex', flexDirection: 'column',
          boxShadow: GT.glintLg,
          animation: 'indySlideIn 0.28s cubic-bezier(0.16,1,0.3,1)',
        }}>

          {/* Subtle gradient top accent */}
          <div style={{
            position: 'absolute', top: 0, left: 0, right: 0, height: 1,
            background: 'linear-gradient(90deg, transparent, rgba(91,138,255,0.4), rgba(167,139,250,0.4), transparent)',
            pointerEvents: 'none',
          }} />

          {/* Header */}
          <div style={{
            padding: '14px 16px 12px', flexShrink: 0,
            borderBottom: '1px solid rgba(255,255,255,0.06)',
            display: 'flex', alignItems: 'center', gap: 10,
            background: 'rgba(255,255,255,0.02)',
          }}>
            <div style={{
              width: 34, height: 34, borderRadius: '50%',
              background: 'linear-gradient(135deg, #5B8AFF, #a78bfa)',
              overflow: 'hidden', flexShrink: 0,
              border: '1.5px solid rgba(255,255,255,0.15)',
              boxShadow: '0 0 12px rgba(91,138,255,0.3)',
            }}>
              <img src="/Indy.png" alt="Indy" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center', display: 'block' }} />
            </div>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: '#fff', letterSpacing: '-0.01em' }}>Indy</div>
              <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)', marginTop: 1 }}>AI Chief of Staff</div>
            </div>
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{
                width: 6, height: 6, borderRadius: '50%', background: '#4ade80',
                boxShadow: '0 0 6px rgba(74,222,128,0.6)',
              }} />
              <span style={{ fontSize: 10, color: 'rgba(74,222,128,0.8)', fontWeight: 500 }}>Online</span>
            </div>
          </div>

          {/* Messages */}
          <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', padding: '14px 14px 6px' }}>
            {messages.length === 0 && (
              <div style={{ padding: '12px 0 10px' }}>
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.3)', marginBottom: 14, textAlign: 'center' }}>
                  {GREETINGS[0]}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {QUICK_PROMPTS.map(p => (
                    <button key={p} onClick={() => sendMessage(p)} style={{
                      padding: '8px 13px', borderRadius: 9, fontSize: 11.5,
                      background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)',
                      color: 'rgba(255,255,255,0.55)', cursor: 'pointer', fontFamily: 'inherit',
                      textAlign: 'left', transition: 'all 0.15s', backdropFilter: 'blur(8px)',
                    }}
                      onMouseOver={e => {
                        e.currentTarget.style.borderColor = 'rgba(91,138,255,0.3)';
                        e.currentTarget.style.color = '#fff';
                        e.currentTarget.style.background = 'rgba(91,138,255,0.08)';
                      }}
                      onMouseOut={e => {
                        e.currentTarget.style.borderColor = 'rgba(255,255,255,0.07)';
                        e.currentTarget.style.color = 'rgba(255,255,255,0.55)';
                        e.currentTarget.style.background = 'rgba(255,255,255,0.04)';
                      }}
                    >{p}</button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((msg, i) => <MessageBubble key={i} msg={msg} onUpgrade={() => { navigate('/billing'); setOpen(false); }} />)}
            {loading && <ThinkingBubble step={thinkStep} elapsed={thinkElapsed} />}
            {pendingActions.length > 0 && (
              <div style={{ padding: '4px 0 6px' }}>
                {pendingActions.filter(a => a.type === 'create_spark').map((a, i) => (
                  <SparkPreviewCard key={i} action={a} deploying={deploying} onDeploy={() => executeAction(a)} />
                ))}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: pendingActions.some(a => a.type === 'create_spark') ? 8 : 0 }}>
                  {pendingActions.filter(a => a.type !== 'create_spark').map((a, i) => (
                    <ActionChip key={i} action={a} onExecute={executeAction} />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Input */}
          <div style={{
            padding: '8px 12px 12px',
            borderTop: '1px solid rgba(255,255,255,0.06)',
            background: 'rgba(0,0,0,0.2)', flexShrink: 0,
          }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
              <textarea
                ref={inputRef}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
                placeholder="Ask Indy anything…"
                rows={1}
                style={{
                  flex: 1,
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: 11, padding: '9px 11px', color: '#fff', fontSize: 12.5,
                  fontFamily: 'inherit', outline: 'none', resize: 'none',
                  lineHeight: 1.45, maxHeight: 80, overflowY: 'auto',
                  backdropFilter: 'blur(8px)',
                  transition: 'border-color 0.15s',
                }}
                onFocus={e => e.target.style.borderColor = 'rgba(91,138,255,0.4)'}
                onBlur={e => e.target.style.borderColor = 'rgba(255,255,255,0.08)'}
              />
              <button
                onClick={() => sendMessage()}
                disabled={loading || !input.trim()}
                style={{
                  width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
                  background: loading || !input.trim()
                    ? 'rgba(255,255,255,0.06)'
                    : 'linear-gradient(135deg, #5B8AFF, #a78bfa)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  cursor: loading || !input.trim() ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'background 0.15s, box-shadow 0.15s',
                  boxShadow: loading || !input.trim() ? 'none' : '0 2px 12px rgba(91,138,255,0.35)',
                }}
              >
                <svg width="13" height="13" viewBox="0 0 20 20" fill="none"
                  stroke={loading || !input.trim() ? 'rgba(255,255,255,0.25)' : '#fff'}
                  strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 10h12M12 4l6 6-6 6" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes indyPulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:0.6;transform:scale(1.35)} }
        @keyframes indySlideIn { from{opacity:0;transform:translateY(18px)} to{opacity:1;transform:translateY(0)} }
        @keyframes indySpin { to{transform:rotate(360deg)} }
        @keyframes indyStepPulse { 0%,100%{opacity:0.6;transform:scale(1)} 50%{opacity:1;transform:scale(1.15)} }
        [data-indy-scroll]::-webkit-scrollbar { width: 3px }
        [data-indy-scroll]::-webkit-scrollbar-track { background: transparent }
        [data-indy-scroll]::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 3px }
      `}</style>
    </>
  );
}
