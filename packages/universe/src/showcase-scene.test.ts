import { describe, expect, it } from 'vitest'

import { VALUES } from '@cosimosi/config'

import { MOODS } from '@cosimosi/emotion'

import { LATENT_WEB_DETAIL } from './latent-web.ts'
import {
  SHOWCASE_ELAPSED_DAYS,
  ambientShowcaseScene,
  awakenShowcaseWeb,
  forgettingShowcaseScene,
  gistShowcaseScene,
  innerSkyShowcaseScene,
  moodRingShowcaseScene,
} from './showcase-scene.ts'

// What each specimen has to hold for the review to be OF something. A scene that quietly lets a
// second variable in (two seeds in the forgetting row, a filament reaching a memory slot) produces a
// reviewer's note about the wrong thing, and the design gets changed to fix the fixture.
describe('forgetting row', () => {
  it('varies only the time since recall', () => {
    const { memories } = forgettingShowcaseScene()

    expect(memories).toHaveLength(SHOWCASE_ELAPSED_DAYS.length)
    expect(new Set(memories.map((memory) => memory.emotion.mood)).size).toBe(1)
    expect(new Set(memories.map((memory) => memory.baseStrength)).size).toBe(1)
    expect(new Set(memories.map((memory) => memory.seed)).size).toBe(1)
    expect(new Set(memories.map((memory) => memory.lastRecalledUniverseTime)).size).toBe(
      memories.length,
    )
  })

  it('lays the row out left to right, recent first', () => {
    const { positions } = forgettingShowcaseScene()
    const xs = SHOWCASE_ELAPSED_DAYS.map((_, i) => positions[i * 3])

    expect(xs).toEqual([...xs].sort((a, b) => a - b))
  })
})

describe('ambient trio', () => {
  it('connects only neuron slots, at widths that keep their order', () => {
    const scene = ambientShowcaseScene()

    expect(scene.filaments.count).toBe(3)
    for (const slot of scene.filaments.endpointPairs) {
      expect(slot).toBeLessThan(scene.neuronCount)
    }
    const widths = Array.from(scene.filaments.widths)
    expect(widths[0]).toBeGreaterThan(widths[1])
    expect(widths[1]).toBeGreaterThan(widths[2])
  })

  it('puts the web behind the neurons rather than among them', () => {
    const scene = ambientShowcaseScene()
    const neuronZ = Array.from({ length: scene.neuronCount }, (_, i) => scene.positions[i * 3 + 2])
    const deepest = Math.min(...neuronZ)

    expect(scene.latentWeb.motes.count).toBeGreaterThan(0)
    for (let i = 0; i < scene.latentWeb.motes.count; i++) {
      expect(scene.latentWeb.motes.positions[i * 3 + 2]).toBeLessThan(deepest)
    }
  })
})

describe('gist pair', () => {
  it('rises only the risen memory, over its own x and y', () => {
    const scene = gistShowcaseScene()

    expect(scene.gistCount).toBeGreaterThan(0)
    const risenX = scene.positions[3]
    for (let i = 0; i < scene.gistCount; i++) {
      expect(scene.gistPositions[i * 3]).toBe(risenX)
      expect(scene.gistPositions[i * 3 + 1]).toBe(scene.positions[4])
      // Neocortex is above the hippocampus band the episodic bodies sit in.
      expect(scene.gistPositions[i * 3 + 2]).toBeGreaterThan(scene.positions[5] ?? 0)
    }
  })

  it('shows one body for the risen memory, softened by its own depth', () => {
    const scene = gistShowcaseScene()

    // The specimen is a PAIR — one unrisen memory and one risen — so the risen one contributes
    // exactly one gist body, not a rung per stage.
    expect(scene.gistCount).toBe(1)
    // Softened past the base gist look because it sits mid-ladder, and never resized for depth
    // (size is EffectiveStrength's alone [V3]).
    expect(scene.gistSoftness[0]!).toBeGreaterThan(VALUES.rendering.gistStarDiffuse)
    expect(scene.gistSoftness[0]!).toBeLessThanOrEqual(1)
  })
})

describe('mood ring', () => {
  it('gives every mood a contributor', () => {
    const scene = moodRingShowcaseScene()

    expect(scene.contributors.count).toBe(MOODS.length)
  })
})

it('uses the mobile detail budget without changing the knots in either specimen', () => {
  const detail = LATENT_WEB_DETAIL.mobile
  for (const [web, mobile] of [
    [ambientShowcaseScene().latentWeb, ambientShowcaseScene(detail).latentWeb],
    [awakenShowcaseWeb(), awakenShowcaseWeb(detail)],
  ] as const) {
    expect(mobile.knots).toEqual(web.knots)
    expect(mobile.motes.count).toBeLessThan(web.motes.count)
    expect(mobile.hairline.count).toBe(mobile.strandCount * detail.strandSegments)
    expect(mobile.knotMoteStride).toBe(detail.knotMotes + 1)
  }
})

describe('awaken web', () => {
  it('is deterministic, so a flare can be replayed against the same knots', () => {
    expect(Array.from(awakenShowcaseWeb().knots.positions)).toEqual(
      Array.from(awakenShowcaseWeb().knots.positions),
    )
    expect(awakenShowcaseWeb().knots.count).toBeGreaterThan(1)
  })
})

describe('inner sky scene', () => {
  // The wireframes' colour groups (spectrum.html), as the moods whose star colour falls in each.
  const GROUPS: Record<string, readonly string[]> = {
    gold: ['JOY', 'GRATITUDE'],
    sky: ['SAD', 'TIRED'],
    pink: ['LOVE'],
    violet: ['FEAR', 'EMPTINESS'],
    mint: ['CALM', 'RELIEF'],
  }
  const EXPECTED: Record<string, readonly string[]> = {
    gold: ['강변 산책', '마지막 수업', '토요일 아침', '햇빛 드는 창가'],
    sky: ['새벽 기차', '여름 바다', '수영장'],
    pink: ['첫 연주', '늦은 저녁', '겨울 골목'],
    violet: ['오래된 책방', '친구의 편지', '자취 첫날', '이사 전날'],
    mint: ['빗속의 정류장', '등산길'],
  }

  it('holds the sixteen wireframe memories, each with one published gist and its quote', () => {
    const { snapshot, gists } = innerSkyShowcaseScene()
    expect(snapshot.memories).toHaveLength(16)
    expect(gists.map((gist) => gist.episodicMemoryId)).toEqual(
      snapshot.memories.map((memory) => memory.id),
    )
    for (const memory of snapshot.memories) expect(memory.semanticStage).toBeGreaterThanOrEqual(1)
    expect(gists.map((gist) => gist.twinkleCost).sort()).toEqual(
      [10, 10, 10, 10, 4, 4, 4, 4, 4, 4, 7, 7, 7, 7, 7, 7].sort(),
    )
  })

  it('gives every memory a mood whose colour falls in its wireframe group', () => {
    const { snapshot } = innerSkyShowcaseScene()
    for (const [group, names] of Object.entries(EXPECTED)) {
      for (const name of names) {
        const memory = snapshot.memories.find((candidate) => candidate.name === name)
        expect(GROUPS[group]).toContain(memory?.emotion.mood)
      }
    }
  })

  it('is a whole small universe: every activation and synapse names a neuron it carries', () => {
    const { snapshot } = innerSkyShowcaseScene()
    const neurons = new Set(snapshot.neurons.map((neuron) => neuron.id))
    for (const memory of snapshot.memories)
      for (const activation of memory.activations) expect(neurons).toContain(activation.neuronId)
    for (const synapse of snapshot.synapses) {
      expect(neurons).toContain(synapse.neuronAId)
      expect(neurons).toContain(synapse.neuronBId)
    }
  })
})
