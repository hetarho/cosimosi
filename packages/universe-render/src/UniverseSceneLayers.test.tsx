// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createFlight, innerSkyLayout, type SkyFlight } from '@cosimosi/universe'
import { UNIVERSE_CAMERA_RIG } from '@cosimosi/universe/scene'

// Render-less composition: every layer is replaced by a stub that records the props it was given,
// so the test reads which layers mount and what they may do without a renderer.
const { mounted, stub } = vi.hoisted(() => {
  const mounted = new Map<string, Record<string, unknown>>()
  const stub = (name: string) => (props: Record<string, unknown>) => {
    mounted.set(name, props)
    return null
  }
  return { mounted, stub }
})
vi.mock('@cosimosi/3d-renderer', async (actual) => ({
  ...(await actual<typeof import('@cosimosi/3d-renderer')>()),
  AdaptiveDprLayer: stub('AdaptiveDprLayer'),
  FrameTick: stub('FrameTick'),
  NavigationRig: stub('NavigationRig'),
  PostFX: stub('PostFX'),
  SkySphere: stub('SkySphere'),
  StarField: stub('StarField'),
}))
vi.mock('./AwakenNeuron.tsx', () => ({ AwakenNeuron: stub('AwakenNeuron') }))
vi.mock('./CellStarLayer.tsx', () => ({ CellStarLayer: stub('CellStarLayer') }))
vi.mock('./FilamentLayer.tsx', () => ({ FilamentLayer: stub('FilamentLayer') }))
vi.mock('./GistGlowLayer.tsx', () => ({ GistGlowLayer: stub('GistGlowLayer') }))
vi.mock('./InnerSkyScene.tsx', () => ({
  CrossingCamera: stub('CrossingCamera'),
  InnerSkyScene: stub('InnerSkyScene'),
}))
vi.mock('./LatentWebLayer.tsx', () => ({ LatentWebLayer: stub('LatentWebLayer') }))
vi.mock('./NebulaField.tsx', () => ({ NebulaField: stub('NebulaField') }))
vi.mock('./SpotlightDim.tsx', () => ({ SpotlightDim: stub('SpotlightDim') }))
vi.mock('./StarLayer.tsx', () => ({ StarLayer: stub('StarLayer') }))

import { UNIVERSE_BACKDROP, UniverseSceneLayers } from './UniverseSceneLayers.tsx'
import type { InnerSkyVisit } from './use-inner-sky.ts'
import type { UniverseSceneState } from './use-universe-scene.ts'

const handler = (name: string) => vi.fn().mockName(name)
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
  focusNeuron: handler('focusNeuron'),
  flyToNeuron: handler('flyToNeuron'),
  focusMemory: handler('focusMemory'),
  flyToMemory: handler('flyToMemory'),
} as unknown as UniverseSceneState
const enter = handler('enter')
const flight: SkyFlight = createFlight(innerSkyLayout([], { current: null, index: {} }), 55, false)
function show(visitFlight: SkyFlight | null, near: boolean, reducedMotion = false) {
  const visit = {
    flight: visitFlight,
    near,
    memories: [],
    instances: [],
    frame: () => {},
  } as unknown as InnerSkyVisit
  render(
    <UniverseSceneLayers
      scene={scene}
      visit={visit}
      onEnterInnerSky={enter}
      bloom={{} as never}
      backdrop={UNIVERSE_BACKDROP.web}
      reducedMotion={reducedMotion}
      onPixelRatio={() => {}}
    />,
  )
}
const outside = ['StarField', 'NebulaField', 'LatentWebLayer', 'CellStarLayer', 'StarLayer']
beforeEach(() => mounted.clear())
afterEach(cleanup)

it('draws the outside universe with its picks while no flight exists', () => {
  show(null, false)
  for (const name of outside) expect(mounted.has(name)).toBe(true)
  expect(mounted.has('InnerSkyScene')).toBe(false)
  expect(mounted.has('CrossingCamera')).toBe(false)
  expect(mounted.get('StarLayer')!.onFocus).toBe(scene.focusMemory)
  expect(mounted.get('CellStarLayer')!.onFly).toBe(scene.flyToNeuron)
  expect(mounted.get('GistGlowLayer')!.onEnterInnerSky).toBe(enter)
  expect(mounted.get('SkySphere')).toMatchObject({ effect: 'grainient', followCamera: false })
})

it('keeps the outside universe on the far part with no pick, focus, fly or enter (CONSOL-22)', () => {
  show(flight, false)
  for (const name of outside) expect(mounted.has(name)).toBe(true)
  expect(mounted.has('InnerSkyScene')).toBe(false)
  expect(mounted.get('CrossingCamera')).toMatchObject({ flight, near: false })
  for (const name of ['StarLayer', 'CellStarLayer']) {
    expect(mounted.get(name)!.onFocus).toBeUndefined()
    expect(mounted.get(name)!.onFly).toBeUndefined()
  }
  expect(mounted.get('GistGlowLayer')).toMatchObject({ onEnterInnerSky: undefined, flight })
  expect(mounted.get('SkySphere')).toMatchObject({
    effect: 'grainient',
    followCamera: false,
    radius: undefined,
  })
  expect(mounted.get('NavigationRig')).toMatchObject({ suspended: true })
})

it('swaps to the inner sky only on the near part, under the same camera owner (CONSOL-22)', () => {
  show(flight, true)
  for (const name of [...outside, 'GistGlowLayer']) expect(mounted.has(name)).toBe(false)
  expect(mounted.get('InnerSkyScene')).toMatchObject({ flight })
  expect(mounted.get('InnerSkyScene')!.onFrame).toBeUndefined()
  expect(mounted.get('CrossingCamera')).toMatchObject({ flight, near: true })
  expect(mounted.get('SkySphere')).toMatchObject({
    effect: 'galaxy',
    followCamera: true,
    radius: 14000,
  })
  expect(mounted.get('NavigationRig')).toMatchObject({ suspended: true })
})

it('hands the rig its rest float and the reduced motion of the scene (UI-10)', () => {
  show(null, false)
  expect(mounted.get('NavigationRig')).toMatchObject({
    restFloat: UNIVERSE_CAMERA_RIG.restFloat,
    reducedMotion: false,
    suspended: false,
  })
  mounted.clear()
  cleanup()
  show(null, false, true)
  expect(mounted.get('NavigationRig')).toMatchObject({ reducedMotion: true })
})
