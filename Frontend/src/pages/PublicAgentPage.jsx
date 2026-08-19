import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../lib/api.js';
import { CAT_THEME, DEFAULT_THEME, AgentSvgIcon } from '../lib/agentIcons.jsx';
import { IntegrationIcon, INTEGRATION_DEFS } from '../lib/integrationIcons.jsx';
import { GT, BG_GRADIENT, NightSky } from '../lib/theme.jsx';

// A no-login-required view of a single marketplace agent, for share links —
// GET /agents/marketplace is a public endpoint (no verifyToken), so this
// works for anyone with the URL. Installing it still requires an account;
// that's the one action gated behind /auth, everything else here just reads.
export default function PublicAgentPage() {
  const { agentId } = useParams();
  const navigate = useNavigate();
  const [agent, setAgent]     = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    api.get('/agents/marketplace')
      .then(({ data }) => {
        const found = (data.agents || []).find(a => a.id === agentId);
        if (found) setAgent(found);
        else setNotFound(true);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [agentId]);

  const Header = () => (
    <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 28px' }}>
      <div onClick={() => navigate('/')} style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer' }}>
        <img src="/noctus_star.png" alt="Noctus" style={{ width: 22, height: 22, objectFit: 'contain' }} />
        <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.12em', color: '#fff' }}>NOCTUS</span>
      </div>
      <button onClick={() => navigate('/auth')}
        style={{ fontSize: 13, fontWeight: 600, padding: '9px 20px', borderRadius: 9, background: GT.glass, backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', border: `1px solid ${GT.glassLine}`, color: '#fff', cursor: 'pointer', fontFamily: 'inherit', transition: 'border-color 0.15s, background 0.15s' }}
        onMouseOver={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; e.currentTarget.style.borderColor = GT.glassLineHover; }}
        onMouseOut={e => { e.currentTarget.style.background = GT.glass; e.currentTarget.style.borderColor = GT.glassLine; }}>
        Log in
      </button>
    </div>
  );

  if (loading) return (
    <div style={{ minHeight: '100vh', background: BG_GRADIENT, position: 'relative' }}>
      <NightSky /><Header />
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh' }}>
        <div style={{ width: 22, height: 22, border: `2px solid ${GT.glassLine}`, borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    </div>
  );

  if (notFound || !agent) return (
    <div style={{ minHeight: '100vh', background: BG_GRADIENT, position: 'relative' }}>
      <NightSky /><Header />
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '60vh', gap: 10 }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: '#fff' }}>Agent not found</div>
        <div style={{ fontSize: 13, color: GT.sub }}>This link may be out of date.</div>
      </div>
    </div>
  );

  const th = CAT_THEME[agent.category] || DEFAULT_THEME;
  const headerBg = `linear-gradient(${th.g})`;

  return (
    <div style={{ minHeight: '100vh', background: BG_GRADIENT, position: 'relative' }}>
      <NightSky />
      <Header />

      <div style={{ position: 'relative', zIndex: 1, maxWidth: 760, margin: '0 auto', padding: '8px 24px 80px' }}>

        {/* Hero */}
        <div style={{ position: 'relative', height: 220, borderRadius: 20, background: headerBg, overflow: 'hidden', marginBottom: 28 }}>
          <svg style={{ position: 'absolute', right: -40, top: -40, opacity: 0.06 }}
            width="320" height="320" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="0.6" strokeLinecap="round" strokeLinejoin="round">
            <path d={th.p} />
          </svg>
          <div style={{ position: 'relative', zIndex: 1, padding: '30px 34px', display: 'flex', flexDirection: 'column', height: '100%', boxSizing: 'border-box', justifyContent: 'flex-end' }}>
            <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
              <span style={{ fontSize: 9, fontWeight: 700, padding: '4px 10px', borderRadius: 8, background: 'rgba(0,0,0,0.45)', color: 'rgba(255,255,255,0.55)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{agent.category}</span>
              <span style={{ fontSize: 10, fontWeight: 700, padding: '4px 10px', borderRadius: 8, background: 'rgba(0,0,0,0.45)', color: 'rgba(255,255,255,0.7)' }}>
                {agent.price > 0 ? `$${agent.price}/run` : 'Free'}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 16 }}>
              <div style={{ color: 'rgba(255,255,255,0.92)' }}>
                <AgentSvgIcon agentId={agent.id} category={agent.category} size={38} />
              </div>
              <div>
                <h1 style={{ fontSize: 24, fontWeight: 800, margin: '0 0 3px', letterSpacing: '-0.02em', lineHeight: 1.1, color: '#fff' }}>{agent.title}</h1>
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)' }}>by Noctus</div>
              </div>
            </div>
          </div>
        </div>

        {/* About */}
        <h2 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 10px', color: '#fff' }}>What it does</h2>
        <p style={{ fontSize: 13.5, color: 'rgba(255,255,255,0.6)', lineHeight: 1.75, margin: '0 0 24px' }}>{agent.description}</p>

        {agent.idealFor && (
          <>
            <h3 style={{ fontSize: 12, fontWeight: 700, margin: '0 0 6px', color: '#aaa' }}>Built for</h3>
            <p style={{ fontSize: 12, color: GT.sub, lineHeight: 1.6, margin: '0 0 24px' }}>{agent.idealFor}</p>
          </>
        )}

        {agent.requiredBindings?.length > 0 && (
          <>
            <h3 style={{ fontSize: 12, fontWeight: 700, margin: '0 0 10px', color: '#aaa' }}>Required to run</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 28 }}>
              {agent.requiredBindings.map(b => {
                const def = INTEGRATION_DEFS[b];
                return (
                  <div key={b} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '6px 13px 6px 6px', borderRadius: 20, background: GT.glass, border: `1px solid ${GT.glassLine}` }}>
                    <IntegrationIcon type={b} size={22} />
                    <span style={{ fontSize: 11, color: '#aaa', fontWeight: 500 }}>{def?.label || b}</span>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* Install CTA — the one action that actually needs an account */}
        <div style={{ padding: '22px 24px', borderRadius: 16, background: GT.glass, backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)', border: `1px solid ${GT.glassLine}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#fff', marginBottom: 3 }}>Want this running for your business?</div>
            <div style={{ fontSize: 12, color: GT.sub }}>Create a free account — installs in seconds, no card required.</div>
          </div>
          <button onClick={() => navigate('/auth')}
            style={{ padding: '12px 26px', borderRadius: 11, border: 'none', background: '#fff', color: '#000', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0, transition: 'transform 0.15s' }}
            onMouseOver={e => e.currentTarget.style.transform = 'translateY(-1px)'}
            onMouseOut={e => e.currentTarget.style.transform = 'none'}>
            {agent.price > 0 ? `Get started — $${agent.price}/run` : 'Get started — Free'}
          </button>
        </div>
      </div>
    </div>
  );
}
