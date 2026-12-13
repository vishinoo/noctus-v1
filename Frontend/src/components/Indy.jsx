/**
 * Indy — AI Chief of Staff floating chat panel.
 */
import React, { useState, useRef, useEffect, useCallback } from 'react';
import api from '../lib/api.js';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  useStore, clampIndyWidth,
  INDY_DEFAULT_WIDTH, INDY_MIN_WIDTH, INDY_MAX_WIDTH, INDY_MIN_MAIN, APP_SIDEBAR_WIDTH,
} from '../lib/store.js';
import { GT } from '../lib/theme.jsx';
import { IndyGlyph } from '../lib/agentGlyph.jsx';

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

// A receipt for something Indy actually DID, as opposed to something it said.
// Actions used to report only through a toast, which vanishes in a few seconds
// and leaves no trace in the thread — so scrolling back up gave you a
// conversation with no record of what it changed. This stays in the transcript
// and is deliberately shaped nothing like a chat bubble.
const RECEIPT_KINDS = {
  spark_installed: { icon: '⚡', color: '#a78bfa', label: 'Spark installed' },
  spark_created:   { icon: '✦',  color: '#a78bfa', label: 'Custom Spark deployed' },
  agent_created:   { icon: '🤖', color: '#5B8AFF', label: 'Agent created' },
  agent_run:       { icon: '▶',  color: '#4ade80', label: 'Agent run' },
  goal_created:    { icon: '🎯', color: '#fbbf24', label: 'Goal created' },
  node_updated:    { icon: '✎',  color: '#5B8AFF', label: 'Node updated' },
  navigated:       { icon: '→',  color: '#8a8a8a', label: 'Opened' },
  failed:          { icon: '!',  color: '#f06060', label: "Couldn't do that" },
};

function ActionReceipt({ msg, onGo }) {
  const k = RECEIPT_KINDS[msg.kind] || RECEIPT_KINDS.navigated;
  return (
    <div style={{ marginBottom: 10, marginLeft: 31 }}>
      <div style={{
        border: `1px solid ${k.color}38`, background: `${k.color}0D`,
        borderRadius: 11, padding: '10px 12px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: msg.detail || msg.items?.length ? 6 : 0 }}>
          <span style={{ fontSize: 11, lineHeight: 1, color: k.color }}>{k.icon}</span>
          <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', color: k.color }}>
            {msg.label || k.label}
          </span>
        </div>
        {msg.detail && (
          <div style={{ fontSize: 11.5, color: 'var(--n-ink-2)', lineHeight: 1.5 }}>{msg.detail}</div>
        )}
        {msg.items?.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 7 }}>
            {msg.items.map((it, i) => (
              <span key={i} style={{ fontSize: 10, padding: '2.5px 7px', borderRadius: 5, background: 'var(--n-tint-5)', border: '1px solid var(--n-lift-7)', color: 'var(--n-ink-3)' }}>{it}</span>
            ))}
          </div>
        )}
        {msg.to && (
          <button onClick={() => onGo(msg.to)}
            style={{ marginTop: 8, fontSize: 10.5, fontWeight: 700, padding: '5px 10px', borderRadius: 7, cursor: 'pointer',
              border: `1px solid ${k.color}44`, background: `${k.color}14`, color: k.color, fontFamily: 'inherit' }}>
            {msg.toLabel || 'Take a look'} →
          </button>
        )}
      </div>
    </div>
  );
}

function MessageBubble({ msg, onUpgrade }) {
  const isUser = msg.role === 'user';
  const isLimit = msg.rateLimited;
  return (
    <div style={{ display: 'flex', justifyContent: isUser ? 'flex-end' : 'flex-start', marginBottom: 10, alignItems: 'flex-end', gap: 7 }}>
      {!isUser && (
        <div style={{ width: 24, height: 24, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <IndyGlyph size={22} />
        </div>
      )}
      <div style={{ maxWidth: '85%' }}>
        <div style={{ padding: '9px 13px', borderRadius: isUser ? '14px 14px 4px 14px' : '14px 14px 14px 4px', background: isUser ? 'rgba(91,138,255,0.15)' : isLimit ? 'rgba(251,191,36,0.06)' : 'var(--n-tint-5)', color: isUser ? '#c8d8ff' : isLimit ? '#fbbf24' : 'var(--n-ink-2)', fontSize: 12.5, lineHeight: 1.55, border: `1px solid ${isUser ? 'rgba(91,138,255,0.25)' : isLimit ? 'rgba(251,191,36,0.2)' : 'rgba(255,255,255,0.07)'}`, backdropFilter: 'blur(8px)' }}>
          {msg.content}
        </div>
        {isLimit && (
          <button onClick={onUpgrade} style={{ marginTop: 6, width: '100%', padding: '7px 12px', borderRadius: 8, fontSize: 11, fontWeight: 700, background: 'linear-gradient(135deg,#5B8AFF,#a78bfa)', border: 'none', color: 'var(--n-on-brand)', cursor: 'pointer', fontFamily: 'inherit' }}>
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
      <div style={{ width: 24, height: 24, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <IndyGlyph size={22} />
      </div>

      <div style={{
        background: 'var(--n-lift-4)',
        border: '1px solid var(--n-lift-7)',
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
                  border: '1px solid var(--n-lift-10)',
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


function ActionChip({ action, onExecute }) {
  const LABELS = {
    create_goal: 'Set this as a goal',
    navigate: `Go to ${action.to?.replace(/^\//, '') || 'page'}`,
    run_agent: 'Run tool now',
    quick_create: 'Build this tool with AI',
    hire_agent: 'Put this agent on the team',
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

// Indy's accent. Every agent role owns a saturated hue; Indy is the only
// light one, which is what keeps it reading as the system rather than as one
// more member of staff.
const INDY_INK  = '#C9D6FF';
const INDY_GLOW = 'rgba(201,214,255,0.35)';

const iconBtn = {
  background: 'none', border: 'none', padding: 3, cursor: 'pointer', lineHeight: 0,
  color: 'rgba(255,255,255,0.4)', transition: 'color 0.15s',
};

export default function Indy() {
  // open + transcript live in the store: AppShell sizes the page around the
  // docked panel, and the conversation has to survive route changes.
  const open        = useStore(s => s.indyOpen);
  const setOpen     = useStore(s => s.setIndyOpen);
  const messages    = useStore(s => s.indyMessages);
  const setMessages = useStore(s => s.setIndyMessages);
  const clearMessages = useStore(s => s.clearIndyMessages);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [pendingActions, setPendingActions] = useState([]);
  const [deploying, setDeploying] = useState(false);
  const [pulse, setPulse] = useState(true);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const navigate = useNavigate();

  // ── Drag-to-resize ────────────────────────────────────────────────────────
  // The rail is a flex sibling of the page, so its width is the only thing
  // deciding how much of the page you can still see. Dragging the grip on its
  // left edge trades one for the other: pull left to widen Indy, push right to
  // give the page back its room.
  const storedWidth = useStore(s => s.indyWidth);
  const setStoredWidth = useStore(s => s.setIndyWidth);
  const [dragging, setDragging] = useState(false);
  const [gripHot, setGripHot] = useState(false);
  const dragRef = useRef(null);

  // Clamped against the *current* viewport, not the one the width was saved
  // in. Recomputed on resize so shrinking the window can never leave the rail
  // wider than the screen with no page left beside it.
  const [viewport, setViewport] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1440));
  useEffect(() => {
    const onResize = () => setViewport(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const width = clampIndyWidth(storedWidth, viewport);

  const onGripDown = useCallback(e => {
    if (e.button !== 0) return;
    // Deliberately no preventDefault() here: it suppresses the synthesized
    // click/dblclick, which would kill the double-click-to-reset below.
    // Selection is held off by user-select on the grip and, once the drag is
    // live, on the body.
    dragRef.current = { startX: e.clientX, startWidth: width };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  }, [width]);

  const onGripMove = useCallback(e => {
    if (!dragRef.current) return;
    // The grip is on the left edge, so moving left (negative dx) widens.
    const next = dragRef.current.startWidth - (e.clientX - dragRef.current.startX);
    setStoredWidth(clampIndyWidth(next, window.innerWidth));
  }, [setStoredWidth]);

  const endGripDrag = useCallback(e => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
    if (e?.pointerId != null && e.currentTarget?.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }, []);

  // While dragging, the cursor has to survive leaving the 10px grip, and
  // nothing on the page should select under the pointer.
  useEffect(() => {
    if (!dragging) return;
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
    };
  }, [dragging]);

  // Keyboard equivalent — the grip is a real separator, so arrows nudge it and
  // Home snaps back to the default.
  const onGripKey = useCallback(e => {
    const step = e.shiftKey ? 64 : 16;
    if (e.key === 'ArrowLeft')       setStoredWidth(clampIndyWidth(width + step, window.innerWidth));
    else if (e.key === 'ArrowRight') setStoredWidth(clampIndyWidth(width - step, window.innerWidth));
    else if (e.key === 'Home')       setStoredWidth(clampIndyWidth(INDY_DEFAULT_WIDTH, window.innerWidth));
    else return;
    e.preventDefault();
  }, [width, setStoredWidth]);
  const { step: thinkStep, elapsed: thinkElapsed } = useThinkingProgress(loading);
  const nodeEditorCtx = useStore(s => s.nodeEditorCtx);
  const indySeed      = useStore(s => s.indySeed);
  const setIndySeed   = useStore(s => s.setIndySeed);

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

  // Prompts handed over from elsewhere in the app (the dashboard composer).
  // Cleared before sending so a re-render can't fire the same prompt twice.
  useEffect(() => {
    if (!indySeed) return;
    setIndySeed(null);
    setOpen(true);
    sendMessage(indySeed);
  }, [indySeed, sendMessage, setIndySeed]);

  // Every action drops a receipt into the thread. A toast alone disappears,
  // so the transcript ended up showing Indy agreeing to do things with no
  // record that any of them happened.
  const receipt = (kind, detail, extra = {}) =>
    setMessages(prev => [...prev, { role: 'receipt', kind, detail, ...extra }]);

  async function executeAction(action) {
    setPendingActions([]);
    switch (action.type) {
      case 'navigate':
        receipt('navigated', `Took you to ${action.to?.replace(/^\//, '') || 'that page'}.`);
        navigate(action.to); setOpen(false); break;
      case 'create_goal':
        try {
          await api.post('/goals', { objective: action.objective });
          receipt('goal_created', action.objective, { to: '/goals', toLabel: 'Open goals' });
          toast.success('Goal created!'); navigate('/goals'); setOpen(false);
        } catch { receipt('failed', "Couldn't create that goal."); toast.error('Failed to create goal'); }
        break;
      case 'run_agent':
        try {
          const { data } = await api.post(`/agents/my/${action.instanceId}/run`);
          if (data.success) { receipt('agent_run', 'Triggered a run. Results land in the agent\'s activity log.', { to: `/skills/${action.instanceId}`, toLabel: 'View the run' }); toast.success('Agent triggered'); }
          else { receipt('failed', data.error || 'The run did not complete.'); toast.error(data.error || 'Run failed'); }
          if (data.requiresPayment) navigate('/settings');
        } catch { receipt('failed', "Couldn't start that run."); toast.error('Failed to run agent'); }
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
        receipt('node_updated', `Changed "${action.label || action.nodeId}" in the workflow. Nothing is saved until you hit Save in the editor.`);
        toast.success('Node updated — hit Save when you\'re happy with it');
        break;
      }
      case 'quick_create':
        try {
          setDeploying(true);
          const { data } = await api.post('/agents/quick-create', { prompt: action.prompt });
          receipt('agent_created',
            `Built "${data.agentDef?.title || 'Custom Agent'}" from your description — ${data.agentDef?.workflow?.nodes?.length || 0} steps wired up and ready to edit.`,
            { to: `/skills/${data.instance.instanceId}`, toLabel: 'Open it' });
          toast.success(`Tool "${data.agentDef?.title || 'Custom Tool'}" created!`);
          window.dispatchEvent(new CustomEvent('noctus:agents-changed'));
          navigate(`/skills/${data.instance.instanceId}`); setOpen(false);
        } catch (err) {
          receipt('failed', err.response?.data?.error || "Couldn't build that tool.");
          toast.error(err.response?.data?.error || 'Failed to create tool');
        }
        finally { setDeploying(false); }
        break;

      case 'hire_agent':
        try {
          setDeploying(true);
          const { data } = await api.post('/workers/generate', { task: action.task });
          const w = data.worker;
          receipt('agent_created',
            `${w.name} is on the team as your ${w.role} agent — ${w.objective} It can already reach ${(w.authorized || []).length} of your tools.`,
            { to: `/my-agents/${w.workerId}`, toLabel: `Talk to ${w.name}` });
          toast.success(`${w.name} hired`);
          navigate(`/my-agents/${w.workerId}`); setOpen(false);
        } catch (err) {
          receipt('failed', err.response?.data?.error || "Couldn't put that agent on the team.");
          toast.error(err.response?.data?.error || 'Failed to hire agent');
        }
        finally { setDeploying(false); }
        break;
    }
  }

  return (
    <>
      {/* Launcher — hidden while the panel is docked, which carries its own
          close control. Sits above the toast stack (bottom-right, offset 24)
          so an error toast can't bury it. */}
      {!open && (
      <button
        onClick={() => setOpen(true)}
        style={{
          position: 'fixed', bottom: 96, right: 24, zIndex: 1000,
          width: 52, height: 52, borderRadius: 16,
          // No filled disc behind it — the diamond IS the button. A circle
          // would have put Indy back in the same silhouette as an agent.
          background: 'rgba(14,16,28,0.72)',
          backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)',
          border: '1px solid rgba(201,214,255,0.22)', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: `0 4px 22px ${INDY_GLOW}`,
          transition: 'transform 0.15s, box-shadow 0.15s, border-color 0.15s',
          padding: 0,
        }}
        onMouseOver={e => { e.currentTarget.style.transform = 'scale(1.07)'; e.currentTarget.style.boxShadow = '0 6px 30px rgba(201,214,255,0.55)'; e.currentTarget.style.borderColor = 'rgba(201,214,255,0.45)'; }}
        onMouseOut={e => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.boxShadow = `0 4px 22px ${INDY_GLOW}`; e.currentTarget.style.borderColor = 'rgba(201,214,255,0.22)'; }}
        title="Ask Indy"
      >
        <IndyGlyph size={34} />
        {pulse && (
          <span style={{
            position: 'absolute', top: -2, right: -2,
            width: 10, height: 10, borderRadius: '50%',
            background: INDY_INK, border: '2px solid #0b0b12',
            animation: 'indyPulse 2s ease-in-out infinite',
          }} />
        )}
      </button>
      )}

      {/* Docked rail. A flex sibling of the page content in AppShell rather
          than an overlay, so opening Indy narrows the page instead of
          covering it — you can read what you're asking about while you ask. */}
      {open && (
        <div style={{
          width, flexShrink: 0, height: '100%',
          // Opaque, not glass: this rail is tall and permanent, and a
          // full-height backdrop-filter is exactly the compositing cost
          // theme.jsx warns about.
          background: 'var(--n-panel)',
          borderLeft: `1px solid ${GT.glassLine}`,
          display: 'flex', flexDirection: 'column', position: 'relative',
          boxShadow: '-14px 0 40px rgba(0,0,0,0.45)',
          // Left unconditional on purpose: this is a one-shot mount animation,
          // and re-rendering with the same value does not restart it. Toggling
          // it around a drag would replay the translateX on every release.
          animation: 'indySlideIn 0.24s cubic-bezier(0.16,1,0.3,1)',
        }}>

          {/* Resize grip. Sits astride the panel's left border and is wider
              than it looks — a 1px border is not a pointer target. */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize Indy panel"
            aria-valuenow={width}
            aria-valuemin={INDY_MIN_WIDTH}
            aria-valuemax={Math.max(INDY_MIN_WIDTH, Math.min(INDY_MAX_WIDTH, viewport - APP_SIDEBAR_WIDTH - INDY_MIN_MAIN))}
            tabIndex={0}
            title="Drag to resize · double-click to reset"
            onPointerDown={onGripDown}
            onPointerMove={onGripMove}
            onPointerUp={endGripDrag}
            onPointerCancel={endGripDrag}
            onKeyDown={onGripKey}
            onDoubleClick={() => setStoredWidth(clampIndyWidth(INDY_DEFAULT_WIDTH, window.innerWidth))}
            onMouseEnter={() => setGripHot(true)}
            onMouseLeave={() => setGripHot(false)}
            style={{
              position: 'absolute', top: 0, bottom: 0, left: -5, width: 10,
              cursor: 'col-resize', zIndex: 5, touchAction: 'none', outline: 'none',
              userSelect: 'none', WebkitUserSelect: 'none',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            {/* The visible hairline — only lights up once you're on it. */}
            <span style={{
              width: 2, height: '100%',
              background: dragging || gripHot ? 'rgba(91,138,255,0.75)' : 'transparent',
              transition: 'background 0.15s',
              // Decorative only. Without this it becomes the click target at
              // the grip's centre, and two clicks landing on different
              // elements never synthesize a dblclick — the reset dies.
              pointerEvents: 'none',
            }} />
            {/* Grab dots, so the edge reads as draggable before you try it. */}
            <span style={{
              position: 'absolute', top: '50%', transform: 'translateY(-50%)',
              display: 'flex', flexDirection: 'column', gap: 3,
              opacity: dragging || gripHot ? 1 : 0, transition: 'opacity 0.15s',
              pointerEvents: 'none',
            }}>
              {[0, 1, 2].map(i => (
                <span key={i} style={{
                  width: 3, height: 3, borderRadius: '50%',
                  background: 'rgba(255,255,255,0.85)',
                }} />
              ))}
            </span>
          </div>

          {/* Subtle gradient top accent */}
          <div style={{
            position: 'absolute', top: 0, left: 0, right: 0, height: 1,
            background: 'linear-gradient(90deg, transparent, rgba(91,138,255,0.4), rgba(167,139,250,0.4), transparent)',
            pointerEvents: 'none',
          }} />

          {/* Header */}
          <div style={{
            padding: '14px 16px 12px', flexShrink: 0,
            borderBottom: '1px solid var(--n-lift-6)',
            display: 'flex', alignItems: 'center', gap: 10,
            background: 'var(--n-lift-2)',
          }}>
            <div style={{
              width: 34, height: 34, flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              filter: `drop-shadow(0 0 9px ${INDY_GLOW})`,
            }}>
              <IndyGlyph size={32} />
            </div>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--n-on-surface)', letterSpacing: '-0.01em' }}>Indy</div>
              <div style={{ fontSize: 10, color: 'var(--n-on-surface-30)', marginTop: 1 }}>AI Chief of Staff</div>
            </div>
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{
                width: 6, height: 6, borderRadius: '50%', background: '#4ade80',
                boxShadow: '0 0 6px rgba(74,222,128,0.6)',
              }} />
              <span style={{ fontSize: 10, color: 'rgba(74,222,128,0.8)', fontWeight: 500 }}>Online</span>
              {messages.length > 0 && (
                <button onClick={clearMessages} title="Clear conversation"
                  style={iconBtn}
                  onMouseOver={e => e.currentTarget.style.color = '#fff'}
                  onMouseOut={e => e.currentTarget.style.color = 'rgba(255,255,255,0.4)'}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
                  </svg>
                </button>
              )}
              <button onClick={() => setOpen(false)} title="Close"
                style={iconBtn}
                onMouseOver={e => e.currentTarget.style.color = '#fff'}
                onMouseOut={e => e.currentTarget.style.color = 'rgba(255,255,255,0.4)'}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Messages */}
          <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', padding: '14px 14px 6px' }}>
            {messages.length === 0 && (
              <div style={{ padding: '12px 0 10px' }}>
                <div style={{ fontSize: 12, color: 'var(--n-on-surface-30)', marginBottom: 14, textAlign: 'center' }}>
                  {GREETINGS[0]}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {QUICK_PROMPTS.map(p => (
                    <button key={p} onClick={() => sendMessage(p)} style={{
                      padding: '8px 13px', borderRadius: 9, fontSize: 11.5,
                      background: 'var(--n-lift-4)', border: '1px solid var(--n-lift-7)',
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
            {messages.map((msg, i) => msg.role === 'receipt'
              ? <ActionReceipt key={i} msg={msg} onGo={to => { navigate(to); setOpen(false); }} />
              : <MessageBubble key={i} msg={msg} onUpgrade={() => { navigate('/settings'); setOpen(false); }} />)}
            {loading && <ThinkingBubble step={thinkStep} elapsed={thinkElapsed} />}
            {pendingActions.length > 0 && (
              <div style={{ padding: '4px 0 6px' }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {pendingActions.map((a, i) => (
                    <ActionChip key={i} action={a} onExecute={executeAction} />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Input */}
          <div style={{
            padding: '8px 12px 12px',
            borderTop: '1px solid var(--n-lift-6)',
            background: 'var(--n-inset-sm)', flexShrink: 0,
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
                  background: 'var(--n-tint-5)',
                  border: '1px solid var(--n-lift-7)',
                  borderRadius: 11, padding: '9px 11px', color: 'var(--n-on-surface)', fontSize: 12.5,
                  fontFamily: 'inherit', outline: 'none', resize: 'none',
                  lineHeight: 1.45, maxHeight: 80, overflowY: 'auto',
                  backdropFilter: 'blur(8px)',
                  transition: 'border-color 0.15s',
                }}
                onFocus={e => e.target.style.borderColor = 'rgba(91,138,255,0.4)'}
                onBlur={e => e.target.style.borderColor = 'var(--n-tint-8)'}
              />
              <button
                onClick={() => sendMessage()}
                disabled={loading || !input.trim()}
                style={{
                  width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
                  background: loading || !input.trim()
                    ? 'rgba(255,255,255,0.06)'
                    : 'linear-gradient(135deg, #5B8AFF, #a78bfa)',
                  border: '1px solid var(--n-lift-7)',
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
        @keyframes indySlideIn { from{opacity:0;transform:translateX(24px)} to{opacity:1;transform:translateX(0)} }
        @keyframes indySpin { to{transform:rotate(360deg)} }
        @keyframes indyStepPulse { 0%,100%{opacity:0.6;transform:scale(1)} 50%{opacity:1;transform:scale(1.15)} }
        [data-indy-scroll]::-webkit-scrollbar { width: 3px }
        [data-indy-scroll]::-webkit-scrollbar-track { background: transparent }
        [data-indy-scroll]::-webkit-scrollbar-thumb { background: var(--n-lift-10); border-radius: 3px }
      `}</style>
    </>
  );
}
