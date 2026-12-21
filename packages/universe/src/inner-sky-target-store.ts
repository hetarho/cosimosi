import { create } from 'zustand'

// The channel between star detail's gist action and the inner sky (RECALL-23, CONSOL-25): the
// panel records the episodic memory whose gist star to select, `useInnerSky` enters if needed,
// flies to that star and opens its quote, then clears it. It names the memory only, never a gist
// node id, a stage or a coordinate. A one-slot request, not a queue.
export interface InnerSkyTargetState {
  readonly memoryId: string | null
  request: (memoryId: string) => void
  clear: () => void
}

export const useInnerSkyTargetStore = create<InnerSkyTargetState>()((set) => ({
  memoryId: null,
  request: (memoryId) => set({ memoryId }),
  clear: () => set({ memoryId: null }),
}))
