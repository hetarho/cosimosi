import sharp from 'sharp'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { REDUCED_MOTION_FROZEN_TIME } from '../../layers/reduced-motion.ts'
import type { GradientStop } from './emotion-gradient.ts'
import { skySampleDirections } from './sky-domain.ts'
import { SKY_EFFECTS, type SkyEffectKey } from './sky-effects.ts'
import {
  sampleSky,
  skyCoverage,
  skyDistinctness,
  skyHueSpread,
  skyMotion,
  skyPeak,
} from './sky-sampling.ts'

// Each recipe is measured through its pure profile over the fixed 4096-direction sample (VIS-53): how
// much of the night it claims, how close it comes to its ceiling, how widely its light spreads around
// the hue circle, how far it moves in one second at rest, and how unlike every other recipe it looks.
// The bands below are the measured state the owner signs off on `/design`; a change that leaves a band
// is a change to how that sky reads and is decided there, not by widening the band here.

const STOPS: readonly GradientStop[] = [
  { color: '#f2b04a', weight: 0.5 },
  { color: '#5b8cff', weight: 0.3 },
  { color: '#3fcf8e', weight: 0.2 },
]

/** Seconds at which a recipe is read, and the one second after it. */
const AT = 7

interface Band {
  /** Share of directions lit over the night. */
  readonly coverage: readonly [number, number]
  /** Floor of the chroma-weighted hue spread. */
  readonly hue: number
  /** Mean luminance change over one second at rest rate. */
  readonly motion: readonly [number, number]
}

const BANDS: Record<SkyEffectKey, Band> = {
  galaxy: { coverage: [0.04, 0.45], hue: 0.15, motion: [0.00001, 0.01] },
  grainient: { coverage: [0.15, 0.3], hue: 0.45, motion: [0.01, 0.035] },
  grainstorm: { coverage: [0.09, 0.2], hue: 0.1, motion: [0.0008, 0.004] },
  iridescence: { coverage: [0.4, 0.7], hue: 0.25, motion: [0.01, 0.04] },
  'soft-aurora': { coverage: [0.15, 0.3], hue: 0.35, motion: [0.003, 0.011] },
  'liquid-ether': { coverage: [0.3, 0.55], hue: 0.25, motion: [0.006, 0.022] },
  'prismatic-burst': { coverage: [0.03, 0.09], hue: 0.08, motion: [0.0005, 0.003] },
  'plasma-wave': { coverage: [0.02, 0.07], hue: 0.75, motion: [0.0025, 0.01] },
  ferrofluid: { coverage: [0.22, 0.42], hue: 0.25, motion: [0.0035, 0.014] },
  'floating-lines': { coverage: [0.008, 0.035], hue: 0.65, motion: [0.0009, 0.004] },
  'evil-eye': { coverage: [0.035, 0.09], hue: 0.7, motion: [0.0001, 0.0015] },
  lightfall: { coverage: [0.03, 0.075], hue: 0.75, motion: [0.0015, 0.006] },
  'pixel-blast': { coverage: [0.09, 0.2], hue: 0.75, motion: [0.01, 0.035] },
}

/** No recipe's alpha-weighted coverage may pass this: the night stays the larger part of the sky. */
const NIGHT_SHARE_CEILING = 0.45
/** No two recipes may look closer than this (one minus their structure correlation). */
const DISTINCTNESS_FLOOR = 0.6

// Decode the actual artwork for the scalar profile, outside the renderer bundle.
const { data, info } = await sharp(fileURLToPath(new URL('./flight-sky.webp', import.meta.url)))
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true })
function painting(u: number, v: number): [number, number, number] {
  const i =
    (Math.min(info.height - 1, Math.floor((1 - v) * info.height)) * info.width +
      Math.floor(u * info.width)) *
    3
  function channel(offset: number) {
    const c = data[i + offset] / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return [channel(0), channel(1), channel(2)]
}

const measured = SKY_EFFECTS.map((effect) => {
  const profile = effect.profile({ painting, stops: STOPS, headroom: effect.headroom })
  const now = sampleSky(profile, AT)
  return { effect, profile, now, next: sampleSky(profile, AT + 1) }
})

describe('sky recipes, sampled', () => {
  it('measures every recipe in the catalogue', () => {
    expect(Object.keys(BANDS).sort()).toEqual(SKY_EFFECTS.map((e) => e.key).sort())
  })

  for (const { effect, profile, now, next } of measured) {
    const band = BANDS[effect.key]

    describe(effect.key, () => {
      it('claims a place in the night, never the whole of it', () => {
        const coverage = skyCoverage(now)
        expect(coverage).toBeGreaterThanOrEqual(band.coverage[0])
        expect(coverage).toBeLessThanOrEqual(band.coverage[1])
        expect(coverage * effect.opacity).toBeLessThan(NIGHT_SHARE_CEILING)
      })

      it('stays under its own headroom ceiling', () => {
        expect(skyPeak(now)).toBeLessThan(effect.headroom)
      })

      it('spreads its light across the feelings', () => {
        expect(skyHueSpread(now)).toBeGreaterThanOrEqual(band.hue)
      })

      it('moves within its band at rest, and not at all when frozen', () => {
        const motion = skyMotion(now, next)
        expect(motion).toBeGreaterThanOrEqual(band.motion[0])
        expect(motion).toBeLessThanOrEqual(band.motion[1])
        const frozen = sampleSky(profile, REDUCED_MOTION_FROZEN_TIME)
        expect(skyMotion(frozen, sampleSky(profile, REDUCED_MOTION_FROZEN_TIME))).toBe(0)
        expect(skyCoverage(frozen)).toBeGreaterThan(0)
      })
    })
  }

  it('keeps every pair of recipes apart', () => {
    for (let i = 0; i < measured.length; i++) {
      for (let j = i + 1; j < measured.length; j++) {
        const a = measured[i]
        const b = measured[j]
        expect(skyDistinctness(a.now, b.now), `${a.effect.key} ~ ${b.effect.key}`).toBeGreaterThan(
          DISTINCTNESS_FLOOR,
        )
      }
    }
  })

  it('holds the headroom for one feeling and for thirteen', () => {
    const dirs = skySampleDirections(1024)
    const one: GradientStop[] = [{ color: '#ffd27a', weight: 1 }]
    const thirteen: GradientStop[] = Array.from({ length: 13 }, (_, i) => ({
      color: `#${(((i * 0x3b5f1d) & 0xffffff) | 0x404040).toString(16).padStart(6, '0')}`,
      weight: 13 - i,
    }))
    for (const effect of SKY_EFFECTS) {
      for (const stops of [one, thirteen]) {
        const profile = effect.profile({ painting, stops, headroom: effect.headroom })
        expect(skyPeak(sampleSky(profile, AT, dirs)), effect.key).toBeLessThan(effect.headroom)
      }
    }
  })
})
