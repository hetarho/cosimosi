// @vitest-environment jsdom
import { Code, ConnectError } from '@connectrpc/connect'
import { useQuery } from '@tanstack/react-query'
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createListReleasesQueryKey,
  createListReleasesQueryOptions,
  type ListReleasesResponse,
} from '@cosimosi/api-client'
import { VALUES } from '@cosimosi/config'

import { useEpisodicMemoryStore } from '../episodic-memory-store.ts'
import { useReleasedGroupsStore } from '../released-groups-store.ts'
import { createFlowHarness, deferred } from './flow-test-harness.tsx'
import { useReleaseMemory } from './use-release.ts'
import { useRestoreMemory } from './use-restore.ts'

const row = (diaryId: string, restoreDeadline: string, memoryCount = 1) => ({
  diaryId,
  memoryCount,
  restoreDeadline,
})
const server = [row('a', '2026-08-01T00:00:00Z', 2)]

// The harness transport answers `listReleases` from `rows`; once `hold` is set the next response
// waits for the test, so the cache can be read while the refetch is still pending.
function setup(options: { failMutation?: boolean } = {}) {
  const held = deferred<{ releases: ReturnType<typeof row>[] }>()
  const state = { calls: 0, hold: false }
  const listReleases = vi.fn(() => {
    state.calls += 1
    return state.hold ? held.promise : { releases: server }
  })
  const fail = () => {
    throw new ConnectError('refused', Code.FailedPrecondition)
  }
  const harness = createFlowHarness({
    memory: {
      listReleases,
      release: options.failMutation
        ? fail
        : (request) => ({
            diaryId: request.diaryId,
            episodicMemoryIds: ['m1', 'm2', 'm3'],
            deletedAt: '2026-07-10T00:00:00Z',
          }),
      restore: options.failMutation
        ? fail
        : (request) => ({ diaryId: request.diaryId, episodicMemoryIds: [] }),
    },
  })
  const loaded = () =>
    harness.queryClient.getQueryData<ListReleasesResponse>(
      createListReleasesQueryKey(harness.transport),
    )
  const load = () =>
    harness.queryClient.fetchQuery(createListReleasesQueryOptions(harness.transport))
  return { ...harness, state, held, listReleases, loaded, load }
}

describe('release and restore keep the cached ListReleases list current', () => {
  beforeEach(() => {
    useEpisodicMemoryStore.getState().setAll([])
    useReleasedGroupsStore.getState().reset()
  })
  afterEach(cleanup)

  it('puts the released row in a loaded list before the refetch settles', async () => {
    const { wrapper, state, held, loaded, load, queryClient, transport } = setup()
    await load()
    // An observer keeps the list active, so the invalidation refetches it (held by the test).
    renderHook(() => useQuery(createListReleasesQueryOptions(transport)), { wrapper })
    const { result } = renderHook(() => useReleaseMemory(), { wrapper })
    state.hold = true

    await act(() => result.current('b'))

    const added = loaded()?.releases.find((r) => r.diaryId === 'b')
    expect(added?.memoryCount).toBe(3)
    const expected = new Date(
      Date.parse('2026-07-10T00:00:00Z') + VALUES.release.softDeleteRetentionDays * 86_400_000,
    )
    expect(Date.parse(added?.restoreDeadline ?? '')).toBe(expected.getTime())
    expect(queryClient.getQueryState(createListReleasesQueryKey(transport))?.fetchStatus).toBe(
      'fetching',
    )

    held.resolve({
      releases: [row('a', '2026-08-01T00:00:00Z', 2), row('b', '2026-08-09T00:00:00Z', 3)],
    })
    await act(() => held.promise)
  })

  it('removes the row on restore before the refetch settles, also without a captured group', async () => {
    const { wrapper, state, held, loaded, load, transport } = setup()
    await load()
    renderHook(() => useQuery(createListReleasesQueryOptions(transport)), { wrapper })
    expect(useReleasedGroupsStore.getState().groups).toHaveLength(0)
    const { result } = renderHook(() => useRestoreMemory(), { wrapper })
    state.hold = true

    await act(() => result.current('a'))

    expect(loaded()?.releases).toEqual([])
    expect(useEpisodicMemoryStore.getState().ids).toEqual([])

    held.resolve({ releases: [] })
    await act(() => held.promise)
  })

  it('writes no partial list when none is loaded, and invalidates the key on success', async () => {
    const { wrapper, loaded, queryClient, transport } = setup()
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const release = renderHook(() => useReleaseMemory(), { wrapper })
    const restore = renderHook(() => useRestoreMemory(), { wrapper })

    await act(() => release.result.current('b'))
    await act(() => restore.result.current('b'))

    expect(loaded()).toBeUndefined()
    const keys = invalidate.mock.calls.map(([filters]) => JSON.stringify(filters?.queryKey))
    const listKey = JSON.stringify(createListReleasesQueryKey(transport))
    expect(keys.filter((key) => key === listKey)).toHaveLength(2)
  })

  it('leaves a loaded list as it was when the mutation fails', async () => {
    const { wrapper, loaded, load, queryClient } = setup({ failMutation: true })
    await load()
    const before = loaded()
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const release = renderHook(() => useReleaseMemory(), { wrapper })
    const restore = renderHook(() => useRestoreMemory(), { wrapper })

    await act(async () => {
      await expect(release.result.current('b')).rejects.toThrow()
      await expect(restore.result.current('a')).rejects.toThrow()
    })

    expect(loaded()).toBe(before)
    expect(invalidate).not.toHaveBeenCalled()
  })
})
