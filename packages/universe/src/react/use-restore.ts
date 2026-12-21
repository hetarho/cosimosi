import { useCallback } from 'react'

import { useTransport } from '@connectrpc/connect-query'
import { useQueryClient } from '@tanstack/react-query'

import {
  createGetDiariesInfiniteQueryKey,
  createGetDiariesQueryKey,
  createGetUniverseQueryKey,
  createListReleasesQueryKey,
  type ListReleasesResponse,
  type RestoreResponse,
  withoutRelease,
} from '@cosimosi/api-client'
import { applyRestoreResult, requestRestore } from '../deletion.ts'
import { useInvalidateDiaryCalendar } from './use-invalidate-diary-calendar.ts'
import { useCompletionScope } from './use-completion-scope.ts'

// features/restore-memory api ([X2]): the single Restore call over the generated client. On success
// the group's captured snapshots are re-inserted into the episodic-memory mirror and the group is
// dropped (applyRestoreResult); the full graph re-settles on the next read (§2.8 — no polling). A
// failed call throws and applies nothing, so the group stays listed and the caller can retry. A
// loaded ListReleases list drops that diary's row at once, also for a release this session never
// captured (nothing to re-insert then), and is invalidated for the server's own list ([DEL-26]).
export function useRestoreMemory(): (diaryId: string) => Promise<RestoreResponse> {
  const transport = useTransport()
  const queryClient = useQueryClient()
  const invalidateCalendar = useInvalidateDiaryCalendar()
  const capture = useCompletionScope()
  return useCallback(
    async (diaryId: string) => {
      const isCurrent = capture()
      const response = await requestRestore(transport, { diaryId })
      if (!isCurrent()) return response
      applyRestoreResult(diaryId)
      const releasesKey = createListReleasesQueryKey(transport)
      queryClient.setQueryData<ListReleasesResponse>(releasesKey, (previous) =>
        previous ? withoutRelease(previous, diaryId) : previous,
      )
      queryClient.invalidateQueries({ queryKey: releasesKey }).catch(() => undefined)
      queryClient
        .invalidateQueries({ queryKey: createGetUniverseQueryKey(transport) })
        .catch(() => undefined)
      queryClient
        .invalidateQueries({ queryKey: createGetDiariesQueryKey(transport) })
        .catch(() => undefined)
      // The reader reads the archive through the INFINITE query — invalidate that key too so the
      // restored diary's chips + actions reappear.
      queryClient
        .invalidateQueries({
          queryKey: createGetDiariesInfiniteQueryKey(transport),
        })
        .catch(() => undefined)
      // Restore re-admits the diary to the calendar read, so its day regains its mark — exclusion was
      // never a copied flag, so nothing has to be re-derived to bring it back ([D12][X2][I1]).
      invalidateCalendar()
      return response
    },
    [transport, queryClient, invalidateCalendar, capture],
  )
}
