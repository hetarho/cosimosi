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
