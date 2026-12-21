import { create } from 'zustand'

// The original bodies the diarist paid to read during this reader visit (DIARY-29), by diary id. An
// entry closed and reopened shows its body again without a second read; the reader's navigation
// hook clears it when the diarist leaves the reader, and the account reset clears it with every other
// account-owned mirror.
export interface OpenedDiaryBodyState {
  readonly byId: Readonly<Record<string, string>>
  open: (diaryId: string, body: string) => void
  clear: () => void
}

export const useOpenedDiaryBodyStore = create<OpenedDiaryBodyState>()((set) => ({
  byId: {},
  open: (diaryId, body) => set((state) => ({ byId: { ...state.byId, [diaryId]: body } })),
  clear: () => set({ byId: {} }),
}))
