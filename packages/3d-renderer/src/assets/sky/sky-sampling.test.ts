import { describe, expect, it } from 'vitest'

import { buildEmotionGradientTexture, emotionRampColorOf } from './emotion-gradient.ts'
import {
  skyAngleOf,
  skyBandOf,
  skySampleDirections,
  skySpinOf,
  type SkyAnchor,
} from './sky-domain.ts'
import { emotionAnchors, emotionSharesOf } from './sky-emotion.ts'
import {
  skyBandLineOf,
  skyChromaHeadroomOf,
  skyHeadroomOf,
  skyQuantizeOf,
  skyRingOf,
} from './sky-finish.ts'
import { fbmOf, gnoiseOf, worleyOf } from './sky-noise.ts'
import {
  SKY_SAMPLE_DIRECTIONS,
  sampleSky,
  skyCoverage,
  skyDistinctness,
  skyHueSpread,
  skyMotion,
  skyPeak,
  type SkyProfile,
} from './sky-sampling.ts'

// The CPU side of the sky (VIS-53): the pure counterparts of the domain, emotion, finish and noise
// builders, and the measurements a recipe is finished against. Checked here as arithmetic, so a
// recipe profile built on them measures the shader's own terms.

const length = ([x, y, z]: SkyAnchor) => Math.hypot(x, y, z)

describe('sample directions', () => {
  it('holds 4096 unit directions spread evenly over the sphere', () => {
    expect(SKY_SAMPLE_DIRECTIONS).toHaveLength(4096)
    const mean = [0, 0, 0]
    for (const dir of SKY_SAMPLE_DIRECTIONS) {
      expect(length(dir)).toBeCloseTo(1, 9)
      for (let k = 0; k < 3; k++) mean[k] += dir[k] / SKY_SAMPLE_DIRECTIONS.length
    }
    for (const m of mean) expect(Math.abs(m)).toBeLessThan(0.01)
  })

  it('is deterministic', () => {
    expect(skySampleDirections(64)).toEqual(skySampleDirections(64))
  })
})

describe('pure domain', () => {
  const axis: SkyAnchor = [0.25, 1, 0.2]

  it('spins without changing length, and not at all at time zero', () => {
    for (const dir of skySampleDirections(32)) {
      expect(skySpinOf(dir, 0, axis, 0.3)).toEqual(dir.map((v) => v + 0))
      expect(length(skySpinOf(dir, 17, axis, 0.3))).toBeCloseTo(1, 9)
    }
  })

  it('leaves the spin axis where it is', () => {
    const n = Math.hypot(...axis)
    const unitAxis: SkyAnchor = [axis[0] / n, axis[1] / n, axis[2] / n]
    const spun = skySpinOf(unitAxis, 40, axis, 0.5)
    for (let k = 0; k < 3; k++) expect(spun[k]).toBeCloseTo(unitAxis[k], 9)
  })

  it('measures angles as arcs', () => {
    expect(skyAngleOf([0, 0, -1], [0, 0, -1])).toBeCloseTo(0, 9)
    expect(skyAngleOf([1, 0, 0], [0, 0, -1])).toBeCloseTo(Math.PI / 2, 9)
    expect(skyBandOf([0, 1, 0], [0, 1, 0])).toBe(1)
  })
})

describe('pure emotion partition', () => {
  it('gives every point shares that sum to one', () => {
    for (const dir of skySampleDirections(64)) {
      const { shares, presence } = emotionSharesOf(dir, [0.5, 0.3, 0.2], 3)
      expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9)
      expect(presence).toBe(Math.max(...shares))
    }
  })

  it('hands a feeling its own anchor', () => {
    const anchors = emotionAnchors(4)
    anchors.forEach((anchor, i) => {
      const { shares } = emotionSharesOf(anchor, [0.4, 0.3, 0.2, 0.1], 4)
      expect(shares.indexOf(Math.max(...shares))).toBe(i)
    })
  })

  it('buys a heavier feeling more territory', () => {
    const weights = [0.5, 0.3, 0.2]
    const won = [0, 0, 0]
    for (const dir of SKY_SAMPLE_DIRECTIONS) {
      const { shares } = emotionSharesOf(dir, weights, 3)
      won[shares.indexOf(Math.max(...shares))] += 1
    }
    expect(won[0]).toBeGreaterThan(won[1])
    expect(won[1]).toBeGreaterThan(won[2])
  })
})

describe('pure finish', () => {
  it('holds every channel under the headroom ceiling', () => {
    for (const ceiling of [0.58, 0.72, 0.88]) {
      for (const v of [0, 0.3, 1, 4, 40]) {
        for (const c of skyHeadroomOf([v, v / 2, v / 4], ceiling)) expect(c).toBeLessThan(ceiling)
        for (const c of skyChromaHeadroomOf([v, v / 2, v / 4], ceiling))
          expect(c).toBeLessThan(ceiling)
      }
    }
  })

  it('keeps the hue through the chroma roll-off', () => {
    const [r, g, b] = skyChromaHeadroomOf([3, 1.5, 0.75], 0.7)
    expect(g / r).toBeCloseTo(0.5, 9)
    expect(b / r).toBeCloseTo(0.25, 9)
  })

  it('draws a ring at its radius and nothing a width away', () => {
    expect(skyRingOf(0.5, 0.5, 0.1)).toBe(1)
    expect(skyRingOf(0.6, 0.5, 0.1)).toBe(0)
    expect(skyBandLineOf(0.5 / 7, 7, 0.1)).toBe(1)
    expect(skyQuantizeOf(0.74, 4)).toBe(0.5)
  })
})

describe('pure noise', () => {
  it('is zero on the lattice and bounded between', () => {
    expect(gnoiseOf([3, -2, 5])).toBe(0)
    let lo = 0
    let hi = 0
    for (const dir of SKY_SAMPLE_DIRECTIONS) {
      const n = gnoiseOf([dir[0] * 7.3, dir[1] * 7.3, dir[2] * 7.3])
      lo = Math.min(lo, n)
      hi = Math.max(hi, n)
    }
    expect(lo).toBeGreaterThanOrEqual(-1.1)
    expect(hi).toBeLessThanOrEqual(1.1)
    expect(hi - lo).toBeGreaterThan(0.8)
  })

  it('stacks octaves as fbm', () => {
    const p: SkyAnchor = [0.37, 1.21, -0.58]
    expect(fbmOf(p, { octaves: 1 })).toBe(gnoiseOf(p))
    expect(fbmOf(p, { octaves: 2 })).toBeCloseTo(gnoiseOf(p) + 0.5 * gnoiseOf([0.74, 2.42, -1.16]))
  })

  it('orders worley distances', () => {
    for (const dir of skySampleDirections(64)) {
      const { f1, f2 } = worleyOf([dir[0] * 3, dir[1] * 3, dir[2] * 3])
      expect(f1).toBeGreaterThanOrEqual(0)
      expect(f2).toBeGreaterThanOrEqual(f1)
    }
  })
})

describe('pure ramp', () => {
  it('matches the painted ramp texels', () => {
    const stops = [
      { color: '#ff8800', weight: 0.5 },
      { color: '#2288ff', weight: 0.3 },
      { color: '#44dd66', weight: 0.2 },
    ]
    const data = buildEmotionGradientTexture(stops).image.data as Uint8Array
    for (const x of [0, 40, 128, 200, 255]) {
      const color = emotionRampColorOf(stops, (x + 0.5) / 256)
      for (let k = 0; k < 3; k++)
        expect(Math.abs(color[k] * 255 - data[x * 4 + k])).toBeLessThan(0.51)
    }
  })
})

describe('sky measurements', () => {
  const lit =
    (color: readonly [number, number, number]): SkyProfile =>
    (dir) =>
      dir[1] > 0 ? color : [0, 0, 0]

  it('reads coverage and peak', () => {
    const colors = sampleSky(lit([0.6, 0.3, 0.1]))
    expect(skyCoverage(colors)).toBeCloseTo(0.5, 2)
    expect(skyPeak(colors)).toBe(0.6)
  })

  it('reads hue spread: one hue is none, opposite hues are wide', () => {
    expect(skyHueSpread(sampleSky(lit([0.6, 0.3, 0.1])))).toBeCloseTo(0, 9)
    const two: SkyProfile = (dir) => (dir[0] > 0 ? [0.6, 0.1, 0.1] : [0.1, 0.6, 0.6])
    expect(skyHueSpread(sampleSky(two))).toBeGreaterThan(0.9)
  })

  it('reads distinctness: the same pattern is zero, a mirrored one is not', () => {
    const a = sampleSky(lit([0.6, 0.3, 0.1]))
    const brighter = sampleSky(lit([0.9, 0.45, 0.15]))
    const flipped = sampleSky((dir) => (dir[1] < 0 ? [0.6, 0.3, 0.1] : [0, 0, 0]))
    expect(skyDistinctness(a, brighter)).toBeCloseTo(0, 9)
    expect(skyDistinctness(a, flipped)).toBeGreaterThan(1.9)
  })

  it('reads motion: a frozen sky has none', () => {
    const drifting: SkyProfile = (dir, t) => {
      const v = Math.max(0, Math.sin(dir[0] * 4 + t))
      return [v, v, v]
    }
    expect(skyMotion(sampleSky(drifting, 3), sampleSky(drifting, 3))).toBe(0)
    expect(skyMotion(sampleSky(drifting, 3), sampleSky(drifting, 4))).toBeGreaterThan(0.1)
  })
})
