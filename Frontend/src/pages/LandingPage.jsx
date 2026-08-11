import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';

const T = {
  bg: '#050505',
  panel: '#0a0a0a',
  border: '#1e1e1e',
  border2: '#282828',
  txt: '#fafafa',
  dim: 'rgba(250,250,250,0.55)',
  faint: 'rgba(250,250,250,0.22)',
  ghost: 'rgba(255,255,255,0.06)',
  blue: '#5b8aff',
  purple: '#a78bfa',
  green: '#4ade80',
  amber: '#e8b44c',
};

export default function LandingPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) navigate('/home', { replace: true });
      else setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (loading) return;
    const fn = () => setScrolled(window.scrollY > 16);
    window.addEventListener('scroll', fn, { passive: true });
    return () => window.removeEventListener('scroll', fn);
  }, [loading]);

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#000' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
        <img src="/Noctus_logo.png" alt="Noctus" style={{ width: 48, height: 48, objectFit: 'contain' }} />
        <div style={{ width: 16, height: 16, border: '2px solid #1a1a1a', borderTopColor: '#fff', borderRadius: '50%', animation: 'lp-spin 0.7s linear infinite' }} />
        <style>{`@keyframes lp-spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    </div>
  );

  return (
    <div style={{ background: T.bg, color: T.txt, minHeight: '100vh', fontFamily: "'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif", WebkitFontSmoothing: 'antialiased', letterSpacing: '-0.011em', overflowX: 'hidden' }}>
      <style>{`
        @keyframes lp-spin { to { transform: rotate(360deg) } }
        @keyframes lp-fu { from { opacity: 0; transform: translateY(20px) } to { opacity: 1; transform: translateY(0) } }
        @keyframes lp-pdot { 0%,100% { opacity: 1 } 50% { opacity: 0.35 } }
        @keyframes lp-flow { 0% { stroke-dashoffset: 120 } 100% { stroke-dashoffset: 0 } }
        @keyframes lp-glow { 0%,100% { opacity: 0.55 } 50% { opacity: 1 } }
        @keyframes lp-orb { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-6px) } }
        .lp-a1 { animation: lp-fu 0.65s cubic-bezier(0.2,0.8,0.3,1) 0.1s both }
        .lp-a2 { animation: lp-fu 0.65s cubic-bezier(0.2,0.8,0.3,1) 0.22s both }
        .lp-a3 { animation: lp-fu 0.65s cubic-bezier(0.2,0.8,0.3,1) 0.36s both }
        .lp-a4 { animation: lp-fu 0.65s cubic-bezier(0.2,0.8,0.3,1) 0.5s both }
        .lp-a5 { animation: lp-fu 0.65s cubic-bezier(0.2,0.8,0.3,1) 0.64s both }
        .lp-a6 { animation: lp-fu 0.65s cubic-bezier(0.2,0.8,0.3,1) 0.8s both }
        .lp-a7 { animation: lp-fu 0.65s cubic-bezier(0.2,0.8,0.3,1) 1.0s both }
        .lp-btn { transition: transform 0.15s, box-shadow 0.2s !important; cursor: pointer; }
        .lp-btn:hover { transform: translateY(-1px) !important; }
        .lp-primary:hover { box-shadow: 0 8px 32px rgba(255,255,255,0.22) !important; }
        .lp-ghost-btn:hover { background: rgba(255,255,255,0.09) !important; color: rgba(250,250,250,0.8) !important; }
        .lp-nav-link:hover { color: #fafafa !important; }
        .lp-flow-line { stroke-dasharray: 120; animation: lp-flow 1.4s cubic-bezier(0.4,0,0.2,1) forwards; }
        .lp-flow-line-2 { stroke-dasharray: 120; animation: lp-flow 1.4s cubic-bezier(0.4,0,0.2,1) 0.15s forwards; }
        .lp-flow-line-3 { stroke-dasharray: 120; animation: lp-flow 1.4s cubic-bezier(0.4,0,0.2,1) 0.3s forwards; }
        .lp-flow-line-4 { stroke-dasharray: 120; animation: lp-flow 1.4s cubic-bezier(0.4,0,0.2,1) 0.45s forwards; }
        .lp-node-glow { animation: lp-glow 3s ease-in-out infinite; }
        .lp-orb { animation: lp-orb 4s ease-in-out infinite; }
      `}</style>

      {/* Ambient glow + grid */}
      <div style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none', overflow: 'hidden' }}>
        <div style={{
          position: 'absolute', top: '-28vh', left: '50%', transform: 'translateX(-50%)',
          width: '110vw', height: '80vh',
          background: 'radial-gradient(ellipse 55% 60% at 50% 50%, rgba(91,138,255,0.065) 0%, rgba(167,139,250,0.04) 45%, transparent 70%)',
        }} />
        <div style={{
          position: 'absolute', inset: 0,
          backgroundImage: `linear-gradient(rgba(255,255,255,0.022) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.022) 1px, transparent 1px)`,
          backgroundSize: '56px 56px',
          WebkitMaskImage: 'radial-gradient(ellipse 80% 55% at 50% 8%, #000 10%, transparent 72%)',
          maskImage: 'radial-gradient(ellipse 80% 55% at 50% 8%, #000 10%, transparent 72%)',
        }} />
      </div>

      {/* Nav */}
      <nav style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 clamp(20px,4vw,48px)', height: 62,
        background: scrolled ? 'rgba(5,5,5,0.88)' : 'transparent',
        backdropFilter: scrolled ? 'blur(24px)' : 'none',
        WebkitBackdropFilter: scrolled ? 'blur(24px)' : 'none',
        borderBottom: `1px solid ${scrolled ? T.border : 'transparent'}`,
        transition: 'background 0.3s, border-color 0.3s',
      }}>
        <a href="/" style={{ display: 'flex', alignItems: 'center', gap: 9, textDecoration: 'none', color: T.txt }}>
          <img src="/Noctus_logo.png" alt="Noctus" style={{ width: 22, height: 22, objectFit: 'contain' }} />
          <span style={{ fontSize: 13, fontWeight: 800, letterSpacing: '0.15em' }}>NOCTUS</span>
        </a>

        <div style={{ display: 'flex', alignItems: 'center', gap: 30 }}>
          {[['Features', '#features'], ['Blog', '#'], ['Docs', '#']].map(([label, href]) => (
            <a key={label} href={href} className="lp-nav-link" style={{ fontSize: 13.5, fontWeight: 500, color: T.dim, textDecoration: 'none', transition: 'color 0.15s' }}>
              {label}
            </a>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            className="lp-btn lp-ghost-btn"
            onClick={() => navigate('/auth')}
            style={{ fontSize: 13, fontWeight: 600, padding: '8px 18px', borderRadius: 9, background: 'transparent', border: `1px solid ${T.border2}`, color: T.dim, transition: 'background 0.15s, color 0.15s, transform 0.15s' }}
          >
            Log in
          </button>
          <button
            className="lp-btn lp-primary"
            onClick={() => navigate('/auth')}
            style={{ fontSize: 13, fontWeight: 700, padding: '8px 20px', borderRadius: 9, background: '#fff', color: '#0a0a0a', border: 'none', boxShadow: '0 4px 20px rgba(255,255,255,0.12)' }}
          >
            Get Started
          </button>
        </div>
      </nav>

      {/* Hero */}
      <main style={{ position: 'relative', zIndex: 1 }}>
        <section style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 'clamp(90px,12vh,120px) 24px 60px' }}>
          <div style={{ maxWidth: 840, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>

            {/* Badge */}
            <div className="lp-a1" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 500, color: T.dim, padding: '7px 16px', borderRadius: 30, border: `1px solid ${T.border2}`, background: 'rgba(255,255,255,0.03)', marginBottom: 28 }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: T.green, boxShadow: `0 0 10px ${T.green}80`, display: 'inline-block', flexShrink: 0, animation: 'lp-pdot 2s infinite' }} />
              Business automation, reimagined
            </div>

            {/* Headline */}
            <h1 style={{ fontSize: 'clamp(46px,7.2vw,96px)', fontWeight: 800, letterSpacing: '-0.05em', lineHeight: 0.95, margin: '0 0 26px', textWrap: 'balance' }}>
              <span className="lp-a2" style={{ display: 'block' }}>The operating</span>
              <span className="lp-a3" style={{ display: 'block' }}>system for your</span>
              <span className="lp-a4" style={{ display: 'block', background: 'linear-gradient(104deg,#ffffff 0%,#d4d4d4 50%,#888 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' }}>business.</span>
            </h1>

            {/* Sub */}
            <p className="lp-a5" style={{ fontSize: 'clamp(16px,1.7vw,19px)', color: T.dim, lineHeight: 1.65, margin: '0 0 38px', maxWidth: 510 }}>
              Deploy AI agents that handle calls, emails, CRM, and orders — 24/7, fully automated.
            </p>

            {/* CTAs */}
            <div className="lp-a5" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', justifyContent: 'center', marginBottom: 28 }}>
              <button
                className="lp-btn lp-primary"
                onClick={() => navigate('/auth')}
                style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700, padding: '13px 28px', borderRadius: 11, background: '#fff', color: '#0a0a0a', border: 'none', boxShadow: '0 6px 28px rgba(255,255,255,0.14)' }}
              >
                Start building free
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <path d="M3 8h10M9 4l4 4-4 4" />
                </svg>
              </button>
              <button
                className="lp-btn lp-ghost-btn"
                onClick={() => navigate('/auth')}
                style={{ fontSize: 14, fontWeight: 600, padding: '13px 28px', borderRadius: 11, background: 'transparent', border: `1px solid ${T.border2}`, color: T.dim, transition: 'background 0.15s, color 0.15s, transform 0.15s' }}
              >
                Log in
              </button>
            </div>

            {/* Social proof */}
            <div className="lp-a6" style={{ display: 'flex', alignItems: 'center', gap: 10, color: T.faint, fontSize: 12.5 }}>
              <div style={{ display: 'flex' }}>
                {['V', 'A', 'M', 'K', 'R'].map((l, i) => (
                  <div key={i} style={{ width: 24, height: 24, borderRadius: '50%', background: '#181818', border: `1.5px solid ${T.border2}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 8, fontWeight: 700, color: T.dim, marginLeft: i === 0 ? 0 : -7, zIndex: 5 - i, position: 'relative' }}>
                    {l}
                  </div>
                ))}
              </div>
              <span>Trusted by 200+ businesses</span>
            </div>
          </div>

          {/* Workflow visual */}
          <div className="lp-a7" style={{ marginTop: 64, width: '100%', maxWidth: 800 }}>
            <WorkflowPreview />
          </div>
        </section>

        {/* Features strip */}
        <section id="features" style={{ borderTop: `1px solid ${T.border}`, padding: 'clamp(52px,8vw,80px) clamp(20px,4vw,48px)', maxWidth: 1100, margin: '0 auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 16 }}>
            {[
              { icon: <TriggerIco />, label: 'Multi-channel triggers', desc: 'Calls, emails, webhooks, SMS, Shopify events — any signal starts your agent.' },
              { icon: <AiIco />, label: 'AI reasoning steps', desc: 'Each node runs GPT-4 or Claude with custom instructions. No hallucinations — structured output.' },
              { icon: <ActionIco />, label: '20+ integrations', desc: 'CRM, Slack, calendar, spreadsheets, and more. Wire everything without code.' },
              { icon: <FlowIco />, label: 'Visual workflow editor', desc: 'Drag, connect, and configure agents in a canvas. See exactly what runs and when.' },
            ].map(({ icon, label, desc }) => (
              <div key={label} style={{ background: T.panel, border: `1px solid ${T.border}`, borderRadius: 14, padding: '22px 20px 24px' }}>
                <div style={{ width: 36, height: 36, borderRadius: 9, background: '#111', border: `1px solid ${T.border2}`, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14, color: T.blue }}>
                  {icon}
                </div>
                <div style={{ fontSize: 13, fontWeight: 700, color: T.txt, marginBottom: 6 }}>{label}</div>
                <div style={{ fontSize: 12.5, color: T.dim, lineHeight: 1.6 }}>{desc}</div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer style={{ borderTop: `1px solid ${T.border}`, padding: '22px clamp(20px,4vw,48px)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <img src="/Noctus_logo.png" alt="" style={{ width: 16, height: 16, objectFit: 'contain', opacity: 0.5 }} />
          <span style={{ fontSize: 12, color: T.faint }}>© 2025 Noctus AI</span>
        </div>
        <div style={{ display: 'flex', gap: 20 }}>
          {['Log in', 'Sign up'].map(label => (
            <button key={label} onClick={() => navigate('/auth')} style={{ fontSize: 12, color: T.faint, background: 'none', border: 'none', cursor: 'pointer', transition: 'color 0.15s', fontFamily: 'inherit' }}
              onMouseOver={e => e.currentTarget.style.color = T.dim}
              onMouseOut={e => e.currentTarget.style.color = T.faint}
            >{label}</button>
          ))}
        </div>
      </footer>
    </div>
  );
}

function WorkflowPreview() {
  const nodes = [
    { label: 'Missed Call',   type: 'trigger', color: '#5b8aff', icon: <PhoneIco /> },
    { label: 'AI Analysis',   type: 'ai',      color: '#a78bfa', icon: <BrainIco /> },
    { label: 'Send SMS',      type: 'action',  color: '#4ade80', icon: <MsgIco /> },
    { label: 'Update CRM',    type: 'action',  color: '#4ade80', icon: <CrmIco /> },
    { label: 'Notify Team',   type: 'action',  color: '#e8b44c', icon: <BellIco /> },
  ];

  const typeLabel = { trigger: 'Trigger', ai: 'AI Step', action: 'Action' };

  return (
    <div style={{ background: '#080808', border: `1px solid ${T.border}`, borderRadius: 16, overflow: 'hidden', boxShadow: '0 40px 100px rgba(0,0,0,0.75)' }}>
      {/* Chrome bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '11px 16px', borderBottom: `1px solid ${T.border}`, background: '#0a0a0a' }}>
        {['#333', '#333', '#333'].map((c, i) => <div key={i} style={{ width: 9, height: 9, borderRadius: '50%', background: c }} />)}
        <span style={{ marginLeft: 8, fontSize: 10, letterSpacing: '0.13em', color: T.faint, fontFamily: 'ui-monospace,monospace', textTransform: 'uppercase' }}>Missed Call Handler</span>
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 5, fontSize: 9.5, color: T.green, fontFamily: 'ui-monospace,monospace', letterSpacing: '0.1em' }}>
          <span style={{ width: 5, height: 5, borderRadius: '50%', background: T.green, animation: 'lp-pdot 2s infinite', display: 'inline-block' }} />
          RUNNING
        </span>
      </div>

      {/* Workflow nodes */}
      <div style={{ padding: '28px 24px 32px', overflowX: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 0, minWidth: 'max-content', margin: '0 auto', width: 'fit-content' }}>
          {nodes.map((node, i) => (
            <React.Fragment key={node.label}>
              {/* Node */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                {/* Type label */}
                <span style={{ fontSize: 9, fontFamily: 'ui-monospace,monospace', letterSpacing: '0.14em', textTransform: 'uppercase', color: node.color, opacity: 0.75 }}>{typeLabel[node.type]}</span>
                {/* Node pill */}
                <div style={{ position: 'relative' }}>
                  {/* Glow */}
                  <div className="lp-node-glow" style={{
                    position: 'absolute', inset: -8,
                    borderRadius: 18,
                    background: `radial-gradient(ellipse 80% 70% at 50% 50%, ${node.color}28, transparent 70%)`,
                    pointerEvents: 'none',
                  }} />
                  <div style={{
                    position: 'relative',
                    display: 'flex', alignItems: 'center', gap: 9,
                    padding: '10px 16px',
                    background: '#0d0d0d',
                    border: `1px solid ${node.color}50`,
                    borderRadius: 10,
                    boxShadow: `0 0 20px ${node.color}20, inset 0 1px 0 rgba(255,255,255,0.05)`,
                  }}>
                    <span style={{ color: node.color, display: 'flex', alignItems: 'center' }}>{node.icon}</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: T.txt, whiteSpace: 'nowrap' }}>{node.label}</span>
                  </div>
                </div>
              </div>

              {/* Arrow */}
              {i < nodes.length - 1 && (
                <div style={{ display: 'flex', alignItems: 'center', paddingTop: 20 }}>
                  <svg width="48" height="16" viewBox="0 0 48 16" fill="none">
                    <line x1="0" y1="8" x2="38" y2="8" stroke={`${nodes[i].color}60`} strokeWidth="1.5"
                      className={`lp-flow-line${i > 0 ? `-${i + 1}` : ''}`}
                      style={{ strokeDashoffset: 120 }}
                    />
                    <path d="M38 4l6 4-6 4" stroke={`${nodes[i].color}60`} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
              )}
            </React.Fragment>
          ))}
        </div>

        {/* Run info */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 24, paddingTop: 20, borderTop: `1px solid ${T.border}` }}>
          {[{ label: 'Last run', val: '2 min ago' }, { label: 'Total runs', val: '1,284' }, { label: 'Avg duration', val: '3.2s' }, { label: 'Success rate', val: '99.4%', green: true }].map(({ label, val, green }) => (
            <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 9, fontFamily: 'ui-monospace,monospace', letterSpacing: '0.12em', textTransform: 'uppercase', color: T.faint }}>{label}</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: green ? T.green : T.txt }}>{val}</span>
            </div>
          ))}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: T.faint, fontFamily: 'ui-monospace,monospace' }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: T.green, boxShadow: `0 0 8px ${T.green}80`, animation: 'lp-pdot 2s infinite', display: 'inline-block' }} />
            Live execution
          </div>
        </div>
      </div>
    </div>
  );
}

function PhoneIco() {
  return <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 4c0 0 1-1 2-1s3 2 3 3-1 1-1 2 2 3 3 3 2-1 2-1 2 2 2 3-1 2-1 2C7 18 2 11 2 7c0 0 1-2 2-3z" /></svg>;
}
function BrainIco() {
  return <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M10 4a4 4 0 00-4 4c0 1.2.5 2.3 1.3 3H10m0-7a4 4 0 014 4c0 1.2-.5 2.3-1.3 3H10m0-7v7m0 0v5m-3-5H5a2 2 0 000 4h2m6-4h2a2 2 0 010 4h-2" /></svg>;
}
function MsgIco() {
  return <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 4h14a1 1 0 011 1v8a1 1 0 01-1 1H6l-3 3V5a1 1 0 011-1z" /></svg>;
}
function CrmIco() {
  return <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="10" cy="7" r="3" /><path d="M4 17c0-3.3 2.7-6 6-6s6 2.7 6 6" /></svg>;
}
function BellIco() {
  return <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M10 2a6 6 0 016 6c0 3 1 4 1 5H3c0-1 1-2 1-5a6 6 0 016-6z" /><path d="M8 17a2 2 0 004 0" /></svg>;
}
function TriggerIco() {
  return <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 10h12M10 4v12" /></svg>;
}
function AiIco() {
  return <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="10" cy="10" r="7" /><path d="M7 10l2 2 4-4" /></svg>;
}
function ActionIco() {
  return <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M11 2L3 12h7l-1 6 9-10h-7l1-6z" /></svg>;
}
function FlowIco() {
  return <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="2" y="7" width="4" height="6" rx="1" /><rect x="8" y="3" width="4" height="6" rx="1" /><rect x="14" y="8" width="4" height="6" rx="1" /><path d="M6 10h2M12 6h2M16 14H18" /></svg>;
}
