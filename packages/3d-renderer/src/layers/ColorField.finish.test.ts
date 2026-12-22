import { describe, expect, it } from 'vitest'

import { VALUES } from '@cosimosi/config'

import { UNIVERSE_SKINS } from '../assets/skins/presets.ts'
import { CLOUD_COORDINATES } from '../shader-art/volume.ts'
import {
  NEBULA_GAS_SCALE,
  NEBULA_KERNEL_AMPLITUDE,
  nebulaGasOffsets,
  nebulaHalfIntensityFraction,
  nebulaKernelAlpha,
} from './ColorField.tsx'

// VIS-53 / VIS-35: the nebula kernel's light, measured on the same radial expression the material
// builds. The gas envelope only lowers a kernel, so these are exact at the centre and upper bounds
// everywhere else.

const SHAPE = {
  falloffExponent: VALUES.nebula.falloffExponent,
  baseIntensity: VALUES.nebula.baseIntensity,
}
const BLOOM_THRESHOLD = UNIVERSE_SKINS.emotion.bloom.threshold

function bleedRadius(strength: number): number {
  return Math.max(VALUES.nebula.minBleedRadius, VALUES.nebula.bleedRadiusCoefficient * strength)
}

describe('nebula kernel light', () => {
  it('peaks under the bloom threshold whatever the strength, at a full-channel tint', () => {
    // Strength widens a kernel and never raises it, so the strongest memory peaks where every other
    // does: 0.42 × 0.74 = 0.311 against a threshold of 0.4.
    const peak = nebulaKernelAlpha(0, SHAPE)
    expect(peak).toBeCloseTo(SHAPE.baseIntensity * NEBULA_KERNEL_AMPLITUDE, 12)
    expect(peak).toBeCloseTo(0.3108, 4)
    expect(peak).toBeLessThan(BLOOM_THRESHOLD)
    for (let x = 0; x <= 1; x += 0.01) expect(nebulaKernelAlpha(x, SHAPE)).toBeLessThanOrEqual(peak)
  })

  it('grows its half-intensity radius with strength by a pinned coefficient', () => {
    const fraction = nebulaHalfIntensityFraction(SHAPE)
    // Half the peak at 0.515 of the bleed radius, so above the floor radius a unit of
    // EffectiveStrength widens the half-intensity radius by 0.515 × 6 = 3.09 world units.
    expect(fraction).toBeCloseTo(0.5151, 3)
    const coefficient = fraction * VALUES.nebula.bleedRadiusCoefficient
    expect(coefficient).toBeCloseTo(3.091, 2)
    const floorStrength = VALUES.nebula.minBleedRadius / VALUES.nebula.bleedRadiusCoefficient
    let previous = 0
    for (const strength of [0.5, 1, 1.5, 2, 3, 4]) {
      const half = fraction * bleedRadius(strength)
      expect(half).toBeGreaterThan(previous)
      expect(half).toBeCloseTo(coefficient * strength, 9)
      expect(strength).toBeGreaterThan(floorStrength)
      previous = half
    }
  })

  it('sums two adjacent kernels of different hues into a mixed colour, never white', () => {
    // Two saturated, opposite hues at full channel, the strongest case the palette can supply.
    const warm = [1, 0.42, 0.12] as const
    const cool = [0.14, 0.46, 1] as const
    const radius = bleedRadius(2)
    // Centres one bleed radius apart: the kernels overlap across their whole shoulder.
    const centres = [0, radius]
    let brightest = 0
    for (let step = 0; step <= 300; step++) {
      const at = -radius + (step / 300) * 3 * radius
      const a = nebulaKernelAlpha(Math.abs(at - (centres[0] ?? 0)) / radius, SHAPE)
      const b = nebulaKernelAlpha(Math.abs(at - (centres[1] ?? 0)) / radius, SHAPE)
      const sum = warm.map((channel, index) => channel * a + (cool[index] ?? 0) * b)
      brightest = Math.max(brightest, ...sum)
    }
    expect(brightest).toBeLessThan(1)
    expect(brightest).toBeCloseTo(0.3108, 3)

    const mid = nebulaKernelAlpha(0.5, SHAPE)
    const midpoint = warm.map((channel, index) => channel * mid + (cool[index] ?? 0) * mid)
    // At the midpoint both hues are present and the sum is still coloured, not grey or white.
    expect(Math.max(...midpoint)).toBeLessThan(1)
    expect(Math.min(...midpoint) / Math.max(...midpoint)).toBeLessThan(0.9)
  })
})

type Triple = readonly [number, number, number]
const length = (v: Triple) => Math.hypot(...v)
const unit = (v: Triple) => v.map((c) => c / length(v))

describe('nebula gas drift', () => {
  const terms = ['broad', 'folded', 'light'] as const

  it('moves every sampling domain linearly in the clock', () => {
    const zero = nebulaGasOffsets(0)
    for (const term of terms) {
      for (const component of zero[term]) expect(Math.abs(component)).toBe(0)
      for (const [a, b] of [
        [1.5, 4],
        [8, 0.25],
        [37, 120],
      ] as const) {
        const sum = nebulaGasOffsets(a + b)[term]
        const parts = [nebulaGasOffsets(a)[term], nebulaGasOffsets(b)[term]]
        sum.forEach((c, i) =>
          expect(c).toBeCloseTo((parts[0]?.[i] ?? 0) + (parts[1]?.[i] ?? 0), 12),
        )
        const scaled = nebulaGasOffsets(a * 3)[term]
        scaled.forEach((c, i) => expect(c).toBeCloseTo((parts[0]?.[i] ?? 0) * 3, 12))
      }
    }
  })

  it('drifts the billows and the folds on two different oblique winds', () => {
    const second = nebulaGasOffsets(1)
    // A wind along a world axis would read as the gas sliding on a rail.
    for (const term of terms) {
      for (const cosine of unit(second[term])) expect(Math.abs(cosine)).toBeLessThan(0.9)
    }
    // The light rides with the billows it falls through.
    const billow = unit(second.broad)
    unit(second.light).forEach((c, i) => expect(c).toBeCloseTo(billow[i] ?? 0, 12))
    const fold = unit(second.folded)
    const cosine = billow.reduce((sum, c, i) => sum + c * (fold[i] ?? 0), 0)
    expect(cosine).toBeLessThan(0.9)
    // Billow 0.0301 and fold 0.0417 world units per second.
    const billowSpeed = length(second.broad) / (NEBULA_GAS_SCALE * CLOUD_COORDINATES.broadScale)
    const foldSpeed = length(second.folded) / (NEBULA_GAS_SCALE * CLOUD_COORDINATES.foldedScale)
    expect(billowSpeed).toBeCloseTo(0.0301, 4)
    expect(foldSpeed).toBeCloseTo(0.0417, 4)
    expect(foldSpeed).not.toBeCloseTo(billowSpeed, 3)
  })

  it('carries the folds across one base lattice cell in 30 to 120 seconds', () => {
    // MaterialX fractal noise never repeats, so the folds have no true period. The measure is the
    // grain width the task derives from the two scales: one cell of the base octave's integer
    // lattice in the folded sampler's domain, 1 / (0.29 × 2.1) = 1.642 world units. The broad warp
    // added to that domain is bounded (broad ∈ [0, 1] times `fold`) and rides the billow wind, so it
    // bends the folds without translating their lattice; only the fold wind does that.
    const cell = 1 / (NEBULA_GAS_SCALE * CLOUD_COORDINATES.foldedScale)
    expect(cell).toBeCloseTo(1.642, 3)
    const speed =
      length(nebulaGasOffsets(1).folded) / (NEBULA_GAS_SCALE * CLOUD_COORDINATES.foldedScale)
    const crossing = cell / speed
    expect(crossing).toBeCloseTo(39.4, 1)
    expect(crossing).toBeGreaterThanOrEqual(30)
    expect(crossing).toBeLessThanOrEqual(120)
    // At that moment the folded sampler's domain has slid exactly one lattice unit.
    expect(length(nebulaGasOffsets(crossing).folded)).toBeCloseTo(1, 12)
  })
})
