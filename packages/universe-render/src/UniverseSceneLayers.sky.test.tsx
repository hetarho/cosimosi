// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SKY_FOLLOW_RADIUS } from '@cosimosi/3d-renderer'
import { createFlight, innerSkyLayout, type SkyFlight } from '@cosimosi/universe'

// The sky's placement across a visit (VIS-42, CONSOL-22). Every layer is a stub that records its
// props, so only the props the scene hands the sky are read.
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
} as unknown as UniverseSceneState
const flight: SkyFlight = createFlight(innerSkyLayout([], { current: null, index: {} }), 55, false)

function skyFor(visitFlight: SkyFlight | null, near: boolean) {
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
      onEnterInnerSky={() => {}}
      bloom={{} as never}
      backdrop={UNIVERSE_BACKDROP.web}
      reducedMotion={false}
      onPixelRatio={() => {}}
    />,
  )
  return mounted.get('SkySphere')
}

beforeEach(() => mounted.clear())
afterEach(cleanup)

it('centres the outer sky on the camera at rest (VIS-42)', () => {
  expect(skyFor(null, false)).toMatchObject({
    effect: 'grainient',
    followCamera: true,
    radius: SKY_FOLLOW_RADIUS,
  })
})

it('keeps the followed outer sky on the far part of a crossing (CONSOL-22)', () => {
  expect(skyFor(flight, false)).toMatchObject({
    effect: 'grainient',
    followCamera: true,
    radius: SKY_FOLLOW_RADIUS,
  })
})

it('widens to the inner galaxy sky inside', () => {
  expect(skyFor(flight, true)).toMatchObject({
    effect: 'galaxy',
    followCamera: true,
    radius: 14000,
  })
})
