// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { VALUES } from '@cosimosi/config'
import { useOverviewHold } from './use-overview-hold.ts'

describe('useOverviewHold', () => {
  const duration = VALUES.demo.revealHoldMs
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('only holds the camera after a skip and hands it off after the reveal interval', () => {
    const { result } = renderHook(useOverviewHold)
    expect(result.current.holding).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
    act(result.current.begin)
    expect(result.current.holding).toBe(true)
    act(() => {
      vi.advanceTimersByTime(duration - 1)
    })
    expect(result.current.holding).toBe(true)
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(result.current.holding).toBe(false)
  })

  it('replaces a pending hold and cancels it on unmount', () => {
    const { result, unmount } = renderHook(useOverviewHold)
    act(result.current.begin)
    act(() => {
      vi.advanceTimersByTime(duration - 1)
    })
    act(result.current.begin)
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(result.current.holding).toBe(true)
    expect(vi.getTimerCount()).toBe(1)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
