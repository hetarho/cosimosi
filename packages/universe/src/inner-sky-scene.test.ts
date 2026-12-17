import { describe, expect, it } from 'vitest'

import { innerSkyShowcaseScene } from './inner-sky-scene.ts'

describe('inner-sky showcase scene', () => {
  const scene = innerSkyShowcaseScene()

  it('holds the sixteen wireframe memories, every one with a published gist', () => {
    expect(scene.memories).toHaveLength(16)
    expect(scene.memories.every((memory) => memory.semanticStage >= 1)).toBe(true)
    const groups: Record<string, string[]> = {}
    for (const memory of scene.memories) {
      const gist = scene.gists[memory.id]
      expect(gist?.title).toBe(memory.name)
      ;(groups[gist!.tone] ??= []).push(`${gist!.title} ${gist!.twinkleCost}`)
    }
    expect(groups).toEqual({
      gold: ['강변 산책 7', '마지막 수업 4', '토요일 아침 4', '햇빛 드는 창가 10'],
      sky: ['새벽 기차 10', '여름 바다 7', '수영장 7'],
      pink: ['첫 연주 7', '늦은 저녁 10', '겨울 골목 4'],
      violet: ['오래된 책방 4', '친구의 편지 7', '자취 첫날 7', '이사 전날 4'],
      mint: ['빗속의 정류장 4', '등산길 10'],
    })
  })

  it('lays the stars out the same way on every call, from the seed alone (VIS-16)', () => {
    const again = innerSkyShowcaseScene()
    expect(again.positions).toEqual(scene.positions)
    expect(scene.positions).toHaveLength((scene.neuronCount + scene.memories.length) * 3)
    expect(scene.positions.every(Number.isFinite)).toBe(true)
    for (const [i, memory] of scene.memories.entries()) {
      expect(scene.nodeIndex.episodicMemories[memory.id]).toBe(scene.neuronCount + i)
    }
    // No memory sits on the centre, so every inner star has a direction of its own.
    for (let i = 0; i < scene.memories.length; i++) {
      const offset = (scene.neuronCount + i) * 3
      expect(Math.hypot(...scene.positions.subarray(offset, offset + 3))).toBeGreaterThan(1)
    }
  })
})
