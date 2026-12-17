import { create } from 'zustand'

export interface AwakenRegistryState {
  /** Neuron ids that have already awakened once. */
  claimed: ReadonlySet<string>
  /** Mark ids as awakened (immutable update). */
  claim: (ids: readonly string[]) => void
  /** Drop all marks (e.g. on sign-out). */
  reset: () => void
}

export const createAwakenRegistryStore = () =>
  create<AwakenRegistryState>()((set) => ({
    claimed: new Set<string>(),
    claim: (ids) =>
      set((state) => {
        if (ids.length === 0) return state
        const next = new Set(state.claimed)
        for (const id of ids) next.add(id)
        return { claimed: next }
      }),
    reset: () => set({ claimed: new Set<string>() }),
  }))

// Account-wide by default. Design previews use a private instance.
export const useAwakenRegistryStore = createAwakenRegistryStore()
