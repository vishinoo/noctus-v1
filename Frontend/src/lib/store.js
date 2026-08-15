import { create } from 'zustand';
import { persist } from 'zustand/middleware';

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

      // Whichever agent's Node Editor is currently open (ephemeral — never
      // persisted). Lets Indy see and edit the workflow the user is looking
      // at right now instead of only being able to talk about it.
      // Shape: { instanceId, agentTitle, workflow, selectedNodeId, setWorkflow } | null
      nodeEditorCtx: null,
      setNodeEditorCtx: (ctx) => set({ nodeEditorCtx: ctx }),
    }),
    {
      name: 'noctus-store',
      // Persist user + demoMode so the demo session survives a page refresh
      partialize: (state) => ({ user: state.user, demoMode: state.demoMode }),
    }
  )
);
