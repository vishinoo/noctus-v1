import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import api from '../lib/api.js';
import toast from 'react-hot-toast';
import { CAT_THEME, DEFAULT_THEME, AgentSvgIcon } from '../lib/agentIcons.jsx';
import { IntegrationIcon, IntegrationChip, INTEGRATION_DEFS } from '../lib/integrationIcons.jsx';
import { CardBrandMark, formatCardLabel } from '../lib/cardBrand.jsx';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';

// ── Integration badge metadata for confirm modal ──────────────────────────────
const BINDING_META = {
  email:              { label: 'Gmail',      color: '#4285F4', bg: 'rgba(66,133,244,0.12)',  paths: ['M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z', 'M22 6l-10 7L2 6'] },
  phone:              { label: 'Twilio',     color: '#F22F46', bg: 'rgba(242,47,70,0.12)',   paths: ['M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 9.81a19.79 19.79 0 01-3.07-8.72A2 2 0 012.18 1h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L6.91 8.15a16 16 0 006.94 6.94l1.51-1.52a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z'] },
  calendar:           { label: 'Calendar',   color: '#1A73E8', bg: 'rgba(26,115,232,0.12)',  paths: ['M8 2v4M16 2v4M3 10h18', 'M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z'] },
  slack:              { label: 'Slack',      color: '#9B59B6', bg: 'rgba(155,89,182,0.12)',  paths: ['M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z'] },
  crm:                { label: 'HubSpot',    color: '#FF7A59', bg: 'rgba(255,122,89,0.12)',  paths: ['M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2', 'M9 11a4 4 0 100-8 4 4 0 000 8z', 'M23 21v-2a4 4 0 00-3-3.87', 'M16 3.13a4 4 0 010 7.75'] },
  ecommerce_platform: { label: 'Shopify',    color: '#96BF48', bg: 'rgba(150,191,72,0.12)',  paths: ['M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z', 'M3 6h18', 'M16 10a4 4 0 01-8 0'] },
  knowledge_base:     { label: 'Knowledge',  color: '#6B7280', bg: 'rgba(107,114,128,0.12)', paths: ['M4 19.5A2.5 2.5 0 016.5 17H20', 'M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z'] },
  sheets:             { label: 'Sheets',     color: '#34A853', bg: 'rgba(52,168,83,0.12)',   paths: ['M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z', 'M14 2v6h6', 'M16 13H8', 'M16 17H8', 'M10 9H8'] },
  accounting:         { label: 'QuickBooks', color: '#2CA01C', bg: 'rgba(44,160,28,0.12)',   paths: ['M12 1v22', 'M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6'] },
  social_accounts:    { label: 'Social',     color: '#1DA1F2', bg: 'rgba(29,161,242,0.12)',  paths: ['M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8', 'M16 6l-4-4-4 4', 'M12 2v13'] },
  review_platforms:   { label: 'Reviews',    color: '#F59E0B', bg: 'rgba(245,158,11,0.12)',  paths: ['M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'] },
  content_source:     { label: 'Content',    color: '#8B5CF6', bg: 'rgba(139,92,246,0.12)',  paths: ['M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7', 'M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z'] },
  inventory_system:   { label: 'Inventory',  color: '#10B981', bg: 'rgba(16,185,129,0.12)',  paths: ['M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z', 'M3.27 6.96L12 12.01l8.73-5.05', 'M12 22.08V12'] },
  competitor_urls:    { label: 'Competitor', color: '#6366F1', bg: 'rgba(99,102,241,0.12)',  paths: ['M11 20A7 7 0 1111 6a7 7 0 000 14z', 'M21 21l-4.35-4.35'] },
  data_sources:       { label: 'Data',       color: '#3B82F6', bg: 'rgba(59,130,246,0.12)',  paths: ['M12 20h9', 'M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z'] },
  hr_system:          { label: 'HR',         color: '#EC4899', bg: 'rgba(236,72,153,0.12)',  paths: ['M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2', 'M9 11a4 4 0 100-8 4 4 0 000 8z'] },
};

// ── Compact topology layout for preview — ignores stored x/y coords ───────────
function computeCompactLayout(nodes, edges, NW, NH) {
  if (!nodes.length) return nodes;
  const inDeg = new Map(nodes.map(n => [n.id, 0]));
  const adj   = new Map(nodes.map(n => [n.id, []]));
  edges.forEach(e => {
    if (adj.has(e.from)) adj.get(e.from).push(e.to);
    if (inDeg.has(e.to)) inDeg.set(e.to, (inDeg.get(e.to) || 0) + 1);
  });
  const levels = new Map();
  const queue  = [];
  nodes.forEach(n => { if (!inDeg.get(n.id)) { queue.push(n.id); levels.set(n.id, 0); } });
  while (queue.length) {
    const id = queue.shift();
    const l  = levels.get(id);
    (adj.get(id) || []).forEach(nid => {
      const nl = l + 1;
      if (!levels.has(nid) || levels.get(nid) < nl) levels.set(nid, nl);
      inDeg.set(nid, inDeg.get(nid) - 1);
      if (inDeg.get(nid) <= 0) queue.push(nid);
    });
  }
  nodes.forEach(n => { if (!levels.has(n.id)) levels.set(n.id, 0); });
  const byLevel = {};
  nodes.forEach(n => { const l = levels.get(n.id); (byLevel[l] = byLevel[l] || []).push(n); });
  Object.values(byLevel).forEach(g => g.sort((a, b) => nodes.indexOf(a) - nodes.indexOf(b)));
  const X_STEP = NW + 70;
  const Y_STEP = NH + 52;
  return nodes.map(n => {
    const l     = levels.get(n.id);
    const group = byLevel[l];
    const idx   = group.indexOf(n);
    const count = group.length;
    const totalH = (count - 1) * Y_STEP;
    return { ...n, x: 30 + l * X_STEP, y: 40 + Math.max(0, (160 - totalH) / 2) + idx * Y_STEP };
  });
}

// ── Pan/zoom node canvas with grid background ─────────────────────────────────
function PanZoomViewer({ workflow }) {
  const containerRef = useRef();
  const dragRef = useRef(null);
  const [transform, setTransform] = useState({ x: 40, y: 40, scale: 0.85 });
  const [dragging, setDragging] = useState(false);

  const rawNodes = workflow?.nodes || [];
  const edges    = workflow?.edges || [];
  const NW = 130, NH = 40;
  const nodes = computeCompactLayout(rawNodes, edges, NW, NH);

  const xs = nodes.map(n => n.x);
  const ys = nodes.map(n => n.y);
  const minX = xs.length ? Math.min(...xs) - 40 : 0;
  const maxX = xs.length ? Math.max(...xs) + NW + 40 : 400;
  const minY = ys.length ? Math.min(...ys) - 40 : 0;
  const maxY = ys.length ? Math.max(...ys) + NH + 40 : 300;
  const svgW = maxX - minX, svgH = maxY - minY;

  // Auto-fit on mount
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !nodes.length) return;
    const { clientWidth: cw, clientHeight: ch } = el;
    const scale = Math.min(cw / svgW, ch / svgH, 1.2) * 0.82;
    setTransform({
      x: (cw - svgW * scale) / 2 - minX * scale,
      y: (ch - svgH * scale) / 2 - minY * scale,
      scale,
    });
  }, [nodes.length]);

  const handleMouseDown = e => {
    setDragging(true);
    dragRef.current = { sx: e.clientX - transform.x, sy: e.clientY - transform.y };
  };

  const handleMouseMove = e => {
    if (!dragging || !dragRef.current) return;
    setTransform(t => ({ ...t, x: e.clientX - dragRef.current.sx, y: e.clientY - dragRef.current.sy }));
  };

  const handleMouseUp = () => setDragging(false);

  const refit = () => {
    const el = containerRef.current;
    if (!el || !nodes.length) return;
    const { clientWidth: cw, clientHeight: ch } = el;
    const scale = Math.min(cw / svgW, ch / svgH, 1.2) * 0.82;
    setTransform({ x: (cw - svgW * scale) / 2 - minX * scale, y: (ch - svgH * scale) / 2 - minY * scale, scale });
  };

  const NC = { trigger: '#2e0a52', ai: '#0f1040', condition: '#3d1a00', action: '#002a16' };
  const NB = { trigger: '#7c3aed', ai: '#4f46e5', condition: '#d97706', action: '#059669' };
  const NT = { trigger: '#a855f7', ai: '#818cf8', condition: '#fbbf24', action: '#34d399' };
  const nodeMap = new Map(nodes.map(n => [n.id, n]));

  if (!nodes.length) {
    return (
      <div style={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#05050e', borderRadius: 12, border: '1px solid #0f0f1f' }}>
        <span style={{ fontSize: 12, color: '#2a2a3a' }}>No workflow defined</span>
      </div>
    );
  }

  return (
    <div ref={containerRef}
      style={{
        position: 'relative', height: 400, overflow: 'hidden', borderRadius: 12, border: '1px solid #0d0d1a',
        background: '#05050e',
        backgroundImage: 'linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
        cursor: dragging ? 'grabbing' : 'grab',
      }}
      onMouseDown={handleMouseDown} onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp} onMouseLeave={handleMouseUp}
    >
      <div style={{ position: 'absolute', transform: `translate(${transform.x}px,${transform.y}px) scale(${transform.scale})`, transformOrigin: '0 0', willChange: 'transform' }}>
        <svg width={svgW} height={svgH} viewBox={`${minX} ${minY} ${svgW} ${svgH}`} overflow="visible">
          {/* Edges */}
          {edges.map((e, i) => {
            const from = nodeMap.get(e.from), to = nodeMap.get(e.to);
            if (!from || !to) return null;
            const x1 = from.x + NW, y1 = from.y + NH / 2;
            const x2 = to.x,       y2 = to.y + NH / 2;
            const mx = (x1 + x2) / 2;
            return (
              <g key={i}>
                <path d={`M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`}
                  fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1.5" />
                <polygon points={`${x2},${y2} ${x2-7},${y2-4} ${x2-7},${y2+4}`} fill="rgba(255,255,255,0.18)" />
                {e.label && <text x={mx} y={(y1+y2)/2-5} textAnchor="middle" fontSize="10" fill="rgba(255,255,255,0.35)" fontFamily="system-ui,sans-serif">{e.label}</text>}
              </g>
            );
          })}
          {/* Nodes */}
          {nodes.map(n => (
            <g key={n.id}>
              <rect x={n.x} y={n.y} width={NW} height={NH} rx={7}
                fill={NC[n.type] || '#0a0a10'} stroke={NB[n.type] || '#1a1a2a'} strokeWidth="1.5" />
              {/* Type label top-left */}
              <text x={n.x + 9} y={n.y + 13} fontSize="7.5" fill={NT[n.type] || '#555'} fontFamily="system-ui,sans-serif" fontWeight="700" textTransform="uppercase">
                {(n.type || '').toUpperCase()}
              </text>
              {/* Node label centered */}
              <text x={n.x + NW / 2} y={n.y + NH / 2 + 7} textAnchor="middle" fontSize="11.5"
                fill="rgba(255,255,255,0.9)" fontFamily="-apple-system,system-ui,sans-serif" fontWeight="600">
                {n.label.length > 17 ? n.label.slice(0, 15) + '…' : n.label}
              </text>
            </g>
          ))}
        </svg>
      </div>

      {/* Zoom controls */}
      <div style={{ position: 'absolute', bottom: 12, right: 12, display: 'flex', flexDirection: 'column', gap: 3 }}>
        {[
          { icon: '+', fn: () => setTransform(t => ({ ...t, scale: Math.min(3, t.scale * 1.2) })) },
          { icon: '−', fn: () => setTransform(t => ({ ...t, scale: Math.max(0.2, t.scale * 0.8) })) },
          { icon: '⊙', fn: refit },
        ].map(b => (
          <button key={b.icon} onClick={b.fn}
            style={{ width: 26, height: 26, borderRadius: 6, background: 'rgba(5,5,14,0.9)', border: '1px solid #151528', color: '#444', cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            onMouseOver={e => { e.currentTarget.style.color='#fff'; e.currentTarget.style.borderColor='#2a2a3a'; }}
            onMouseOut={e => { e.currentTarget.style.color='#444'; e.currentTarget.style.borderColor='#151528'; }}>
            {b.icon}
          </button>
        ))}
      </div>
      <div style={{ position: 'absolute', bottom: 14, left: 14, fontSize: 10, color: '#1a1a28', fontFamily: 'monospace' }}>
        {Math.round(transform.scale * 100)}%
      </div>
    </div>
  );
}

// ── Confirm Transaction modal ─────────────────────────────────────────────────
function ConfirmModal({ agent, onClose, onConfirm, installing }) {
  const [stripeConnected, setStripeConnected] = useState(null);
  const [card, setCard] = useState(null);

  useEffect(() => {
    const h = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  useEffect(() => {
    api.get('/billing/status').then(r => {
      setStripeConnected(!!(r.data?.subscription?.hasPaymentMethod));
      setCard(r.data?.card || null);
    }).catch(() => setStripeConnected(false));
  }, []);

  async function connectStripe() {
    try {
      const { data } = await api.post('/billing/setup-card');
      if (data.url) window.location.href = data.url;
    } catch (err) { toast.error(err.response?.data?.error || 'Failed to start Stripe setup'); }
  }

  const bindings = agent.requiredBindings || [];

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 400 }} />
      <div style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 401, padding: 20, pointerEvents: 'none' }}>
        <div style={{ width: '100%', maxWidth: 340, background: 'linear-gradient(165deg, #16171f, #0a0a0e)', backdropFilter: 'blur(24px) saturate(150%)', WebkitBackdropFilter: 'blur(24px) saturate(150%)', borderRadius: 22, border: `1px solid ${GT.glassLine}`, boxShadow: '0 32px 80px rgba(0,0,0,0.85)', overflow: 'hidden', animation: 'modalIn 0.14s ease', pointerEvents: 'all' }}>
          {/* Title */}
          <div style={{ padding: '22px 24px 16px' }}>
            <div style={{ fontSize: 19, fontWeight: 700, marginBottom: 4 }}>Confirm Transaction</div>
            <div style={{ fontSize: 12, color: GT.sub }}>{agent.title}</div>
          </div>

          <div style={{ height: 1, background: GT.glassLine }} />

          {/* Charge */}
          <div style={{ padding: '16px 24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 9 }}>
              <span style={{ fontSize: 11, color: GT.sub, fontWeight: 600 }}>Estimated Charge (per usage)</span>
              <div style={{ width: 14, height: 14, borderRadius: '50%', border: `1px solid ${GT.glassLine}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, color: GT.sub }}>i</div>
            </div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>
              ${agent.price > 0 ? agent.price.toFixed(2) : '0.00'}
              <span style={{ fontSize: 13, fontWeight: 400, color: GT.sub }}> per 1 use</span>
            </div>
            {agent.price === 0 && <div style={{ fontSize: 11, color: '#4cd97a', marginTop: 4 }}>This agent is completely free to run</div>}
          </div>

          <div style={{ height: 1, background: GT.glassLine }} />

          {/* Connects */}
          {bindings.length > 0 && (
            <>
              <div style={{ padding: '14px 24px' }}>
                <div style={{ fontSize: 11, color: GT.sub, fontWeight: 600, marginBottom: 12 }}>Connects</div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {bindings.map(b => {
                    const def = INTEGRATION_DEFS[b];
                    const label = def?.label || BINDING_META[b]?.label || b;
                    return (
                      <div key={b} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
                        <IntegrationIcon type={b} size={42} />
                        <span style={{ fontSize: 9, color: GT.sub }}>{label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div style={{ height: 1, background: GT.glassLine }} />
            </>
          )}

          {/* Payment */}
          <div style={{ padding: '14px 24px' }}>
            <div style={{ fontSize: 11, color: GT.sub, fontWeight: 600, marginBottom: 12 }}>Payment</div>
            <div
              onClick={() => stripeConnected === false && connectStripe()}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px',
                borderRadius: 12, background: stripeConnected ? 'rgba(52,211,153,0.06)' : GT.glass,
                border: `1px solid ${stripeConnected ? 'rgba(52,211,153,0.18)' : GT.glassLine}`,
                cursor: stripeConnected ? 'default' : 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {card ? <CardBrandMark brand={card.brand} size={16} /> : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={stripeConnected === null ? 'rgba(255,255,255,0.3)' : stripeConnected ? '#34d399' : GT.sub} strokeWidth="1.8" strokeLinecap="round">
                    <rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>
                  </svg>
                )}
                <span style={{ fontSize: 12, color: stripeConnected === null ? GT.sub : stripeConnected ? '#34d399' : 'rgba(255,255,255,0.55)', fontWeight: 500 }}>
                  {card ? formatCardLabel(card) : stripeConnected === null ? 'Checking payment method…' : stripeConnected ? 'Payment method connected' : 'No payment method'}
                </span>
              </div>
              {stripeConnected === true && (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="2.5" strokeLinecap="round"><path d="M20 6L9 17l-5-5"/></svg>
              )}
              {stripeConnected === false && (
                <span style={{ fontSize: 10, color: '#5B8AFF', fontWeight: 600 }}>Connect →</span>
              )}
            </div>
          </div>

          <div style={{ height: 1, background: GT.glassLine }} />

          {/* Buttons */}
          <div style={{ display: 'flex', gap: 10, padding: '16px 24px' }}>
            <button onClick={onClose}
              style={{ flex: 1, padding: '13px', borderRadius: 14, border: `1px solid ${GT.glassLine}`, background: 'transparent', color: GT.sub, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.1s' }}
              onMouseOver={e => { e.currentTarget.style.background='rgba(255,255,255,0.06)'; e.currentTarget.style.color='#aaa'; }}
              onMouseOut={e => { e.currentTarget.style.background='transparent'; e.currentTarget.style.color=GT.sub; }}>
              Cancel
            </button>
            <button onClick={onConfirm} disabled={!!installing}
              style={{ flex: 2, padding: '13px', borderRadius: 14, border: 'none', background: installing ? '#1a1a2a' : 'linear-gradient(135deg, #7c3aed, #4f46e5)', color: installing ? 'rgba(255,255,255,0.3)' : '#fff', fontSize: 13, fontWeight: 700, cursor: installing ? 'not-allowed' : 'pointer', fontFamily: 'inherit', transition: 'opacity 0.15s' }}>
              {installing ? 'Installing…' : 'Confirm'}
            </button>
          </div>
        </div>
      </div>
      <style>{`@keyframes modalIn{from{opacity:0;transform:scale(0.95)}to{opacity:1;transform:scale(1)}}`}</style>
    </>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function MarketplaceAgentPage() {
  const { agentId } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();

  const [agent, setAgent]       = useState(state?.agent || null);
  const [loading, setLoading]   = useState(!state?.agent);
  const [installing, setInstalling] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    if (!agent) fetchAgent();
  }, [agentId]);

  async function fetchAgent() {
    try {
      const { data } = await api.get('/agents/marketplace');
      const found = data.agents.find(a => a.id === agentId);
      if (found) setAgent(found);
      else navigate('/discover');
    } catch { navigate('/discover'); }
    finally { setLoading(false); }
  }

  async function handleShare() {
    const url = `${window.location.origin}/share/agent/${agent.id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied — anyone can view this agent without logging in');
    } catch {
      toast(url, { icon: '🔗', duration: 8000 });
    }
  }

  async function handleConfirmInstall() {
    setInstalling(true);
    try {
      await api.post(`/agents/install/${agent.id}`);
      toast.success(`${agent.title} installed!`);
      setShowConfirm(false);
      navigate('/my-agents');
    } catch (err) {
      if (err.response?.status === 409) {
        toast('Already installed', { icon: '✓' });
        navigate('/my-agents');
      } else {
        toast.error('Install failed: ' + (err.response?.data?.error || err.message));
      }
    } finally { setInstalling(false); }
  }

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, background: BG_GRADIENT }}>
      <div style={{ width: 20, height: 20, border: '2px solid #1a1a1a', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  if (!agent) return null;

  const th = CAT_THEME[agent.category] || DEFAULT_THEME;
  const headerBg = `linear-gradient(${th.g})`;
  const rating = agent.rating ? Number(agent.rating).toFixed(1) : '4.8';

  return (
    <div className="page-in" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: BG_GRADIENT, position: 'relative' }}>
      <NightSky />
      {/* Back bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 18px', borderBottom: `1px solid ${GT.glassLine}`, flexShrink: 0, position: 'relative', zIndex: 1 }}>
        <button onClick={() => navigate('/discover')}
          style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: GT.sub, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', transition: 'color 0.15s' }}
          onMouseOver={e => e.currentTarget.style.color='#fff'} onMouseOut={e => e.currentTarget.style.color=GT.sub}>
          <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M13 16l-6-6 6-6"/></svg>
          Discover
        </button>
        <span style={{ color: '#1a1a1a', fontSize: 13 }}>›</span>
        <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.3)' }}>{agent.title}</span>
        <button onClick={handleShare}
          style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, padding: '6px 14px', borderRadius: 8, background: GT.glass, backdropFilter: 'blur(10px)', border: `1px solid ${GT.glassLine}`, color: GT.sub, cursor: 'pointer', fontFamily: 'inherit', transition: 'color 0.15s, border-color 0.15s' }}
          onMouseOver={e => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = GT.glassLineHover; }}
          onMouseOut={e => { e.currentTarget.style.color = GT.sub; e.currentTarget.style.borderColor = GT.glassLine; }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>
          Share
        </button>
      </div>

      {/* Scrollable body */}
      <div style={{ flex: 1, overflowY: 'auto', position: 'relative', zIndex: 1 }}>

        {/* ── Hero ──────────────────────────────────────────────────────── */}
        <div style={{ position: 'relative', height: 260, background: headerBg, overflow: 'hidden', flexShrink: 0 }}>
          {/* Large category watermark */}
          <svg style={{ position: 'absolute', right: -40, top: -40, opacity: 0.06 }}
            width="360" height="360" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="0.6" strokeLinecap="round" strokeLinejoin="round">
            <path d={th.p} />
          </svg>

          {/* Content */}
          <div style={{ position: 'relative', zIndex: 1, padding: '36px 40px', display: 'flex', flexDirection: 'column', height: '100%', boxSizing: 'border-box', justifyContent: 'flex-end' }}>
            {/* Top badges */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
              <span style={{ fontSize: 9, fontWeight: 700, padding: '4px 10px', borderRadius: 8, background: 'rgba(0,0,0,0.45)', color: 'rgba(255,255,255,0.55)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{agent.category}</span>
              <span style={{ fontSize: 10, fontWeight: 700, padding: '4px 10px', borderRadius: 8, background: 'rgba(0,0,0,0.45)', color: 'rgba(255,255,255,0.7)' }}>
                {agent.price > 0 ? `$${agent.price}/run` : 'Free'}
              </span>
              {agent.verified && <span style={{ fontSize: 9, fontWeight: 700, padding: '4px 10px', borderRadius: 8, background: 'rgba(92,211,122,0.15)', color: '#4cd97a', border: '1px solid rgba(76,217,122,0.3)' }}>✓ Verified</span>}
            </div>

            {/* Icon + title + hero install CTA */}
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 18 }}>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 18 }}>
                <div style={{ color: 'rgba(255,255,255,0.92)' }}>
                  <AgentSvgIcon agentId={agent.id} category={agent.category} size={44} />
                </div>
                <div>
                  <h1 style={{ fontSize: 28, fontWeight: 800, margin: '0 0 4px', letterSpacing: '-0.02em', lineHeight: 1.1 }}>{agent.title}</h1>
                  <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)' }}>by Noctus · ★ {rating}</div>
                </div>
              </div>
              <button onClick={() => setShowConfirm(true)} disabled={!!installing}
                style={{ flexShrink: 0, padding: '13px 30px', borderRadius: 14, border: 'none', background: 'rgba(255,255,255,0.92)', color: '#000', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', transition: 'background 0.15s,transform 0.1s' }}
                onMouseOver={e => { e.currentTarget.style.background='#fff'; e.currentTarget.style.transform='scale(1.02)'; }}
                onMouseOut={e => { e.currentTarget.style.background='rgba(255,255,255,0.92)'; e.currentTarget.style.transform='none'; }}>
                {agent.price > 0 ? `Install · $${agent.price}/run` : 'Install · Free'}
              </button>
            </div>
          </div>
        </div>

        {/* ── KPI strip ─────────────────────────────────────────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', borderBottom: `1px solid ${GT.glassLine}`, background: GT.glass, backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}>
          {[
            { v: (agent.installs || 0).toLocaleString(), l: 'Installs'    },
            { v: (agent.likes || 0).toLocaleString(),    l: 'Likes'       },
            { v: agent.timeSaved    || '—',              l: 'Time Saved'  },
            { v: agent.revenueImpact || (agent.price > 0 ? `$${agent.price}/run` : 'Free'), l: 'Revenue Impact' },
          ].map((k, i) => (
            <div key={i} style={{ padding: '18px 24px', borderRight: i < 3 ? `1px solid ${GT.glassLine}` : 'none' }}>
              <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 3 }}>{k.v}</div>
              <div style={{ fontSize: 10, color: GT.sub, textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 600 }}>{k.l}</div>
            </div>
          ))}
        </div>

        {/* ── About (readme-style) ──────────────────────────────────────── */}
        <div style={{ maxWidth: 760, padding: '40px 40px 0' }}>
          <h2 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 12px', letterSpacing: '-0.02em' }}>What it does</h2>
          <p style={{ fontSize: 13.5, color: 'rgba(255,255,255,0.6)', lineHeight: 1.75, margin: '0 0 24px' }}>{agent.description}</p>

          {agent.idealFor && (
            <>
              <h3 style={{ fontSize: 13, fontWeight: 700, margin: '0 0 8px', color: '#aaa' }}>Built for</h3>
              <p style={{ fontSize: 13, color: GT.sub, lineHeight: 1.6, margin: '0 0 24px' }}>{agent.idealFor}</p>
            </>
          )}

          {agent.tags?.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 32 }}>
              {agent.tags.map(t => <span key={t} style={{ fontSize: 11, padding: '4px 11px', borderRadius: 20, background: GT.glass, backdropFilter: 'blur(8px)', border: `1px solid ${GT.glassLine}`, color: GT.sub }}>#{t}</span>)}
            </div>
          )}

          {/* Required integrations */}
          {agent.requiredBindings?.length > 0 && (
            <>
              <h3 style={{ fontSize: 13, fontWeight: 700, margin: '0 0 12px', color: '#aaa' }}>Required to run</h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 32 }}>
                {agent.requiredBindings.map(b => {
                  const def = INTEGRATION_DEFS[b];
                  const label = def?.label || BINDING_META[b]?.label || b;
                  const color = def?.color || BINDING_META[b]?.color || '#555';
                  return (
                    <div key={b} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 14px 6px 6px', borderRadius: 20, background: `${color}14`, border: `1px solid ${color}22` }}>
                      <IntegrationIcon type={b} size={26} />
                      <span style={{ fontSize: 11, color: '#aaa', fontWeight: 500 }}>{label}</span>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* Billing info */}
          <div style={{ padding: '20px 22px', borderRadius: 14, background: GT.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${GT.glassLine}`, marginBottom: 40 }}>
            <h3 style={{ fontSize: 13, fontWeight: 700, margin: '0 0 10px', color: '#aaa' }}>Pricing</h3>
            <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 4 }}>
              {agent.price > 0 ? `$${agent.price.toFixed(2)}` : 'Free'}
              {agent.price > 0 && <span style={{ fontSize: 13, fontWeight: 400, color: GT.sub }}> per execution</span>}
            </div>
            {agent.price > 0 ? (
              <div style={{ fontSize: 12, color: GT.sub, lineHeight: 1.6 }}>
                ~${(agent.price * 100).toFixed(2)}/month at 100 runs · billed weekly to your payment method
              </div>
            ) : (
              <div style={{ fontSize: 12, color: '#4cd97a' }}>No cost — runs on Noctus compute at no charge</div>
            )}
          </div>
        </div>

        {/* ── Workflow canvas ──────────────────────────────────────────── */}
        <div style={{ padding: '0 24px 32px' }}>
          <div style={{ maxWidth: 760, margin: '0 auto 16px', padding: '0 16px' }}>
            <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, letterSpacing: '-0.01em' }}>Workflow</h2>
            <p style={{ fontSize: 12, color: GT.sub, marginTop: 4, marginBottom: 0 }}>Scroll to zoom · drag to pan</p>
          </div>
          <div style={{ maxWidth: 760, margin: '0 auto', padding: '0 16px' }}>
            <PanZoomViewer workflow={agent.workflow} />
          </div>
          {/* Node type legend */}
          <div style={{ display: 'flex', gap: 20, justifyContent: 'center', marginTop: 12 }}>
            {[['#7c3aed','Trigger'],['#4f46e5','AI'],['#d97706','Condition'],['#059669','Action']].map(([c,l]) => (
              <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, color: 'rgba(255,255,255,0.3)' }}>
                <div style={{ width: 8, height: 8, borderRadius: 2, background: c }} />
                {l}
              </div>
            ))}
          </div>
        </div>

        {/* ── Install CTA ──────────────────────────────────────────────── */}
        <div style={{ padding: '0 40px 48px' }}>
          <div style={{ maxWidth: 760, margin: '0 auto' }}>
            <div style={{ height: 1, background: GT.glassLine, marginBottom: 32 }} />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>Ready to install?</div>
                <div style={{ fontSize: 12, color: GT.sub }}>Installs in seconds · {agent.requiredBindings?.length ? 'connect integrations in Settings' : 'no integrations required'}</div>
              </div>
              <button onClick={() => setShowConfirm(true)} disabled={installing}
                style={{ padding: '14px 36px', borderRadius: 14, border: 'none', background: '#fff', color: '#000', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', transition: 'background 0.15s,transform 0.1s', flexShrink: 0 }}
                onMouseOver={e => { e.currentTarget.style.background='#e8e8e8'; e.currentTarget.style.transform='scale(1.02)'; }}
                onMouseOut={e => { e.currentTarget.style.background='#fff'; e.currentTarget.style.transform='none'; }}>
                Install Agent{agent.price > 0 ? ` — $${agent.price}/run` : ' — Free'}
              </button>
            </div>
          </div>
        </div>

      </div>

      {showConfirm && (
        <ConfirmModal
          agent={agent}
          onClose={() => setShowConfirm(false)}
          onConfirm={handleConfirmInstall}
          installing={installing}
        />
      )}

      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}
