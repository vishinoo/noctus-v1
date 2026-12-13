/**
 * Standing Rules.
 *
 * The screen that makes an instruction verifiable. An owner who tells an agent
 * "never quote same-day" has to be able to see, without asking, that the rule
 * exists, what it governs, and when it took effect — otherwise the only
 * evidence is the agent's own claim that it will remember, which is worth
 * nothing and which the product has already been caught getting wrong.
 *
 * Every row therefore states three things and never fewer: the rule, the
 * skills it currently governs, and the moment it became active.
 *
 * `instanceId` scopes the panel to one skill: it filters to the rules that
 * govern that skill, and rules added here are scoped to it rather than to the
 * whole business. Omit it for the account-wide view.
 */
import React, { useState, useEffect } from 'react';
import api from '../lib/api.js';
import toast from 'react-hot-toast';
import { GT } from '../lib/theme.jsx';

function whenActive(iso) {
  if (!iso) return 'not active';
  const d = new Date(iso);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (sameDay) return `today at ${time}`;
  const yest = new Date(today); yest.setDate(today.getDate() - 1);
  if (d.toDateString() === yest.toDateString()) return `yesterday at ${time}`;
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${time}`;
}

export default function RulesPanel({ instanceId = null, skillTitle = null }) {
  const [rules,    setRules]    = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [draft,    setDraft]    = useState('');
  const [saving,   setSaving]   = useState(false);
  const [busyId,   setBusyId]   = useState(null);
  const [editing,  setEditing]  = useState(null);
  const [editText, setEditText] = useState('');

  useEffect(() => { load(); }, [instanceId]);

  async function load() {
    try {
      const { data } = await api.get('/rules');
      setRules(data.rules || []);
    } catch { toast.error('Could not load rules'); }
    finally { setLoading(false); }
  }

  // Scoped view shows the rules that actually bind this skill — both the
  // account-wide ones and the ones written for it. A rule that governs the
  // business governs this skill too, and hiding that would misrepresent what
  // the skill is operating under.
  const visible = instanceId
    ? rules.filter(r => r.scope?.kind === 'all' || r.scope?.instanceIds?.includes(instanceId))
    : rules;

  async function addRule(e) {
    e?.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setSaving(true);
    try {
      const { data } = await api.post('/rules', {
        text,
        scope: instanceId ? { kind: 'skills', instanceIds: [instanceId] } : { kind: 'all' },
      });
      setDraft('');
      await load();
      const n = data.rule?.appliesToCount ?? 0;
      toast.success(data.deduped
        ? 'Updated the rule you already had'
        : `Rule saved — governs ${n} skill${n === 1 ? '' : 's'}`);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not save rule');
    } finally { setSaving(false); }
  }

  async function patch(ruleId, body, okMsg) {
    setBusyId(ruleId);
    try {
      await api.patch(`/rules/${ruleId}`, body);
      await load();
      if (okMsg) toast.success(okMsg);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not update rule');
    } finally { setBusyId(null); setEditing(null); }
  }

  async function remove(ruleId) {
    if (!window.confirm('Delete this rule? The agents will stop following it immediately.')) return;
    setBusyId(ruleId);
    try {
      await api.delete(`/rules/${ruleId}`);
      setRules(prev => prev.filter(r => r.ruleId !== ruleId));
      toast.success('Rule deleted');
    } catch { toast.error('Could not delete rule'); }
    finally { setBusyId(null); }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* What this screen is for, in one line. */}
      <div>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--n-on-surface)' }}>Standing rules</div>
        <div style={{ fontSize: 11, color: GT.sub, marginTop: 3, lineHeight: 1.5 }}>
          {instanceId
            ? <>Rules {skillTitle ? <b style={{ color: 'var(--n-on-surface-70)' }}>{skillTitle}</b> : 'this skill'} must follow. They go into every run and override the task.</>
            : <>Instructions every agent is held to. They go into every run and override whatever the skill would otherwise do.</>}
        </div>
      </div>

      {/* Add */}
      <form onSubmit={addRule} style={{ display: 'flex', gap: 8 }}>
        <input
          value={draft}
          onChange={e => setDraft(e.target.value)}
          maxLength={400}
          placeholder={instanceId ? 'e.g. Never quote a job under $150' : 'e.g. Never promise same-day delivery'}
          aria-label="New standing rule"
          style={{
            flex: 1, padding: '9px 12px', borderRadius: 9, fontSize: 12,
            background: 'var(--n-card2)', border: `1px solid ${GT.glassLine}`,
            color: 'var(--n-text)', fontFamily: 'inherit', outline: 'none',
          }}
          onFocus={e => e.currentTarget.style.borderColor = 'var(--n-line-2)'}
          onBlur={e => e.currentTarget.style.borderColor = GT.glassLine}
        />
        <button type="submit" disabled={saving || !draft.trim()}
          style={{
            padding: '9px 16px', borderRadius: 9, border: 'none', fontSize: 12, fontWeight: 600,
            background: draft.trim() ? 'var(--n-cta-bg)' : 'var(--n-card2)',
            color: draft.trim() ? 'var(--n-cta-fg)' : GT.sub,
            cursor: draft.trim() && !saving ? 'pointer' : 'default', fontFamily: 'inherit',
          }}>
          {saving ? 'Saving…' : 'Add rule'}
        </button>
      </form>

      {/* List */}
      {loading ? (
        <div style={{ fontSize: 11, color: GT.sub, padding: '18px 0' }}>Loading…</div>
      ) : visible.length === 0 ? (
        <div style={{
          padding: '22px 16px', borderRadius: 10, textAlign: 'center',
          border: `1px dashed ${GT.glassLine}`, color: GT.sub, fontSize: 11.5, lineHeight: 1.6,
        }}>
          No rules yet.<br />
          Anything you tell an agent in chat about how the business must operate will show up here.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {visible.map(r => {
            const paused = r.status === 'paused';
            const busy   = busyId === r.ruleId;
            return (
              <div key={r.ruleId} style={{
                padding: '11px 13px', borderRadius: 10,
                background: 'var(--n-card2)', border: `1px solid ${GT.glassLine}`,
                opacity: busy ? 0.5 : paused ? 0.62 : 1, transition: 'opacity .15s',
              }}>
                {editing === r.ruleId ? (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      value={editText} autoFocus maxLength={400}
                      onChange={e => setEditText(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') patch(r.ruleId, { text: editText }, 'Rule updated');
                        if (e.key === 'Escape') setEditing(null);
                      }}
                      style={{
                        flex: 1, padding: '6px 9px', borderRadius: 7, fontSize: 12,
                        background: 'var(--n-bg)', border: '1px solid var(--n-line-2)',
                        color: 'var(--n-text)', fontFamily: 'inherit', outline: 'none',
                      }} />
                    <button onClick={() => patch(r.ruleId, { text: editText }, 'Rule updated')}
                      style={miniBtn(true)}>Save</button>
                    <button onClick={() => setEditing(null)} style={miniBtn(false)}>Cancel</button>
                  </div>
                ) : (
                  <div style={{ fontSize: 12.5, color: 'var(--n-on-surface)', lineHeight: 1.45 }}>
                    {r.text}
                  </div>
                )}

                {/* The receipt. This is the part that has to be true. */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 7, flexWrap: 'wrap' }}>
                  <span style={{
                    fontSize: 9.5, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase',
                    padding: '2px 6px', borderRadius: 4,
                    color: paused ? '#f59e0b' : '#6ee7a0',
                    background: paused ? 'rgba(245,158,11,0.12)' : 'rgba(110,231,160,0.12)',
                  }}>{paused ? 'Paused' : 'Active'}</span>

                  <span style={{ fontSize: 10, color: GT.sub }}>
                    {paused
                      ? 'not in force'
                      : <>Active since {whenActive(r.activeSince)}</>}
                  </span>

                  <span style={{ fontSize: 10, color: 'var(--n-on-surface-30)' }}>·</span>

                  <span style={{ fontSize: 10, color: GT.sub }}
                    title={r.appliesTo?.map(a => a.title).join(', ') || 'No skills installed yet'}>
                    {r.appliesToCount === 0
                      ? 'Governs nothing yet — no skills installed'
                      : r.appliesToCount <= 2
                        ? `Applies to ${r.appliesTo.map(a => a.title).join(' and ')}`
                        : `Applies to ${r.appliesTo[0].title} and ${r.appliesToCount - 1} more`}
                  </span>

                  {r.version > 1 && (
                    <span style={{ fontSize: 10, color: 'var(--n-on-surface-30)' }}
                      title={`Edited ${r.version - 1} time${r.version === 2 ? '' : 's'}`}>
                      · v{r.version}
                    </span>
                  )}
                  {r.source === 'chat' && (
                    <span style={{ fontSize: 10, color: 'var(--n-on-surface-30)' }}>· from chat</span>
                  )}

                  <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
                    <button onClick={() => { setEditing(r.ruleId); setEditText(r.text); }}
                      disabled={busy} style={miniBtn(false)}>Edit</button>
                    <button
                      onClick={() => patch(r.ruleId, { status: paused ? 'active' : 'paused' },
                        paused ? 'Rule back in force' : 'Rule paused')}
                      disabled={busy} style={miniBtn(false)}>{paused ? 'Resume' : 'Pause'}</button>
                    <button onClick={() => remove(r.ruleId)} disabled={busy}
                      style={{ ...miniBtn(false), color: '#f06060' }}>Delete</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function miniBtn(primary) {
  return {
    padding: '4px 9px', borderRadius: 6, fontSize: 10.5, fontWeight: 600,
    fontFamily: 'inherit', cursor: 'pointer',
    border: primary ? 'none' : `1px solid ${GT.glassLine}`,
    background: primary ? 'var(--n-cta-bg)' : 'transparent',
    color: primary ? 'var(--n-cta-fg)' : GT.sub,
  };
}
