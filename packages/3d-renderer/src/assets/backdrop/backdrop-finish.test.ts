import { describe, expect, it } from 'vitest'

import { VALUES } from '@cosimosi/config'

import { BACKDROP_TRIANGLE_CEILING, backdropTriangleCost } from './backdrop-cost.ts'
import {
  DEFAULT_BACKDROP_FIELD,
  backdropMoteCount,
  resolveBackdropField,
} from './backdrop-fields.ts'
import {
  BACKDROP_SHIMMER_PHASE_SALT,
  BACKDROP_SHIMMER_RATE_SALT,
  backdropMoteHash,
} from './backdrop-life.ts'
import { DEFAULT_BACKDROP_MOTE, resolveBackdropMote } from './backdrop-motes.ts'
import {
  BACKDROP_DEPTH_SHELLS,
  BACKDROP_MOTE_SIZE_MIX,
  dealBackdropMoteSizes,
  scatterBackdrop,
} from './backdrop-scatter.ts'

// VIS-53: the star backdrop's finish is measured on the pure scatter and the CPU mirror of its
// twinkle hash, never on a rendered frame.

const PLATFORMS = [
  { name: 'web', count: VALUES.rendering.starFieldCount, radius: VALUES.rendering.starFieldRadius },
  {
    name: 'mobile',
    count: VALUES.rendering.starFieldCountMobile,
    radius: VALUES.rendering.starFieldRadiusMobile,
  },
] as const

const BIN_COUNT = 20

/** Radius histogram of the default field, in `BIN_COUNT` bins over the shell radius. */
function radialHistogram(count: number, radius: number): number[] {
  const field = resolveBackdropField(DEFAULT_BACKDROP_FIELD)
  const placed = backdropMoteCount(field, count)
  const { positions } = scatterBackdrop(field.scatter, { count: placed, radius })
  const bins = Array.from({ length: BIN_COUNT }, () => 0)
  for (let i = 0; i < placed; i++) {
    const r = Math.hypot(
      positions[i * 3] ?? 0,
      positions[i * 3 + 1] ?? 0,
      positions[i * 3 + 2] ?? 0,
    )
    const bin = Math.min(BIN_COUNT - 1, Math.floor((r / radius) * BIN_COUNT))
    bins[bin] = (bins[bin] ?? 0) + 1
  }
  return bins
}

/** Runs of non-empty bins separated by empty ones: one run per visible depth shell. */
function occupiedRuns(bins: readonly number[]): { from: number; to: number; total: number }[] {
  const runs: { from: number; to: number; total: number }[] = []
  bins.forEach((value, index) => {
    if (value === 0) return
    const last = runs.at(-1)
    if (last && last.to === index - 1) {
      last.to = index
      last.total += value
    } else runs.push({ from: index, to: index, total: value })
  })
  return runs
}

function pearson(a: readonly number[], b: readonly number[]): number {
  const n = a.length
  const meanA = a.reduce((sum, v) => sum + v, 0) / n
  const meanB = b.reduce((sum, v) => sum + v, 0) / n
  let cov = 0
  let varA = 0
  let varB = 0
  for (let i = 0; i < n; i++) {
    const da = (a[i] ?? 0) - meanA
    const db = (b[i] ?? 0) - meanB
    cov += da * db
    varA += da * da
    varB += db * db
  }
  return cov / Math.sqrt(varA * varB)
}

describe('star backdrop depth', () => {
  it('pins the default field radial histogram (web, 20 bins)', () => {
    // Bins of 26 world units over the 520 shell; empty gaps at bins 8–9 and 14–15.
    expect(radialHistogram(PLATFORMS[0].count, PLATFORMS[0].radius)).toMatchInlineSnapshot(`
      [
        0,
        0,
        0,
        0,
        0,
        66,
        202,
        270,
        0,
        0,
        148,
        269,
        307,
        63,
        0,
        0,
        277,
        286,
        326,
        386,
      ]
    `)
  })

  for (const { name, count, radius } of PLATFORMS) {
    it(`fills three separate depth shells with empty gaps between them (${name})`, () => {
      const bins = radialHistogram(count, radius)
      const runs = occupiedRuns(bins)
      expect(runs).toHaveLength(BACKDROP_DEPTH_SHELLS.length)
      const placed = bins.reduce((sum, v) => sum + v, 0)
      runs.forEach((run, index) => {
        const shell = BACKDROP_DEPTH_SHELLS[index]
        // Each mode sits inside its declared shell and holds that shell's share within 4 points.
        expect(run.from / BIN_COUNT).toBeGreaterThanOrEqual(
          Math.floor(shell.inner * BIN_COUNT) / BIN_COUNT,
        )
        expect(run.to / BIN_COUNT).toBeLessThanOrEqual(shell.outer)
        expect(Math.abs(run.total / placed - shell.share)).toBeLessThan(0.04)
      })
    })
  }

  it('declares shells that tile the field without overlap and with shares summing to one', () => {
    let previousOuter = 0
    for (const shell of BACKDROP_DEPTH_SHELLS) {
      expect(shell.inner).toBeGreaterThan(previousOuter)
      expect(shell.outer).toBeGreaterThan(shell.inner)
      previousOuter = shell.outer
    }
    expect(previousOuter).toBe(1)
    expect(BACKDROP_DEPTH_SHELLS.reduce((sum, shell) => sum + shell.share, 0)).toBeCloseTo(1, 12)
  })
})

describe('star backdrop grain', () => {
  it('keeps mote size shares at 50/30/15/5 (VIS-43)', () => {
    expect(BACKDROP_MOTE_SIZE_MIX.map(({ share }) => share)).toEqual([0.5, 0.3, 0.15, 0.05])
    for (const { count } of PLATFORMS) {
      const sizes = Array.from(dealBackdropMoteSizes(count))
      for (const { size, share } of BACKDROP_MOTE_SIZE_MIX) {
        const dealt = sizes.filter((value) => value === size).length / count
        expect(Math.abs(dealt - share)).toBeLessThan(0.001)
      }
    }
  })

  it('keeps the undecorated pair under the triangle ceiling on both platforms', () => {
    for (const { count } of PLATFORMS) {
      const cost = backdropTriangleCost(
        resolveBackdropMote(DEFAULT_BACKDROP_MOTE),
        resolveBackdropField(DEFAULT_BACKDROP_FIELD),
        count,
      )
      expect(cost).toBeLessThanOrEqual(BACKDROP_TRIANGLE_CEILING)
    }
  })

  it('gives every mote its own twinkle phase, uncorrelated with its neighbour and its rate', () => {
    // The densest field at the web count bounds every instance index any field draws.
    const count = Math.round(VALUES.rendering.starFieldCount * 2.4)
    const phases = Array.from({ length: count }, (_, i) =>
      backdropMoteHash(i, BACKDROP_SHIMMER_PHASE_SALT),
    )
    const rates = Array.from({ length: count }, (_, i) =>
      backdropMoteHash(i, BACKDROP_SHIMMER_RATE_SALT),
    )
    expect(new Set(phases).size).toBe(count)
    expect(Math.abs(pearson(phases.slice(0, -1), phases.slice(1)))).toBeLessThan(0.05)
    expect(Math.abs(pearson(phases, rates))).toBeLessThan(0.05)
  })
})
