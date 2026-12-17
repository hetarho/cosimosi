import { describe, expect, it } from 'vitest'

import { hexToLinearRgb } from '@cosimosi/color'
import { VALUES } from '@cosimosi/config'
import { createEmotion, moodColor, type Mood } from '@cosimosi/emotion'
import type { EpisodicMemory } from '@cosimosi/memory'

import { gistStageOffset } from './gist-star-channels.ts'
import {
  LATENT_WEB_GIST_LIGHT_SCALE,
  LATENT_WEB_LIGHT_RADIUS_MIN,
  LATENT_WEB_LIGHT_RADIUS_PER_STRENGTH,
  NO_LATENT_WEB_LIGHTS,
  latentWebLights,
} from './latent-web-lights.ts'

const memory = (
  id: string,
  mood: Mood,
  baseStrength: number,
  semanticStage = 0,
): EpisodicMemory => ({
  id,
  name: id,
  diaryId: `${id}-diary`,
  emotion: createEmotion(mood),
  baseStrength,
  recallCount: 0,
  createdUniverseTime: '2026-07-01',
  lastRecalledUniverseTime: null,
  seed: null,
  activations: [],
  decayStages: [],
  forgettingOffsetDays: 0,
  currentText: id,
  semanticStage,
})

describe('latentWebLights', () => {
  it('lights the web at each memory’s buffer slot in its emotion colour, reaching with strength', () => {
    const lights = latentWebLights([memory('a', 'JOY', 1), memory('b', 'SAD', 0)], {
      firstNodeIndex: 4,
    })
    expect(lights.count).toBe(2)
    // Strongest first.
    expect(Array.from(lights.nodeIndices)).toEqual([4, 5])
    expect(lights.radii[0]).toBeCloseTo(
      LATENT_WEB_LIGHT_RADIUS_MIN + LATENT_WEB_LIGHT_RADIUS_PER_STRENGTH,
    )
    expect(lights.radii[1]).toBeCloseTo(LATENT_WEB_LIGHT_RADIUS_MIN)
    expect(Array.from(lights.lifts)).toEqual([0, 0])
    expect(lights.tints.subarray(0, 3)).toEqual(Float32Array.from(hexToLinearRgb(moodColor('JOY'))))
    expect(lights.tints.subarray(3, 6)).toEqual(Float32Array.from(hexToLinearRgb(moodColor('SAD'))))
  })

  it('adds a lifted light for a risen memory at its gist height, in the same colour', () => {
    const lights = latentWebLights([memory('a', 'CALM', 0.5, 2)], { firstNodeIndex: 0 })
    expect(lights.count).toBe(2)
    expect(Array.from(lights.nodeIndices)).toEqual([0, 0])
    expect(Array.from(lights.lifts)).toEqual([0, gistStageOffset(2)])
    expect(lights.radii[1]).toBeCloseTo((lights.radii[0] as number) * LATENT_WEB_GIST_LIGHT_SCALE)
    expect(Array.from(lights.tints.subarray(3, 6))).toEqual(Array.from(lights.tints.subarray(0, 3)))
  })

  it('lights only the memory when a surface draws no lifted gist body', () => {
    const lights = latentWebLights([memory('a', 'CALM', 0.5, 2)], {
      firstNodeIndex: 0,
      gistLights: false,
    })
    expect(lights.count).toBe(1)
    expect(Array.from(lights.lifts)).toEqual([0])
  })

  it('skips a missing memory without shifting the others’ slots', () => {
    const lights = latentWebLights([undefined, memory('b', 'JOY', 0.3)], { firstNodeIndex: 10 })
    expect(Array.from(lights.nodeIndices)).toEqual([11])
  })

  it('lets recall increase reach and floors a corrupt strength or stage', () => {
    const fresh = memory('a', 'JOY', 0.4)
    const recalled = { ...fresh, id: 'b', recallCount: 9 }
    const invalid = memory('c', 'JOY', NaN, NaN)
    const lights = latentWebLights([fresh, recalled, invalid], { firstNodeIndex: 0 })
    expect([...lights.nodeIndices]).toEqual([1, 0, 2])
    expect(lights.radii[0]).toBeGreaterThan(lights.radii[1]!)
    expect(lights.radii[2]).toBe(LATENT_WEB_LIGHT_RADIUS_MIN)
  })

  it('ranks gist and memory lights together before applying the cap', () => {
    const cap = VALUES.rendering.latentWebMaxLights
    const many = Array.from({ length: cap }, (_, i) => memory(`m${i}`, 'JOY', i === 0 ? 0 : 0.5))
    many.push(memory('strong', 'CALM', 1, 2))
    const lights = latentWebLights(many, { firstNodeIndex: 0 })
    expect(lights.count).toBe(cap)
    expect([...lights.nodeIndices.subarray(0, 2)]).toEqual([cap, cap])
    expect(lights.lifts[1]).toBeCloseTo(gistStageOffset(2))
    expect(lights.nodeIndices).not.toContain(0)
  })

  it('returns the same empty set for an empty sky or all missing slots', () => {
    expect(latentWebLights([], { firstNodeIndex: 0 })).toBe(NO_LATENT_WEB_LIGHTS)
    expect(latentWebLights([undefined], { firstNodeIndex: 2 })).toBe(NO_LATENT_WEB_LIGHTS)
  })
})
