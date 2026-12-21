import { useMemo } from 'react'

import { useTransport } from '@connectrpc/connect-query'
import { useQuery } from '@tanstack/react-query'

import { createListReleasesQueryOptions } from '@cosimosi/api-client'

export interface ReleaseRow {
  diaryId: string
  memoryCount: number
  restoreDeadline: string
}

const NO_RELEASES: readonly ReleaseRow[] = Object.freeze([])

// features/restore-memory api ([DEL-27]): the caller's releases still inside their restore window,
// read from the server through `ListReleases`, so any device and a reload see the same list. While
// the read is pending or failed the result is one stable empty array: an unreadable list is the same
// as no list (the restore control shows only while a release exists), so the hook never throws to an
// error boundary and raises no toast. This session's own Release and Restore patch the cached list
// at once (use-release.ts, use-restore.ts).
export function useReleases(): readonly ReleaseRow[] {
  const transport = useTransport()
  const queryOptions = useMemo(() => createListReleasesQueryOptions(transport), [transport])
  const { data } = useQuery({ ...queryOptions, throwOnError: false })
  return useMemo(() => {
    if (!data || data.releases.length === 0) return NO_RELEASES
    return data.releases.map((release) => ({
      diaryId: release.diaryId,
      memoryCount: release.memoryCount,
      restoreDeadline: release.restoreDeadline,
    }))
  }, [data])
}
