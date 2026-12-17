import { create } from 'zustand'

export interface LatentConsumedState {
  /** Lens knots whose glow is spent. These knots are still eligible for later births. */
  consumed: ReadonlySet<number>
  /** Mark one or more latent stars consumed by the awaken feature (immutable update). */
  consume: (indices: readonly number[]) => void
  /** Drop all marks (e.g. on sign-out, when the field is regenerated). */
  reset: () => void
}

export const createLatentConsumedStore = () =>
  create<LatentConsumedState>()((set) => ({
    consumed: new Set<number>(),
    consume: (indices) =>
      set((state) => {
        if (indices.length === 0) return state
        const next = new Set(state.consumed)
        for (const index of indices) next.add(index)
        return { consumed: next }
      }),
    reset: () => set({ consumed: new Set<number>() }),
  }))

// Account-wide by default. Design previews use a private instance.
export const useLatentConsumedStore = createLatentConsumedStore()
