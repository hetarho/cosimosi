// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// Render-less composition: every layer is replaced by a stub that records the props it was given,
// so the test reads what the nebula field is handed without a renderer.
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
function show(reducedMotion: boolean) {
  const visit = {
    flight: null,
    near: false,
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
beforeEach(() => mounted.clear())
afterEach(cleanup)

it('hands the scene reduced-motion preference to the nebula field', () => {
  for (const reducedMotion of [false, true]) {
    mounted.clear()
    show(reducedMotion)
    expect(mounted.get('NebulaField')).toMatchObject({ reducedMotion })
    cleanup()
  }
})
