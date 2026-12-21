// @vitest-environment jsdom
import { Code, ConnectError } from '@connectrpc/connect'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LaunchStarsResponse, SplitDiaryResponse } from '@cosimosi/api-client'
import { invalidateUserScope } from '@cosimosi/auth/scope'

import { useDiaryDraftStore } from '../diary-draft-store.ts'
import { useProposalStore } from '../proposal-store.ts'
import { createFlowHarness, deferred, type FlowHarnessOptions } from './flow-test-harness.tsx'
import { useWritingFlowController, type WritingFlowRequests } from './use-writing-flow.ts'

const split = {
  memories: [{ name: 'harbor', mood: 'CALM', sourceText: 'the harbor', neurons: [] }],
} as unknown as SplitDiaryResponse

function renderWritingFlow(
  requests: Partial<WritingFlowRequests>,
  memory: FlowHarnessOptions['memory'] = {},
) {
  const onError = vi.fn()
  const injected: WritingFlowRequests = {
    split: vi.fn(() => Promise.resolve(split)),
    revise: vi.fn(() => Promise.resolve(split)),
    launch: vi.fn(() =>
      Promise.resolve({
        pastDated: true,
        memoryIds: [],
        diaryId: 'diary-1',
      } as unknown as LaunchStarsResponse),
    ),
    ...requests,
  }
  const { wrapper } = createFlowHarness({ memory })
  const rendered = renderHook(() => useWritingFlowController({ onError, requests: injected }), {
    wrapper,
  })
  return { onError, requests: injected, ...rendered }
}

function openAndWrite(result: { current: ReturnType<typeof useWritingFlowController> }) {
  act(() => result.current.open())
  act(() => useDiaryDraftStore.getState().setBody('I walked to the harbor.'))
}

describe('useWritingFlowController', () => {
  // Unmount every rendered hook so a store subscription never outlives its test.
  afterEach(cleanup)

  beforeEach(() => {
    useProposalStore.getState().reset()
  })

  it('reviews the split the server proposed', async () => {
    const { result } = renderWritingFlow({})
    openAndWrite(result)

    act(() => result.current.runSplit())

    await waitFor(() => expect(result.current.status).toBe('reviewing'))
    expect(useProposalStore.getState().memories).toHaveLength(1)
  })

  it('returns to writing with the error after a failed split', async () => {
    const { result, onError } = renderWritingFlow({
      split: vi.fn(() => Promise.reject(new ConnectError('down', Code.Unavailable))),
    })
    openAndWrite(result)

    act(() => result.current.runSplit())

    await waitFor(() => expect(result.current.status).toBe('writing'))
    expect(result.current.errorKind).toBe('split')
    expect(onError).toHaveBeenCalledOnce()
  })

  it('drops a split that lands after the user scope was invalidated', async () => {
    const pending = deferred<SplitDiaryResponse>()
    const { result } = renderWritingFlow({ split: vi.fn(() => pending.promise) })
    openAndWrite(result)

    act(() => result.current.runSplit())
    invalidateUserScope()
    await act(async () => {
      pending.resolve(split)
      await pending.promise
    })

    expect(result.current.status).toBe('splitting')
    expect(useProposalStore.getState().memories).toHaveLength(0)
  })

  it('drops a split that lands after the flow was closed and reopened', async () => {
    const pending = deferred<SplitDiaryResponse>()
    const { result } = renderWritingFlow({ split: vi.fn(() => pending.promise) })
    openAndWrite(result)

    act(() => result.current.runSplit())
    act(() => result.current.close())
    openAndWrite(result)
    await act(async () => {
      pending.resolve(split)
      await pending.promise
    })

    expect(result.current.status).toBe('writing')
    expect(useProposalStore.getState().memories).toHaveLength(0)
  })

  it('applies nothing when the flow unmounts mid-request', async () => {
    const pending = deferred<SplitDiaryResponse>()
    const { result, onError, unmount } = renderWritingFlow({ split: vi.fn(() => pending.promise) })
    openAndWrite(result)

    act(() => result.current.runSplit())
    unmount()
    pending.reject(new ConnectError('down', Code.Unavailable))
    await pending.promise.catch(() => undefined)

    expect(onError).not.toHaveBeenCalled()
  })

  describe("the server's today", () => {
    const withToday = {
      getUniverse: () => ({ universeTime: '2026-07-01' }),
      syncStatus: () => ({ needsSync: false, today: '2026-07-10' }),
    }

    it('seeds the draft date with the cached SyncStatus today and caps it there', async () => {
      const { result } = renderWritingFlow({}, withToday)
      await waitFor(() => expect(result.current.maxDiaryDate).toBe('2026-07-10'))

      act(() => result.current.open())

      expect(useDiaryDraftStore.getState().diaryDate).toBe('2026-07-10')
      expect(result.current.dateAfterMax).toBe(false)
    })

    it("follows the server's day that arrives while the date is untouched", async () => {
      const pending = deferred<{ needsSync: boolean; today: string }>()
      const { result } = renderWritingFlow({}, { ...withToday, syncStatus: () => pending.promise })
      act(() => result.current.open())
      const fallback = useDiaryDraftStore.getState().diaryDate
      expect(fallback).not.toBe('2026-07-10')

      await act(async () => {
        pending.resolve({ needsSync: false, today: '2026-07-10' })
        await pending.promise
      })

      await waitFor(() => expect(useDiaryDraftStore.getState().diaryDate).toBe('2026-07-10'))
    })

    it('never overwrites a date the writer changed', async () => {
      const pending = deferred<{ needsSync: boolean; today: string }>()
      const { result } = renderWritingFlow({}, { ...withToday, syncStatus: () => pending.promise })
      act(() => result.current.open())
      act(() => useDiaryDraftStore.getState().setDiaryDate('2026-06-05'))

      await act(async () => {
        pending.resolve({ needsSync: false, today: '2026-07-10' })
        await pending.promise
      })

      await waitFor(() => expect(result.current.maxDiaryDate).toBe('2026-07-10'))
      expect(useDiaryDraftStore.getState().diaryDate).toBe('2026-06-05')
    })

    it('seeds the device-local day when the read fails', async () => {
      const { result } = renderWritingFlow(
        {},
        {
          ...withToday,
          syncStatus: () => {
            throw new ConnectError('down', Code.Unavailable)
          },
        },
      )
      act(() => result.current.open())

      const seeded = useDiaryDraftStore.getState().diaryDate
      expect(seeded).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(result.current.maxDiaryDate).toBe(seeded)
    })

    it('sends no split while a well-formed date is after the maximum', async () => {
      const { result, requests } = renderWritingFlow({}, withToday)
      await waitFor(() => expect(result.current.maxDiaryDate).toBe('2026-07-10'))
      openAndWrite(result)
      act(() => useDiaryDraftStore.getState().setDiaryDate('2026-07-11'))
      expect(result.current.dateAfterMax).toBe(true)

      act(() => result.current.runSplit())

      expect(requests.split).not.toHaveBeenCalled()
      expect(result.current.status).toBe('writing')
    })

    it('leaves a malformed date to the server', async () => {
      const { result, requests } = renderWritingFlow({}, withToday)
      await waitFor(() => expect(result.current.maxDiaryDate).toBe('2026-07-10'))
      openAndWrite(result)
      act(() => useDiaryDraftStore.getState().setDiaryDate('2026-7-99'))
      expect(result.current.dateAfterMax).toBe(false)

      act(() => result.current.runSplit())

      expect(requests.split).toHaveBeenCalledOnce()
    })
  })

  describe('skipped dates', () => {
    it('predicts a launch that skips dates from the cached universe time', async () => {
      const { result } = renderWritingFlow(
        {},
        {
          getUniverse: () => ({ universeTime: '2026-07-01' }),
          syncStatus: () => ({ needsSync: false, today: '2026-07-10' }),
        },
      )
      await waitFor(() => expect(result.current.maxDiaryDate).toBe('2026-07-10'))
      act(() => result.current.open())

      // the seeded day (07-10) is nine days past the 07-01 clock
      await waitFor(() => expect(result.current.skipsDates).toBe(true))
      act(() => useDiaryDraftStore.getState().setDiaryDate('2026-07-02'))
      expect(result.current.skipsDates).toBe(false)
      act(() => useDiaryDraftStore.getState().setDiaryDate('2026-07-03'))
      await waitFor(() => expect(result.current.skipsDates).toBe(true))
    })

    it('is false while the universe read is empty or failed', async () => {
      const empty = renderWritingFlow({}, { getUniverse: () => ({ universeTime: '' }) })
      act(() => empty.result.current.open())
      act(() => useDiaryDraftStore.getState().setDiaryDate('2030-01-01'))
      expect(empty.result.current.skipsDates).toBe(false)
      cleanup()

      const failed = renderWritingFlow(
        {},
        {
          getUniverse: () => {
            throw new ConnectError('down', Code.Unavailable)
          },
        },
      )
      act(() => failed.result.current.open())
      act(() => useDiaryDraftStore.getState().setDiaryDate('2030-01-01'))
      expect(failed.result.current.skipsDates).toBe(false)
    })
  })

  describe('discarding a written draft', () => {
    it('closes at once for a blank body and no proposal', () => {
      const { result } = renderWritingFlow({})
      act(() => result.current.open())
      act(() => useDiaryDraftStore.getState().setBody('   '))

      act(() => result.current.requestClose())

      expect(result.current.status).toBe('idle')
      expect(result.current.discardPending).toBe(false)
    })

    it('asks once and keeps the session until the question is answered', () => {
      const { result } = renderWritingFlow({})
      openAndWrite(result)

      act(() => result.current.requestClose())
      act(() => result.current.requestClose())

      expect(result.current.discardPending).toBe(true)
      expect(result.current.status).toBe('writing')
      expect(result.current.body).toBe('I walked to the harbor.')

      act(() => result.current.keepWriting())
      expect(result.current.discardPending).toBe(false)
      expect(result.current.status).toBe('writing')
      expect(result.current.body).toBe('I walked to the harbor.')

      act(() => result.current.requestClose())
      act(() => result.current.confirmDiscard())
      expect(result.current.status).toBe('idle')
      expect(result.current.discardPending).toBe(false)
      expect(result.current.body).toBe('I walked to the harbor.')
    })

    it('asks while a proposal is under review, keeping the proposal', async () => {
      const { result } = renderWritingFlow({})
      openAndWrite(result)
      act(() => result.current.runSplit())
      await waitFor(() => expect(result.current.status).toBe('reviewing'))

      act(() => result.current.requestClose())

      expect(result.current.discardPending).toBe(true)
      expect(result.current.status).toBe('reviewing')
      expect(result.current.proposal).toHaveLength(1)
    })

    it('clears the question when a launch lands while it is up', async () => {
      const pending = deferred<LaunchStarsResponse>()
      const { result } = renderWritingFlow({ launch: vi.fn(() => pending.promise) })
      openAndWrite(result)
      act(() => result.current.runSplit())
      await waitFor(() => expect(result.current.status).toBe('reviewing'))
      act(() => result.current.runLaunch())
      act(() => result.current.requestClose())
      expect(result.current.discardPending).toBe(true)

      await act(async () => {
        pending.resolve({
          pastDated: true,
          memoryIds: [],
          diaryId: 'd',
        } as unknown as LaunchStarsResponse)
        await pending.promise
      })

      await waitFor(() => expect(result.current.status).toBe('idle'))
      expect(result.current.discardPending).toBe(false)
    })
  })
})
