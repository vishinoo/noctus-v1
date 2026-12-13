import React, { useState } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useStore } from '../lib/store.js';
import { logout } from '../lib/supabase.js';
import toast from 'react-hot-toast';
import Indy from './Indy.jsx';
import AppHeader from './AppHeader.jsx';
import { GT, RAIL_GRADIENT } from '../lib/theme.jsx';

function displayName(user) {
  if (!user) return 'You';
  const n = user.name || '';
  // If name looks like an email address, fall back to 'You'
  if (!n || n.includes('@')) return 'You';
  return n.split(' ')[0];
}

const NAV = [
  { to: '/home',        label: 'Home',        icon: HomeIcon },
  { to: '/my-agents',   label: 'My Agents',   icon: AgentsIcon },
  { to: '/skills',      label: 'Skills',      icon: SkillsIcon },
  { to: '/discover',    label: 'Discover',    icon: SearchIcon },
  { to: '/connections', label: 'Integrations',icon: ConnectionsIcon },
  { to: '/publish',     label: 'Publish',     icon: UploadIcon },
];

// The header is Home's chrome only. Every other page leads with its own title
// bar, and stacking a second bar above it just ate vertical space.

export default function AppShell() {
  const { user } = useStore();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [ddOpen, setDdOpen] = useState(false);
  const showHeader = pathname === '/home';

  async function handleLogout() {
    await logout();
    navigate('/auth');
    toast.success('Signed out');
  }

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--n-bg)' }}>
      {/* Sidebar — same night-sky family as every page so the seam between
          them doesn't read as two different surfaces (this rail is shared
          across the whole app, a page's own richer gradient is not, so this
          stays a subtler version rather than trying to sync with each one). */}
      <aside style={{
        width: 176, flexShrink: 0,
        background: RAIL_GRADIENT,
        borderRight: '1px solid #1a1a1a',
        display: 'flex', flexDirection: 'column', padding: '16px 0', position: 'relative', zIndex: 10,
      }}>
        {/* User area */}
        <div style={{ position: 'relative', padding: '0 10px', marginBottom: 18 }}>
          <button
            onClick={() => setDdOpen(v => !v)}
            style={{
              display: 'flex', alignItems: 'center', gap: 9, width: '100%', padding: '8px 10px',
              borderRadius: 8, cursor: 'pointer', border: 'none', background: 'transparent',
              color: 'var(--n-on-surface)', textAlign: 'left', transition: 'background 0.15s',
            }}
            onMouseOver={e => e.currentTarget.style.background = 'var(--n-tint-5)'}
            onMouseOut={e => e.currentTarget.style.background = 'transparent'}
          >
            <Avatar name={user?.name} src={user?.avatar} size={28} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 600, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {displayName(user)}
              </div>
              <div style={{ fontSize: 10, color: GT.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user?.companyName || user?.email || ''}
              </div>
            </div>
            <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: GT.sub, flexShrink: 0 }}>
              <path d="M2 4l4 4 4-4" />
            </svg>
          </button>
          {ddOpen && (
            <div style={{
              position: 'absolute', top: 52, left: 10, right: 10, borderRadius: 10, overflow: 'hidden',
              zIndex: 100, background: 'var(--n-panel)',
              backdropFilter: 'blur(18px)', WebkitBackdropFilter: 'blur(18px)',
              border: `1px solid ${GT.glassLine}`,
              boxShadow: '0 8px 32px #00000080',
            }} onClick={() => setDdOpen(false)}>
              <button className="dd-item" onClick={() => navigate('/profile')} style={ddItemStyle}>Edit Profile</button>
              <button className="dd-item" onClick={() => navigate('/settings')} style={ddItemStyle}>Settings</button>
              <button onClick={handleLogout} style={{ ...ddItemStyle, color: '#f06060' }}>Sign Out</button>
            </div>
          )}
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, padding: '0 8px', display: 'flex', flexDirection: 'column', gap: 2 }}>
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} style={{ textDecoration: 'none' }}>
              {({ isActive }) => (
                <span style={{
                  display: 'flex', alignItems: 'center', gap: 9, padding: '9px 12px',
                  borderRadius: 8, fontSize: 12, fontWeight: 500, cursor: 'pointer',
                  color: isActive ? 'var(--n-nav-active-fg)' : 'var(--n-nav-idle)',
                  background: isActive ? 'var(--n-nav-active-bg)' : 'transparent',
                  transition: 'color 0.15s, background 0.15s',
                }}>
                  <Icon active={isActive} />
                  {label}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Bottom actions */}
        <div style={{ borderTop: '1px solid #1a1a1a', padding: '8px 8px 0', marginTop: 8, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <NavLink to="/quick-create" style={{ textDecoration: 'none' }}>
            {({ isActive }) => (
              <span style={{
                display: 'flex', alignItems: 'center', gap: 9, padding: '9px 12px',
                borderRadius: 8, fontSize: 12, fontWeight: 500, cursor: 'pointer',
                color: isActive ? 'var(--n-nav-active-fg)' : 'var(--n-nav-idle)',
                background: isActive ? 'var(--n-nav-active-bg)' : 'transparent',
                position: 'relative', transition: 'color 0.15s, background 0.15s',
              }}>
                <CreateIcon active={isActive} />
                Create
                <span style={{
                  marginLeft: 'auto', fontSize: 7.5, fontWeight: 700,
                  padding: '1px 5px', borderRadius: 3,
                  background: isActive ? 'rgba(0,0,0,0.2)' : 'linear-gradient(135deg,#5B8AFF,#a78bfa)',
                  color: 'var(--n-on-surface)', letterSpacing: '0.06em', flexShrink: 0,
                }}>PRO</span>
              </span>
            )}
          </NavLink>
          <NavLink to="/company" style={{ textDecoration: 'none' }}>
            {({ isActive }) => (
              <span style={{
                display: 'flex', alignItems: 'center', gap: 9, padding: '9px 12px',
                borderRadius: 8, fontSize: 12, fontWeight: 500, cursor: 'pointer',
                color: isActive ? 'var(--n-nav-active-fg)' : 'var(--n-nav-idle)',
                background: isActive ? 'var(--n-nav-active-bg)' : 'transparent',
                transition: 'color 0.15s, background 0.15s',
              }}>
                <CompanyIcon active={isActive} /> Company
              </span>
            )}
          </NavLink>
          <NavLink to="/settings" style={{ textDecoration: 'none' }}>
            {({ isActive }) => (
              <span style={{
                display: 'flex', alignItems: 'center', gap: 9, padding: '9px 12px',
                borderRadius: 8, fontSize: 12, fontWeight: 500, cursor: 'pointer',
                color: isActive ? 'var(--n-nav-active-fg)' : 'var(--n-nav-idle)',
                background: isActive ? 'var(--n-nav-active-bg)' : 'transparent',
                transition: 'color 0.15s, background 0.15s',
              }}>
                <SettingsIcon active={isActive} /> Settings
              </span>
            )}
          </NavLink>
        </div>
      </aside>

      {/* Main + docked Indy rail. The row is what lets Indy take the right
          side of the screen and narrow the page, rather than covering it. */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden', minWidth: 0 }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0, position: 'relative' }}>
          {showHeader && <AppHeader />}
          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', position: 'relative' }}>
            <Outlet />
          </div>
        </div>
        <Indy />
      </div>
    </div>
  );
}

const ddItemStyle = {
  display: 'block', width: '100%', textAlign: 'left', padding: '10px 12px',
  fontSize: 12, border: 'none', background: 'transparent', color: 'var(--n-on-surface-70)',
  cursor: 'pointer', transition: 'background 0.1s, color 0.1s', fontFamily: 'inherit',
};

export function Avatar({ name, src, size = 32 }) {
  const initials = name ? name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() : '?';
  if (src) return <img src={src} style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} alt="" />;
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%', background: 'var(--n-line)', display: 'flex',
      alignItems: 'center', justifyContent: 'center', fontSize: size * 0.38, fontWeight: 700,
      color: 'var(--n-on-surface)', flexShrink: 0,
    }}>{initials}</div>
  );
}

function HomeIcon({ active }) {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M10 2L3 8v10h5v-5h4v5h5V8L10 2z" />
    </svg>
  );
}
function SearchIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="8.5" cy="8.5" r="5" /><path d="M15 15l-3-3" strokeLinecap="round" />
    </svg>
  );
}
function AgentsIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="10" cy="7" r="3" /><path d="M4 17c0-3.3 2.7-6 6-6s6 2.7 6 6" strokeLinecap="round" />
    </svg>
  );
}
function SkillsIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
    </svg>
  );
}
function ConnectionsIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="5" cy="10" r="2" /><circle cx="15" cy="5" r="2" /><circle cx="15" cy="15" r="2" />
      <path d="M7 9.5l6-3.5M7 10.5l6 3.5" strokeLinecap="round" />
    </svg>
  );
}
function UploadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 13v3a2 2 0 01-2 2H5a2 2 0 01-2-2v-3"/>
      <polyline points="14 7 10 3 6 7"/><line x1="10" y1="3" x2="10" y2="13"/>
    </svg>
  );
}
function CreateIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 2L3 12h7l-1 6 9-10h-7l1-6z"/>
    </svg>
  );
}
function SettingsIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="10" cy="10" r="3" /><path d="M10 2v2M10 16v2M2 10h2M16 10h2" strokeLinecap="round" />
    </svg>
  );
}
function CompanyIcon({ active }) {
  // Deliberately NOT a house. The previous icon was a pitched-roof building
  // that, at 14px next to HomeIcon's house, was indistinguishable from it.
  // A flat-topped block with window rows reads as an office at this size.
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
      <rect x="3" y="2.5" width="8.5" height="15" rx="1" fill={active ? 'currentColor' : 'none'} fillOpacity={active ? 0.22 : 0} />
      <rect x="11.5" y="7.5" width="5.5" height="10" rx="1" fill={active ? 'currentColor' : 'none'} fillOpacity={active ? 0.22 : 0} />
      <path d="M5.6 5.6h1.2M8.6 5.6h1.2M5.6 8.6h1.2M8.6 8.6h1.2M5.6 11.6h1.2M8.6 11.6h1.2M13.6 10.6h1.2M13.6 13.6h1.2" />
    </svg>
  );
}
