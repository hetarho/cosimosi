import { useMemo } from 'react'
import {
  DEFAULT_GIST_SHAPE,
  GIST_INSTANCE_DIFFUSE,
  GIST_INSTANCE_TINT,
  InstancedNodeLayer,
  createGistShapeBodySource,
  createRecallStarSource,
  type InstanceChannels,
} from '@cosimosi/3d-renderer'
import type { GistStarInstance } from '@cosimosi/universe/scene'
import type { InnerLayout } from '@cosimosi/universe'

export interface GistRenderSnapshot {
  readonly count: number
  readonly instances: readonly GistStarInstance[]
  readonly positionSlots: readonly (number | undefined)[]
  readonly channels: InstanceChannels
  readonly getPosition: (index: number, buffer: Float32Array, out: Float32Array) => boolean
}

// One immutable ordering owns count, channel arrays, sim-slot sources, frame lookup, and pick
// lookup. React publishes the object and every callback that closes over it in one commit, so a
// work-in-progress render cannot expose its ordering to the previously committed mesh.
export function createGistRenderSnapshot(
  sourceInstances: readonly GistStarInstance[],
  memoryIndexById: Readonly<Record<string, number>>,
): GistRenderSnapshot {
  const instances = Object.freeze([...sourceInstances])
  const count = instances.length
  const positionSlots = Object.freeze(
    instances.map((instance) => memoryIndexById[instance.memoryId]),
  )
  const scales = new Float32Array(count)
  const tint = new Float32Array(count * 3)
  const softness = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const instance = instances[i]
    scales[i] = instance.size
    tint[i * 3] = instance.color[0]
    tint[i * 3 + 1] = instance.color[1]
    tint[i * 3 + 2] = instance.color[2]
    softness[i] = instance.softness
  }
  return Object.freeze({
    count,
    instances,
    positionSlots,
    getPosition(index: number, buffer: Float32Array, out: Float32Array) {
      const slot = positionSlots[index]
      if (slot === undefined || slot < 0 || slot * 3 + 2 >= buffer.length) return false
      out[0] = buffer[slot * 3]
      out[1] = buffer[slot * 3 + 1]
      out[2] = buffer[slot * 3 + 2]
      return true
    },
    channels: Object.freeze({
      scales,
      attributes: Object.freeze([
        Object.freeze({ name: GIST_INSTANCE_TINT, array: tint, itemSize: 3 }),
        Object.freeze({ name: GIST_INSTANCE_DIFFUSE, array: softness, itemSize: 1 }),
      ]),
    }),
  })
}

// The slot comes from the frozen flight layout. A refresh may reorder or remove
// channel records, but never moves the remaining stars during the visit.
export function GistStarLayer({
  layout,
  instances,
  shape = DEFAULT_GIST_SHAPE,
  recall = false,
}: {
  layout: InnerLayout
  instances: readonly GistStarInstance[]
  shape?: string
  recall?: boolean
}) {
  const source = useMemo(
    () => (recall ? createRecallStarSource() : createGistShapeBodySource(shape)),
    [shape, recall],
  )
  const positions = useMemo(() => ({ current: layout.positions, version: 0 }), [layout])
  const slots = useMemo(() => Object.fromEntries(layout.ids.map((id, i) => [id, i])), [layout])
  const snapshot = useMemo(
    () =>
      createGistRenderSnapshot(
        instances.filter((star) => Object.hasOwn(slots, star.memoryId)),
        slots,
      ),
    [instances, slots],
  )
  if (!snapshot.count) return null
  return (
    <InstancedNodeLayer
      source={source}
      bodyId="gist-star"
      kind="shader"
      count={snapshot.count}
      positions={positions}
      channels={snapshot.channels}
      getInstancePosition={snapshot.getPosition}
    />
  )
}
