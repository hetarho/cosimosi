import { readFileSync } from 'node:fs'

import { instanceIndex, positionLocal, uniform } from 'three/tsl'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'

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
  BACKDROP_STARLIGHT_COLORS,
  BACKDROP_STARLIGHT_TEMPERATURE_SALT,
  type BackdropToneKey,
  backdropMoteHash,
  backdropStarlightTint,
  backdropTint,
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

type Rgb = readonly [number, number, number]

const linearOf = (hex: number): Rgb => {
  const color = new THREE.Color(hex)
  return [color.r, color.g, color.b]
}

/** Rec. 709 luminance of a linear rgb. */
const luminance = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b

/** HSV saturation of the colour as displayed (sRGB-encoded), which is how the tint is picked and
 *  read: the anchor's linear triple alone would already sit at 0.376. */
function displaySaturation(rgb: Rgb): number {
  const encoded = rgb.map((v) => new THREE.Color(v, v, v).convertLinearToSRGB().r)
  const max = Math.max(...encoded)
  return max === 0 ? 0 : 1 - Math.min(...encoded) / max
}

/** Distance from `point` to the segment `from → to`. */
function segmentDistance(point: Rgb, from: Rgb, to: Rgb): number {
  const d = to.map((v, k) => v - (from[k] ?? 0))
  const p = point.map((v, k) => v - (from[k] ?? 0))
  const dd = d.reduce((sum, v) => sum + v * v, 0)
  const t = Math.min(1, Math.max(0, p.reduce((sum, v, k) => sum + v * (d[k] ?? 0), 0) / dd))
  return Math.hypot(...p.map((v, k) => v - t * (d[k] ?? 0)))
}

// The populations T444 pins: the first 2,600 and 1,000 instance ids. The densest field at the web
// count (2.4 × the web count) bounds every index any field draws and is checked as well.
const STARLIGHT_SAMPLES = [2600, 1000, Math.round(VALUES.rendering.starFieldCount * 2.4)] as const

describe('starlight colour temperature', () => {
  const anchor = linearOf(BACKDROP_STARLIGHT_COLORS.anchor)
  const warmEnd = linearOf(BACKDROP_STARLIGHT_COLORS.warm)
  const coolEnd = linearOf(BACKDROP_STARLIGHT_COLORS.cool)
  const anchorSaturation = displaySaturation(anchor)
  const anchorLight = luminance(anchor)
  const tints = (count: number) => Array.from({ length: count }, (_, i) => backdropStarlightTint(i))

  it('keeps the present tint as the anchor', () => {
    // Before T444 every mote was this one colour: hue spread 0, display saturation 0.188,
    // luminance 0.738.
    expect(BACKDROP_STARLIGHT_COLORS.anchor).toBe(0xcfe0ff)
    expect(anchorSaturation).toBeCloseTo(0.188, 3)
    expect(anchorLight).toBeCloseTo(0.738, 3)
  })

  for (const count of STARLIGHT_SAMPLES) {
    it(`moves each mote toward one end only and stays near-white (first ${count})`, () => {
      const sampled = tints(count)
      let near = 0
      let warm = 0
      let bluer = 0
      for (const tint of sampled) {
        const off = Math.min(
          segmentDistance(tint, anchor, warmEnd),
          segmentDistance(tint, anchor, coolEnd),
        )
        expect(off).toBeLessThan(1e-9)
        const saturation = displaySaturation(tint)
        expect(saturation).toBeLessThanOrEqual(0.3)
        // Near the anchor: the same saturation and still blue-white, not a warm white of equal chroma.
        if (
          Math.abs(saturation - anchorSaturation) <= 0.03 &&
          tint[2] >= Math.max(tint[0], tint[1])
        )
          near++
        if (tint[0] > tint[2]) warm++
        if (tint[0] / tint[2] < anchor[0] / anchor[2]) bluer++
      }
      // After T444 (first 2,600 / 1,000 / 6,240): near 0.637 / 0.641 / 0.640, warm 0.216 / 0.218 /
      // 0.213, bluer 0.100 / 0.098 / 0.103, max saturation 0.286 / 0.284 / 0.286.
      expect(near / count).toBeGreaterThanOrEqual(0.55)
      expect(warm / count).toBeGreaterThanOrEqual(0.15)
      expect(bluer / count).toBeGreaterThanOrEqual(0.05)
    })

    it(`spends the same light as the anchor (first ${count})`, () => {
      const lights = tints(count).map(luminance)
      const mean = lights.reduce((sum, v) => sum + v, 0) / count
      // After T444 (all three populations): mean 0.998 and max 1.000 of the anchor's luminance.
      expect(Math.abs(mean / anchorLight - 1)).toBeLessThan(0.03)
      expect(Math.max(...lights) / anchorLight).toBeLessThanOrEqual(1.05)
    })
  }

  it.each([2600, STARLIGHT_SAMPLES[2]])(
    'draws temperature independently of the twinkle (first %i)',
    (count) => {
      // After T444: r with phase / rate is 0.009 / -0.005 over 2,600 and -0.024 / -0.016 over 6,240.
      const temperatures = Array.from({ length: count }, (_, i) =>
        backdropMoteHash(i, BACKDROP_STARLIGHT_TEMPERATURE_SALT),
      )
      for (const salt of [BACKDROP_SHIMMER_PHASE_SALT, BACKDROP_SHIMMER_RATE_SALT]) {
        const twinkle = Array.from({ length: count }, (_, i) => backdropMoteHash(i, salt))
        expect(Math.abs(pearson(temperatures, twinkle))).toBeLessThan(0.05)
      }
    },
  )

  it('uses a salt no other draw in the life file uses', () => {
    const source = readFileSync(new URL('./backdrop-life.ts', import.meta.url), 'utf8')
    const salts = [
      ...[...source.matchAll(/moteHash\((\d+(?:\.\d+)?)\)/g)].map((m) => Number(m[1])),
      BACKDROP_SHIMMER_PHASE_SALT,
      BACKDROP_SHIMMER_RATE_SALT,
    ]
    expect(salts.length).toBeGreaterThan(10)
    expect(salts).not.toContain(BACKDROP_STARLIGHT_TEMPERATURE_SALT)
  })
})

/** A structural fingerprint of a node graph: every node's class, output type and constant value in
 *  traversal order, FNV-1a hashed, plus the node count. */
function graphFingerprint(graph: THREE.Node): string {
  const parts: string[] = []
  graph.traverse((node: THREE.Node) => {
    const { isConstNode, value, nodeType } = node as unknown as {
      isConstNode?: boolean
      value?: unknown
      nodeType?: string | null
    }
    parts.push(`${node.type}:${nodeType ?? ''}${isConstNode ? `=${JSON.stringify(value)}` : ''}`)
  })
  let hash = 0x811c9dc5
  for (const char of parts.join('|'))
    hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 0x01000193) >>> 0
  return `${hash.toString(16)} ${parts.length}`
}

const readsInstanceId = (graph: THREE.Node) => {
  let found = false
  graph.traverse((node) => {
    if (node === instanceIndex) found = true
  })
  return found
}

describe('backdrop tone graphs', () => {
  const inputs = () => ({
    time: uniform(0),
    place: positionLocal.div(VALUES.rendering.starFieldRadius),
  })

  it('makes the starlight tint depend on the instance id', () => {
    expect(readsInstanceId(backdropTint('starlight', inputs()))).toBe(true)
  })

  it('builds every other tone exactly as before T444', () => {
    // Fingerprints taken on the tree before T444.
    const before: Record<Exclude<BackdropToneKey, 'starlight'>, string> = {
      ember: '37880d54 4',
      ice: '91eaaf8c 4',
      ash: '2533d751 4',
      rose: '21aacac3 4',
      violet: 'd3bdd7d4 4',
      duotone: 'fc424b40 21',
      spectrum: '8ab2b741 43',
    }
    for (const [key, fingerprint] of Object.entries(before))
      expect(graphFingerprint(backdropTint(key as BackdropToneKey, inputs())), key).toBe(
        fingerprint,
      )
  })
})
