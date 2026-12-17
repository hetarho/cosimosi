// @vitest-environment jsdom
import { StrictMode, useLayoutEffect } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CoordinateBufferRef, InstancedNodeLayerProps } from '@cosimosi/3d-renderer'
import {
  resetUniverseUserState,
  useAwakenRegistryStore,
  useLatentConsumedStore,
} from '@cosimosi/universe'
import { awakenShowcaseWeb } from '@cosimosi/universe/showcase'

// Observe the real flare pool at the renderer boundary, including the null idle buffer.
let flare: CoordinateBufferRef
vi.mock('@cosimosi/3d-renderer', () => ({
  FrameTick: () => null,
  InstancedNodeLayer: ({ bodyId, positions }: InstancedNodeLayerProps) => {
    if (bodyId === 'awaken-pulse') flare = positions
    return null
  },
  createPrimitiveBodySource: () => ({}),
  withAwakenFlareLight: (primitive: unknown) => primitive,
}))

import { AwakenNeuron } from './AwakenNeuron.tsx'
import { useAwakenReplay } from './use-awaken-replay.ts'

const field = awakenShowcaseWeb().knots
let preview: ReturnType<typeof useAwakenReplay>

function Preview() {
  const state = useAwakenReplay()
  useLayoutEffect(() => {
    preview = state
  }, [state])
  const { replay, flare: awaken } = state
  return (
    <>
      <button onClick={replay}>replay</button>
      <AwakenNeuron field={field} {...awaken} />
    </>
  )
}

const mount = () =>
  render(
    <StrictMode>
      <Preview />
    </StrictMode>,
  )
const replay = () => fireEvent.click(screen.getByRole('button', { name: 'replay' }))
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
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  resetUniverseUserState()
})

describe('useAwakenReplay', () => {
  it('replays after remount and leaves earlier and concurrent marks idempotent', () => {
    mark('showcase-awaken-0', 0)
    const first = mount()
    replay()
    expect(flare.current).not.toBeNull()
    mark('other-neuron', 2)
    replay()
    expect([...preview.consumed]).toEqual([0, 1])
    expect(preview.flare.marks.registry.getState().claimed.size).toBe(2)
    expect(consumed()).toEqual([0, 2])
    expect(claims()).toEqual(['showcase-awaken-0', 'other-neuron'])
    first.unmount()
    expect(claims()).toEqual(['showcase-awaken-0', 'other-neuron'])
    expect(consumed()).toEqual([0, 2])

    const next = mount()
    replay()
    expect(flare.current).not.toBeNull()
    expect([...preview.consumed]).toEqual([0])
    expect(consumed()).toEqual([0, 2])
    next.unmount()
    render(<AwakenNeuron field={field} newNeuronIds={['other-neuron']} resolveAnchors={() => []} />)
    expect(flare.current).toBeNull()
    expect(consumed()).toEqual([0, 2])
    expect(claims()).toEqual(['showcase-awaken-0', 'other-neuron'])
  })

  it('keeps a synchronous launch from a different owner during the same pick', () => {
    const view = mount()
    const stop = preview.flare.marks.field.subscribe(({ consumed }) => {
      if (consumed.size === 1 && consumed.has(0)) {
        useLatentConsumedStore.getState().consume([7])
        useAwakenRegistryStore.getState().claim(['concurrent'])
      }
    })
    try {
      replay()
      expect(claims()).toEqual(['concurrent'])
      expect(consumed()).toEqual([7])
      expect([...preview.consumed]).toEqual([0])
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
    const first = preview.flare.newNeuronIds[0]!
    act(resetUniverseUserState)
    expect(flare.current).toBeNull()
    expect(preview.consumed.size).toBe(0)
    mark(first, 0)
    replay()
    expect([...preview.consumed]).toEqual([0])
    expect(consumed()).toEqual([0])
    expect(claims()).toEqual([first])
    view.unmount()
    expect(claims()).toEqual([first])
    expect(consumed()).toEqual([0])
  })

  it('abandons the replay if an account clears mid-pick, then accepts a new replay', () => {
    const view = mount()
    const stop = preview.flare.marks.field.subscribe(({ consumed }) => {
      if (consumed.has(0)) resetUniverseUserState()
    })
    try {
      replay()
      expect(flare.current).toBeNull()
      expect(preview.consumed.size).toBe(0)
      expect(claims()).toEqual([])
      expect(consumed()).toEqual([])
    } finally {
      stop()
    }
    mark('new-account', 7)
    replay()
    expect([...preview.consumed]).toEqual([0])
    expect(consumed()).toEqual([7])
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
})
