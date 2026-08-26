import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// Messages kept across reloads. Trimmed from the front, so the most recent
// exchange is always what survives.
export const INDY_HISTORY_LIMIT = 14;

export const useStore = create(
  persist(
    (set) => ({
      // Auth
      user:            null,
      supabaseSession: null,
      demoMode:        false,
      setUser:            (user)    => set({ user }),
      setSupabaseSession: (session) => set({ supabaseSession: session }),
      setDemoMode:        (val)     => set({ demoMode: val }),

      // Onboarding
      onboardingStep: 0,
      onboardingData: {},
      setOnboardingStep: (step) => set({ onboardingStep: step }),
      setOnboardingData: (data) => set((s) => ({ onboardingData: { ...s.onboardingData, ...data } })),

      // Agents
      myAgents:          [],
      marketplaceAgents: [],
      builtinAgents:     [],
      setMyAgents:          (agents) => set({ myAgents: agents }),
      setMarketplaceAgents: (agents) => set({ marketplaceAgents: agents }),
      setBuiltinAgents:     (agents) => set({ builtinAgents: agents }),

      // UI
      // 'dark' | 'light'. Applied to <html data-theme> by an effect in App,
      // which is what every colour token resolves against.
      theme: 'dark',
      setTheme: (t) => set({ theme: t === 'light' ? 'light' : 'dark' }),
      toggleTheme: () => set(s => ({ theme: s.theme === 'light' ? 'dark' : 'light' })),

      sidebarOpen: true,
      activeTab:   'discover',
      setActiveTab: (tab) => set({ activeTab: tab }),

      // Running agents (ephemeral — never persisted)
      runningAgents: {},  // { [instanceId]: { startedAt, title, category, gradient } }
      markRunning: (instanceId, meta) => set(s => ({
        runningAgents: { ...s.runningAgents, [instanceId]: { startedAt: Date.now(), ...meta } },
      })),
      markDone: (instanceId) => set(s => {
        const next = { ...s.runningAgents };
        delete next[instanceId];
        return { runningAgents: next };
      }),

      // A prompt handed to Indy from somewhere else in the app — today the
      // dashboard's "What do you need done?" composer. Indy watches this,
      // opens itself, sends it, and clears it. Routing through the store
      // rather than lifting Indy's state keeps the whole action engine
      // (run_agent / install_spark / create_spark / quick_create) in one
      // place instead of forking a second chat surface onto the dashboard.
      indySeed: null,
      setIndySeed: (text) => set({ indySeed: text }),

      // Indy docks as a right-hand rail rather than floating, so its open
      // state has to live here: AppShell needs it to size the main content,
      // and the toast container needs it to stay clear of the panel.
      indyOpen: false,
      setIndyOpen: (val) => set(s => ({ indyOpen: typeof val === 'function' ? val(s.indyOpen) : val })),

      // Conversation survives navigation and reload. Capped: this is a
      // working scratchpad, not an archive, and the whole array is written to
      // localStorage on every message — letting it grow unbounded would both
      // bloat storage and eventually blow the quota.
      indyMessages: [],
      setIndyMessages: (next) => set(s => {
        const list = typeof next === 'function' ? next(s.indyMessages) : next;
        return { indyMessages: list.slice(-INDY_HISTORY_LIMIT) };
      }),
      clearIndyMessages: () => set({ indyMessages: [] }),

      // Whichever agent's Node Editor is currently open (ephemeral — never
      // persisted). Lets Indy see and edit the workflow the user is looking
      // at right now instead of only being able to talk about it.
      // Shape: { instanceId, agentTitle, workflow, selectedNodeId, setWorkflow } | null
      nodeEditorCtx: null,
      setNodeEditorCtx: (ctx) => set({ nodeEditorCtx: ctx }),
    }),
    {
      name: 'noctus-store',
      // Persist demoMode and the Indy transcript; auth/session comes from the
      // Supabase session. indyOpen is deliberately not persisted — reopening
      // the app into a docked panel the user didn't ask for is disorienting.
      partialize: (state) => ({
        demoMode: state.demoMode,
        indyMessages: state.indyMessages,
        theme: state.theme,
      }),
    }
  )
);
