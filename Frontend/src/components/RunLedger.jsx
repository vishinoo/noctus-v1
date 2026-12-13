/**
 * Run ledger — the audit trail for a skill.
 *
 * Before this screen existed the only record of a run was a green tick and a
 * duration, which is enough to know something happened and not enough to let
 * anyone hand an agent write access to a customer inbox. A business about to
 * let software email its customers needs to be able to answer, after the fact:
 * what did it look at, what did it decide, what did it actually send, and
 * where did it stop.
 *
 * So every run expands into its full step trace, in execution order, including
 * the steps that were skipped and why — a skipped step is frequently the whole
 * explanation for a run that "succeeded" and did nothing.
 *
 * Deliberately no per-run cost here. Cents-per-run trains the owner to price
 * this product against inference, and the number is meaningless at the
 * granularity of one run; spend is reported as a weekly total on Home instead.
 */
import React, { useState } from 'react';
import { GT } from '../lib/theme.jsx';

const STATUS = {
  success:  { color: '#6ee7a0', label: 'Completed' },
  failed:   { color: '#ef4444', label: 'Failed' },
  rejected: { color: '#f59e0b', label: 'Stopped — you rejected it' },
  running:  { color: '#5B8AFF', label: 'Running' },
};

const STEP_STATUS = {
  success: { color: '#6ee7a0', glyph: '✓' },
  error:   { color: '#ef4444', glyph: '✕' },
  skipped: { color: 'var(--n-on-surface-30)', glyph: '—' },
};

function fmtTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString([], {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

function fmtDur(ms) {
  if (ms == null) return '';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

/** Render whatever a step returned as something a person can read. */
function stepOutput(step) {
  const o = step.output ?? step.result;
  if (o == null) return step.reason || null;
  if (typeof o === 'string') return o;
  if (typeof o === 'object') {
    // The fields worth surfacing first are the ones that describe an effect on
    // the outside world — what was sent, to whom — not the raw payload.
    const preferred = o.text ?? o.message ?? o.summary ?? o.note ?? o.body;
    if (typeof preferred === 'string') return preferred;
    try { return JSON.stringify(o, null, 2); } catch { return String(o); }
  }
  return String(o);
}

export default function RunLedger({ logs = [], loading = false }) {
  const [openId, setOpenId] = useState(null);

  if (loading) {
    return <div style={{ fontSize: 11, color: GT.sub, padding: '20px 0' }}>Loading run history…</div>;
  }

  if (!logs.length) {
    return (
      <div style={{
        padding: '30px 20px', borderRadius: 12, textAlign: 'center',
        border: `1px dashed ${GT.glassLine}`, color: GT.sub, fontSize: 12, lineHeight: 1.6,
      }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--n-on-surface)', marginBottom: 5 }}>
          Nothing has run yet
        </div>
        Once this skill runs, every step it takes is recorded here — what it read,<br />
        what it decided, and what it sent.
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {logs.map((log, i) => {
        const id     = log.id || log.executionId || i;
        const open   = openId === id;
        const st     = STATUS[log.status] || (log.success ? STATUS.success : STATUS.failed);
        const steps  = Array.isArray(log.steps) ? log.steps : [];
        const acted  = steps.filter(s => s.status === 'success').length;
        const skipped = steps.filter(s => s.status === 'skipped').length;

        return (
          <div key={id} style={{
            borderRadius: 10, background: 'var(--n-card2)',
            border: `1px solid ${GT.glassLine}`, overflow: 'hidden',
          }}>
            {/* Summary row — always answers "did it work and when" */}
            <button
              onClick={() => setOpenId(open ? null : id)}
              aria-expanded={open}
              style={{
                width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                padding: '11px 13px', background: 'none', border: 'none',
                cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left',
              }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: st.color, flexShrink: 0 }} />
              <span style={{ fontSize: 12, fontWeight: 600, color: st.color, flexShrink: 0 }}>{st.label}</span>
              <span style={{ fontSize: 11, color: GT.sub, flexShrink: 0 }}>{fmtTime(log.timestamp)}</span>
              <span style={{ fontSize: 11, color: 'var(--n-on-surface-30)', flexShrink: 0 }}>
                {acted} action{acted !== 1 ? 's' : ''}
                {skipped > 0 && ` · ${skipped} skipped`}
                {log.duration != null && ` · ${fmtDur(log.duration)}`}
              </span>
              <span style={{ marginLeft: 'auto', fontSize: 10, color: GT.sub, flexShrink: 0 }}>
                {open ? 'Hide trace' : 'Show trace'}
              </span>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke={GT.sub}
                strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
                style={{ flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .18s' }}>
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            {/* Trace */}
            {open && (
              <div style={{ borderTop: `1px solid ${GT.glassLine}`, padding: '4px 0' }}>
                {log.error && (
                  <div style={{
                    margin: '9px 13px', padding: '8px 10px', borderRadius: 7,
                    background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)',
                    fontSize: 11, color: '#f87171', lineHeight: 1.5,
                  }}>{log.error}</div>
                )}

                {steps.length === 0 ? (
                  <div style={{ padding: '12px 13px', fontSize: 11, color: GT.sub }}>
                    No step detail was recorded for this run.
                  </div>
                ) : steps.map((step, si) => {
                  const ss  = STEP_STATUS[step.status] || STEP_STATUS.skipped;
                  const out = stepOutput(step);
                  return (
                    <div key={step.nodeId || si} style={{
                      display: 'flex', gap: 9, padding: '8px 13px',
                      borderTop: si === 0 ? 'none' : '1px solid var(--n-lift-6)',
                    }}>
                      <span style={{
                        width: 15, flexShrink: 0, fontSize: 11, fontWeight: 700,
                        color: ss.color, lineHeight: 1.5, textAlign: 'center',
                      }} aria-hidden="true">{ss.glyph}</span>

                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--n-on-surface)' }}>
                            {step.label || step.nodeId}
                          </span>
                          {/* Screen readers get the status as a word, not a glyph. */}
                          <span style={{ fontSize: 10, color: ss.color }}>{step.status}</span>
                          {step.duration != null && (
                            <span style={{ fontSize: 10, color: 'var(--n-on-surface-30)' }}>{fmtDur(step.duration)}</span>
                          )}
                        </div>
                        {out && (
                          <div style={{
                            marginTop: 4, fontSize: 10.5, color: GT.sub, lineHeight: 1.5,
                            whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                            maxHeight: 150, overflowY: 'auto',
                            fontFamily: step.status === 'error' ? 'inherit' : undefined,
                          }}>{out}</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
