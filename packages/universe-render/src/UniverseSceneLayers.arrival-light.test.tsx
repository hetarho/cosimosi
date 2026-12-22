// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createFlight, innerSkyLayout, type SkyFlight } from '@cosimosi/universe'
import { SPOTLIGHT_FADE_LAMBDA, useSpotlightStore } from '@cosimosi/universe/scene'

// The scene with its real `SpotlightDim` and every other layer stubbed. `FrameTick` and
// `SceneExposure` run in mount order on a frame-driven stand-in for the renderer, and
// `SceneExposure` behaves as the real one: base read at mount, `base × level` written only when the
// level moved, restored on unmount.
const renderer = vi.hoisted(() => ({
  callbacks: new Set<{ current: (delta: number) => void }>(),
  toneMappingExposure: 1,
  writes: [] as number[],
}))
vi.mock('@cosimosi/3d-renderer', async (actual) => {
  const { useLayoutEffect, useRef } = await import('react')
  function useSubscribe(callback: (delta: number) => void) {
    const ref = useRef(callback)
    useLayoutEffect(() => {
      ref.current = callback
    })
    useLayoutEffect(() => {
      renderer.callbacks.add(ref)
      return () => void renderer.callbacks.delete(ref)
    }, [ref])
  }
  const stub = () => null
  return {
    ...(await actual<typeof import('@cosimosi/3d-renderer')>()),
    AdaptiveDprLayer: stub,
    NavigationRig: stub,
    PostFX: stub,
    SkySphere: stub,
    StarField: stub,
    FrameTick: ({ onFrame }: { readonly onFrame: (delta: number) => void }) => {
      useSubscribe(onFrame)
      return null
    },
    SceneExposure: ({ scaleRef }: { readonly scaleRef: { current: number } }) => {
      const base = useRef(renderer.toneMappingExposure)
      const applied = useRef(1)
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
vi.mock('./AwakenNeuron.tsx', () => ({ AwakenNeuron: () => null }))
vi.mock('./CellStarLayer.tsx', () => ({ CellStarLayer: () => null }))
vi.mock('./FilamentLayer.tsx', () => ({ FilamentLayer: () => null }))
vi.mock('./GistGlowLayer.tsx', () => ({ GistGlowLayer: () => null }))
vi.mock('./InnerSkyScene.tsx', () => ({ CrossingCamera: () => null, InnerSkyScene: () => null }))
vi.mock('./LatentWebLayer.tsx', () => ({ LatentWebLayer: () => null }))
vi.mock('./NebulaField.tsx', () => ({ NebulaField: () => null }))
vi.mock('./StarLayer.tsx', () => ({ StarLayer: () => null }))

import { UNIVERSE_BACKDROP, UniverseSceneLayers } from './UniverseSceneLayers.tsx'
import type { InnerSkyVisit } from './use-inner-sky.ts'
import type { UniverseSceneState } from './use-universe-scene.ts'

const HOST_EXPOSURE = 1.25
const scene = {
  bridge: { coordinates: { current: null } },
  nodeIndex: null,
  neuronCount: 0,
  latentWeb: { knots: [] },
  newNeuronIds: [],
  paletteVersion: 0,
  skyStops: [],
  wearing: { BACKGROUND: 'grainient' },
  sceneTime: '2026-01-01',
  pinned: true,
  pump: () => {},
} as unknown as UniverseSceneState
const flight: SkyFlight = createFlight(innerSkyLayout([], { current: null, index: {} }), 55, false)

function layers(visitFlight: SkyFlight | null, near: boolean, reducedMotion = false) {
  const visit = {
    flight: visitFlight,
    near,
    memories: [],
    instances: [],
    frame: () => {},
  } as unknown as InnerSkyVisit
  return (
    <UniverseSceneLayers
      scene={scene}
      visit={visit}
      onEnterInnerSky={() => {}}
      bloom={{} as never}
      backdrop={UNIVERSE_BACKDROP.web}
      reducedMotion={reducedMotion}
      onPixelRatio={() => {}}
    />
  )
}

function frame(delta: number) {
  act(() => {
    for (const callback of [...renderer.callbacks]) callback.current(delta)
  })
}

const scale = () => renderer.toneMappingExposure / HOST_EXPOSURE
const gainAt = (seconds: number) => 1 - Math.exp(-SPOTLIGHT_FADE_LAMBDA * seconds)

beforeEach(() => {
  vi.useFakeTimers()
  useSpotlightStore.getState().clear()
  renderer.callbacks.clear()
  renderer.toneMappingExposure = HOST_EXPOSURE
  renderer.writes = []
})
afterEach(() => {
  cleanup()
  vi.runAllTimers()
  vi.useRealTimers()
})

it('rises from dark in frame order: frame n applies the gain of frames 1 to n−1, each ≤ 1/30 s', () => {
  render(layers(null, false))
  frame(0.4) // a hitch on the mounting frame shows no lit frame and swallows no rise
  expect(renderer.writes).toEqual([0])
  frame(1 / 60)
  expect(renderer.writes.at(-1)).toBe(gainAt(1 / 30))
  frame(1 / 60)
  expect(renderer.writes.at(-1)).toBe(gainAt(1 / 30 + 1 / 60))
})

it('keeps one rise across the swap to the inner sky and back (no second rise on return)', () => {
  const view = render(layers(null, false))
  for (let i = 0; i < 30; i += 1) frame(1 / 60)
  const beforeSwap = renderer.writes.at(-1)!
  expect(beforeSwap).toBeGreaterThan(0)
  expect(beforeSwap).toBeLessThan(1)

  // Inside, `SpotlightDim` is swapped out (and gives the host's exposure back), but the clock the
  // layers own keeps stepping, so the rise completes there rather than waiting for the return.
  view.rerender(layers(flight, true))
  expect(renderer.toneMappingExposure).toBe(HOST_EXPOSURE)
  for (let i = 0; i < 150; i += 1) frame(1 / 60)

  view.rerender(layers(null, false))
  const writes = renderer.writes.length
  for (let i = 0; i < 30; i += 1) {
    frame(1 / 60)
    expect(scale()).toBe(1)
  }
  expect(renderer.writes).toHaveLength(writes)
})

it('starts fully lit under reduced motion', () => {
  render(layers(null, false, true))
  for (let i = 0; i < 5; i += 1) {
    frame(1 / 60)
    expect(scale()).toBe(1)
  }
  expect(renderer.writes).toEqual([])
})
