import { create } from 'zustand'

import type { EpisodicMemory } from '@cosimosi/memory'

// A soft-deleted diary release group this session captured ([DEL-26]). Its `removedMemories` are the
// read-model snapshots re-inserted on an optimistic restore, if any. It is not the list of releases
// inside their window: that is the `ListReleases` read, which any device and any reload see
// ([DEL-27]); a release made elsewhere or before a reload has no group here and re-inserts nothing.
export interface ReleasedGroup {
  readonly diaryId: string
  readonly deletedAt: string
  readonly episodicMemoryIds: readonly string[]
  readonly removedMemories: readonly EpisodicMemory[]
}

export interface ReleasedGroupsState {
  readonly groups: readonly ReleasedGroup[]
  /** Record (or replace by diaryId) a just-released group so the restore surface can list it. */
  record: (group: ReleasedGroup) => void
  /** Drop a group once its diary is restored (or its window has closed). */
  drop: (diaryId: string) => void
  reset: () => void
}

export const useReleasedGroupsStore = create<ReleasedGroupsState>()((set) => ({
  groups: [],
  record: (group) =>
    set((state) => ({
      groups: [...state.groups.filter((existing) => existing.diaryId !== group.diaryId), group],
    })),
  drop: (diaryId) =>
    set((state) => ({ groups: state.groups.filter((group) => group.diaryId !== diaryId) })),
  reset: () => set({ groups: [] }),
}))
