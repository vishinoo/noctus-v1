import React, { useState, useEffect, useRef } from 'react';
import api from '../lib/api.js';
import toast from 'react-hot-toast';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';

const STATUS_COLOR = {
  draft:     { bg: '#1a1400', text: '#a07800', dot: '#a07800' },
  active:    { bg: '#0a1a0a', text: '#3d9e3d', dot: '#3d9e3d' },
  complete:  { bg: '#0a0f1a', text: '#4a7ab5', dot: '#4a7ab5' },
  cancelled: { bg: '#1a0a0a', text: '#705050', dot: '#705050' },
};

function StatusPill({ status }) {
  const c = STATUS_COLOR[status] || STATUS_COLOR.draft;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 8px',
      borderRadius: 20, background: c.bg, color: c.text, fontSize: 10, fontWeight: 600,
      letterSpacing: '0.03em', textTransform: 'uppercase',
    }}>
      <span style={{ width: 5, height: 5, borderRadius: '50%', background: c.dot, flexShrink: 0 }} />
      {status}
    </span>
  );
}

function StepRow({ step, idx }) {
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '10px 0', borderBottom: '1px solid #111' }}>
      <div style={{
        width: 24, height: 24, borderRadius: '50%', background: step.agentId ? '#0a1a0a' : '#111',
        border: `1px solid ${step.agentId ? '#2a4a2a' : '#222'}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 10, fontWeight: 700, color: step.agentId ? '#4a9e4a' : GT.sub, flexShrink: 0,
      }}>
        {step.step ?? idx + 1}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#fff' }}>{step.title || step.agentTitle}</span>
          {step.automated && (
            <span style={{ fontSize: 9, padding: '1px 5px', borderRadius: 4, background: '#0a1a0a', color: '#3d9e3d', border: '1px solid #1a3a1a', fontWeight: 700 }}>AUTO</span>
          )}
          {!step.automated && (
            <span style={{ fontSize: 9, padding: '1px 5px', borderRadius: 4, background: '#1a1400', color: '#a07800', border: '1px solid #3a2800', fontWeight: 700 }}>MANUAL</span>
          )}
        </div>
        <p style={{ margin: 0, fontSize: 11, color: GT.sub, lineHeight: 1.4 }}>{step.description}</p>
      </div>
    </div>
  );
}

function PlanCard({ plan }) {
  if (!plan) return null;
  return (
    <div style={{ background: GT.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${GT.glassLine}`, borderRadius: 12, overflow: 'hidden', marginTop: 12 }}>
      <div style={{ padding: '16px 20px', borderBottom: '1px solid #111' }}>
        <p style={{ margin: '0 0 8px', fontSize: 13, color: '#aaa', lineHeight: 1.5 }}>{plan.objectiveSummary}</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {plan.category && (
            <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 20, background: '#111', color: '#666', border: '1px solid #222' }}>{plan.category}</span>
          )}
          {plan.estimatedTime && (
            <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 20, background: '#111', color: '#666', border: '1px solid #222' }}>⏱ {plan.estimatedTime}</span>
          )}
          {plan.agentIds?.length > 0 && (
            <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 20, background: '#111', color: '#666', border: '1px solid #222' }}>{plan.agentIds.length} agents</span>
          )}
        </div>
      </div>

      {plan.insight && (
        <div style={{ padding: '12px 20px', borderBottom: '1px solid #111', background: '#0a0f0a' }}>
          <p style={{ margin: 0, fontSize: 11, color: '#4a9e4a', fontStyle: 'italic', lineHeight: 1.5 }}>💡 {plan.insight}</p>
        </div>
      )}

      <div style={{ padding: '0 20px' }}>
        {(plan.steps || []).map((s, i) => <StepRow key={i} step={s} idx={i} />)}
      </div>

      {plan.successMetric && (
        <div style={{ padding: '12px 20px', borderTop: '1px solid #111' }}>
          <span style={{ fontSize: 10, color: GT.sub, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Success metric </span>
          <span style={{ fontSize: 11, color: '#888' }}>{plan.successMetric}</span>
        </div>
      )}
    </div>
  );
}

function GoalItem({ goal, onActivate }) {
  const [expanded, setExpanded] = useState(false);
  const [activating, setActivating] = useState(false);

  async function activate() {
    setActivating(true);
    try {
      const { data } = await api.post(`/goals/${goal.id}/activate`);
      toast.success(`${data.installed?.length || 0} agents activated`);
      onActivate();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Activation failed');
    } finally {
      setActivating(false);
    }
  }

  return (
    <div style={{ background: GT.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${GT.glassLine}`, borderRadius: 10, overflow: 'hidden', marginBottom: 8 }}>
      <button
        onClick={() => setExpanded(v => !v)}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', gap: 12,
          padding: '14px 16px', background: 'transparent', border: 'none',
          color: '#fff', cursor: 'pointer', textAlign: 'left',
        }}
      >
        <span style={{ flex: 1, fontSize: 13, fontWeight: 500, lineHeight: 1.3 }}>{goal.objective}</span>
        <StatusPill status={goal.status} />
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke={GT.sub} strokeWidth="1.5"
          style={{ transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }}>
          <path d="M2 4l4 4 4-4" />
        </svg>
      </button>

      {expanded && (
        <div style={{ padding: '0 16px 16px' }}>
          <PlanCard plan={goal.plan} />
          {goal.status === 'draft' && (
            <button
              onClick={activate}
              disabled={activating}
              style={{
                marginTop: 12, width: '100%', padding: '11px 0', borderRadius: 8,
                background: activating ? 'rgba(255,255,255,0.08)' : '#fff', color: activating ? GT.sub : '#000',
                border: 'none', fontSize: 13, fontWeight: 600, cursor: activating ? 'not-allowed' : 'pointer',
                transition: 'background 0.15s, color 0.15s',
              }}
            >
              {activating ? 'Installing agents…' : `Activate Plan → Install ${goal.plan?.agentIds?.length || 0} Agent${(goal.plan?.agentIds?.length || 0) !== 1 ? 's' : ''}`}
            </button>
          )}
          {goal.installedAgents?.length > 0 && (
            <div style={{ marginTop: 12, padding: '10px 12px', background: '#0a0f0a', borderRadius: 8, border: '1px solid #1a3a1a' }}>
              <p style={{ margin: '0 0 6px', fontSize: 10, color: '#3d9e3d', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Installed agents</p>
              {goal.installedAgents.map(a => (
                <div key={a.instanceId} style={{ fontSize: 11, color: GT.sub, padding: '2px 0' }}>✓ {a.title}</div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const SUGGESTIONS = [
  'Get me 20 new qualified leads this week',
  'Reduce customer churn by 30% this quarter',
  'Automate my entire support inbox',
  'Launch a 30-day social media campaign',
  'Recover $5,000 in overdue invoices',
  'Hire a senior developer in under 3 weeks',
];

export default function GoalsPage() {
  const [objective, setObjective] = useState('');
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const textareaRef = useRef(null);

  useEffect(() => {
    fetchGoals();
  }, []);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
    }
  }, [objective]);

  async function fetchGoals() {
    setFetching(true);
    try {
      const { data } = await api.get('/goals');
      setGoals(data.goals || []);
    } catch (err) {
      console.error(err);
    } finally {
      setFetching(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (!objective.trim()) return;
    setLoading(true);
    try {
      const { data } = await api.post('/goals', { objective: objective.trim() });
      setGoals(prev => [data.goal, ...prev]);
      setObjective('');
      toast.success('Plan generated');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to generate plan');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ flex: 1, overflowY: 'auto', background: BG_GRADIENT, color: '#fff', position: 'relative' }}>
      <NightSky />
      <div style={{ maxWidth: 740, margin: '0 auto', padding: '48px 24px 80px', position: 'relative', zIndex: 1 }}>

        {/* Header */}
        <div style={{ marginBottom: 40 }}>
          <h1 style={{ margin: '0 0 8px', fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em' }}>Noctus Core</h1>
          <p style={{ margin: 0, fontSize: 14, color: GT.sub }}>Tell Noctus what you want to achieve — it builds the plan and activates the right agents.</p>
        </div>

        {/* Composer */}
        <form onSubmit={submit}>
          <div style={{
            background: GT.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${GT.glassLine}`, borderRadius: 12, overflow: 'hidden',
            transition: 'border-color 0.15s',
          }}
            onFocusCapture={e => e.currentTarget.style.borderColor = GT.glassLineHover}
            onBlurCapture={e => e.currentTarget.style.borderColor = GT.glassLine}
          >
            <textarea
              ref={textareaRef}
              value={objective}
              onChange={e => setObjective(e.target.value)}
              placeholder="What do you want to achieve? e.g. Get me 20 new leads this week"
              rows={2}
              style={{
                width: '100%', padding: '16px 16px 0', background: 'transparent', border: 'none',
                color: '#fff', fontSize: 14, lineHeight: 1.5, resize: 'none', outline: 'none',
                fontFamily: 'inherit', boxSizing: 'border-box', minHeight: 54,
              }}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(e); }
              }}
            />
            <div style={{ display: 'flex', alignItems: 'center', padding: '10px 12px', gap: 8 }}>
              <div style={{ flex: 1, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {SUGGESTIONS.slice(0, 3).map(s => (
                  <button key={s} type="button" onClick={() => setObjective(s)} style={{
                    fontSize: 10, padding: '3px 8px', borderRadius: 20,
                    background: 'transparent', border: `1px solid ${GT.glassLine}`, color: GT.sub,
                    cursor: 'pointer', fontFamily: 'inherit', transition: 'border-color 0.15s, color 0.15s',
                  }}
                    onMouseOver={e => { e.currentTarget.style.borderColor = GT.glassLineHover; e.currentTarget.style.color = '#ccc'; }}
                    onMouseOut={e => { e.currentTarget.style.borderColor = GT.glassLine; e.currentTarget.style.color = GT.sub; }}
                  >
                    {s.split(' ').slice(0, 5).join(' ')}…
                  </button>
                ))}
              </div>
              <button
                type="submit"
                disabled={loading || !objective.trim()}
                style={{
                  padding: '8px 16px', borderRadius: 8, fontWeight: 600, fontSize: 12,
                  background: loading || !objective.trim() ? 'rgba(255,255,255,0.08)' : '#fff',
                  color: loading || !objective.trim() ? GT.sub : '#000',
                  border: 'none', cursor: loading || !objective.trim() ? 'not-allowed' : 'pointer',
                  transition: 'background 0.15s, color 0.15s', fontFamily: 'inherit',
                }}
              >
                {loading ? 'Thinking…' : 'Build Plan →'}
              </button>
            </div>
          </div>
        </form>

        {/* Goals list */}
        <div style={{ marginTop: 40 }}>
          {fetching ? (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', color: GT.sub, fontSize: 12 }}>
              <div style={{ width: 12, height: 12, border: `1.5px solid ${GT.glassLine}`, borderTopColor: GT.sub, borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
              Loading goals…
              <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
            </div>
          ) : goals.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: GT.sub }}>
              <div style={{ fontSize: 32, marginBottom: 12 }}>🎯</div>
              <p style={{ margin: 0, fontSize: 13 }}>No goals yet. Type your first objective above.</p>
            </div>
          ) : (
            <>
              <h2 style={{ margin: '0 0 16px', fontSize: 13, fontWeight: 600, color: GT.sub, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Your Goals</h2>
              {goals.map(g => <GoalItem key={g.id} goal={g} onActivate={fetchGoals} />)}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
