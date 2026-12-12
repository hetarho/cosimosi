// @vitest-environment jsdom
import { StrictMode } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  CoordinateBufferRef,
  InstancedNodeLayerProps,
  UniverseCanvasProps,
} from '@cosimosi/3d-renderer'
import { useReducedMotion } from '@cosimosi/ui'
import {
  resetUniverseUserState,
  useAwakenRegistryStore,
  useLatentConsumedStore,
} from '@cosimosi/universe'
import { awakenShowcaseField } from '@cosimosi/universe/showcase'
import { AwakenNeuron } from '@cosimosi/universe-render'

import { T } from '../lib/showcase-copy.ts'
import { StatesPanel } from './states-panel.tsx'

// Observe the real flare pool at the renderer boundary, including the null idle buffer.
let flare: CoordinateBufferRef
vi.mock('@cosimosi/3d-renderer', () => ({
  SkinProvider: ({ children }: UniverseCanvasProps) => children,
  resolveActiveSkin: () => ({}),
  useSkin: () => ({ skin: { camera: {}, sky: {} } }),
  DEFAULT_GIST_SHAPE: 'halo',
  STAR_FIELD_PROFILE: {},
  LATENT_FIELD_SEGMENTS: {},
  GIST_INSTANCE_TINT: 'tint',
  GIST_INSTANCE_DIFFUSE: 'diffuse',
  STAR_INSTANCE_SEED: 'seed',
  STAR_INSTANCE_SCALE: 'scale',
  STAR_INSTANCE_TINT: 'tint',
  STAR_INSTANCE_BRIGHTNESS: 'brightness',
  createStarShapeBodySource: () => ({}),
  createGistShapeBodySource: () => ({}),
  createPrimitiveBodySource: () => ({}),
  withAwakenFlareLight: () => ({}),
  UniverseCanvas: ({ children }: UniverseCanvasProps) => children,
  InstancedNodeLayer: ({ bodyId, positions }: InstancedNodeLayerProps) => {
    if (bodyId === 'awaken-pulse') flare = positions
    return null
  },
  SkySphere: () => null,
  StarField: () => null,
  LatentField: () => null,
  FrameTick: () => null,
  CameraControls: () => null,
  PostFX: () => null,
}))

vi.mock('@cosimosi/ui', async (original) => ({
  ...(await original<typeof import('@cosimosi/ui')>()),
  useReducedMotion: vi.fn(),
}))

const mount = () =>
  render(
    <StrictMode>
      <StatesPanel />
    </StrictMode>,
  )
const replay = () => fireEvent.click(screen.getByRole('button', { name: T.statesAwakenReplay }))
const claims = () => [...useAwakenRegistryStore.getState().claimed]
const consumed = () => [...useLatentConsumedStore.getState().consumed]

function mark(id: string, index: number) {
  act(() => {
    useLatentConsumedStore.getState().consume([index])
    useAwakenRegistryStore.getState().claim([id])
  })
}

beforeEach(() => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  vi.mocked(useReducedMotion).mockReturnValue(false)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  resetUniverseUserState()
})

describe('awakening preview', () => {
  it('replays after remount and leaves earlier and concurrent marks idempotent', () => {
    mark('showcase-awaken-0', 0)
    const first = mount()
    replay()
    expect(flare.current).not.toBeNull()
    mark('other-neuron', 2)
    replay()
    expect(consumed()).toEqual([0, 1, 2, 3])
    expect(claims()).toHaveLength(4)
    first.unmount()
    expect(claims()).toEqual(['showcase-awaken-0', 'other-neuron'])
    expect(consumed()).toEqual([0, 2])

    const next = mount()
    replay()
    expect(flare.current).not.toBeNull()
    expect(consumed()).toEqual([0, 2, 1])
    next.unmount()
    render(
      <AwakenNeuron
        field={awakenShowcaseField()}
        newNeuronIds={['other-neuron']}
        resolveAnchors={() => []}
      />,
    )
    expect(flare.current).toBeNull()
    expect(consumed()).toEqual([0, 2])
    expect(claims()).toEqual(['showcase-awaken-0', 'other-neuron'])
  })

  it('keeps a synchronous launch from a different owner during the same pick', () => {
    const stop = useLatentConsumedStore.subscribe(({ consumed }) => {
      if (consumed.size === 1 && consumed.has(0)) {
        useLatentConsumedStore.getState().consume([7])
        useAwakenRegistryStore.getState().claim(['concurrent'])
      }
    })
    try {
      const view = mount()
      replay()
      expect(claims()).toHaveLength(2)
      expect(consumed()).toEqual([0, 7])
      view.unmount()
      expect(claims()).toEqual(['concurrent'])
      expect(consumed()).toEqual([7])
    } finally {
      stop()
    }
  })

  it('drops the old launches on reset and leaves reused marks with the new account', () => {
    mark('old-account', 9)
    const view = mount()
    replay()
    const first = claims()[1]!
    act(resetUniverseUserState)
    mark(first, 0)
    replay()
    expect(consumed()).toEqual([0, 1])
    expect(claims()).toHaveLength(2)
    view.unmount()
    expect(claims()).toEqual([first])
    expect(consumed()).toEqual([0])
  })

  it('abandons the replay if an account clears mid-pick, then accepts a new replay', () => {
    const stop = useLatentConsumedStore.subscribe(({ consumed }) => {
      if (consumed.has(0)) resetUniverseUserState()
    })
    const view = mount()
    try {
      replay()
      expect(claims()).toEqual([])
      expect(consumed()).toEqual([])
    } finally {
      stop()
    }
    mark('new-account', 7)
    replay()
    expect(consumed()).toEqual([7, 0])
    view.unmount()
    expect(claims()).toEqual(['new-account'])
    expect(consumed()).toEqual([7])
  })

  it('does not restore a cleared account at teardown', () => {
    mark('old-account', 3)
    const view = mount()
    replay()
    act(resetUniverseUserState)
    view.unmount()
    expect(claims()).toEqual([])
    expect(consumed()).toEqual([])
  })

  it.each(['preference', 'switch'])(
    'honours the motion %s without suppressing the mark',
    (mode) => {
      vi.mocked(useReducedMotion).mockReturnValue(mode === 'preference')
      const view = mount()
      if (mode === 'switch') fireEvent.click(screen.getByRole('switch'))
      replay()
      expect(flare.current).toBeNull()
      expect(consumed()).toEqual([0])
      expect(claims()).toHaveLength(1)
      view.unmount()
      expect(claims()).toEqual([])
      expect(consumed()).toEqual([])
    },
  )
})
