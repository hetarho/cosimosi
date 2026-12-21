// @vitest-environment jsdom
import { Code, ConnectError } from '@connectrpc/connect'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useOpenedDiaryBodyStore } from '../opened-diary-body-store.ts'
import { resetUniverseUserState } from '../user-state-reset.ts'
import type { ViewDiaryInput, ViewDiaryResponse } from '../view-diary.ts'
import { createFlowHarness, deferred } from './flow-test-harness.tsx'
import { useDiaryArchiveNavigation } from './use-diary-archive-navigation.ts'
import { useDiaryReadController } from './use-diary-read.ts'

const read = { body: 'the whole day, verbatim' } as ViewDiaryResponse
const shortfall = new ConnectError('refused', Code.ResourceExhausted)

function renderRead(request: (input: ViewDiaryInput) => Promise<ViewDiaryResponse>) {
  const ports = { onError: vi.fn(), invalidateBalance: vi.fn(), request: vi.fn(request) }
  const { wrapper } = createFlowHarness({
    memory: { getDiaries: () => ({ diaries: [], nextPageToken: '' }) },
  })
  const mount = () =>
    renderHook(() => useDiaryReadController({ ...ports, diaryId: 'diary-1' }), { wrapper })
  return { ports, wrapper, mount, ...mount() }
}

const operationIds = (ports: { request: { mock: { calls: [ViewDiaryInput][] } } }) =>
  ports.request.mock.calls.map(([input]) => input.operationId)

describe('useDiaryReadController', () => {
  afterEach(cleanup)
  beforeEach(() => useOpenedDiaryBodyStore.getState().clear())

  it('stays locked and sends nothing until the cost display proceeds', async () => {
    const { ports, result } = renderRead(() => Promise.resolve(read))
    expect(result.current.phase).toBe('locked')
    expect(result.current.body).toBeNull()

    act(() => result.current.begin())
    expect(result.current.phase).toBe('quoting')
    act(() => result.current.cancel())
    expect(result.current.phase).toBe('locked')
    expect(ports.request).not.toHaveBeenCalled()

    act(() => result.current.begin())
    await act(() => result.current.proceed())
    expect(ports.request).toHaveBeenCalledOnce()
    expect(ports.request.mock.calls[0]![0].diaryId).toBe('diary-1')
    expect(result.current.phase).toBe('opened')
    expect(result.current.body).toBe('the whole day, verbatim')
    expect(ports.invalidateBalance).toHaveBeenCalledOnce()
  })

  it('reopening the entry in the same reader visit shows the body with no second read', async () => {
    const { ports, result, unmount, mount } = renderRead(() => Promise.resolve(read))
    act(() => result.current.begin())
    await act(() => result.current.proceed())
    unmount()

    const reopened = mount()
    expect(reopened.result.current.phase).toBe('opened')
    expect(reopened.result.current.body).toBe('the whole day, verbatim')
    expect(ports.request).toHaveBeenCalledOnce()
  })

  it('leaving the reader locks the entry again', async () => {
    const { ports, wrapper, result, unmount, mount } = renderRead(() => Promise.resolve(read))
    const reader = renderHook(
      () => useDiaryArchiveNavigation({ query: {}, onQueryChange: vi.fn(), view: 'list' }),
      { wrapper },
    )
    act(() => result.current.begin())
    await act(() => result.current.proceed())
    unmount()
    reader.unmount()

    const remounted = mount()
    expect(remounted.result.current.phase).toBe('locked')
    expect(remounted.result.current.body).toBeNull()
    expect(ports.request).toHaveBeenCalledOnce()
  })

  it('an account reset drops the bodies read', async () => {
    const { result } = renderRead(() => Promise.resolve(read))
    act(() => result.current.begin())
    await act(() => result.current.proceed())
    act(() => resetUniverseUserState())
    expect(result.current.body).toBeNull()
    expect(useOpenedDiaryBodyStore.getState().byId).toEqual({})
  })

  it('retries an ambiguous failure under the same operation id', async () => {
    let calls = 0
    const { ports, result } = renderRead(() =>
      ++calls === 1
        ? Promise.reject(new ConnectError('down', Code.Unavailable))
        : Promise.resolve(read),
    )
    act(() => result.current.begin())
    await act(() => result.current.proceed())
    expect(result.current.phase).toBe('failed')
    expect(result.current.failed).toBe(true)
    expect(ports.onError).toHaveBeenCalledOnce()

    await act(async () => {
      result.current.retry()
    })
    await waitFor(() => expect(result.current.phase).toBe('opened'))
    const [first, second] = operationIds(ports)
    expect(second).toBe(first)
  })

  it('a known refusal returns to the cost display under a new operation id', async () => {
    let calls = 0
    const { ports, result } = renderRead(() =>
      ++calls === 1 ? Promise.reject(shortfall) : Promise.resolve(read),
    )
    act(() => result.current.begin())
    await act(() => result.current.proceed())
    expect(result.current.phase).toBe('quoting')
    expect(ports.invalidateBalance).toHaveBeenCalledOnce()
    expect(ports.onError).toHaveBeenCalledWith(shortfall)

    await act(() => result.current.proceed())
    const [first, second] = operationIds(ports)
    expect(second).not.toBe(first)
    expect(result.current.phase).toBe('opened')
  })

  it('is busy while the read is in flight and suppresses a second proceed', async () => {
    const pending = deferred<ViewDiaryResponse>()
    const { ports, result } = renderRead(() => pending.promise)
    act(() => result.current.begin())
    let first!: Promise<void>
    act(() => {
      first = result.current.proceed()
    })
    expect(result.current.busy).toBe(true)
    await act(() => result.current.proceed())
    expect(ports.request).toHaveBeenCalledOnce()
    await act(async () => {
      pending.resolve(read)
      await first
    })
    expect(result.current.busy).toBe(false)
    expect(result.current.phase).toBe('opened')
  })
})
