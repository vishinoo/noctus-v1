import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import { GT as T } from '../lib/theme.jsx';

// The app-wide top bar. Lives in AppShell so every page gets the identical
// chrome from one place, rather than each page hand-rolling its own and
// drifting. Settings and Discover opt out (see AppShell).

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

// ── Inbox ─────────────────────────────────────────────────────────────────────
// A busy account generates hundreds of run records a day. Listing them raw
// makes the inbox useless — one chatty call agent would bury every approval.
const INBOX_MAX = 30;      // rows shown, after grouping
const GROUP_AT  = 5;       // repeats of the same agent+outcome before collapsing

function outcomeOf(entry) {
  if (entry.status === 'rejected') return 'rejected';
  return entry.success ? 'completed' : 'failed';
}

/**
 * Build the inbox: pending approvals first (each is its own decision and never
 * groups), then run activity collapsed per agent+outcome once it repeats.
 */
function buildInbox(approvals, activity) {
  const items = approvals.map(a => ({
    kind: 'approval', id: a.id, approvalId: a.id,
    instanceId: a.instanceId, title: a.agentTitle || 'Agent',
    detail: a.title || 'Needs your approval',
    at: a.createdAt, tone: 'amber', count: 1,
  }));

  const buckets = new Map();
  for (const entry of activity) {
    if (entry.status === 'running' || entry.status === 'awaiting_approval') continue;
    const outcome = outcomeOf(entry);
    const key = `${entry.instanceId}:${outcome}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(entry);
  }

  for (const [, runs] of buckets) {
    runs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    const first = runs[0];
    const outcome = outcomeOf(first);
    const tone = outcome === 'completed' ? 'green' : outcome === 'rejected' ? 'amber' : 'red';

    if (runs.length >= GROUP_AT) {
      // One row for the whole burst, stamped with the most recent run.
      const verb = outcome === 'completed' ? 'ran' : outcome === 'rejected' ? 'was stopped' : 'failed';
      items.push({
        kind: 'run', id: `${first.instanceId}-${outcome}-group`,
        instanceId: first.instanceId, title: first.agentTitle,
        detail: `${verb} ${runs.length} times`,
        at: first.timestamp, tone, count: runs.length, grouped: true,
      });
      continue;
    }
    for (const r of runs) {
      items.push({
        kind: 'run', id: r.id, instanceId: r.instanceId, title: r.agentTitle,
        detail: outcome === 'completed'
          ? `completed · ${r.stepsSucceeded || 0}/${r.stepsTotal || 0} steps`
          : outcome === 'rejected' ? 'stopped — you rejected it'
          : (r.error || 'run failed'),
        at: r.timestamp, tone, count: 1,
      });
    }
  }

  // Approvals outrank activity regardless of age — they're the only rows that
  // are actually blocking something.
  items.sort((a, b) => {
    if ((a.kind === 'approval') !== (b.kind === 'approval')) return a.kind === 'approval' ? -1 : 1;
    return new Date(b.at) - new Date(a.at);
  });
  return items.slice(0, INBOX_MAX);
}

const TONE = { amber: T.amber, red: T.red, green: T.green };

function InboxPanel({ items, onOpenApprovals, onOpenAgent, onClose }) {
  return (
    <div data-inbox style={{
      position: 'absolute', top: 40, right: 0, width: 380, zIndex: 40,
      maxHeight: 'min(460px, calc(100vh - 120px))',
      background: 'linear-gradient(180deg, #16171f, #0c0d12)',
      border: `1px solid ${T.glassLine}`, borderRadius: 14,
      boxShadow: '0 18px 50px rgba(0,0,0,0.6)',
      display: 'flex', flexDirection: 'column', overflow: 'hidden',
      animation: 'ccInboxIn 0.16s cubic-bezier(0.16,1,0.3,1)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px',
        borderBottom: `1px solid ${T.border}`, flexShrink: 0 }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: T.text, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Inbox</span>
        <span style={{ fontSize: 10, color: T.sub }}>{items.length ? `${items.length} recent` : ''}</span>
        <button onClick={onClose} style={{ marginLeft: 'auto', background: 'none', border: 'none',
          cursor: 'pointer', color: T.sub, padding: 2, lineHeight: 0 }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
        </button>
      </div>

      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '4px 0' }}>
        {items.length === 0 ? (
          <div style={{ fontSize: 11.5, color: T.sub, textAlign: 'center', padding: '30px 20px', lineHeight: 1.6 }}>
            Nothing new.<br />Approvals and run results land here.
          </div>
        ) : items.map(item => (
          <button key={item.id}
            onClick={() => item.kind === 'approval' ? onOpenApprovals() : onOpenAgent(item.instanceId)}
            style={{
              display: 'flex', alignItems: 'flex-start', gap: 9, width: '100%', textAlign: 'left',
              background: 'none', border: 'none', cursor: 'pointer', fontFamily: T.font,
              padding: '9px 14px', transition: 'background 0.12s',
            }}
            onMouseOver={e => e.currentTarget.style.background = 'rgba(255,255,255,0.04)'}
            onMouseOut={e => e.currentTarget.style.background = 'none'}
          >
            <span style={{ width: 6, height: 6, borderRadius: '50%', flexShrink: 0, marginTop: 5,
              background: TONE[item.tone] }} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: T.text, flex: 1, minWidth: 0,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</span>
                <span style={{ fontSize: 9.5, color: T.sub, flexShrink: 0, whiteSpace: 'nowrap' }}>{formatRelative(item.at)}</span>
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                <span style={{ fontSize: 10.5, color: T.sub, flex: 1, minWidth: 0,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.detail}</span>
                {item.grouped && (
                  <span style={{ fontSize: 8.5, fontWeight: 700, padding: '1px 5px', borderRadius: 8,
                    background: 'var(--n-lift-7)', color: T.sub, flexShrink: 0 }}>×{item.count}</span>
                )}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export default function AppHeader() {
  const [approvals, setApprovals] = useState([]);
  const [activity,  setActivity]  = useState([]);
  const [open,      setOpen]      = useState(false);
  const navigate = useNavigate();

  const load = useCallback(() => {
    api.get('/approvals').then(r => setApprovals(r.data.approvals || [])).catch(() => {});
    api.get('/workflow/activity?limit=60').then(r => setActivity(r.data.logs || [])).catch(() => {});
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const iv = setInterval(load, 30000);
    return () => clearInterval(iv);
  }, [load]);
  useEffect(() => {
    const onChange = () => load();
    window.addEventListener('noctus:agents-changed', onChange);
    return () => window.removeEventListener('noctus:agents-changed', onChange);
  }, [load]);

  const inbox = useMemo(() => buildInbox(approvals, activity), [approvals, activity]);

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '12px 20px', borderBottom: `1px solid ${T.border}`, flexShrink: 0,
      position: 'relative', zIndex: 20,
      background: 'var(--n-header)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' }}>
      {/* noctus_star is the alpha-channel mark — noctusg_logo2 bakes in an
          opaque tile that reads as a grey square against the bar. */}
      <button onClick={() => navigate('/home')} title="Home"
        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', lineHeight: 0 }}>
        <img src="/noctus_star.png" alt="Noctus"
          style={{ width: 22, height: 22, objectFit: 'contain', display: 'block',
            filter: 'var(--n-mark-invert)' }} />
      </button>

      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexShrink: 0, position: 'relative' }}>
        {/* An inbox tray, not a bell — the badge counts what's actually
            blocking you, which is approvals, not every row in here. */}
        <button
          onClick={() => setOpen(v => !v)}
          title={inbox.length ? `${inbox.length} in your inbox` : 'Inbox is empty'}
          style={{ position: 'relative', background: 'none', border: 'none', cursor: 'pointer',
            padding: 4, color: open || inbox.length ? T.text : T.sub, lineHeight: 0 }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 13h5l1.5 2.5h5L16 13h5" />
            <path d="M4.3 5.7 3 13v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4l-1.3-7.3A2 2 0 0 0 17.7 4H6.3a2 2 0 0 0-2 1.7z" />
          </svg>
          {approvals.length > 0 && (
            <span style={{ position: 'absolute', top: 0, right: 0, minWidth: 14, height: 14,
              padding: '0 3px', borderRadius: 7, background: T.amber,
              color: '#000', fontSize: 8.5, fontWeight: 800, display: 'flex',
              alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' }}>
              {approvals.length > 9 ? '9+' : approvals.length}
            </span>
          )}
        </button>
        {open && (
          <>
            {/* Click-anywhere-else to dismiss. */}
            <div style={{ position: 'fixed', inset: 0, zIndex: 30 }} onClick={() => setOpen(false)} />
            <InboxPanel
              items={inbox}
              onClose={() => setOpen(false)}
              // The approval drawer lives on Home; the query param is what lets
              // an approval row work from any page, not just from Home itself.
              onOpenApprovals={() => { setOpen(false); navigate('/home?approvals=1'); }}
              onOpenAgent={id => { setOpen(false); navigate(`/my-agents/${id}`); }}
            />
          </>
        )}
        <button onClick={() => navigate('/profile')} style={{
          background: 'none', border: 'none', cursor: 'pointer', padding: 0,
          fontSize: 11.5, color: T.sub, fontFamily: T.font, transition: 'color 0.15s',
        }}
          onMouseOver={e => e.currentTarget.style.color = T.text}
          onMouseOut={e => e.currentTarget.style.color = T.sub}
        >Account</button>
      </div>

      <style>{`@keyframes ccInboxIn { from{opacity:0;transform:translateY(-6px)} to{opacity:1;transform:translateY(0)} }`}</style>
    </div>
  );
}
