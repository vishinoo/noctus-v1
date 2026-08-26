import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../lib/api.js';
import { useStore } from '../lib/store.js';
import { CAT_THEME, DEFAULT_THEME, AgentSvgIcon } from '../lib/agentIcons.jsx';
import { TRIGGER_CHIP } from '../lib/sparkDisplay.js';
import { INTEGRATION_DEFS, IntegrationIcon } from '../lib/integrationIcons.jsx';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';

const T = GT;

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

function formatElapsed(ms) {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

// An agent on duty is either waiting on the outside world or waiting on the
// clock. Those are different questions — "what is watching for something" vs
// "what runs next" — so they get separate panels rather than one blended list.
const EVENT_TRIGGERS = new Set([
  'webhook', 'email_received', 'missed_call', 'inbound_voice', 'inbound_message',
  'form_submit', 'shopify_cart_abandoned', 'shopify_order_delivered',
]);

// Mirrors the cron expressions actually registered in Backend/engine/triggers.js
// (lines 507-552). These fire on the SERVER's clock; the next-run times below
// are computed in the viewer's timezone, so the schedule label is always shown
// alongside — if the two disagree, the label is the authority.
const CRON_SPECS = {
  cron_hourly:         { label: 'Hourly',      hourly: true },
  cron_daily:          { label: 'Daily 08:00', hour: 8 },
  cron_daily_check:    { label: 'Daily 09:00', hour: 9 },
  cron_daily_schedule: { label: 'Daily 10:00', hour: 10 },
  cron_weekly:         { label: 'Mon 08:00',   hour: 8, dow: 1 },
  cron_midweek:        { label: 'Wed 08:00',   hour: 8, dow: 3 },
  cron_monthly:        { label: '1st, 09:00',  hour: 9, dom: 1 },
  cron:                { label: 'Scheduled',   hour: 8 },
};

function triggerOf(agent) {
  return (agent.workflow?.nodes || []).find(n => n.type === 'trigger')?.triggerType || null;
}

function isMonitoring(agent) {
  return agent.status === 'active' && EVENT_TRIGGERS.has(triggerOf(agent));
}

function scheduleOf(agent) {
  return agent.status === 'active' ? CRON_SPECS[triggerOf(agent)] || null : null;
}

/** Next occurrence of a cron spec, in the viewer's local time. */
function nextRunAt(spec, from = new Date()) {
  const d = new Date(from);
  d.setSeconds(0, 0);
  if (spec.hourly) {
    d.setMinutes(0);
    if (d <= from) d.setHours(d.getHours() + 1);
    return d;
  }
  d.setHours(spec.hour, 0, 0, 0);
  if (spec.dom != null) {
    d.setDate(spec.dom);
    if (d <= from) d.setMonth(d.getMonth() + 1);
    return d;
  }
  if (spec.dow != null) {
    d.setDate(d.getDate() + ((spec.dow - d.getDay() + 7) % 7));
    if (d <= from) d.setDate(d.getDate() + 7);
    return d;
  }
  if (d <= from) d.setDate(d.getDate() + 1);
  return d;
}

function formatUntil(date) {
  const mins = Math.round((date.getTime() - Date.now()) / 60000);
  if (mins < 1) return 'any moment';
  if (mins < 60) return `in ${mins}m`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `in ${h}h ${mins % 60}m`;
  const days = Math.round(h / 24);
  return days === 1 ? 'tomorrow' : `in ${days}d`;
}

// ── Live-updating elapsed clock ───────────────────────────────────────────────
function Elapsed({ since }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const iv = setInterval(() => tick(t => t + 1), 1000);
    return () => clearInterval(iv);
  }, []);
  return <>{formatElapsed(Date.now() - new Date(since).getTime())}</>;
}

// ── Bento cell ────────────────────────────────────────────────────────────────
// cardSolid, not glass: these tiles repeat and nest, and theme.jsx warns that
// stacking many backdrop-filter layers is what caused card flicker before.
function Cell({ children, span = 4, rows = 1, accent, pad = 16, hug, style }) {
  return (
    <section style={{
      gridColumn: `span ${span}`, gridRow: `span ${rows}`,
      background: T.cardSolid, border: `1px solid ${accent ? `${accent}30` : T.border}`,
      borderRadius: 18, padding: pad, minWidth: 0, minHeight: 0,
      display: 'flex', flexDirection: 'column', overflow: 'hidden',
      // `hug` sizes a cell to its content instead of the row. The dashboard's
      // panels deliberately don't use it: a command center should hold the
      // viewport, and their empty states center themselves vertically so a
      // quiet panel reads as deliberate rather than as a broken column.
      ...(hug ? { alignSelf: 'start', maxHeight: '100%' } : null),
      ...style,
    }}>{children}</section>
  );
}

function CellHead({ label, count, action, onAction, accent }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 13, flexShrink: 0 }}>
      <h2 style={{ margin: 0, fontSize: 10.5, fontWeight: 700, color: accent || T.sub,
        textTransform: 'uppercase', letterSpacing: '0.13em', whiteSpace: 'nowrap' }}>
        {label}
      </h2>
      {count != null && count > 0 && (
        <span style={{ fontSize: 9.5, fontWeight: 700, minWidth: 16, textAlign: 'center',
          padding: '2px 6px', borderRadius: 9, background: accent ? `${accent}1f` : 'rgba(255,255,255,0.07)',
          color: accent || T.sub, fontVariantNumeric: 'tabular-nums' }}>{count}</span>
      )}
      {action && (
        <button onClick={onAction} style={{
          marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', padding: 0,
          fontSize: 10.5, color: T.sub, fontFamily: T.font, whiteSpace: 'nowrap', transition: 'color 0.15s',
        }}
          onMouseOver={e => e.currentTarget.style.color = T.text}
          onMouseOut={e => e.currentTarget.style.color = T.sub}
        >{action}</button>
      )}
    </div>
  );
}

const scrollBody = {
  flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden',
  display: 'flex', flexDirection: 'column',
};

const emptyNote = {
  fontSize: 11.5, color: T.sub, lineHeight: 1.6, margin: 'auto 0',
  paddingBottom: 8, textAlign: 'center',
};

// ── The composer — the primary control on the page ────────────────────────────
function Composer({ onSubmit, suggestions, onSuggest, greeting, connected, onConnect }) {
  const [value, setValue] = useState('');
  const [focused, setFocused] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
  }, [value]);

  function submit(text) {
    const v = (text ?? value).trim();
    if (!v) return;
    setValue('');
    onSubmit(v);
  }

  return (
    <div style={{
      gridColumn: 'span 8', minWidth: 0, alignSelf: 'start',
      background: `radial-gradient(ellipse at 12% 0%, rgba(91,138,255,0.17) 0%, transparent 62%), ${T.glass}`,
      backdropFilter: 'blur(18px) saturate(150%)', WebkitBackdropFilter: 'blur(18px) saturate(150%)',
      border: `1px solid ${focused ? 'rgba(91,138,255,0.45)' : T.glassLine}`,
      borderRadius: 18, padding: '18px 20px 14px', boxShadow: T.glint,
      transition: 'border-color 0.18s', display: 'flex', flexDirection: 'column',
    }}>
      <div style={{ fontSize: 22, fontWeight: 800, color: T.text, letterSpacing: '-0.035em', marginBottom: 2 }}>
        {greeting}
      </div>
      <div style={{ fontSize: 14, fontWeight: 600, color: T.sub, marginBottom: 12 }}>
        What do you need done?
      </div>

      <textarea
        ref={ref}
        value={value}
        onChange={e => setValue(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
        rows={2}
        placeholder="Ask Noctus to research, analyze, execute, or monitor something…"
        style={{
          width: '100%', background: 'transparent', border: 'none', outline: 'none',
          color: T.text, fontSize: 13.5, fontFamily: T.font, lineHeight: 1.6,
          resize: 'none', padding: 0, display: 'block', boxSizing: 'border-box',
          minHeight: 42, overflowY: 'auto',
        }}
      />

      {/* What Indy can actually reach right now. Without this the composer is a
          box that invites any request and silently can't honour most of them. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 13,
        paddingTop: 12, borderTop: `1px solid ${T.glassLine}`, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 9.5, fontWeight: 700, color: T.sub, letterSpacing: '0.1em',
          textTransform: 'uppercase', marginRight: 2 }}>Connected</span>
        {connected.length === 0 ? (
          <button onClick={onConnect} style={{ ...chipBtn, borderStyle: 'dashed' }}>
            Nothing yet — connect your tools →
          </button>
        ) : (
          <>
            {connected.slice(0, 7).map(key => {
              const def = INTEGRATION_DEFS[key];
              if (!def) return null;
              return (
                <span key={key} style={{ display: 'flex', alignItems: 'center', gap: 5,
                  padding: '3px 9px 3px 3px', borderRadius: 20,
                  background: 'rgba(255,255,255,0.05)', border: `1px solid ${def.color}55` }}>
                  <IntegrationIcon type={key} size={15} radius={5} />
                  <span style={{ fontSize: 10, fontWeight: 600, color: T.text, whiteSpace: 'nowrap' }}>
                    {def.label}
                  </span>
                </span>
              );
            })}
            <button onClick={onConnect} style={chipBtn}>
              {connected.length > 7 ? `+${connected.length - 7} more` : 'Manage →'}
            </button>
          </>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
        {/* Starters, not decoration — the hardest part of a blank composer is
            knowing what it's actually willing to do. */}
        {suggestions.map(sug => (
          <button key={sug} onClick={() => onSuggest(sug)} style={{
            border: `1px solid ${T.border}`, background: 'rgba(255,255,255,0.03)',
            borderRadius: 16, padding: '5px 11px', fontSize: 10.5, color: T.sub,
            cursor: 'pointer', fontFamily: T.font, whiteSpace: 'nowrap',
            transition: 'color 0.15s, border-color 0.15s',
          }}
            onMouseOver={e => { e.currentTarget.style.color = T.text; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.22)'; }}
            onMouseOut={e => { e.currentTarget.style.color = T.sub; e.currentTarget.style.borderColor = T.border; }}
          >{sug}</button>
        ))}
        <button
          onClick={() => submit()}
          disabled={!value.trim()}
          style={{
            marginLeft: 'auto', border: 'none', borderRadius: 20, padding: '9px 20px',
            fontSize: 12.5, fontWeight: 700, fontFamily: T.font,
            cursor: value.trim() ? 'pointer' : 'not-allowed',
            background: value.trim() ? 'linear-gradient(135deg,#5B8AFF,#a78bfa)' : 'rgba(255,255,255,0.07)',
            color: value.trim() ? '#fff' : T.sub,
            boxShadow: value.trim() ? '0 4px 22px rgba(91,138,255,0.32)' : 'none',
            transition: 'box-shadow 0.15s, background 0.15s',
            display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0,
          }}
        >Run <span style={{ fontSize: 13, lineHeight: 1 }}>→</span></button>
      </div>
    </div>
  );
}

// ── Active work ───────────────────────────────────────────────────────────────
function RunningCard({ run, onClick }) {
  const awaiting = run.status === 'awaiting_approval';
  const accent = awaiting ? T.amber : T.blue;
  return (
    <button onClick={onClick} style={{
      textAlign: 'left', border: `1px solid ${accent}33`, borderRadius: 13,
      background: `${accent}0a`, padding: '12px 13px 11px', cursor: 'pointer',
      fontFamily: T.font, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0,
      transition: 'border-color 0.15s, transform 0.15s',
    }}
      onMouseOver={e => { e.currentTarget.style.borderColor = `${accent}80`; e.currentTarget.style.transform = 'translateY(-1px)'; }}
      onMouseOut={e => { e.currentTarget.style.borderColor = `${accent}33`; e.currentTarget.style.transform = 'none'; }}
    >
      <div style={{ fontSize: 12.5, fontWeight: 700, color: T.text, minWidth: 0,
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {run.agentTitle}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: accent, flexShrink: 0,
          animation: 'ccPulse 1.6s ease-in-out infinite' }} />
        <span style={{ fontSize: 10.5, fontWeight: 600, color: accent }}>
          {awaiting ? 'Needs approval' : 'Running'}
        </span>
        <span style={{ marginLeft: 'auto', fontSize: 9.5, color: T.sub, fontVariantNumeric: 'tabular-nums' }}>
          <Elapsed since={run.timestamp} />
        </span>
      </div>
      {/* An indeterminate bar, not a percentage — the engine has no notion of
          how far through a workflow it is, and inventing 72% would be a lie. */}
      <div style={{ height: 3, borderRadius: 2, background: 'rgba(255,255,255,0.07)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: '45%', borderRadius: 2, background: accent,
          animation: awaiting ? 'none' : 'ccIndeterminate 1.5s ease-in-out infinite',
          opacity: awaiting ? 0.5 : 1 }} />
      </div>
    </button>
  );
}

function MonitorCard({ agent, events, onClick }) {
  const label = TRIGGER_CHIP[triggerOf(agent)] || 'Trigger';
  return (
    <button onClick={onClick} style={{
      textAlign: 'left', border: `1px solid ${T.border}`, borderRadius: 13,
      background: 'rgba(255,255,255,0.02)', padding: '12px 13px 11px', cursor: 'pointer',
      fontFamily: T.font, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0,
      transition: 'border-color 0.15s, transform 0.15s',
    }}
      onMouseOver={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)'; e.currentTarget.style.transform = 'translateY(-1px)'; }}
      onMouseOut={e => { e.currentTarget.style.borderColor = T.border; e.currentTarget.style.transform = 'none'; }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
        <AgentSvgIcon agentId={agent.agentId} category={agent.category} size={16} />
        <span style={{ fontSize: 12.5, fontWeight: 700, color: T.text, minWidth: 0,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {agent.title}
        </span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: T.green, flexShrink: 0 }} />
        <span style={{ fontSize: 10.5, fontWeight: 600, color: T.green }}>Monitoring</span>
        <span style={{ marginLeft: 'auto', fontSize: 9.5, color: T.sub }}>{label}</span>
      </div>
      <div style={{ fontSize: 10, color: T.sub }}>
        {events > 0 ? `${events} event${events !== 1 ? 's' : ''} today` : 'No events today'}
      </div>
    </button>
  );
}

// When nothing is running, the honest answer isn't a grid of unconfigured
// workers — it's the short path to getting one live. Every step reads its
// state from real data, so this disappears on its own as they're completed.
function GetStarted({ steps }) {
  return (
    <div style={{ ...scrollBody, gap: 9, justifyContent: 'center' }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: T.text, marginBottom: 2 }}>
        {steps.filter(s => !s.done).length} step{steps.filter(s => !s.done).length !== 1 ? 's' : ''} to your first live workflow
      </div>
      {steps.map((step, i) => (
        <button key={i} onClick={step.onClick} disabled={step.done}
          style={{
            display: 'flex', alignItems: 'center', gap: 11, textAlign: 'left', width: '100%',
            border: `1px solid ${step.done ? 'rgba(34,197,94,0.28)' : T.border}`, borderRadius: 12,
            background: step.done ? 'rgba(34,197,94,0.06)' : 'rgba(255,255,255,0.02)',
            padding: '12px 14px', fontFamily: T.font, flexShrink: 0,
            cursor: step.done ? 'default' : 'pointer', transition: 'border-color 0.15s',
          }}
          onMouseOver={e => { if (!step.done) e.currentTarget.style.borderColor = 'rgba(255,255,255,0.22)'; }}
          onMouseOut={e => { if (!step.done) e.currentTarget.style.borderColor = T.border; }}
        >
          <span style={{ width: 22, height: 22, borderRadius: '50%', flexShrink: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 10.5, fontWeight: 700,
            background: step.done ? 'rgba(34,197,94,0.16)' : 'rgba(255,255,255,0.06)',
            color: step.done ? T.green : T.sub,
            border: `1px solid ${step.done ? 'rgba(34,197,94,0.34)' : T.border}` }}>
            {step.done ? '\u2713' : i + 1}
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 12, fontWeight: 600,
              color: step.done ? T.sub : T.text }}>{step.label}</span>
            <span style={{ display: 'block', fontSize: 10.5, color: T.sub, marginTop: 2 }}>{step.detail}</span>
          </span>
          {!step.done && <span style={{ fontSize: 12, color: T.sub, flexShrink: 0 }}>{'\u2192'}</span>}
        </button>
      ))}
    </div>
  );
}

function ScheduledRow({ agent, spec, at, onClick, last }) {
  const soon = at.getTime() - Date.now() < 60 * 60 * 1000;
  return (
    <button onClick={onClick} style={{
      display: 'flex', alignItems: 'center', gap: 9, width: '100%', textAlign: 'left',
      background: 'none', border: 'none', cursor: 'pointer', fontFamily: T.font,
      padding: '9px 6px', borderBottom: last ? 'none' : `1px solid ${T.border}`,
      transition: 'background 0.12s', borderRadius: 7, flexShrink: 0,
    }}
      onMouseOver={e => e.currentTarget.style.background = 'rgba(255,255,255,0.035)'}
      onMouseOut={e => e.currentTarget.style.background = 'none'}
    >
      <AgentSvgIcon agentId={agent.agentId} category={agent.category} size={17} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: T.text,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {agent.title}
        </span>
        <span style={{ display: 'block', fontSize: 9.5, color: T.sub, marginTop: 2 }}>
          {spec.label}
        </span>
      </span>
      <span style={{ fontSize: 10, fontWeight: 600, flexShrink: 0, whiteSpace: 'nowrap',
        color: soon ? T.blue : T.sub }}>
        {formatUntil(at)}
      </span>
    </button>
  );
}

// Once a team is set up, "nothing running this second" is not the same as
// nothing to show — these are the workers on duty and ready. Only `active`
// agents appear; unconfigured ones stay in Needs attention rather than
// rebuilding the wall of "Needs setup" cards this panel used to be.
function StandingByCard({ agent, runs, onClick }) {
  return (
    <button onClick={onClick} style={{
      textAlign: 'left', border: `1px solid ${T.border}`, borderRadius: 13,
      background: 'rgba(255,255,255,0.02)', padding: '12px 13px 11px', cursor: 'pointer',
      fontFamily: T.font, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0,
      transition: 'border-color 0.15s, transform 0.15s',
    }}
      onMouseOver={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)'; e.currentTarget.style.transform = 'translateY(-1px)'; }}
      onMouseOut={e => { e.currentTarget.style.borderColor = T.border; e.currentTarget.style.transform = 'none'; }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
        <AgentSvgIcon agentId={agent.agentId} category={agent.category} size={16} />
        <span style={{ fontSize: 12.5, fontWeight: 700, color: T.text, minWidth: 0,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{agent.title}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: T.green, flexShrink: 0, opacity: 0.55 }} />
        <span style={{ fontSize: 10.5, fontWeight: 600, color: T.sub }}>Ready</span>
      </div>
      <div style={{ fontSize: 10, color: T.sub }}>
        {runs > 0 ? `${runs} run${runs !== 1 ? 's' : ''} so far` : 'Never run'}
      </div>
    </button>
  );
}

// ── Needs attention ───────────────────────────────────────────────────────────
function AttentionTile({ count, label, color, onClick, active }) {
  return (
    <button onClick={onClick} style={{
      textAlign: 'left', cursor: 'pointer', fontFamily: T.font, width: '100%',
      border: `1px solid ${active ? `${color}88` : `${color}30`}`, borderRadius: 12,
      background: active ? `${color}1c` : `${color}0d`,
      padding: '11px 13px', display: 'flex', alignItems: 'center', gap: 11, minWidth: 0,
      transition: 'border-color 0.15s, background 0.15s', flexShrink: 0,
    }}
      onMouseOver={e => { e.currentTarget.style.borderColor = `${color}70`; }}
      onMouseOut={e => { e.currentTarget.style.borderColor = active ? `${color}88` : `${color}30`; }}
    >
      <span style={{ fontSize: 21, fontWeight: 800, color, letterSpacing: '-0.03em',
        lineHeight: 1, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{count}</span>
      <span style={{ fontSize: 11.5, color: T.text, fontWeight: 600, lineHeight: 1.35, minWidth: 0 }}>{label}</span>
      <span style={{ marginLeft: 'auto', fontSize: 12, color, flexShrink: 0 }}>→</span>
    </button>
  );
}

// ── Approval drawer ───────────────────────────────────────────────────────────
function ApprovalPanel({ approvals, onDecide, deciding }) {
  const [note, setNote] = useState('');
  const [openId, setOpenId] = useState(null);
  const current = approvals.find(a => a.id === openId) || approvals[0];
  if (!current) return null;

  return (
    <div style={{ background: 'rgba(245,158,11,0.06)', border: `1px solid rgba(245,158,11,0.3)`,
      borderRadius: 13, padding: '13px 14px', display: 'flex', flexDirection: 'column', gap: 11,
      marginTop: 10, flexShrink: 0 }}>

      {approvals.length > 1 && (
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {approvals.map(a => (
            <button key={a.id} onClick={() => { setOpenId(a.id); setNote(''); }} style={{
              border: `1px solid ${a.id === current.id ? T.amber : T.border}`,
              background: a.id === current.id ? 'rgba(245,158,11,0.16)' : 'transparent',
              color: a.id === current.id ? T.amber : T.sub,
              borderRadius: 14, padding: '3px 10px', fontSize: 10, fontWeight: 600,
              cursor: 'pointer', fontFamily: T.font, maxWidth: 150,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>{a.agentTitle}</button>
          ))}
        </div>
      )}

      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 5 }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: T.text, minWidth: 0,
            overflow: 'hidden', textOverflow: 'ellipsis' }}>{current.title}</span>
          {current.priority === 'critical' && (
            <span style={{ fontSize: 8, fontWeight: 700, letterSpacing: '0.06em', flexShrink: 0,
              padding: '2px 5px', borderRadius: 4, background: 'rgba(239,68,68,0.18)',
              color: T.red, textTransform: 'uppercase' }}>Critical</span>
          )}
        </div>
        <div style={{ fontSize: 11.5, color: T.sub, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{current.message}</div>
        <div style={{ fontSize: 9.5, color: T.sub, marginTop: 6 }}>
          {current.agentTitle} · paused {formatRelative(current.createdAt)}
        </div>
      </div>

      <input
        value={note}
        onChange={e => setNote(e.target.value)}
        placeholder="Add a note (optional)"
        style={{
          background: 'rgba(0,0,0,0.28)', border: `1px solid ${T.border}`,
          borderRadius: 9, padding: '7px 10px', fontSize: 11, color: T.text,
          fontFamily: T.font, outline: 'none', width: '100%', boxSizing: 'border-box',
        }}
      />

      <div style={{ display: 'flex', gap: 7 }}>
        <button disabled={!!deciding} onClick={() => onDecide(current.id, 'approved', note)}
          style={{ ...decideBtn, background: T.green, color: '#04140a',
            opacity: deciding ? 0.55 : 1, cursor: deciding ? 'wait' : 'pointer' }}
        >{deciding === current.id ? 'Resuming…' : 'Approve & continue'}</button>
        <button disabled={!!deciding} onClick={() => onDecide(current.id, 'rejected', note)}
          style={{ ...decideBtn, flex: '0 0 auto', padding: '8px 14px', background: 'transparent',
            color: T.red, border: `1px solid rgba(239,68,68,0.4)`,
            opacity: deciding ? 0.55 : 1, cursor: deciding ? 'wait' : 'pointer' }}
        >Reject</button>
      </div>
    </div>
  );
}

const decideBtn = {
  flex: 1, border: 'none', borderRadius: 9, padding: '8px 12px',
  fontSize: 11.5, fontWeight: 700, fontFamily: T.font, transition: 'opacity 0.15s',
  whiteSpace: 'nowrap',
};

// ── Recent ────────────────────────────────────────────────────────────────────
function RecentRow({ entry, onClick, last }) {
  const rejected = entry.status === 'rejected';
  const color = rejected ? T.amber : entry.success ? T.green : T.red;
  const detail = rejected
    ? 'Rejected — run stopped'
    : entry.success
      ? `${entry.stepsSucceeded || 0} of ${entry.stepsTotal || 0} steps`
      : (entry.error || 'Run failed');

  return (
    <button onClick={onClick} style={{
      display: 'flex', alignItems: 'flex-start', gap: 9, width: '100%', textAlign: 'left',
      background: 'none', border: 'none', cursor: 'pointer', fontFamily: T.font,
      padding: '9px 6px', borderBottom: last ? 'none' : `1px solid ${T.border}`,
      transition: 'background 0.12s', borderRadius: 7, flexShrink: 0,
    }}
      onMouseOver={e => e.currentTarget.style.background = 'rgba(255,255,255,0.035)'}
      onMouseOut={e => e.currentTarget.style.background = 'none'}
    >
      <span style={{ flexShrink: 0, color, fontSize: 11, width: 12, textAlign: 'center', marginTop: 1 }}>
        {rejected ? '⊘' : entry.success ? '✓' : '✕'}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: T.text, flex: 1, minWidth: 0,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {entry.agentTitle}
          </span>
          <span style={{ fontSize: 9.5, color: T.sub, flexShrink: 0, whiteSpace: 'nowrap' }}>
            {formatRelative(entry.timestamp)}
          </span>
        </span>
        <span style={{ display: 'block', fontSize: 10.5, color: T.sub, marginTop: 2,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {detail}
        </span>
      </span>
    </button>
  );
}

const SUGGESTIONS = [
  'How is my team performing?',
  'What should I automate next?',
  "What's failing right now?",
];

// ── Page ──────────────────────────────────────────────────────────────────────
export default function HomePage() {
  const [agents,     setAgents]     = useState([]);
  const [activity,   setActivity]   = useState([]);
  const [activeRuns, setActiveRuns] = useState([]);
  const [approvals,  setApprovals]  = useState([]);
  const [connected,  setConnected]  = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [deciding,   setDeciding]   = useState(null);
  const [showApprovals, setShowApprovals] = useState(false);

  const { user, setIndySeed } = useStore();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  // The header's inbox links here with ?approvals=1 when an approval row is
  // clicked from another page — the drawer only exists on this page.
  useEffect(() => {
    if (params.get('approvals') === '1') {
      setShowApprovals(true);
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  const load = useCallback(async () => {
    const [ar, actr, runr, aprr, credr] = await Promise.all([
      api.get('/agents/my').catch(() => ({ data: { agents: [] } })),
      api.get('/workflow/activity?limit=60').catch(() => ({ data: { logs: [] } })),
      api.get('/workflow/active').catch(() => ({ data: { runs: [] } })),
      api.get('/approvals').catch(() => ({ data: { approvals: [] } })),
      api.get('/credentials').catch(() => ({ data: { connected: [] } })),
    ]);
    setAgents(ar.data.agents || []);
    setActivity(actr.data.logs || []);
    setActiveRuns(runr.data.runs || []);
    setApprovals(aprr.data.approvals || []);
    // The endpoint has returned both an array of keys and a keyed object over
    // time — normalise to keys so the composer's pills don't depend on which.
    const conn = credr.data.connected;
    setConnected(Array.isArray(conn) ? conn : Object.keys(conn || {}));
  }, []);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  // Active work is the one thing here that changes without the user touching
  // anything — a cron trigger or another tab can start a run. Polling the two
  // cheap live endpoints keeps the band honest; the rest reloads on demand.
  useEffect(() => {
    const iv = setInterval(() => {
      api.get('/workflow/active').then(r => setActiveRuns(r.data.runs || [])).catch(() => {});
      api.get('/approvals').then(r => setApprovals(r.data.approvals || [])).catch(() => {});
    }, 15000);
    return () => clearInterval(iv);
  }, []);

  // Indy installs and deploys from its own panel — pick those up instead of
  // leaving the dashboard showing a team that's a few workers stale.
  useEffect(() => {
    const onChange = () => load();
    window.addEventListener('noctus:agents-changed', onChange);
    return () => window.removeEventListener('noctus:agents-changed', onChange);
  }, [load]);

  // ── Derived ────────────────────────────────────────────────────────────────
  const todayStr = new Date().toDateString();
  const isToday = ts => ts && new Date(ts).toDateString() === todayStr;

  const runningIds = useMemo(() => new Set(activeRuns.map(r => r.instanceId)), [activeRuns]);
  const monitoring = useMemo(
    () => agents.filter(a => isMonitoring(a) && !runningIds.has(a.instanceId)),
    [agents, runningIds],
  );

  const eventsToday = useMemo(() => {
    const counts = {};
    for (const a of activity) {
      if (isToday(a.timestamp)) counts[a.instanceId] = (counts[a.instanceId] || 0) + 1;
    }
    return counts;
  }, [activity]);

  // Recomputed on the poll tick so the countdowns stay honest without a
  // dedicated timer.
  const scheduled = useMemo(() => {
    const now = new Date();
    return agents
      .map(a => ({ agent: a, spec: scheduleOf(a) }))
      .filter(x => x.spec && !runningIds.has(x.agent.instanceId))
      .map(x => ({ ...x, at: nextRunAt(x.spec, now) }))
      .sort((a, b) => a.at - b.at);
  }, [agents, runningIds, activeRuns]);

  const standingBy = useMemo(() => {
    const busy = new Set([...runningIds, ...monitoring.map(a => a.instanceId)]);
    return agents.filter(a => a.status === 'active' && !busy.has(a.instanceId));
  }, [agents, runningIds, monitoring]);

  const needsSetup  = agents.filter(a => a.status === 'pending_setup');
  const failedToday = activity.filter(a => isToday(a.timestamp) && !a.success && a.status !== 'rejected');
  const attentionTotal = approvals.length + needsSetup.length + failedToday.length;

  const recent = useMemo(
    () => activity.filter(a => a.status !== 'running' && a.status !== 'awaiting_approval').slice(0, 14),
    [activity],
  );

  const activeCount = agents.filter(a => a.status === 'active').length;
  const getStartedSteps = [
    { done: connected.length > 0,
      label: 'Connect your tools',
      detail: connected.length > 0 ? `${connected.length} connected` : 'Gmail, Slack, HubSpot and more',
      onClick: () => navigate('/connections') },
    { done: agents.length > 0,
      label: 'Hire a worker',
      detail: agents.length > 0 ? `${agents.length} on your team` : 'Pick one from the catalog, or describe it above',
      onClick: () => navigate('/discover') },
    { done: activeCount > 0,
      label: 'Put one to work',
      detail: activeCount > 0 ? `${activeCount} active` : needsSetup.length
        ? `${needsSetup.length} waiting on setup`
        : 'Activate a worker to start running',
      onClick: () => navigate(needsSetup.length ? `/my-agents/${needsSetup[0].instanceId}` : '/my-agents') },
  ];

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = user?.name && !user.name.includes('@') ? user.name.split(' ')[0] : '';

  // ── Actions ────────────────────────────────────────────────────────────────
  // Indy owns the whole action engine — answering, running an agent, installing
  // a spark, building a new one. The composer is a doorway to it, not a second brain.
  const handleCompose = text => setIndySeed(text);

  async function handleDecide(id, decision, note) {
    setDeciding(id);
    try {
      const { data } = await api.post(`/approvals/${id}/decide`, { decision, note: note || undefined });
      toast.success(decision === 'approved' ? 'Approved — run resumed' : 'Rejected — run stopped');
      if (data.result?.hasErrors) toast('The resumed run finished with some failed steps.', { icon: '⚠️' });
      await load();
    } catch (err) {
      const status = err.response?.status;
      toast.error(
        status === 409 ? 'That approval was already answered.'
        : status === 410 ? 'That approval expired before it was answered.'
        : err.response?.data?.error || 'Could not record your decision',
      );
      await load();
    } finally {
      setDeciding(null);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden',
      position: 'relative', background: BG_GRADIENT, fontFamily: T.font }}>

      <NightSky />

      {/* ── Bento grid ───────────────────────────────────────────────────── */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', position: 'relative', zIndex: 1, padding: 14 }}>
        <div style={{
          display: 'grid',
          // Two rows, both summing to exactly 12 columns:
          //   row 1  composer (8) + attention (4)
          //   row 2  active (5) + scheduled (3) + recent (4)
          // Getting this wrong is what pushed the lower cells onto a phantom
          // third row and left the upper two as tall empty boxes.
          gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
          // Row 1 sizes to the composer; row 2 takes the rest of the viewport,
          // with a floor so the panels stay usable on a short screen (below it
          // the page scrolls rather than crushing the lists).
          gridTemplateRows: 'auto minmax(300px, 1fr)',
          gap: 12, minHeight: '100%',
        }}>

          <Composer onSubmit={handleCompose} suggestions={SUGGESTIONS} onSuggest={handleCompose}
            greeting={`${greeting}${firstName ? `, ${firstName}` : ''}.`}
            connected={connected} onConnect={() => navigate('/connections')} />

          {/* ── Needs attention ────────────────────────────────────────── */}
          <Cell span={4} accent={attentionTotal ? (approvals.length ? T.amber : T.red) : undefined}>
            <CellHead label="Needs attention" count={attentionTotal}
              accent={attentionTotal ? (approvals.length ? T.amber : T.red) : undefined} />
            {loading ? <Skeletons n={3} h={44} /> : attentionTotal === 0 ? (
              <div style={{ ...emptyNote, display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center', gap: 9, margin: 'auto 0' }}>
                <span style={{ width: 30, height: 30, borderRadius: '50%', display: 'flex',
                  alignItems: 'center', justifyContent: 'center', color: T.green,
                  background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.28)' }}>✓</span>
                All clear — nothing is waiting on you.
              </div>
            ) : (
              <div style={{ ...scrollBody, gap: 9 }}>
                {approvals.length > 0 && (
                  <AttentionTile count={approvals.length} color={T.amber} active={showApprovals}
                    label={`approval${approvals.length !== 1 ? 's' : ''} waiting on you`}
                    onClick={() => setShowApprovals(v => !v)} />
                )}
                {showApprovals && approvals.length > 0 && (
                  <ApprovalPanel approvals={approvals} onDecide={handleDecide} deciding={deciding} />
                )}
                {failedToday.length > 0 && (
                  <AttentionTile count={failedToday.length} color={T.red}
                    label={`failed execution${failedToday.length !== 1 ? 's' : ''} today`}
                    onClick={() => navigate('/activity?filter=failed')} />
                )}
                {needsSetup.length > 0 && (
                  <AttentionTile count={needsSetup.length} color={T.blue}
                    label={needsSetup.length === 1 ? 'worker needs setup' : 'workers need setup'}
                    onClick={() => navigate(`/my-agents/${needsSetup[0].instanceId}`)} />
                )}
              </div>
            )}
          </Cell>

          {/* ── Active work — only what is genuinely in flight or on duty.
                 Idle and unconfigured workers deliberately don't appear: they
                 belong on My Team, and listing them here both duplicated that
                 roster and buried the two or three cards that actually matter. */}
          <Cell span={5}>
            <CellHead label="Active work" count={activeRuns.length + monitoring.length + standingBy.length}
              action="My Team →" onAction={() => navigate('/my-agents')} />
            {loading ? <Skeletons n={6} h={78} cols={3} />
              : activeRuns.length === 0 && monitoring.length === 0 && standingBy.length === 0 ? (
              // Onboarding is the fallback only while there is genuinely
              // nothing on duty — the moment a worker goes active this
              // becomes the live board instead.
              <GetStarted steps={getStartedSteps} />
            ) : (
              <div style={{ ...scrollBody, display: 'grid', alignContent: 'start',
                gridTemplateColumns: 'repeat(auto-fill, minmax(158px, 1fr))', gap: 9 }}>
                {activeRuns.map(run => (
                  <RunningCard key={run.id} run={run}
                    onClick={() => run.status === 'awaiting_approval'
                      ? setShowApprovals(true)
                      : navigate(`/my-agents/${run.instanceId}`)} />
                ))}
                {monitoring.map(agent => (
                  <MonitorCard key={agent.instanceId} agent={agent}
                    events={eventsToday[agent.instanceId] || 0}
                    onClick={() => navigate(`/my-agents/${agent.instanceId}`)} />
                ))}
                {standingBy.map(agent => (
                  <StandingByCard key={agent.instanceId} agent={agent} runs={agent.kpiData?.executions || 0}
                    onClick={() => navigate(`/my-agents/${agent.instanceId}`)} />
                ))}
              </div>
            )}
          </Cell>

          {/* ── Scheduled — the clock-driven half of "on duty". Kept apart
                 from Active work so a cron agent appears in exactly one place. */}
          <Cell span={3}>
            <CellHead label="Scheduled" count={scheduled.length} />
            {loading ? <Skeletons n={5} h={36} /> : scheduled.length === 0 ? (
              <div style={emptyNote}>
                No scheduled workers.<br />
                <button onClick={() => navigate('/discover')} style={linkBtn}>Add one on a timer</button>
              </div>
            ) : (
              <div style={scrollBody}>
                {scheduled.map((x, i) => (
                  <ScheduledRow key={x.agent.instanceId} agent={x.agent} spec={x.spec} at={x.at}
                    last={i === scheduled.length - 1}
                    onClick={() => navigate(`/my-agents/${x.agent.instanceId}`)} />
                ))}
              </div>
            )}
          </Cell>

          {/* ── Recent ─────────────────────────────────────────────────── */}
          <Cell span={4}>
            <CellHead label="Recent" action="All activity →" onAction={() => navigate('/activity')} />
            {loading ? <Skeletons n={6} h={34} /> : recent.length === 0 ? (
              <div style={emptyNote}>Nothing has run yet.</div>
            ) : (
              <div style={scrollBody}>
                {recent.map((entry, i) => (
                  <RecentRow key={entry.id || i} entry={entry} last={i === recent.length - 1}
                    onClick={() => navigate(`/my-agents/${entry.instanceId}`)} />
                ))}
              </div>
            )}
          </Cell>

        </div>
      </div>

      <style>{`
        @keyframes ccPulse         { 0%,100%{opacity:1} 50%{opacity:0.35} }
        @keyframes ccIndeterminate { 0%{transform:translateX(-110%)} 100%{transform:translateX(240%)} }
        @keyframes ccSkel          { 0%,100%{opacity:1} 50%{opacity:0.45} }
        @keyframes ccInboxIn       { from{opacity:0;transform:translateY(-6px)} to{opacity:1;transform:translateY(0)} }
      `}</style>
    </div>
  );
}

const chipBtn = {
  border: `1px solid ${T.border}`, background: 'transparent', borderRadius: 20,
  padding: '4px 10px', fontSize: 10, color: T.sub, cursor: 'pointer',
  fontFamily: T.font, whiteSpace: 'nowrap',
};

const linkBtn = {
  background: 'none', border: 'none', padding: 0, cursor: 'pointer',
  color: T.blue, fontSize: 'inherit', fontFamily: T.font, textDecoration: 'underline',
};

function Skeletons({ n, h, cols = 1 }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))`,
      gap: 8, alignContent: 'start' }}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} style={{ height: h, borderRadius: 10, background: T.card,
          border: `1px solid ${T.border}`, animation: 'ccSkel 1.4s ease-in-out infinite' }} />
      ))}
    </div>
  );
}
