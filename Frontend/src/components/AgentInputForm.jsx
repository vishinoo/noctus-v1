import React, { useState, useEffect } from 'react';

// Renders a form from a trigger node's config.inputSchema and calls onRun(values)
// when submitted. Values are remembered per agent instance (localStorage) so a
// recurring manual run doesn't start from a blank form every time.
export default function AgentInputForm({ schema, instanceId, onRun, running, disabled, disabledTitle, T }) {
  const storageKey = `agent-inputs:${instanceId}`;
  const [values, setValues] = useState({});
  const [error, setError] = useState(null);

  useEffect(() => {
    try {
      setValues(JSON.parse(localStorage.getItem(storageKey) || '{}'));
    } catch {
      setValues({});
    }
  }, [storageKey]);

  if (!schema || schema.length === 0) return null;

  function setField(key, val) {
    setValues(v => ({ ...v, [key]: val }));
    if (error) setError(null);
  }

  function handleSubmit() {
    const missing = schema.filter(f => f.required && !String(values[f.key] || '').trim());
    if (missing.length) {
      setError(`Fill in: ${missing.map(f => f.label || f.key).join(', ')}`);
      return;
    }
    try { localStorage.setItem(storageKey, JSON.stringify(values)); } catch { /* storage unavailable */ }
    onRun(values);
  }

  const inpStyle = { width: '100%', fontSize: 12, padding: '9px 11px', borderRadius: 8, background: 'var(--n-raised)', border: `1px solid ${T.border}`, color: T.text, outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' };
  const lblStyle = { display: 'block', fontSize: 10, fontWeight: 600, color: T.sub, marginBottom: 6, textTransform: 'uppercase', letterSpacing: '.03em' };

  return (
    <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: T.r, padding: T.pad, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: T.text }}>Input</div>
      {schema.map(f => (
        <div key={f.key}>
          <label style={lblStyle}>{f.label || f.key}{f.required && <span style={{ color: T.red }}> *</span>}</label>
          {f.type === 'textarea' ? (
            <textarea rows={3} value={values[f.key] || ''} onChange={e => setField(f.key, e.target.value)}
              placeholder={f.placeholder} style={{ ...inpStyle, resize: 'vertical' }} />
          ) : f.type === 'select' ? (
            <select value={values[f.key] || ''} onChange={e => setField(f.key, e.target.value)} style={inpStyle}>
              <option value="">Choose…</option>
              {(f.options || []).map(o => <option key={o} value={o}>{o}</option>)}
            </select>
          ) : (
            <input
              type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'url' ? 'url' : 'text'}
              value={values[f.key] || ''} onChange={e => setField(f.key, e.target.value)}
              placeholder={f.placeholder} style={inpStyle} />
          )}
        </div>
      ))}
      {error && <div style={{ fontSize: 10.5, color: T.red }}>{error}</div>}
      <button onClick={handleSubmit} disabled={running || disabled} title={disabled ? disabledTitle : undefined}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '9px 16px', borderRadius: 10,
          background: running || disabled ? 'var(--n-card2)' : 'var(--n-cta-bg)', color: running || disabled ? T.sub : 'var(--n-cta-fg)',
          border: 'none', fontSize: 12, fontWeight: 700, cursor: running || disabled ? 'default' : 'pointer', fontFamily: 'inherit' }}>
        {running
          ? <div style={{ width: 10, height: 10, border: '1.5px solid #444', borderTopColor: 'var(--n-ink-4)', borderRadius: '50%', animation: 'spin .7s linear infinite' }} />
          : <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>}
        {running ? 'Running…' : 'Run with these inputs'}
      </button>
    </div>
  );
}
