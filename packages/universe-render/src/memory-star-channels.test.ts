import { describe, expect, it } from 'vitest'

import { createEmotion } from '@cosimosi/emotion'
import { starChannels } from '@cosimosi/universe/scene'

import type { EpisodicMemory } from '@cosimosi/memory'

import { memoryStarChannels } from './memory-star-channels.ts'

function memory(id: string, mood: 'JOY' | 'SAD', seed: bigint, recalled: string | null) {
  return {
    id,
    diaryId: 'diary',
    name: id,
    emotion: createEmotion(mood),
    baseStrength: 0.3 + Number(seed % 5n) / 10,
    recallCount: Number(seed % 3n),
    createdUniverseTime: '2026-01-01',
    lastRecalledUniverseTime: recalled,
    seed,
    activations: [],
    decayStages: [],
    forgettingOffsetDays: 0,
    currentText: id,
    semanticStage: 0,
  } satisfies EpisodicMemory
}

// The loop the design panels carried before the packer, kept here as the expected value.
function panelLoop(
  memories: readonly EpisodicMemory[],
  universeTime: string | null,
  scale: number,
) {
  const count = memories.length
  const scales = new Float32Array(count)
  const tint = new Float32Array(count * 3)
  const brightness = new Float32Array(count)
  const seed = new Float32Array(count)
  memories.forEach((m, i) => {
    const channel = starChannels(m, universeTime)
    scales[i] = channel.size * scale
    tint[i * 3] = channel.color[0]
    tint[i * 3 + 1] = channel.color[1]
    tint[i * 3 + 2] = channel.color[2]
    brightness[i] = channel.brightness
    seed[i] = channel.seed
  })
  return { scales, tint, brightness, seed }
}

function arrays(channels: ReturnType<typeof memoryStarChannels>) {
  const [tint, brightness, seed] = channels.attributes ?? []
  return {
    scales: channels.scales,
    tint: tint?.array,
    brightness: brightness?.array,
    seed: seed?.array,
  }
}

describe('memoryStarChannels', () => {
  const memories = [
    memory('a', 'JOY', 7n, null),
    memory('b', 'SAD', 11n, '2026-02-01'),
    memory('c', 'JOY', 13n, '2026-03-01'),
  ]

  it.each([
    ['several memories, scale 2.5', memories, 2.5],
    ['several memories, scale 1', memories, 1],
    ['an empty list', [], 3],
  ])('matches the panel loop for %s', (_name, list, scale) => {
    const expected = panelLoop(list, '2026-06-15', scale)
    const actual = arrays(memoryStarChannels(list, '2026-06-15', scale))

    expect(Array.from(actual.scales ?? [])).toEqual(Array.from(expected.scales))
    expect(Array.from(actual.tint ?? [])).toEqual(Array.from(expected.tint))
    expect(Array.from(actual.brightness ?? [])).toEqual(Array.from(expected.brightness))
    expect(Array.from(actual.seed ?? [])).toEqual(Array.from(expected.seed))
    expect(actual.tint).toHaveLength(list.length * 3)
  })
})
