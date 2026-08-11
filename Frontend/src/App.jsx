import React, { useEffect, useState } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { supabase } from './lib/supabase.js';
import { useStore } from './lib/store.js';
import api from './lib/api.js';

import AuthPage from './pages/AuthPage.jsx';
import OnboardingPage from './pages/OnboardingPage.jsx';
import ProfileSetupPage from './pages/ProfileSetupPage.jsx';
import AppShell from './components/AppShell.jsx';
import DiscoverPage from './pages/DiscoverPage.jsx';
import MyAgentsPage from './pages/MyAgentsPage.jsx';
import AgentDetailPage from './pages/AgentDetailPage.jsx';
import MarketplaceAgentPage from './pages/MarketplaceAgentPage.jsx';
import HomePage from './pages/HomePage.jsx';
import BillingPage from './pages/BillingPage.jsx';
import PublishPage from './pages/PublishPage.jsx';
import ConnectionsPage from './pages/ConnectionsPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import GoalsPage from './pages/GoalsPage.jsx';
import CompanyPage from './pages/CompanyPage.jsx';
import SparkDetailPage from './pages/SparkDetailPage.jsx';
import QuickCreatePage from './pages/QuickCreatePage.jsx';
import LandingPage from './pages/LandingPage.jsx';

function PrivateRoute({ children }) {
  const { demoMode } = useStore();
  // undefined = still checking, null = no session, object = authenticated
  const [resolvedSession, setResolvedSession] = useState(undefined);

  useEffect(() => {
    if (demoMode) { setResolvedSession('demo'); return; }

    // Subscribe first so we catch the SIGNED_IN event from the OAuth code exchange
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setResolvedSession(session ?? null);
    });

    // Also check immediately for already-established sessions (page refresh)
    supabase.auth.getSession().then(({ data: { session } }) => {
      // Only set if still undefined — onAuthStateChange may have already fired
      setResolvedSession(prev => prev === undefined ? (session ?? null) : prev);
    });

    return () => subscription.unsubscribe();
  }, [demoMode]);

  // If the URL contains an OAuth code, keep showing the spinner until Supabase
  // finishes the code exchange and onAuthStateChange fires with SIGNED_IN.
  // Without this, getSession() returns null before the exchange completes
  // and the user gets bounced back to /auth.
  const hasOAuthCode = new URLSearchParams(window.location.search).has('code');
  if (resolvedSession === undefined || (hasOAuthCode && !resolvedSession)) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#000' }}>
      <NoctusSpinner />
    </div>
  );
  if (!resolvedSession) return <Navigate to="/auth" replace />;
  return children;
}

function NoctusSpinner() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <img src="/Noctus_logo.png" alt="Noctus" style={{ width: 52, height: 52, objectFit: 'contain' }} />
      <div style={{ width: 16, height: 16, border: '2px solid #1a1a1a', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

export default function App() {
  const { setSupabaseSession, setUser } = useStore();
  const navigate = useNavigate();

  useEffect(() => {
    // Restore session on mount
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSupabaseSession(session);
      if (session) syncUser(session);
    });

    // Listen for auth changes (login, logout, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSupabaseSession(session);
      if (session) {
        syncUser(session, event);
      } else {
        setUser(null);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  async function syncUser(session, event) {
    try {
      const { data } = await api.post('/auth/sync', {
        displayName: session.user.user_metadata?.full_name || session.user.user_metadata?.name,
        photoURL:    session.user.user_metadata?.avatar_url,
      });
      setUser(data.user);
      // Only redirect on a genuine auth callback — magic link hash or OAuth code
      // in the URL, or the flag we set right before starting the auth flow.
      // Plain page reloads and token-refreshes never carry these signals.
      if (event === 'SIGNED_IN') {
        const { hash, search } = window.location;
        const hasAuthToken = hash.includes('access_token') ||
                             hash.includes('token_hash') ||
                             new URLSearchParams(search).has('code');
        const fromAuthFlow = hasAuthToken || !!sessionStorage.getItem('noctus_auth_flow');
        sessionStorage.removeItem('noctus_auth_flow');
        if (fromAuthFlow) {
          if (!data.user.onboardingComplete) {
            navigate('/onboarding');
          } else {
            navigate('/my-agents');
          }
        }
      }
    } catch (e) {
      console.error('Sync error:', e);
    }
  }

  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/auth" element={<AuthPage />} />
      <Route path="/setup-profile" element={
        <PrivateRoute><ProfileSetupPage /></PrivateRoute>
      } />
      <Route path="/onboarding" element={
        <PrivateRoute><OnboardingPage /></PrivateRoute>
      } />
      <Route element={
        <PrivateRoute><AppShell /></PrivateRoute>
      }>
        <Route path="/home"                          element={<HomePage />} />
        <Route path="/discover"                      element={<DiscoverPage />} />
        <Route path="/discover/spark/:sparkId"       element={<SparkDetailPage />} />
        <Route path="/discover/:agentId"             element={<MarketplaceAgentPage />} />
        <Route path="/my-agents"                     element={<MyAgentsPage />} />
        <Route path="/my-agents/spark/:sparkId"      element={<SparkDetailPage />} />
        <Route path="/my-agents/:instanceId"         element={<AgentDetailPage />} />
        <Route path="/connections"                   element={<ConnectionsPage />} />
        <Route path="/billing"                       element={<BillingPage />} />
        <Route path="/publish"                       element={<PublishPage />} />
        <Route path="/profile"                       element={<ProfilePage />} />
        <Route path="/settings"                      element={<SettingsPage />} />
        <Route path="/goals"                         element={<GoalsPage />} />
        <Route path="/company"                       element={<CompanyPage />} />
        <Route path="/quick-create"                  element={<QuickCreatePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
