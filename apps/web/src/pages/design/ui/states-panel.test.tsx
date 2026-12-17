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

import { T } from '../lib/showcase-copy.ts'
import { StatesPanel } from './states-panel.tsx'

// Observe the real flare pool at the renderer boundary, including the null idle buffer.
let flare: CoordinateBufferRef
let mask: Float32Array | undefined
vi.mock('@cosimosi/3d-renderer', () => ({
  SkinProvider: ({ children }: UniverseCanvasProps) => children,
  resolveActiveSkin: () => ({}),
  useSkin: () => ({ skin: { camera: {}, sky: {} } }),
  DEFAULT_GIST_SHAPE: 'halo',
  STAR_FIELD_PROFILE: {},
  GIST_INSTANCE_TINT: 'tint',
  GIST_INSTANCE_DIFFUSE: 'diffuse',
  starInstanceChannels: (arrays: object) => arrays,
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
  WebDust: (props: { mask?: Float32Array }) => {
    mask = props.mask
    return null
  },
  WebHairline: () => null,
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
  it('replays on the first click after a revisit', () => {
    mark('showcase-awaken-0', 0)
    mount().unmount()
    const next = mount()
    expect(mask).toBeUndefined()
    replay()
    expect(flare.current).not.toBeNull()
    expect(mask?.filter((value) => value === 0)).toHaveLength(1)
    expect(consumed()).toEqual([0])
    next.unmount()
    expect(claims()).toEqual(['showcase-awaken-0'])
    expect(consumed()).toEqual([0])
  })

  it.each(['preference', 'switch'])(
    'honours the motion %s without suppressing the mark',
    (mode) => {
      vi.mocked(useReducedMotion).mockReturnValue(mode === 'preference')
      const view = mount()
      if (mode === 'switch') fireEvent.click(screen.getByRole('switch'))
      replay()
      expect(flare.current).toBeNull()
      expect(mask?.filter((value) => value === 0)).toHaveLength(1)
      expect(consumed()).toEqual([])
      expect(claims()).toEqual([])
      view.unmount()
      expect(claims()).toEqual([])
      expect(consumed()).toEqual([])
    },
  )
})
