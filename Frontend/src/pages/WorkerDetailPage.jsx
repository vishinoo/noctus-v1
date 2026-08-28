/**
 * Agent detail — the surface you actually work through.
 *
 *   left  : chat. You prompt it; it answers and may run one of its workflows.
 *   right : knowledge (who it is, what it can reach) and outputs (what it did).
 *
 * Backend calls this entity a worker; the UI never does. See
 * Backend/data/workers.js for the naming split.
 */
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import toast from 'react-hot-toast';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';
import AgentGlyph from '../lib/agentGlyph.jsx';
import { CAT_THEME, DEFAULT_THEME, AgentSvgIcon } from '../lib/agentIcons.jsx';
import BindingIcon, { bindingLabel } from '../lib/bindingIcons.jsx';

// Outputs leads: what the agent has actually done is the thing you come back
// to check. Knowledge and Tools are reference; Integrations is the plumbing.
const RIGHT_TABS = ['Outputs', 'Knowledge', 'Tools', 'Integrations'];

export default function WorkerDetailPage() {
  const { workerId } = useParams();
  const navigate = useNavigate();

  const [worker, setWorker]       = useState(null);
  const [workflows, setWorkflows] = useState([]);
  const [outputs, setOutputs]     = useState([]);
  const [memory, setMemory]       = useState([]);
  const [loading, setLoading]     = useState(true);
  const [input, setInput]         = useState('');
  const [sending, setSending]     = useState(false);
  const [running, setRunning]     = useState(null);
  const [tab, setTab]             = useState('Outputs');
  // instanceIds whose authorization changed on the last refresh — they get the
  // highlight-and-slide treatment so a tool the agent just gained or lost is
  // visible rather than silently appearing in a list of twenty.
  const [changed, setChanged] = useState(() => new Set());
  const [connected, setConnected] = useState([]);
  const [installing, setInstalling] = useState(null);
  // agentIds the user has already answered on, so a resolved request stops
  // offering buttons instead of sitting there re-askable forever.
  const [resolved, setResolved] = useState(() => ({}));
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving]     = useState(false);
  const scrollRef = useRef(null);
  const prevAuthRef = useRef(null);

  useEffect(() => { load(); }, [workerId]);

  // Opening the Tools tab re-reads authorization, so the list is current when
  // you actually look at it — and a tool the agent gained since you opened the
  // page animates in rather than never showing up.
  useEffect(() => {
    if (tab === 'Tools' && prevAuthRef.current) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  // Pin to the newest message whenever the transcript grows or a send lands.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [worker?.messages?.length, sending]);

  async function load() {
    setLoading(true);
    try {
      const { data } = await api.get(`/workers/${workerId}`);
      setWorker(data.worker);
      setMemory(data.worker.memory || []);
      const next = data.workflows || [];
      setWorkflows(next);

      // First load establishes the baseline; only later refreshes animate, or
      // every tool would flash on arrival.
      const nowAuth = new Set(next.filter(w => w.authorized).map(w => w.instanceId));
      const before = prevAuthRef.current;
      if (before) {
        const diff = new Set([
          ...[...nowAuth].filter(id => !before.has(id)),
          ...[...before].filter(id => !nowAuth.has(id)),
        ]);
        if (diff.size) {
          setChanged(diff);
          // Clear so the highlight is a one-off, not a permanent state.
          setTimeout(() => setChanged(new Set()), 2200);
        }
      }
      prevAuthRef.current = nowAuth;
      const [out, creds] = await Promise.all([
        api.get(`/workers/${workerId}/outputs`).catch(() => ({ data: { outputs: [] } })),
        api.get('/credentials').catch(() => ({ data: { connected: [] } })),
      ]);
      setOutputs(out.data.outputs || []);
      setConnected(creds.data.connected || []);
    } catch {
      toast.error('Agent not found');
      navigate('/my-agents');
    } finally { setLoading(false); }
  }

  async function send() {
    const text = input.trim();
    if (!text || sending) return;
    setInput('');
    setSending(true);
    // Show the user's line immediately — waiting on the round trip to see your
    // own message makes the agent feel broken rather than thinking.
    setWorker(w => ({ ...w, messages: [...(w.messages || []), { role: 'user', content: text }] }));
    try {
      const { data } = await api.post(`/workers/${workerId}/chat`, { message: text });
      setWorker(w => ({ ...w, messages: data.messages }));
      // The agent may have quietly remembered something during that turn.
      if (data.memory) setMemory(data.memory);
    } catch (e) {
      toast.error(e.response?.data?.error || 'Could not reach the agent');
      setWorker(w => ({ ...w, messages: (w.messages || []).slice(0, -1) }));
      setInput(text);
    } finally { setSending(false); }
  }

  async function runTool(action) {
    setRunning(action.instanceId);
    try {
      await api.post(`/workers/${workerId}/run`, action);
      toast.success('Tool ran');
      const out = await api.get(`/workers/${workerId}/outputs`);
      setOutputs(out.data.outputs || []);
      // A run can change what the agent reaches for next; re-read so the Tools
      // tab reflects it (and animates) rather than going stale.
      load();
      setTab('Outputs');
    } catch (e) {
      toast.error(e.response?.data?.error || 'Run failed');
    } finally { setRunning(null); }
  }

  // Approving is what actually installs. The agent only ever proposes — this
  // adds to the user's account and costs money, so it needs a real click.
  async function approveInstall(action) {
    setInstalling(action.agentId);
    try {
      const { data } = await api.post(`/workers/${workerId}/install`, { agentId: action.agentId });
      setResolved(r => ({ ...r, [action.agentId]: 'approved' }));
      toast.success(data.alreadyInstalled ? 'Already installed — added to this agent' : `${data.instance.title} installed`);
      window.dispatchEvent(new CustomEvent('noctus:agents-changed'));
      await load();
      setTab('Tools');
    } catch (e) {
      toast.error(e.response?.data?.error || 'Install failed');
    } finally { setInstalling(null); }
  }

  async function save(patch) {
    setSaving(true);
    try {
      const { data } = await api.patch(`/workers/${workerId}`, patch);
      setWorker(w => ({ ...data.worker, messages: w.messages }));
      return true;
    } catch (e) {
      toast.error(e.response?.data?.error || 'Could not save');
      return false;
    } finally { setSaving(false); }
  }

  async function forgetEntry(memoryId) {
    const before = memory;
    setMemory(m => m.filter(x => x.id !== memoryId));
    try {
      await api.delete(`/workers/${workerId}/memory/${memoryId}`);
    } catch {
      setMemory(before);
      toast.error('Could not forget that');
    }
  }


  function denyInstall(action) {
    setResolved(r => ({ ...r, [action.agentId]: 'denied' }));
  }

  if (loading || !worker) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', background: BG_GRADIENT }}>
        <div style={{ width: 20, height: 20, border: '2px solid #1a1a1a', borderTopColor: 'var(--n-on-surface)', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
      </div>
    );
  }

  const authorized = workflows.filter(w => w.authorized);

  return (
    <div className="page-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', position: 'relative', background: BG_GRADIENT }}>
      <NightSky />

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '12px 18px', borderBottom: '1px solid #1a1a1a', flexShrink: 0, position: 'relative', zIndex: 1 }}>
        {/* Was a bare ‹ glyph with no padding — a 7x18px hit area you had to
            aim at. Real button, real target. */}
        <button onClick={() => navigate('/my-agents')} title="Back to My Agents" style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          width: 30, height: 30, borderRadius: 8, flexShrink: 0,
          background: 'transparent', border: '1px solid var(--n-lift-10)',
          color: GT.sub, cursor: 'pointer', fontFamily: 'inherit', padding: 0,
          transition: 'background 0.15s, color 0.15s',
        }}
          onMouseOver={e => { e.currentTarget.style.background = 'var(--n-lift-6)'; e.currentTarget.style.color = GT.text; }}
          onMouseOut={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = GT.sub; }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <div style={{
          width: 38, height: 38, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: `${worker.accent}14`, border: `1px solid ${worker.accent}38`, flexShrink: 0,
        }}>
          <AgentGlyph id={worker.workerId} accent={worker.accent} size={26} title={worker.name} />
        </div>
        {/* The name block is the handle for the detail drawer below. */}
        <button
          onClick={() => setExpanded(v => !v)}
          style={{
            minWidth: 0, textAlign: 'left', background: 'transparent', border: 'none',
            padding: '2px 6px', margin: '-2px -6px', borderRadius: 8, cursor: 'pointer',
            fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 8,
          }}
          onMouseOver={e => e.currentTarget.style.background = 'var(--n-lift-6)'}
          onMouseOut={e => e.currentTarget.style.background = 'transparent'}
        >
          <span style={{ minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: GT.text, letterSpacing: '-0.01em' }}>{worker.name}</span>
            <span style={{ display: 'block', fontSize: 11, color: GT.sub }}>
              {worker.role} · {authorized.length} tool{authorized.length === 1 ? '' : 's'}
            </span>
          </span>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={GT.sub} strokeWidth="2.2"
            strokeLinecap="round" strokeLinejoin="round"
            style={{ flexShrink: 0, transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      </div>

      {expanded && (
        <AgentDrawer
          worker={worker} toolCount={workflows.length} outputCount={outputs.length}
          saving={saving}
          onSave={async patch => { if (await save(patch)) toast.success('Saved'); }}
          onClose={() => setExpanded(false)}
        />
      )}

      <div style={{ flex: 1, display: 'flex', minHeight: 0, position: 'relative', zIndex: 1 }}>

        {/* ── Chat ── */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, borderRight: '1px solid #1a1a1a', background: 'transparent' }}>
          <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            {!(worker.messages || []).length && (
              <div style={{ margin: 'auto', textAlign: 'center', maxWidth: 340, color: GT.sub, fontSize: 12.5, lineHeight: 1.6 }}>
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
                  <AgentGlyph id={worker.workerId} accent={worker.accent} size={44} title={worker.name} />
                </div>
                <div style={{ color: GT.text, fontWeight: 600, fontSize: 13.5, marginBottom: 5 }}>{worker.objective}</div>
                Ask {worker.name} what it can do, or give it something to handle.
              </div>
            )}

            {(worker.messages || []).map((m, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
                <div style={{ maxWidth: '78%' }}>
                  <div style={{
                    padding: '9px 12px', borderRadius: 11, fontSize: 12.5, lineHeight: 1.55, whiteSpace: 'pre-wrap',
                    background: m.role === 'user' ? 'var(--n-lift-10)' : 'rgba(10,10,16,0.55)',
                    backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)',
                    border: '1px solid var(--n-lift-6)', color: GT.text,
                  }}>{m.content}</div>

                  {/* An action the agent proposed. It never fires on its own —
                      running a workflow can email customers and cost money. */}
                  {(m.actions || []).map((a, j) => {
                    if (a.type === 'request_install') {
                      return (
                        <InstallRequest
                          key={j} action={a} accent={worker.accent}
                          state={resolved[a.agentId]} busy={installing === a.agentId}
                          onApprove={() => approveInstall(a)} onDeny={() => denyInstall(a)}
                        />
                      );
                    }
                    const wf = workflows.find(w => w.instanceId === a.instanceId);
                    return (
                      <button
                        key={j}
                        disabled={running === a.instanceId}
                        onClick={() => runTool(a)}
                        style={{
                          marginTop: 6, fontSize: 11, fontWeight: 600, padding: '6px 11px', borderRadius: 8,
                          cursor: running === a.instanceId ? 'wait' : 'pointer', fontFamily: 'inherit',
                          border: `1px solid ${worker.accent}66`, background: `${worker.accent}1a`, color: GT.text,
                        }}
                      >
                        {running === a.instanceId ? 'Running…' : `▸ Run ${wf?.title || 'tool'}`}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {sending && (
              <div style={{ fontSize: 11.5, color: GT.sub, fontStyle: 'italic' }}>{worker.name} is thinking…</div>
            )}
          </div>

          <div style={{ padding: '10px 14px 14px', borderTop: '1px solid #1a1a1a', display: 'flex', gap: 8 }}>
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder={`Ask ${worker.name} to do something…`}
              style={{
                flex: 1, padding: '10px 13px', borderRadius: 10, fontSize: 12.5, fontFamily: 'inherit',
                background: 'var(--n-lift-2)', border: '1px solid var(--n-lift-10)', color: GT.text, outline: 'none',
              }}
            />
            <button onClick={send} disabled={sending || !input.trim()} style={{
              padding: '10px 15px', borderRadius: 10, fontSize: 12.5, fontWeight: 600, fontFamily: 'inherit',
              cursor: sending || !input.trim() ? 'default' : 'pointer', border: 'none',
              background: sending || !input.trim() ? 'var(--n-lift-6)' : worker.accent,
              color: sending || !input.trim() ? GT.sub : 'var(--n-on-brand)',
            }}>Send</button>
          </div>
        </div>

        {/* ── Knowledge / Outputs ── */}
        <div style={{ width: 326, flexShrink: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          {/* Four tabs in a 300px rail: they clipped at 11px/11px-padding, so
              the last one was unreachable. Tighter, and each shrinks evenly
              rather than the last one falling off the edge. */}
          <div style={{ display: 'flex', gap: 3, padding: '10px 10px 0', flexShrink: 0 }}>
            {RIGHT_TABS.map(t => (
              <button key={t} onClick={() => setTab(t)} style={{
                flex: 1, minWidth: 0, textAlign: 'center',
                fontSize: 10, fontWeight: 600, padding: '6px 4px', borderRadius: 7, cursor: 'pointer', fontFamily: 'inherit',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                border: '1px solid ' + (tab === t ? 'var(--n-lift-15)' : 'transparent'),
                background: tab === t ? 'var(--n-lift-6)' : 'transparent',
                color: tab === t ? GT.text : GT.sub,
              }}>{t}{t === 'Outputs' && outputs.length ? ` (${outputs.length})` : ''}</button>
            ))}
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
            {tab === 'Outputs' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {!outputs.length && (
                  <Box>
                    <div style={{ fontSize: 11.5, color: GT.sub, lineHeight: 1.6 }}>
                      Nothing run yet. Ask {worker.name} to do something and its results land here.
                    </div>
                  </Box>
                )}
                {outputs.map((o, i) => (
                  <Box key={i} accent={o.success === false ? '#ef4444' : worker.accent}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                      <AgentGlyph id={o.instanceId || o.workflowTitle} accent={worker.accent} size={20} title={o.workflowTitle} />
                      <div style={{ fontSize: 11.5, fontWeight: 600, color: GT.text, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {o.workflowTitle}
                      </div>
                    </div>
                    <div style={{ fontSize: 10, color: GT.sub, marginTop: 6 }}>
                      {o.status || (o.success === false ? 'failed' : 'ok')}
                      {o.timestamp ? ` · ${new Date(o.timestamp).toLocaleString()}` : ''}
                    </div>
                  </Box>
                ))}
              </div>

            ) : tab === 'Knowledge' ? (
              /* What the agent has picked up on the job, newest first. This
                 used to be a copy of its brief, which is now editable in the
                 header drawer where it belongs — repeating it here made
                 "knowledge" mean the same static text twice. */
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ fontSize: 9.5, fontWeight: 700, color: GT.sub, letterSpacing: '0.07em', textTransform: 'uppercase' }}>
                    Memory
                  </div>
                  {memory.length > 0 && (
                    <span style={{
                      fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 8,
                      background: `${worker.accent}1f`, color: worker.accent,
                    }}>{memory.length}</span>
                  )}
                </div>

                {!memory.length ? (
                  <Box>
                    <div style={{ fontSize: 11.5, color: GT.sub, lineHeight: 1.6 }}>
                      {worker.name} hasn't learned anything yet. Facts it picks up from your
                      conversations, tools it's given and jobs it runs all collect here.
                    </div>
                  </Box>
                ) : (
                  [...memory].reverse().map(m => (
                    <MemoryEntry
                      key={m.id} entry={m} accent={worker.accent}
                      onForget={() => forgetEntry(m.id)}
                    />
                  ))
                )}
              </div>

            ) : tab === 'Tools' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {!workflows.length ? (
                  <Box>
                    <div style={{ fontSize: 11.5, color: GT.sub, lineHeight: 1.6 }}>
                      No tools installed. Ask {worker.name} for something and it will
                      request the tools it needs.
                    </div>
                  </Box>
                ) : workflows.map(t => (
                  <ToolCard
                    key={t.instanceId} tool={t} accent={worker.accent}
                    inKit={t.authorized} flash={changed.has(t.instanceId)}
                  />
                ))}
              </div>

            ) : (
              /* Integrations — what the tools reach out to. Read-only here;
                 connecting happens on the Integrations page that owns it. */
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {(() => {
                  const needed = [...new Set(workflows.flatMap(w => w.requiredBindings || []))];
                  if (!needed.length) return (
                    <Box>
                      <div style={{ fontSize: 11.5, color: GT.sub, lineHeight: 1.6 }}>
                        None of this agent's tools need an outside account yet.
                      </div>
                    </Box>
                  );
                  return needed.map(key => {
                    const on = connected.includes(key);
                    return (
                      <Box key={key} accent={on ? '#22c55e' : null}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{
                            width: 30, height: 30, borderRadius: 9, flexShrink: 0,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            background: on ? 'rgba(34,197,94,0.12)' : 'var(--n-lift-6)',
                            border: `1px solid ${on ? 'rgba(34,197,94,0.3)' : 'var(--n-lift-10)'}`,
                            color: on ? '#22c55e' : GT.sub,
                          }}>
                            <BindingIcon binding={key} size={16} />
                          </div>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: 11.5, color: GT.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {bindingLabel(key)}
                            </div>
                            <div style={{ fontSize: 9.5, color: on ? '#22c55e' : GT.sub }}>
                              {on ? 'connected' : 'not connected'}
                            </div>
                          </div>
                          <span style={{
                            width: 7, height: 7, borderRadius: '50%', flexShrink: 0,
                            background: on ? '#22c55e' : 'var(--n-lift-15)',
                            boxShadow: on ? '0 0 7px rgba(34,197,94,0.6)' : 'none',
                          }} />
                        </div>
                      </Box>
                    );
                  });
                })()}
                <button onClick={() => navigate('/connections')} style={{
                  fontSize: 11.5, fontWeight: 600, padding: '8px 12px', borderRadius: 9, fontFamily: 'inherit',
                  border: '1px solid var(--n-lift-15)', background: 'transparent', color: GT.sub, cursor: 'pointer',
                }}>Manage integrations →</button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * The drawer under the header: what this agent is, what it has cost, and the
 * one field you actually change often — its name.
 */
function AgentDrawer({ worker, toolCount, outputCount, saving, onSave, onClose }) {
  const [draft, setDraft] = useState({
    name: worker.name, role: worker.role,
    objective: worker.objective, context: worker.context || '',
  });
  const dirty =
    draft.name.trim() !== worker.name ||
    draft.role.trim() !== worker.role ||
    draft.objective !== worker.objective ||
    draft.context !== (worker.context || '');

  const set = (k) => (e) => setDraft(d => ({ ...d, [k]: e.target.value }));

  return (
    <div style={{
      padding: '14px 18px 16px', borderBottom: '1px solid #1a1a1a', flexShrink: 0,
      position: 'relative', zIndex: 1, background: 'rgba(10,10,16,0.5)',
      backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
      animation: 'drawerDown 0.22s cubic-bezier(0.16,1,0.3,1)',
      // Two columns: the numbers stay narrow on the left, and the identity
      // fields take the width that used to sit empty on the right.
      display: 'grid', gridTemplateColumns: 'minmax(200px, 260px) minmax(0, 1fr)', gap: 18,
    }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <Metric label="Spent" value={`$${((worker.spentCents || 0) / 100).toFixed(2)}`} accent={worker.accent} />
          <Metric label="Runs" value={worker.runCount || 0} />
          <Metric label="Tools" value={toolCount} />
          <Metric label="Outputs" value={outputCount} />
        </div>
        <Metric label="Hired" value={worker.createdAt ? new Date(worker.createdAt).toLocaleDateString() : '—'} />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 9, minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9 }}>
          <DrawerField label="Name" value={draft.name} onChange={set('name')} maxLength={60} />
          <DrawerField label="Role" value={draft.role} onChange={set('role')} maxLength={60} />
        </div>
        <DrawerField label="Objective" value={draft.objective} onChange={set('objective')} rows={2} />
        <DrawerField label="Standing instructions" value={draft.context} onChange={set('context')} rows={3}
          placeholder="Anything this agent should always keep in mind." />

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button onClick={() => onSave({
            name: draft.name.trim(), role: draft.role.trim(),
            objective: draft.objective, context: draft.context,
          })} disabled={!dirty || saving} style={{
            padding: '8px 16px', borderRadius: 9, fontSize: 12, fontWeight: 600, fontFamily: 'inherit',
            border: 'none', cursor: !dirty || saving ? 'default' : 'pointer',
            background: !dirty || saving ? 'var(--n-lift-6)' : worker.accent,
            color: !dirty || saving ? GT.sub : 'var(--n-on-brand)',
          }}>{saving ? 'Saving…' : 'Save changes'}</button>
          {dirty && !saving && (
            <button onClick={() => setDraft({ name: worker.name, role: worker.role, objective: worker.objective, context: worker.context || '' })}
              style={{
                padding: '8px 12px', borderRadius: 9, fontSize: 11.5, fontFamily: 'inherit',
                border: '1px solid var(--n-lift-10)', background: 'transparent', color: GT.sub, cursor: 'pointer',
              }}>Discard</button>
          )}
          <button onClick={onClose} style={{
            marginLeft: 'auto', padding: '8px 12px', borderRadius: 9, fontSize: 11.5,
            fontFamily: 'inherit', border: '1px solid var(--n-lift-10)',
            background: 'transparent', color: GT.sub, cursor: 'pointer',
          }}>Close</button>
        </div>
      </div>
    </div>
  );
}

/** A labelled input inside the drawer. One line or several, same shell. */
function DrawerField({ label, value, onChange, rows, maxLength, placeholder }) {
  const shared = {
    width: '100%', boxSizing: 'border-box', padding: '7px 10px', borderRadius: 8,
    fontSize: 12, lineHeight: 1.5, fontFamily: 'inherit', background: 'var(--n-lift-2)',
    border: '1px solid var(--n-lift-10)', color: GT.text, outline: 'none',
  };
  return (
    <label style={{ display: 'block', minWidth: 0 }}>
      <span style={{
        display: 'block', fontSize: 9, fontWeight: 700, color: GT.sub,
        letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: 4,
      }}>{label}</span>
      {rows ? (
        <textarea value={value} rows={rows} placeholder={placeholder} onChange={onChange}
          style={{ ...shared, resize: 'vertical' }} />
      ) : (
        <input value={value} maxLength={maxLength} placeholder={placeholder} onChange={onChange} style={shared} />
      )}
    </label>
  );
}

function Metric({ label, value, accent }) {
  return (
    <div style={{
      padding: '8px 12px', borderRadius: 10, minWidth: 78,
      border: `1px solid ${accent ? `${accent}30` : 'var(--n-lift-8)'}`,
      background: accent ? `${accent}0d` : 'var(--n-lift-2)',
    }}>
      <div style={{ fontSize: 9, fontWeight: 700, color: GT.sub, letterSpacing: '0.07em', textTransform: 'uppercase' }}>{label}</div>
      <div style={{ fontSize: 14, fontWeight: 700, color: accent || GT.text, marginTop: 3, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
    </div>
  );
}

/**
 * The agent asking to install something. Deliberately a two-button decision
 * rather than a single "do it" — installing adds to the account and costs
 * money, so declining has to be exactly as easy as approving.
 */
function InstallRequest({ action, accent, state, busy, onApprove, onDeny }) {
  const decided = state === 'approved' || state === 'denied';
  return (
    <div style={{
      marginTop: 7, padding: '10px 12px', borderRadius: 10,
      border: `1px solid ${decided ? 'var(--n-lift-10)' : `${accent}55`}`,
      background: decided ? 'transparent' : `${accent}12`,
      opacity: decided ? 0.6 : 1, transition: 'opacity 0.2s, background 0.2s',
    }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: accent, letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 5 }}>
        Wants to install a tool
      </div>
      <div style={{ fontSize: 12, color: GT.text, lineHeight: 1.5 }}>{action.reason || 'It needs this to do the job.'}</div>
      <div style={{ fontSize: 10.5, color: GT.sub, marginTop: 3, fontFamily: 'ui-monospace, monospace' }}>{action.agentId}</div>

      {decided ? (
        <div style={{ fontSize: 11, color: GT.sub, marginTop: 8 }}>
          {state === 'approved' ? 'Approved — installed and added to this agent.' : 'Declined.'}
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 7, marginTop: 10 }}>
          <button onClick={onApprove} disabled={busy} style={{
            fontSize: 11.5, fontWeight: 600, padding: '6px 14px', borderRadius: 8, fontFamily: 'inherit',
            border: 'none', cursor: busy ? 'wait' : 'pointer', background: accent, color: 'var(--n-on-brand)',
          }}>{busy ? 'Installing…' : 'Approve'}</button>
          <button onClick={onDeny} disabled={busy} style={{
            fontSize: 11.5, fontWeight: 600, padding: '6px 14px', borderRadius: 8, fontFamily: 'inherit',
            border: '1px solid var(--n-lift-15)', cursor: 'pointer', background: 'transparent', color: GT.sub,
          }}>Decline</button>
        </div>
      )}
    </div>
  );
}

/**
 * One panel object. Everything in the right rail is a box so the four tabs
 * read as the same kind of surface rather than four different layouts.
 */
const MEMORY_SOURCE = {
  chat:    { label: 'told',       color: '#5B8AFF' },
  run:     { label: 'from a run', color: '#22c55e' },
  install: { label: 'new tool',   color: '#a78bfa' },
};

/** One thing the agent learned, where it came from, and a way to undo it. */
function MemoryEntry({ entry, onForget }) {
  const src = MEMORY_SOURCE[entry.source] || MEMORY_SOURCE.chat;
  return (
    <div className="tool-row" style={{
      padding: '10px 11px', borderRadius: 11,
      border: '1px solid var(--n-lift-8)', background: 'var(--n-lift-2)',
      display: 'flex', flexDirection: 'column', gap: 7,
    }}>
      <div style={{ fontSize: 11.5, color: GT.text, lineHeight: 1.55 }}>{entry.text}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 9.5 }}>
        <span style={{ color: src.color, fontWeight: 600 }}>{src.label}</span>
        <span style={{ color: 'var(--n-on-surface-30)' }}>
          {entry.at ? new Date(entry.at).toLocaleDateString() : ''}
        </span>
        <button onClick={onForget} title="Forget this" style={{
          marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer',
          color: 'var(--n-on-surface-30)', fontFamily: 'inherit', fontSize: 9.5, padding: 0,
        }}
          onMouseOver={e => e.currentTarget.style.color = '#f06060'}
          onMouseOut={e => e.currentTarget.style.color = 'var(--n-on-surface-30)'}
        >Forget</button>
      </div>
    </div>
  );
}

function Box({ label, accent, children }) {
  return (
    <div style={{
      padding: '11px 12px', borderRadius: 12,
      border: `1px solid ${accent ? `${accent}2e` : 'var(--n-lift-8)'}`,
      background: accent ? `${accent}0a` : 'var(--n-lift-2)',
    }}>
      {label && (
        <div style={{
          fontSize: 9.5, fontWeight: 700, color: accent || GT.sub, letterSpacing: '0.07em',
          textTransform: 'uppercase', marginBottom: 7,
        }}>{label}</div>
      )}
      {children}
    </div>
  );
}

/**
 * A tool as a card, matching the agent cards on My Agents — same glyph, same
 * radius, same accent treatment. `inKit` marks the ones this agent reaches for
 * by default; it can run any of them, so this is emphasis, not a lock.
 */
function ToolCard({ tool, accent, inKit, flash }) {
  // Same icon and category colouring the Tools page uses, so a tool looks like
  // a tool everywhere. It used to borrow the agent glyph here, which is why
  // tools read as if they were other agents.
  const th = CAT_THEME[tool.category] || DEFAULT_THEME;
  return (
    <div className={flash ? 'tool-row tool-row-new' : 'tool-row'} style={{
      borderRadius: 12, overflow: 'hidden',
      border: `1px solid ${inKit ? `${accent}33` : 'var(--n-lift-8)'}`,
      background: inKit ? `${accent}0d` : 'var(--n-lift-2)',
    }}>
      {/* The category stripe the tool cards carry elsewhere. */}
      <div style={{ height: 3, background: `linear-gradient(${th.g})` }} />
      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 9 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 34, height: 34, borderRadius: 10, flexShrink: 0,
            background: `linear-gradient(${th.g})`, color: 'var(--n-on-brand)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <AgentSvgIcon agentId={tool.agentId} category={tool.category} size={17} />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: GT.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {tool.title}
            </div>
            <div style={{ fontSize: 9.5, color: GT.sub, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{tool.category}</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 9.5 }}>
          {inKit && (
            <span style={{ color: accent, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase' }}>In its kit</span>
          )}
          <span style={{ marginLeft: 'auto', color: tool.status === 'active' ? '#22c55e' : 'var(--n-on-surface-30)' }}>
            {tool.status === 'active' ? 'ready' : 'needs setup'}
          </span>
        </div>
      </div>
    </div>
  );
}
