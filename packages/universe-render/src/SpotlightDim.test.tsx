// @vitest-environment jsdom
import { StrictMode, useRef, type MutableRefObject } from 'react'

import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  SPOTLIGHT_FADE_LAMBDA,
  SPOTLIGHT_SCENE_DIM,
  useSpotlightStore,
} from '@cosimosi/universe/scene'

// The host's exposure, deliberately not 1, so a restore is observable.
const HOST_EXPOSURE = 1.25

// A frame-driven stand-in for the renderer: `FrameTick` and `SceneExposure` subscribe in mount
// order, as R3F's `useFrame` does, and `SceneExposure` behaves as the real one — it reads the host's
// exposure at mount, writes `base × level` only when the level moved, and restores on unmount.
const renderer = vi.hoisted(() => ({
  onFrame: null as ((delta: number) => void) | null,
  exposure: null as MutableRefObject<number> | null,
  callbacks: new Set<{ current: (delta: number) => void }>(),
  toneMappingExposure: 1,
  writes: [] as number[],
}))

vi.mock('@cosimosi/3d-renderer', async () => {
  const { useLayoutEffect, useRef: useMountRef } = await import('react')
  function useSubscribe(callback: (delta: number) => void) {
    const ref = useMountRef(callback)
    useLayoutEffect(() => {
      ref.current = callback
    })
    useLayoutEffect(() => {
      renderer.callbacks.add(ref)
      return () => void renderer.callbacks.delete(ref)
    }, [ref])
  }
  return {
    FrameTick: ({ onFrame }: { readonly onFrame: (delta: number) => void }) => {
      renderer.onFrame = onFrame
      useSubscribe(onFrame)
      return null
    },
    SceneExposure: ({ scaleRef }: { readonly scaleRef: MutableRefObject<number> }) => {
      renderer.exposure = scaleRef
      const base = useMountRef(renderer.toneMappingExposure)
      const applied = useMountRef(1)
      useLayoutEffect(() => {
        const restore = base.current
        return () => {
          renderer.toneMappingExposure = restore
        }
      }, [base])
      useSubscribe(() => {
        if (scaleRef.current === applied.current) return
        applied.current = scaleRef.current
        renderer.toneMappingExposure = base.current * scaleRef.current
        renderer.writes.push(scaleRef.current)
      })
      return null
    },
  }
})

import { FrameTick } from '@cosimosi/3d-renderer'

import { createArrivalLight, stepArrivalLight } from './arrival-light.ts'
import { SpotlightDim } from './SpotlightDim.tsx'

function frame(delta: number) {
  act(() => {
    for (const callback of [...renderer.callbacks]) callback.current(delta)
  })
}

const level = () => renderer.exposure!.current
const gainAt = (seconds: number) => 1 - Math.exp(-SPOTLIGHT_FADE_LAMBDA * seconds)

/** The scene's side of the arrival, as `UniverseSceneLayers` holds it: the clock's ref, stepped by
 *  the frame callback mounted before `SpotlightDim`, and kept while `SpotlightDim` comes and goes. */
function Arrival({
  shown = true,
  dimReducedMotion = false,
}: {
  readonly shown?: boolean
  readonly dimReducedMotion?: boolean
}) {
  const arrival = useRef(createArrivalLight(false))
  return (
    <>
      <FrameTick onFrame={(delta) => stepArrivalLight(arrival.current, delta, false)} />
      {shown && <SpotlightDim reducedMotion={dimReducedMotion} arrival={arrival} />}
    </>
  )
}

describe('SpotlightDim lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useSpotlightStore.getState().clear()
    renderer.onFrame = null
    renderer.exposure = null
    renderer.callbacks.clear()
    renderer.toneMappingExposure = HOST_EXPOSURE
    renderer.writes = []
  })

  afterEach(() => {
    vi.runAllTimers()
    vi.useRealTimers()
    useSpotlightStore.getState().clear()
  })

  it('keeps a diary-armed spotlight through StrictMode cleanup and still plays the dim', () => {
    useSpotlightStore.getState().spotlight(['memory-a'])

    const view = render(
      <StrictMode>
        <SpotlightDim reducedMotion />
      </StrictMode>,
    )
    vi.runAllTimers()

    expect(useSpotlightStore.getState().memoryIds).toEqual(['memory-a'])
    act(() => renderer.onFrame?.(1 / 60))
    expect(renderer.exposure?.current).toBe(SPOTLIGHT_SCENE_DIM)

    view.unmount()
    vi.runAllTimers()
    expect(useSpotlightStore.getState().memoryIds).toEqual([])
  })
})

describe('SpotlightDim arrival light', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useSpotlightStore.getState().clear()
    renderer.onFrame = null
    renderer.exposure = null
    renderer.callbacks.clear()
    renderer.toneMappingExposure = HOST_EXPOSURE
    renderer.writes = []
  })

  afterEach(() => {
    vi.runAllTimers()
    vi.useRealTimers()
    useSpotlightStore.getState().clear()
  })

  it('draws the mounting frame dark and rises to exactly 1, then stops writing', () => {
    render(<Arrival />)

    frame(0.5) // a compile hitch: the first frame is still dark, and adds only 1/30 s
    expect(level()).toBe(0)
    expect(renderer.toneMappingExposure).toBe(0)
    frame(1 / 60)
    expect(level()).toBe(gainAt(1 / 30))
    frame(1 / 60)
    expect(level()).toBe(gainAt(1 / 30 + 1 / 60))

    for (let i = 0; i < 180; i += 1) frame(1 / 60)
    expect(level()).toBe(1)
    expect(renderer.toneMappingExposure).toBe(HOST_EXPOSURE)

    const writes = renderer.writes.length
    for (let i = 0; i < 60; i += 1) frame(1 / 60)
    expect(renderer.writes).toHaveLength(writes)
  })

  it('takes a spotlight armed on arrival as dim × gain while the light rises', () => {
    useSpotlightStore.getState().spotlight(['memory-a'])
    // The dim has no ramp here, so the level is exactly the spotlight's dim times the arrival gain.
    render(<Arrival dimReducedMotion />)

    frame(1 / 60)
    expect(level()).toBe(0)
    frame(1 / 60)
    expect(level()).toBe(SPOTLIGHT_SCENE_DIM * gainAt(1 / 60))
    frame(1 / 60)
    expect(level()).toBe(SPOTLIGHT_SCENE_DIM * gainAt(2 / 60))

    // Settled (≈2.03 s) inside the hold (4.5 s): the existing dim, no more and no less.
    for (let i = 0; i < 130; i += 1) frame(1 / 60)
    expect(useSpotlightStore.getState().memoryIds).toEqual(['memory-a'])
    expect(level()).toBe(SPOTLIGHT_SCENE_DIM)
  })

  it('writes no second rise when remounted after the gain has settled', () => {
    const view = render(<Arrival />)
    for (let i = 0; i < 180; i += 1) frame(1 / 60)
    expect(level()).toBe(1)

    view.rerender(<Arrival shown={false} />)
    frame(1 / 60)
    view.rerender(<Arrival />)
    const writes = renderer.writes.length
    for (let i = 0; i < 10; i += 1) {
      frame(1 / 60)
      expect(level()).toBe(1)
    }
    expect(renderer.writes).toHaveLength(writes)
    expect(renderer.toneMappingExposure).toBe(HOST_EXPOSURE)
  })

  it("gives the host's exposure back when unmounted mid-rise", () => {
    const view = render(<Arrival />)
    for (let i = 0; i < 5; i += 1) frame(1 / 60)
    expect(renderer.toneMappingExposure).toBeLessThan(HOST_EXPOSURE)

    view.unmount()
    expect(renderer.toneMappingExposure).toBe(HOST_EXPOSURE)
  })
})
