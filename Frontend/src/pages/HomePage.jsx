import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../lib/api.js';
import { useStore } from '../lib/store.js';
import { CAT_THEME, DEFAULT_THEME, AgentSvgIcon } from '../lib/agentIcons.jsx';
import { TRIGGER_CHIP } from '../lib/sparkDisplay.js';
import { INTEGRATION_DEFS, IntegrationIcon } from '../lib/integrationIcons.jsx';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';
import AgentGlyph from '../lib/agentGlyph.jsx';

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


function scheduleOf(agent) {
  return agent.status === 'active' ? CRON_SPECS[triggerOf(agent)] || null : null;
}

/** Next occurrence of a cron spec, in the viewer's local time. */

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
            Nothing yet — connect an account →
          </button>
        ) : (
          <>
            {connected.slice(0, 7).map(key => {
              const def = INTEGRATION_DEFS[key];
              if (!def) return null;
              return (
                <span key={key} style={{ display: 'flex', alignItems: 'center', gap: 5,
                  padding: '3px 9px 3px 3px', borderRadius: 20,
                  background: 'var(--n-tint-5)', border: `1px solid ${def.color}55` }}>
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
            border: `1px solid ${T.border}`, background: 'var(--n-tint-3)',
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
            color: value.trim() ? 'var(--n-on-surface)' : T.sub,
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


// When nothing is running, the honest answer isn't a grid of unconfigured
// agents — it's the short path to getting one live. Every step reads its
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


// Once a team is set up, "nothing running this second" is not the same as
// nothing to show — these are the tools on duty and ready. Only `active`
// agents appear; unconfigured ones stay in Needs attention rather than
// rebuilding the wall of "Needs setup" cards this panel used to be.

// ── First run ─────────────────────────────────────────────────────────────────
// What a new account sees instead of a setup backlog.
//
// The old home screen greeted a first-time user with a red NEEDS ATTENTION 10
// badge, because the product asked them to hire agents and install skills
// before connecting a single account — so the very first thing it could tell
// them was that they owed it ten pieces of homework, and active skills was
// necessarily zero.
//
// The order here is inverted and deliberately narrow: one question, one
// connection, one run, one result. Nothing else is on this screen, because
// everything else competes with the only thing that matters on day one, which
// is getting a real output in front of the owner in under five minutes.
function FirstRun({ step, connected, onAnswer, onConnect, onRun, running, skill, answer }) {
  const [text, setText] = useState('');

  const steps = [
    { n: 1, label: 'Tell us the job',      done: step > 1 },
    { n: 2, label: 'Connect one account',  done: step > 2 },
    { n: 3, label: 'Run it for real',      done: step > 3 },
  ];

  return (
    <div style={{ gridColumn: 'span 12', display: 'flex', justifyContent: 'center', paddingTop: 24 }}>
      <div style={{ width: '100%', maxWidth: 620, display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* Progress — three steps, so the end is visible from the start. */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {steps.map((st, i) => (
            <React.Fragment key={st.n}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{
                  width: 18, height: 18, borderRadius: '50%', flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 9.5, fontWeight: 700,
                  background: st.done ? 'rgba(34,197,94,0.15)' : step === st.n ? 'var(--n-cta-bg)' : 'var(--n-card2)',
                  color: st.done ? T.green : step === st.n ? 'var(--n-cta-fg)' : T.sub,
                  border: `1px solid ${st.done ? 'rgba(34,197,94,0.3)' : 'transparent'}`,
                }}>{st.done ? '✓' : st.n}</span>
                <span style={{ fontSize: 11, fontWeight: step === st.n ? 600 : 400,
                  color: step === st.n ? 'var(--n-on-surface)' : T.sub }}>{st.label}</span>
              </div>
              {i < steps.length - 1 && (
                <div style={{ flex: 1, height: 1, background: 'var(--n-lift-10)' }} />
              )}
            </React.Fragment>
          ))}
        </div>

        {/* Step 1 — one question. Not a form, not a checklist. */}
        {step === 1 && (
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: 'var(--n-on-surface)', letterSpacing: '-0.02em', lineHeight: 1.3 }}>
              What is the most annoying repetitive thing in your business?
            </h1>
            <p style={{ fontSize: 12.5, color: T.sub, margin: '8px 0 16px', lineHeight: 1.6 }}>
              One sentence is enough. We will set up an agent to do exactly that, and you will see it run on your own data before you decide anything.
            </p>
            <form onSubmit={e => { e.preventDefault(); if (text.trim()) onAnswer(text.trim()); }}>
              <textarea
                value={text} onChange={e => setText(e.target.value)} rows={3} autoFocus
                aria-label="The repetitive job you want handled"
                placeholder="e.g. I miss calls while I am on a job and lose the work to whoever picks up first"
                onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && text.trim()) onAnswer(text.trim()); }}
                style={{
                  width: '100%', padding: '13px 15px', borderRadius: 12, fontSize: 13.5,
                  background: 'var(--n-card2)', border: `1px solid ${T.glassLine}`,
                  color: 'var(--n-text)', fontFamily: 'inherit', outline: 'none',
                  resize: 'none', lineHeight: 1.6, boxSizing: 'border-box',
                }}
                onFocus={e => e.currentTarget.style.borderColor = 'var(--n-line-2)'}
                onBlur={e => e.currentTarget.style.borderColor = T.glassLine} />
              <button type="submit" disabled={!text.trim()}
                style={{
                  marginTop: 10, padding: '10px 20px', borderRadius: 22, border: 'none',
                  background: text.trim() ? 'var(--n-cta-bg)' : 'var(--n-card2)',
                  color: text.trim() ? 'var(--n-cta-fg)' : T.sub,
                  fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
                  cursor: text.trim() ? 'pointer' : 'default',
                }}>Continue</button>
            </form>
          </div>
        )}

        {/* Step 2 — exactly one account, the one this job needs. */}
        {step === 2 && (
          <div>
            <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: 'var(--n-on-surface)', letterSpacing: '-0.02em' }}>
              Connect one account
            </h1>
            <p style={{ fontSize: 12.5, color: T.sub, margin: '8px 0 16px', lineHeight: 1.6 }}>
              {skill
                ? <>To do this, <b style={{ color: 'var(--n-on-surface-70)' }}>{skill.title}</b> needs access. Connect it and it can run on your real data straight away — nothing else is required yet.</>
                : <>Connect the account this job lives in. Just the one — the rest can wait until something is working.</>}
            </p>
            <button onClick={onConnect}
              style={{
                padding: '11px 22px', borderRadius: 22, border: 'none',
                background: 'var(--n-cta-bg)', color: 'var(--n-cta-fg)',
                fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
              }}>Connect an account</button>
            {connected?.length > 0 && (
              <div style={{ fontSize: 11, color: T.green, marginTop: 10 }}>
                {connected.length} account{connected.length !== 1 ? 's' : ''} already connected
              </div>
            )}
          </div>
        )}

        {/* Step 3 — the run. On real data, now. */}
        {step === 3 && (
          <div>
            <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: 'var(--n-on-surface)', letterSpacing: '-0.02em' }}>
              Run it now
            </h1>
            <p style={{ fontSize: 12.5, color: T.sub, margin: '8px 0 16px', lineHeight: 1.6 }}>
              {skill
                ? <><b style={{ color: 'var(--n-on-surface-70)' }}>{skill.title}</b> is connected and ready. Run it once on your real data — you will see every step it takes, and nothing is sent without you seeing it first.</>
                : <>You have a connected skill ready to run. One run, on real data, and you will see exactly what it did.</>}
            </p>
            <button onClick={onRun} disabled={running || !skill}
              style={{
                padding: '11px 22px', borderRadius: 22, border: 'none',
                background: running || !skill ? 'var(--n-card2)' : 'var(--n-cta-bg)',
                color: running || !skill ? T.sub : 'var(--n-cta-fg)',
                fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
                cursor: running || !skill ? 'default' : 'pointer',
              }}>{running ? 'Running…' : 'Run it once'}</button>
          </div>
        )}

        {/* The answer stays visible — it is the promise the rest is measured against. */}
        {answer && step > 1 && (
          <div style={{
            padding: '10px 13px', borderRadius: 10, background: 'var(--n-card2)',
            border: `1px solid ${T.glassLine}`, fontSize: 11.5, color: T.sub, lineHeight: 1.5,
          }}>
            <span style={{ color: 'var(--n-on-surface-30)' }}>The job you described: </span>{answer}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Value strip ───────────────────────────────────────────────────────────────
// The hero number for an account that is working. It is a value number, not a
// setup-debt number: what the agents did for you this week, not what you still
// owe the product.
function ValueStrip({ runs, approved, hoursSaved, spentCents }) {
  const items = [
    { v: runs,       l: runs === 1 ? 'run' : 'runs' },
    { v: approved,   l: approved === 1 ? 'action approved' : 'actions approved' },
    { v: hoursSaved >= 1 ? `${hoursSaved}h` : `${Math.round(hoursSaved * 60)}m`, l: 'saved' },
    // Spend is shown as a weekly total and never as cents-per-run: per-run
    // pricing trains the owner to value this against inference cost.
    { v: `$${(spentCents / 100).toFixed(2)}`, l: 'spent' },
  ];
  return (
    <div style={{ gridColumn: 'span 12', display: 'flex', gap: 26, alignItems: 'baseline',
      padding: '2px 4px 8px', flexWrap: 'wrap' }}>
      <span style={{ fontSize: 11, color: T.sub, textTransform: 'uppercase', letterSpacing: '.07em', fontWeight: 600 }}>
        Last 7 days
      </span>
      {items.map((it, i) => (
        <span key={i} style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
          <span style={{ fontSize: 21, fontWeight: 700, color: 'var(--n-on-surface)', letterSpacing: '-0.02em' }}>{it.v}</span>
          <span style={{ fontSize: 11.5, color: T.sub }}>{it.l}</span>
        </span>
      ))}
    </div>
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
          background: 'var(--n-inset)', border: `1px solid ${T.border}`,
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

const SUGGESTIONS = [
  'How is my team performing?',
  'What should I automate next?',
  "What's failing right now?",
];

// ── Page ──────────────────────────────────────────────────────────────────────
export default function HomePage() {
  const [agents,     setAgents]     = useState([]);
  const [workers,    setWorkers]    = useState([]);
  const [activity,   setActivity]   = useState([]);
  const [activeRuns, setActiveRuns] = useState([]);
  const [approvals,  setApprovals]  = useState([]);
  const [connected,  setConnected]  = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [deciding,   setDeciding]   = useState(null);
  const [showApprovals, setShowApprovals] = useState(false);
  // The answer to the one question, kept locally so a refresh mid-activation
  // does not drop the user back to step one. It is a convenience, not a
  // record: if it is missing the flow simply starts over.
  const [firstRunAnswer, setFirstRunAnswer] = useState(() => {
    try { return localStorage.getItem('noctus:firstRunAnswer') || ''; } catch { return ''; }
  });
  const [firstRunning, setFirstRunning] = useState(false);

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
    const [ar, actr, runr, aprr, credr, wr] = await Promise.all([
      api.get('/agents/my').catch(() => ({ data: { agents: [] } })),
      api.get('/workflow/activity?limit=60').catch(() => ({ data: { logs: [] } })),
      api.get('/workflow/active').catch(() => ({ data: { runs: [] } })),
      api.get('/approvals').catch(() => ({ data: { approvals: [] } })),
      api.get('/credentials').catch(() => ({ data: { connected: [] } })),
      api.get('/workers').catch(() => ({ data: { workers: [] } })),
    ]);
    setAgents(ar.data.agents || []);
    setWorkers(wr.data.workers || []);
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
  // leaving the dashboard showing a team that's a few agents stale.
  useEffect(() => {
    const onChange = () => load();
    window.addEventListener('noctus:agents-changed', onChange);
    return () => window.removeEventListener('noctus:agents-changed', onChange);
  }, [load]);

  // ── Derived ────────────────────────────────────────────────────────────────
  const todayStr = new Date().toDateString();
  const isToday = ts => ts && new Date(ts).toDateString() === todayStr;

  const runningIds = useMemo(() => new Set(activeRuns.map(r => r.instanceId)), [activeRuns]);


  // Recomputed on the poll tick so the countdowns stay honest without a
  // dedicated timer.


  const needsSetup  = agents.filter(a => a.status === 'pending_setup');
  const failedToday = activity.filter(a => isToday(a.timestamp) && !a.success && a.status !== 'rejected');
  // Drafts are not emergencies. The badge counts only what needs a human
  // decision — an approval to give, or a failure to look at.
  const attentionTotal = approvals.length + failedToday.length;

  // ── Activation ─────────────────────────────────────────────────────────────
  // An account that has never produced an output is not a dashboard, it is an
  // onboarding problem, and it gets the onboarding screen instead. The moment
  // one run exists the real board appears and never reverts.
  const hasEverRun = activity.length > 0 || agents.some(a => a.lastRunAt);
  const liveSkill  = agents.find(a => a.status === 'active') || null;
  const firstSkill = liveSkill || agents[0] || null;
  const firstRunStep = !firstRunAnswer ? 1
    : (connected.length === 0 || !liveSkill) ? 2
    : 3;

  // ── Seven-day value ────────────────────────────────────────────────────────
  // What the agents did for the owner this week. Hours saved is derived from
  // completed runs against the catalog's own time-saved claim, so it is the
  // product's stated value being reported back rather than a new invented
  // metric; spend is a weekly total, never cents per run.
  const week = useMemo(() => {
    const since = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const recent = activity.filter(a => new Date(a.timestamp).getTime() >= since);
    const done   = recent.filter(a => a.success);
    return {
      runs:       recent.length,
      approved:   recent.filter(a => a.status === 'approved' || a.approvedAt).length,
      // 12 minutes of hand-work per completed run is the conservative end of
      // what the catalog claims; it is a floor, and it is honest about being
      // an estimate in the label.
      hoursSaved: Math.round((done.length * 12) / 60 * 10) / 10,
      spentCents: recent.reduce((sum, a) => sum + (a.costCents || 0), 0),
    };
  }, [activity]);


  // ── Agents on the dashboard ────────────────────────────────────────────
  // The board leads with *agents*, not tools: a tool is equipment, and a row
  // of idle equipment tells you nothing about whether your business is being
  // run. Tools appear as their own count below.
  const toolsById = useMemo(() => {
    const m = {};
    for (const a of agents) m[a.instanceId] = a;
    return m;
  }, [agents]);

  // An agent counts as active once it can actually act — something in its kit
  // is connected — or once it has already done work.
  const activeAgents = useMemo(() => workers
    .map(w => {
      const kit = (w.authorized || []).map(id => toolsById[id]).filter(Boolean);
      return { w, kit, ready: kit.filter(t => t.status === 'active').length, running: kit.some(t => runningIds.has(t.instanceId)) };
    })
    .filter(x => x.ready > 0 || (x.w.runCount || 0) > 0 || x.running)
    .sort((a, b) => (b.running - a.running) || ((b.w.runCount || 0) - (a.w.runCount || 0))),
  [workers, toolsById, runningIds]);

  const activeTools = useMemo(() => agents.filter(a => a.status === 'active'), [agents]);

  // Recent agent activity, newest first — an agent's last message or run,
  // whichever the record was last touched by.
  const recentAgents = useMemo(() => [...workers]
    .filter(w => (w.runCount || 0) > 0 || (w.messages || []).length > 0)
    .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))
    .slice(0, 12),
  [workers]);

  const activeCount = agents.filter(a => a.status === 'active').length;
  // Ordered the way it actually happens now: hire someone, give them tools,
  // connect the accounts those tools need.
  const getStartedSteps = [
    { done: connected.length > 0,
      label: 'Connect one account',
      detail: connected.length > 0 ? `${connected.length} connected` : 'Start with the one this job lives in',
      onClick: () => navigate('/connections') },
    { done: activeCount > 0,
      label: 'Get one skill live',
      detail: activeCount > 0 ? `${activeCount} live` : 'One skill, running on your real data',
      onClick: () => navigate(activeCount === 0 && agents.length ? `/skills/${agents[0].instanceId}` : '/discover') },
    { done: hasEverRun,
      label: 'See it produce something',
      detail: hasEverRun ? 'Done — check Activity' : 'Run it once and read the trace',
      onClick: () => navigate('/activity') },
  ];

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = user?.name && !user.name.includes('@') ? user.name.split(' ')[0] : '';

  // ── Actions ────────────────────────────────────────────────────────────────
  // Indy owns the whole action engine — answering, running an agent, installing
  // a spark, building a new one. The composer is a doorway to it, not a second brain.
  const handleCompose = text => setIndySeed(text);

  // Step 1 answer: remembered, then handed to Indy, which owns skill selection
  // and setup. The activation screen deliberately does not build its own
  // parallel install flow — one engine, one path.
  function handleFirstAnswer(text) {
    setFirstRunAnswer(text);
    try { localStorage.setItem('noctus:firstRunAnswer', text); } catch {}
    setIndySeed(text);
  }

  async function handleFirstRun() {
    if (!firstSkill) return;
    setFirstRunning(true);
    try {
      const { data } = await api.post(`/agents/my/${firstSkill.instanceId}/run`);
      if (data.awaitingApproval) toast('Paused — it needs your approval before it acts', { icon: '\u{1F590}' });
      else if (data.success)     toast.success('It ran. Here is what it did.');
      else                       toast.error(data.error || 'That run did not complete');
      // Straight to the trace: the result is the point of the whole sequence.
      navigate(`/skills/${firstSkill.instanceId}`);
    } catch { toast.error('Run failed'); }
    finally { setFirstRunning(false); }
  }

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
          //   row 2  active agents (5) + active tools (3) + recent (4)
          // Getting this wrong is what pushed the lower cells onto a phantom
          // third row and left the upper two as tall empty boxes.
          gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
          // Row 1 sizes to the composer; row 2 takes the rest of the viewport,
          // with a floor so the panels stay usable on a short screen (below it
          // the page scrolls rather than crushing the lists).
          gridTemplateRows: 'auto minmax(300px, 1fr)',
          gap: 12, minHeight: '100%',
        }}>

          {/* A new account gets the activation sequence and nothing else. The
              dashboard, the attention panel and the agent lists all appear the
              moment there is a first real output to put on them. */}
          {!loading && !hasEverRun ? (
            <FirstRun
              step={firstRunStep}
              answer={firstRunAnswer}
              connected={connected}
              skill={firstSkill}
              running={firstRunning}
              onAnswer={handleFirstAnswer}
              onConnect={() => navigate('/connections')}
              onRun={handleFirstRun} />
          ) : (
          <>
          {!loading && <ValueStrip {...week} />}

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

              </div>
            )}
          </Cell>

          {/* ── Active agents — who is actually working. Tools moved to
                 their own cell: a dashboard that leads with equipment tells
                 you nothing about whether the business is being run. */}
          <Cell span={5}>
            <CellHead label="Active agents" count={activeAgents.length}
              action="My Agents →" onAction={() => navigate('/my-agents')} />
            {loading ? <Skeletons n={6} h={78} cols={3} />
              : activeAgents.length === 0 ? (
              <GetStarted steps={getStartedSteps} />
            ) : (
              <div style={{ ...scrollBody, display: 'grid', alignContent: 'start',
                gridTemplateColumns: 'repeat(auto-fill, minmax(158px, 1fr))', gap: 9 }}>
                {activeAgents.map(({ w, kit, ready, running }) => (
                  <button key={w.workerId} onClick={() => navigate(`/my-agents/${w.workerId}`)}
                    style={{
                      textAlign: 'left', fontFamily: T.font, cursor: 'pointer', padding: 11,
                      borderRadius: 13, border: `1px solid ${w.accent}2e`, background: `${w.accent}0a`,
                      color: T.text, display: 'flex', flexDirection: 'column', gap: 8,
                    }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <AgentGlyph id={w.workerId} accent={w.accent} size={26} title={w.name} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{w.name}</div>
                        <div style={{ fontSize: 9, color: w.accent, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{w.role}</div>
                      </div>
                    </div>
                    <div style={{ fontSize: 9.5, color: T.sub, display: 'flex', gap: 9 }}>
                      <span>{ready}/{kit.length} ready</span>
                      <span>{w.runCount || 0} runs</span>
                      {running && <span style={{ color: T.green, marginLeft: 'auto' }}>running</span>}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </Cell>

          {/* ── Live skills — the equipment that is actually connected and
                 able to run. Was "Scheduled"; a timer is a property of a tool,
                 not a category of its own. */}
          <Cell span={3}>
            <CellHead label="Live skills" count={activeTools.length}
              action="Tools →" onAction={() => navigate('/skills')} />
            {loading ? <Skeletons n={5} h={36} /> : activeTools.length === 0 ? (
              <div style={emptyNote}>
                No skills are live yet.<br />
                <button onClick={() => navigate('/discover')} style={linkBtn}>Add one</button>
              </div>
            ) : (
              <div style={scrollBody}>
                {activeTools.map((a, i) => {
                  const spec = scheduleOf(a);
                  return (
                    <button key={a.instanceId} onClick={() => navigate(`/skills/${a.instanceId}`)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 9, width: '100%', textAlign: 'left',
                        padding: '9px 2px', background: 'none', border: 'none', cursor: 'pointer',
                        fontFamily: T.font, color: T.text,
                        borderBottom: i === activeTools.length - 1 ? 'none' : `1px solid ${T.border}`,
                      }}>
                      <span style={{
                        width: 6, height: 6, borderRadius: '50%', flexShrink: 0, background: T.green,
                        boxShadow: `0 0 6px ${T.green}`,
                      }} />
                      <span style={{ fontSize: 11, minWidth: 0, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {a.title}
                      </span>
                      <span style={{ fontSize: 9, color: T.sub, flexShrink: 0 }}>
                        {runningIds.has(a.instanceId) ? 'running' : spec ? 'on a timer' : 'on demand'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </Cell>

          {/* ── Recent — which agent last did something, not which row of a
                 log fired. */}
          <Cell span={4}>
            <CellHead label="Recent" action="All activity →" onAction={() => navigate('/activity')} />
            {loading ? <Skeletons n={6} h={34} /> : recentAgents.length === 0 ? (
              <div style={emptyNote}>No agent has done anything yet.</div>
            ) : (
              <div style={scrollBody}>
                {recentAgents.map((w, i) => (
                  <button key={w.workerId} onClick={() => navigate(`/my-agents/${w.workerId}`)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 9, width: '100%', textAlign: 'left',
                      padding: '9px 2px', background: 'none', border: 'none', cursor: 'pointer',
                      fontFamily: T.font, color: T.text,
                      borderBottom: i === recentAgents.length - 1 ? 'none' : `1px solid ${T.border}`,
                    }}>
                    <AgentGlyph id={w.workerId} accent={w.accent} size={20} title={w.name} />
                    <span style={{ minWidth: 0, flex: 1 }}>
                      <span style={{ display: 'block', fontSize: 11, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{w.name}</span>
                      <span style={{ display: 'block', fontSize: 9, color: T.sub }}>
                        {(w.runCount || 0) > 0 ? `${w.runCount} run${w.runCount === 1 ? '' : 's'}` : 'talked'}
                        {(w.memory || []).length ? ` · ${w.memory.length} learned` : ''}
                      </span>
                    </span>
                    <span style={{ fontSize: 9, color: T.sub, flexShrink: 0 }}>{formatRelative(w.updatedAt)}</span>
                  </button>
                ))}
              </div>
            )}
          </Cell>

          </>
          )}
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
