// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { VALUES } from '@cosimosi/config'
import type { CoordinateBufferRef } from '@cosimosi/3d-renderer'
import { useAwakenRegistryStore, useLatentConsumedStore } from '@cosimosi/universe'

let tick: (dt: number) => void
let layer: {
  count: number
  positions: CoordinateBufferRef
  channels: { scales: Float32Array }
  animationRevision: { current: number }
}

vi.mock('@cosimosi/3d-renderer', () => ({
  FrameTick: ({ onFrame }: { onFrame: typeof tick }) => {
    tick = onFrame
    return null
  },
  InstancedNodeLayer: (props: typeof layer) => {
    layer = props
    return null
  },
  createPrimitiveBodySource: () => ({}),
  withAwakenFlareLight: (primitive: unknown) => primitive,
}))

import { AwakenNeuron, type AwakenNeuronProps } from './AwakenNeuron.tsx'

const { awakenCapacity: capacity, awakenMaxStepS: dt, awakenDurationS } = VALUES.rendering
const lifetime = Math.ceil(awakenDurationS / dt)
const ids = (count: number) => Array.from({ length: count }, (_, i) => `n${i}`)
const field = (count: number, offset = 0) => ({
  count,
  positions: Float32Array.from({ length: count * 3 }, (_, i) => (i % 3 === 0 ? offset + i / 3 : 0)),
})
const anchor: AwakenNeuronProps['resolveAnchors'] = () => [[0, 0, 0]]
const claimed = () => [...useAwakenRegistryStore.getState().claimed]
const consumed = () => [...useLatentConsumedStore.getState().consumed]
const lit = () => layer.channels.scales.filter((scale) => scale > 0).length

function step(frames: number) {
  for (let i = 0; i < frames; i++) tick(dt)
}

function reset() {
  useLatentConsumedStore.getState().reset()
  useAwakenRegistryStore.getState().reset()
}

describe('AwakenNeuron claim lifecycle', () => {
  beforeEach(reset)
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('publishes coordinates only while lit and reuses the buffer with fresh slot transforms', () => {
    const props = {
      field: field(4, 1),
      resolveAnchors: anchor,
      positions: { current: new Float32Array([10, 1, 2, 20, 3, 4, 30, 5, 6]) },
      neuronIndexById: { n0: 1, n1: 0, n2: 2 },
    }
    const host = (births: string[]) => <AwakenNeuron {...props} newNeuronIds={births} />
    const view = render(host([]))
    const published = layer.positions
    expect(published.current).toBeNull()
    step(10)
    expect(published.current).toBeNull()

    view.rerender(host(['n0', 'n1']))
    const buffer = published.current
    expect(buffer?.slice(0, 6)).toEqual(new Float32Array([1, 0, 0, 2, 0, 0]))
    const landed = Math.ceil(lifetime * 0.8)
    step(landed)
    expect(lit()).toBe(2)
    expect(buffer?.slice(0, 6)).toEqual(new Float32Array([20, 3, 4, 10, 1, 2]))
    step(lifetime - landed)
    expect(published.current).toBeNull()
    expect(lit()).toBe(0)

    view.rerender(host(['n2']))
    expect(layer.positions).toBe(published)
    expect(published.current).toBe(buffer)
    expect(buffer?.slice(0, 3)).toEqual(new Float32Array([3, 0, 0]))
    step(landed)
    expect(buffer?.slice(0, 3)).toEqual(new Float32Array([30, 5, 6]))
    expect(lit()).toBe(1)
    expect(layer.channels.scales[1]).toBe(0)
    reset()
    expect(published.current).toBeNull()
  })

  it.each([33, 65])('drains %i births in slot order without another render', (count) => {
    const births = ids(count)
    const resolve = vi.fn(anchor)
    render(
      <StrictMode>
        <AwakenNeuron field={field(count)} newNeuronIds={births} resolveAnchors={resolve} />
      </StrictMode>,
    )
    const buffer = layer.positions.current
    expect(buffer).not.toBeNull()
    for (let start = 0; start < count; start += capacity) {
      step(1)
      expect(layer.count).toBe(capacity)
      expect(layer.positions.current).toBe(buffer)
      expect(lit()).toBe(Math.min(capacity, count - start))
      expect(claimed()).toEqual(births.slice(0, start + capacity))
      step(lifetime - 1)
    }
    expect(lit()).toBe(0)
    expect(layer.positions.current).toBeNull()
    expect(consumed()).toEqual(Array.from({ length: count }, (_, i) => i))
    expect(resolve).toHaveBeenCalledTimes(Math.ceil(count / capacity))
    for (const args of resolve.mock.calls) expect(args[0]).toEqual(new Set(births))

    const registryReads = vi.spyOn(useAwakenRegistryStore, 'getState')
    const fieldReads = vi.spyOn(useLatentConsumedStore, 'getState')
    const version = layer.animationRevision.current
    step(120)
    expect(registryReads).not.toHaveBeenCalled()
    expect(fieldReads).not.toHaveBeenCalled()
    expect(layer.animationRevision.current).toBe(version)
  })

  it('merges overlapping launches while full and uses current anchors, marks and destinations on release', () => {
    const view = render(
      <AwakenNeuron field={field(40)} newNeuronIds={ids(35)} resolveAnchors={anchor} />,
    )
    const resolve = vi.fn<AwakenNeuronProps['resolveAnchors']>(() => [[139, 0, 0]])
    const live = { current: new Float32Array([200, 1, 2, 300, 4, 5, 400, 7, 8]) }
    view.rerender(
      <AwakenNeuron
        field={field(40, 100)}
        newNeuronIds={['n34', 'n35', 'n34', 'n0']}
        resolveAnchors={resolve}
        neuronIndexById={{ n32: 2, n34: 1, n35: 0 }}
        positions={live}
      />,
    )
    useAwakenRegistryStore.getState().claim(['n33'])
    useLatentConsumedStore.getState().consume([39])
    step(lifetime - 1)
    expect(resolve).not.toHaveBeenCalled()
    expect(lit()).toBe(capacity)
    step(1)
    expect(resolve).toHaveBeenCalledOnce()
    expect(resolve.mock.calls[0]![0]).toEqual(new Set(ids(36)))
    expect(consumed().slice(capacity)).toEqual([39, 38, 37, 36])
    expect(claimed().slice(capacity)).toEqual(['n33', 'n32', 'n34', 'n35'])
    expect([...layer.positions.current!.slice(0, 9)]).toEqual([138, 0, 0, 137, 0, 0, 136, 0, 0])
    step(Math.ceil(lifetime * 0.8))
    expect(lit()).toBe(3)
    expect([...layer.positions.current!.slice(0, 9)]).toEqual([400, 7, 8, 300, 4, 5, 200, 1, 2])
  })

  it('fills a partial release before the rest of the pool completes', () => {
    const props = { field: field(41), resolveAnchors: vi.fn(anchor) }
    const view = render(<AwakenNeuron {...props} newNeuronIds={ids(8)} />)
    step(4)
    view.rerender(<AwakenNeuron {...props} newNeuronIds={ids(40)} />)
    view.rerender(<AwakenNeuron {...props} newNeuronIds={['n40']} />)
    expect(claimed()).toEqual(ids(capacity))
    step(lifetime - 4)
    expect(claimed()).toEqual(ids(40))
    expect(props.resolveAnchors).toHaveBeenLastCalledWith(new Set(ids(41)))
    step(1)
    expect(lit()).toBe(capacity)
    step(3)
    expect(claimed()).toEqual(ids(41))
  })

  it('leaves unclaimed overflow for a remount and retires the old tick', () => {
    const scene = <AwakenNeuron field={field(65)} newNeuronIds={ids(65)} resolveAnchors={anchor} />
    const view = render(scene)
    view.unmount()
    step(lifetime * 3)
    expect(claimed()).toEqual(ids(capacity))
    render(scene)
    step(lifetime * 2)
    expect(claimed()).toEqual(ids(65))
    expect(consumed()).toHaveLength(65)
  })

  it.each([true, false])(
    'drains distinct reduced-motion births with no active slots (initially reduced %s)',
    (reduced) => {
      const props = {
        field: field(80),
        newNeuronIds: ['n0', ...ids(65), 'n64'],
        resolveAnchors: anchor,
      }
      const view = render(<AwakenNeuron {...props} reducedMotion={reduced} />)
      if (!reduced) view.rerender(<AwakenNeuron {...props} reducedMotion />)
      step(1)
      expect(claimed()).toEqual(ids(65))
      expect(consumed()).toHaveLength(65)
      expect(lit()).toBe(0)
      expect(layer.positions.current).toBeNull()
      view.rerender(<AwakenNeuron {...props} />)
      step(1)
      expect(lit()).toBe(0)
      expect(layer.positions.current).toBeNull()
    },
  )

  it('discards queued work on a reset and accepts a fresh launch on the same host', () => {
    const props = { field: field(65), newNeuronIds: ids(65), resolveAnchors: anchor }
    const view = render(<AwakenNeuron {...props} />)
    reset()
    view.rerender(<AwakenNeuron {...props} resolveAnchors={() => []} />)
    step(lifetime * 2)
    expect(claimed()).toEqual([])
    expect(consumed()).toEqual([])
    view.rerender(<AwakenNeuron {...props} newNeuronIds={['fresh']} />)
    step(1)
    expect(claimed()).toEqual(['fresh'])
    expect(consumed()).toEqual([0])
    expect(lit()).toBe(1)
  })

  it.each([32, 33])(
    'lights every birth in the second batch by reusing spent knots in a field of %i',
    (count) => {
      const resolve = vi.fn(anchor)
      const props = { field: field(count), newNeuronIds: ids(36), resolveAnchors: resolve }
      const view = render(<AwakenNeuron {...props} />)
      step(lifetime + 1)
      expect(lit()).toBe(36 - capacity)
      expect(claimed()).toEqual(ids(36))
      view.rerender(<AwakenNeuron {...props} newNeuronIds={ids(36)} />)
      step(lifetime)
      expect(lit()).toBe(0)
      expect(claimed()).toEqual(ids(36))
      expect(consumed()).toHaveLength(count)
      expect(resolve).toHaveBeenCalledTimes(2)
    },
  )

  it('does not publish work past a reset triggered by a consumption listener', () => {
    const unsubscribe = useLatentConsumedStore.subscribe(({ consumed }) => {
      if (consumed.size === 33) reset()
    })
    try {
      render(<AwakenNeuron field={field(40)} newNeuronIds={ids(33)} resolveAnchors={anchor} />)
      step(lifetime * 3)
      expect(claimed()).toEqual([])
      expect(consumed()).toEqual([])
      expect(lit()).toBe(0)
    } finally {
      unsubscribe()
    }
  })

  it('does not reuse reserved slots if consuming a batch synchronously announces another', () => {
    const props = { field: field(80), resolveAnchors: anchor }
    const view = render(<AwakenNeuron {...props} newNeuronIds={ids(65)} />)
    const unsubscribe = useLatentConsumedStore.subscribe(({ consumed }) => {
      if (consumed.size === 64) {
        view.rerender(<AwakenNeuron {...props} newNeuronIds={['n45', 'n65']} />)
      }
    })
    try {
      step(lifetime + 1)
      expect(lit()).toBe(capacity)
      expect(claimed()).toEqual(ids(64))
      step(lifetime)
      expect(lit()).toBe(2)
      expect(claimed()).toEqual(ids(66))
      expect(consumed()).toHaveLength(66)
    } finally {
      unsubscribe()
    }
  })

  it('lights each distinct birth at the same knot when there is only one', () => {
    render(
      <AwakenNeuron
        field={{ positions: new Float32Array([1, 2, 3]), count: 1 }}
        newNeuronIds={['neuron-a', 'neuron-b']}
        resolveAnchors={() => []}
      />,
    )

    expect(layer.positions.current?.slice(0, 6)).toEqual(new Float32Array([1, 2, 3, 1, 2, 3]))
    step(1)
    expect(lit()).toBe(2)
    expect(consumed()).toEqual([0])
    expect([...useAwakenRegistryStore.getState().claimed]).toEqual(['neuron-a', 'neuron-b'])
  })

  it('claims births without a flare only when the knot pool is empty', () => {
    render(
      <AwakenNeuron
        field={{ positions: new Float32Array(), count: 0 }}
        newNeuronIds={['neuron-a']}
        resolveAnchors={() => []}
      />,
    )

    step(1)
    expect(lit()).toBe(0)
    expect(consumed()).toEqual([])
    expect([...useAwakenRegistryStore.getState().claimed]).toEqual(['neuron-a'])
  })
})
