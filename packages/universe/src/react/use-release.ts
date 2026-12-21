import { useCallback } from 'react'

import { useTransport } from '@connectrpc/connect-query'
import { useQueryClient } from '@tanstack/react-query'

import {
  createGetDiariesInfiniteQueryKey,
  createGetDiariesQueryKey,
  createGetUniverseQueryKey,
  createListReleasesQueryKey,
  type ListReleasesResponse,
  type ReleaseResponse,
  withRelease,
} from '@cosimosi/api-client'
import { VALUES } from '@cosimosi/config'
import { applyReleaseResult, requestRelease } from '../deletion.ts'
import { useInvalidateDiaryCalendar } from './use-invalidate-diary-calendar.ts'
import { useCompletionScope } from './use-completion-scope.ts'

// features/delete-memory api ([X1][X2]): the single Release call over the generated client. On
// success the returned ids are optimistically removed from the episodic-memory mirror and the
// group is recorded for restore (applyReleaseResult); a failed call throws and applies nothing, so
// the caller keeps the confirm open (retriable). A loaded ListReleases list gets the row at once
// (only a loaded one: a partial list would read as the whole), then is invalidated so the server's
// own deadline replaces the client's derivation ([DEL-26]). The read invalidations let the canvas + archive
// re-settle authoritatively on the next read (§2.8 — no polling). Stable identity for effect deps.
export function useReleaseMemory(): (diaryId: string) => Promise<ReleaseResponse> {
  const transport = useTransport()
  const queryClient = useQueryClient()
  const invalidateCalendar = useInvalidateDiaryCalendar()
  const capture = useCompletionScope()
  return useCallback(
    async (diaryId: string) => {
      const isCurrent = capture()
      const response = await requestRelease(transport, { diaryId })
      if (!isCurrent()) return response
      applyReleaseResult(response)
      const releasesKey = createListReleasesQueryKey(transport)
      queryClient.setQueryData<ListReleasesResponse>(releasesKey, (previous) =>
        previous
          ? withRelease(previous, response, VALUES.release.softDeleteRetentionDays)
          : previous,
      )
      queryClient.invalidateQueries({ queryKey: releasesKey }).catch(() => undefined)
      queryClient
        .invalidateQueries({ queryKey: createGetUniverseQueryKey(transport) })
        .catch(() => undefined)
      queryClient
        .invalidateQueries({ queryKey: createGetDiariesQueryKey(transport) })
        .catch(() => undefined)
      // The reader reads the archive through the INFINITE query — invalidate that key too, or its
      // live-memory chips + delete action stay stale after a release.
      queryClient
        .invalidateQueries({
          queryKey: createGetDiariesInfiniteQueryKey(transport),
        })
        .catch(() => undefined)
      // A released diary drops out of the calendar read's anti-join too, so its day loses its mark
      // entirely when the release was that day's only writing ([D12][X2]).
      invalidateCalendar()
      return response
    },
    [transport, queryClient, invalidateCalendar, capture],
  )
}
