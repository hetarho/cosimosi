import { describe, expect, it } from 'vitest'

import {
  GIST_INSTANCE_DIFFUSE,
  GIST_INSTANCE_TINT,
  type InstanceAttributeChannel,
} from '@cosimosi/3d-renderer'
import { gistNodeId, gistStageOffset, type GistStarInstance } from '@cosimosi/universe/scene'

import { createGistRenderSnapshot, type GistRenderSnapshot } from './GistStarLayer.tsx'

function instance(
  memoryId: string,
  stage: number,
  overrides: Partial<GistStarInstance> = {},
): GistStarInstance {
  return {
    memoryId,
    stage,
    nodeId: gistNodeId(memoryId),
    zOffset: gistStageOffset(stage),
    color: [stage / 10, stage / 5, stage / 4],
    size: 0.5 + stage / 10,
    softness: 0.6 + stage / 20,
    ...overrides,
  }
}

function attribute(snapshot: GistRenderSnapshot, name: string): InstanceAttributeChannel {
  const channel = snapshot.channels.attributes?.find((candidate) => candidate.name === name)
  if (!channel) throw new Error(`missing channel ${name}`)
  return channel
}

function expectConsistentSnapshot(
  snapshot: GistRenderSnapshot,
  expected: readonly GistStarInstance[],
  buffer: Float32Array,
) {
  expect(snapshot.count).toBe(expected.length)
  expect(snapshot.instances).toEqual(expected)
  expect(snapshot.positionSlots).toHaveLength(snapshot.count)
  expect(snapshot.channels.scales).toHaveLength(snapshot.count)
  expect(attribute(snapshot, GIST_INSTANCE_TINT).array).toHaveLength(snapshot.count * 3)
  expect(attribute(snapshot, GIST_INSTANCE_DIFFUSE).array).toHaveLength(snapshot.count)

  for (let index = 0; index < snapshot.count; index++) {
    const source = expected[index]
    const slot = snapshot.positionSlots[index]
    expect(slot).toBeDefined()
    const out = new Float32Array(3)
    expect(snapshot.getPosition(index, buffer, out)).toBe(true)
    expect(Array.from(out)).toEqual([
      buffer[slot! * 3],
      buffer[slot! * 3 + 1],
      buffer[slot! * 3 + 2]!,
    ])
    expect(snapshot.channels.scales?.[index]).toBeCloseTo(source.size, 6)
    expect(
      Array.from(attribute(snapshot, GIST_INSTANCE_TINT).array.slice(index * 3, index * 3 + 3)),
    ).toEqual(Array.from(new Float32Array(source.color)))
    expect(attribute(snapshot, GIST_INSTANCE_DIFFUSE).array[index]).toBeCloseTo(source.softness, 6)
  }
}

describe('gist render snapshot', () => {
  const alpha = instance('alpha', 1),
    beta = instance('beta', 1),
    gamma = instance('gamma', 2)
  const buffer = new Float32Array([20, 21, 22, 10, 11, 12, 30, 31, 32])
  const slots = { alpha: 1, beta: 0, gamma: 2 }
  it('keeps count, channels, position source, and selection aligned through add/remove/reorder', () => {
    const updates = [
      [alpha, beta],
      [beta, gamma, alpha],
      [gamma, alpha],
    ] as const

    for (const update of updates) {
      expectConsistentSnapshot(createGistRenderSnapshot(update, slots), update, buffer)
    }
  })

  it('retains committed slots across reordering and drops an absent slot', () => {
    const a = instance('a', 1),
      b = instance('b', 2)
    const slots = { a: 1, b: 0 }
    const first = createGistRenderSnapshot([a, b], slots)
    const next = createGistRenderSnapshot([b, a, instance('gone', 3)], slots)
    const xyz = new Float32Array([1, 2, 3, 4, 5, 6])
    const out = new Float32Array(3)
    expect(first.getPosition(0, xyz, out)).toBe(true)
    expect([...out]).toEqual([4, 5, 6])
    expect(next.getPosition(0, xyz, out)).toBe(true)
    expect([...out]).toEqual([1, 2, 3])
    expect(next.getPosition(2, xyz, out)).toBe(false)
  })
})
