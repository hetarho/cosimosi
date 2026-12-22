import { describe, expect, it } from 'vitest'

import { VALUES } from '@cosimosi/config'

import {
  LATENT_WEB_DETAIL,
  LATENT_WEB_EDGE_START,
  LATENT_WEB_FADE_RADIUS,
  LATENT_WEB_SPENT_KNOT_DUST,
  LENS_HUB_SPACING,
  OUTER_HUB_SPACING_BASE,
  OUTER_HUB_SPACING_GAIN,
  generateLatentWeb,
  hubSpacingAt,
  latentWebDim,
  latentWebSpentMask,
  universeLatentWeb,
  universeLatentWebParams,
  type LatentWebParams,
} from './latent-web.ts'

const { rendering } = VALUES

/** A small web for the exact-property checks: a lens and a short reach. */
const smallParams: LatentWebParams = {
  seed: 42,
  zMin: -6,
  zMax: 6,
  lensRadius: 30,
  detail: { moteSpacing: 2, knotMotes: 3, strandSegments: 2, reach: 70 },
}

const hub = (hubs: Float32Array, i: number) =>
  [hubs[i * 3] as number, hubs[i * 3 + 1] as number, hubs[i * 3 + 2] as number] as const

describe('universeLatentWeb', () => {
  it.each(Object.entries(LATENT_WEB_DETAIL))(
    'hands out one web for equal %s details, identical to a fresh generation',
    (_, detail) => {
      const web = universeLatentWeb(detail)
      expect(universeLatentWeb({ ...detail })).toBe(web)
      // After both calls, so a shared web that drifted from the generator would show here.
      expect(web).toEqual(generateLatentWeb(universeLatentWebParams(detail)))
    },
  )

  it('holds one web: any changed detail field generates another and replaces it', () => {
    const base = smallParams.detail
    for (const change of [
      { moteSpacing: 3 },
      { knotMotes: 4 },
      { strandSegments: 1 },
      { reach: 75 },
    ]) {
      const held = universeLatentWeb(base)
      const other = { ...base, ...change }
      const replaced = universeLatentWeb(other)
      expect(replaced).not.toBe(held)
      expect(universeLatentWeb(other)).toBe(replaced)
      expect(universeLatentWeb(base)).not.toBe(held)
    }
  })

  it('keeps its web when the caller later changes the detail object it passed', () => {
    const detail = { ...smallParams.detail }
    const web = universeLatentWeb(detail)
    detail.reach = 75
    expect(universeLatentWeb(detail)).not.toBe(web)
  })
})

describe('generateLatentWeb', () => {
  it('is deterministic for a seed and differs across seeds', () => {
    const a = generateLatentWeb(smallParams)
    const b = generateLatentWeb(smallParams)
    expect(b.hubs).toEqual(a.hubs)
    expect(b.strands).toEqual(a.strands)
    expect(b.motes.positions).toEqual(a.motes.positions)
    expect(b.hairline.segments).toEqual(a.hairline.segments)
    const other = generateLatentWeb({ ...smallParams, seed: 43 })
    expect(other.hubs).not.toEqual(a.hubs)
  })

  it('puts the lens hubs first and hands exactly those to the awaken pool', () => {
    const web = generateLatentWeb(smallParams)
    expect(web.knots.count).toBeGreaterThan(5)
    expect(web.knots.positions).toEqual(web.hubs.slice(0, web.knots.count * 3))
    for (let i = 0; i < web.hubCount; i++) {
      const [x, y, z] = hub(web.hubs, i)
      const inLens =
        (x * x + y * y) / 30 ** 2 + (z * z) / 6 ** 2 <= 1 &&
        Math.abs(z) <= 6 &&
        Math.hypot(x, y) <= 30
      expect(inLens, `hub ${i} of ${web.knots.count} lens hubs`).toBe(i < web.knots.count)
    }
  })

  it('keeps hubs apart by the spacing of their region', () => {
    const web = generateLatentWeb(smallParams)
    for (let i = 0; i < web.hubCount; i++) {
      const [xi, yi, zi] = hub(web.hubs, i)
      const si = hubSpacingAt(xi, yi, zi, smallParams)
      for (let j = i + 1; j < web.hubCount; j++) {
        const [xj, yj, zj] = hub(web.hubs, j)
        const sj = hubSpacingAt(xj, yj, zj, smallParams)
        const d = Math.hypot(xi - xj, yi - yj, zi - zj)
        expect(d).toBeGreaterThanOrEqual((si + sj) / 2 - 1e-4)
      }
    }
  })

  it('joins hubs by a Gabriel graph: no third hub inside any strand’s diametral sphere', () => {
    const web = generateLatentWeb(smallParams)
    expect(web.strandCount).toBeGreaterThan(web.hubCount)
    for (let s = 0; s < web.strandCount; s++) {
      const a = web.strands[s * 2] as number
      const b = web.strands[s * 2 + 1] as number
      expect(a).not.toBe(b)
      const [ax, ay, az] = hub(web.hubs, a)
      const [bx, by, bz] = hub(web.hubs, b)
      const mx = (ax + bx) / 2
      const my = (ay + by) / 2
      const mz = (az + bz) / 2
      const r2 = ((ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2) / 4
      for (let k = 0; k < web.hubCount; k++) {
        if (k === a || k === b) continue
        const [kx, ky, kz] = hub(web.hubs, k)
        expect((kx - mx) ** 2 + (ky - my) ** 2 + (kz - mz) ** 2).toBeGreaterThanOrEqual(r2)
      }
    }
    // Every hub is on at least one strand: the web has no loose knot.
    const touched = new Set(web.strands)
    expect(touched.size).toBe(web.hubCount)
  })

  it('leaves no loose mote: every grain lies on a strand or in a knot', () => {
    const web = generateLatentWeb(smallParams)
    const { positions, sizes, softness, count } = web.motes
    expect(count).toBe(sizes.length)
    expect(softness.length).toBe(count)
    const glows = Array.from(softness).filter((s) => s === 1).length
    expect(glows).toBe(web.hubCount)
    // A mote is accounted for when it sits within the knot ball or the strand spread of something.
    const strandSamples: number[][] = []
    for (let s = 0; s < web.hairline.count; s++) {
      const seg = web.hairline.segments.subarray(s * 6, s * 6 + 6)
      for (let t = 0; t <= 1; t += 0.1)
        strandSamples.push([
          (seg[0] as number) + ((seg[3] as number) - (seg[0] as number)) * t,
          (seg[1] as number) + ((seg[4] as number) - (seg[1] as number)) * t,
          (seg[2] as number) + ((seg[5] as number) - (seg[2] as number)) * t,
        ])
    }
    for (let i = 0; i < web.hubCount; i++) strandSamples.push([...hub(web.hubs, i)])
    for (let m = 0; m < count; m++) {
      const x = positions[m * 3] as number
      const y = positions[m * 3 + 1] as number
      const z = positions[m * 3 + 2] as number
      let nearest = Number.POSITIVE_INFINITY
      for (const [sx, sy, sz] of strandSamples)
        nearest = Math.min(nearest, Math.hypot(x - sx, y - sy, z - sz))
      // The knot ball (up to 1.4 × 2.2) and the strand spread (a 1.5σ bell of 0.45 plus the chord
      // sampling gap on a curved strand) both sit well inside this.
      expect(nearest, `mote ${m}`).toBeLessThan(4)
    }
  })

  it('sizes dust on a steep power law and dims with distance from the origin', () => {
    const web = generateLatentWeb(smallParams)
    const dust = Array.from(web.motes.sizes).filter((_, i) => web.motes.softness[i] === 0)
    const sorted = [...dust].sort((a, b) => a - b)
    const median = sorted[Math.floor(sorted.length / 2)] as number
    const top = sorted[Math.floor(sorted.length * 0.98)] as number
    expect(median).toBeLessThan(0.2)
    expect(top).toBeGreaterThan(median * 2)
    expect(Math.max(...dust)).toBeLessThanOrEqual(0.6 * 1.3 + 1e-6)
    expect(latentWebDim(0, 0, 0)).toBe(1)
    expect(latentWebDim(LATENT_WEB_FADE_RADIUS, 0, 0)).toBeCloseTo(0.5)
    for (let m = 0; m < web.motes.count; m++) {
      const d = web.motes.dims[m] as number
      expect(d).toBeGreaterThanOrEqual(0)
      expect(d).toBeLessThanOrEqual(1)
    }
  })

  it('rolls off to nothing at its reach, so the web has no rim to find', () => {
    const reach = 100
    // Inside the roll-off the dim is the plain fade; at the reach it is gone; between, it falls.
    expect(latentWebDim(50, 0, 0, reach)).toBeCloseTo(latentWebDim(50, 0, 0))
    expect(latentWebDim(reach * LATENT_WEB_EDGE_START, 0, 0, reach)).toBeCloseTo(
      latentWebDim(reach * LATENT_WEB_EDGE_START, 0, 0),
    )
    expect(latentWebDim(reach, 0, 0, reach)).toBe(0)
    expect(latentWebDim(reach * 1.5, 0, 0, reach)).toBe(0)
    const mid = reach * (LATENT_WEB_EDGE_START + 1) * 0.5
    expect(latentWebDim(mid, 0, 0, reach)).toBeCloseTo(latentWebDim(mid, 0, 0) * 0.5)
    // The reach is oblate (z is the short axis) and centred where the web's reach is centred.
    expect(latentWebDim(0, 0, reach * 0.6, reach)).toBe(0)
    expect(latentWebDim(0, 0, -40 + reach * 0.6, reach, -40)).toBe(0)
    expect(latentWebDim(0, 0, -40, reach, -40)).toBeGreaterThan(0)
    // The web's own dims carry it: its furthest motes are dark, its lens motes are not.
    const web = generateLatentWeb(smallParams)
    const lensDims: number[] = []
    const edgeDims: number[] = []
    for (let m = 0; m < web.motes.count; m++) {
      const x = web.motes.positions[m * 3] as number
      const y = web.motes.positions[m * 3 + 1] as number
      const z = web.motes.positions[m * 3 + 2] as number
      const edge = Math.hypot(Math.hypot(x, y), z / 0.6) / smallParams.detail.reach
      if (edge > 0.97) edgeDims.push(web.motes.dims[m] as number)
      if (Math.hypot(x, y, z) < 10) lensDims.push(web.motes.dims[m] as number)
    }
    expect(lensDims.length).toBeGreaterThan(0)
    expect(Math.min(...lensDims)).toBeGreaterThan(0.9)
    if (edgeDims.length > 0) expect(Math.max(...edgeDims)).toBeLessThan(0.05)
  })

  it('places every knot’s motes after the strands’ dust, its glow last, and spends them by mask', () => {
    const web = generateLatentWeb(smallParams)
    const stride = smallParams.detail.knotMotes + 1
    expect(web.knotMoteStride).toBe(stride)
    expect(web.knotMoteFirst).toBe(web.motes.count - web.hubCount * stride)
    for (let h = 0; h < web.hubCount; h++) {
      const first = web.knotMoteFirst + h * stride
      for (let m = first; m < first + stride - 1; m++) expect(web.motes.softness[m]).toBe(0)
      const glow = first + stride - 1
      expect(web.motes.softness[glow]).toBe(1)
      expect(web.motes.positions[glow * 3]).toBe(web.hubs[h * 3])
      expect(web.motes.positions[glow * 3 + 2]).toBe(web.hubs[h * 3 + 2])
    }
    for (let m = 0; m < web.knotMoteFirst; m++) expect(web.motes.softness[m]).toBe(0)

    // Nothing spent: all ones. Knot 2 spent: its glow is out, its ball thinned, nothing else moved.
    const whole = latentWebSpentMask(web, new Set())
    expect(whole.length).toBe(web.motes.count)
    expect(whole.every((v) => v === 1)).toBe(true)
    const spent = latentWebSpentMask(web, new Set([2, -1, 7.5, web.knots.count + 3]))
    const first = web.knotMoteFirst + 2 * stride
    for (let m = 0; m < web.motes.count; m++) {
      const expected =
        m === first + stride - 1
          ? 0
          : m >= first && m < first + stride - 1
            ? LATENT_WEB_SPENT_KNOT_DUST
            : 1
      expect(spent[m], `mote ${m}`).toBeCloseTo(expected)
    }
    // A caller's own array is filled in place and handed back.
    const out = new Float32Array(web.motes.count)
    expect(latentWebSpentMask(web, new Set([0]), out)).toBe(out)
    expect(out[web.knotMoteFirst + stride - 1]).toBe(0)
  })

  it('runs each hairline segment’s span along its strand from 0 to 1', () => {
    const web = generateLatentWeb(smallParams)
    const per = smallParams.detail.strandSegments
    expect(web.hairline.spans.length).toBe(web.hairline.count * 2)
    for (let s = 0; s < web.hairline.count; s++) {
      const k = s % per
      expect(web.hairline.spans[s * 2]).toBeCloseTo(k / per)
      expect(web.hairline.spans[s * 2 + 1]).toBeCloseTo((k + 1) / per)
    }
  })

  it.each(Object.entries(LATENT_WEB_DETAIL))(
    'holds no more hubs in the slab above the lens than in its mirror below on %s',
    (_, detail) => {
      const params = universeLatentWebParams(detail)
      const web = generateLatentWeb(params)
      const { zMin, zMax, lensRadius } = params
      const thickness = zMax - zMin
      const inSlab = (from: number, to: number) => {
        let n = 0
        for (let i = 0; i < web.hubCount; i++) {
          const [x, y, z] = hub(web.hubs, i)
          if (z >= from && z < to && x * x + y * y <= lensRadius * lensRadius) n++
        }
        return n
      }
      const above = inSlab(zMax, zMax + thickness)
      const below = inSlab(zMin - thickness, zMin)
      expect(below).toBeGreaterThan(0)
      expect(above).toBeLessThanOrEqual(below * 1.5)
    },
  )

  it('spaces hubs by the lens law inside the lens and one outer law beyond it', () => {
    const p = universeLatentWebParams(LATENT_WEB_DETAIL.web)
    const mid = (p.zMin + p.zMax) / 2
    expect(hubSpacingAt(0, 0, mid, p)).toBe(LENS_HUB_SPACING)
    // Straight above the lens's top is outer space, whatever the height.
    for (const z of [p.zMax + 4, 40, 90]) {
      expect(hubSpacingAt(10, 0, z, p)).toBeCloseTo(
        OUTER_HUB_SPACING_BASE + OUTER_HUB_SPACING_GAIN * Math.hypot(10, z),
      )
    }
    // A point and its mirror image across the lens mid-plane share one spacing.
    for (const [x, y, dz] of [
      [0, 0, 30],
      [25, -10, 45],
      [p.lensRadius * 1.5, 0, 12],
      [80, 40, 70],
    ] as const) {
      expect(hubSpacingAt(x, y, mid + dz, p)).toBeCloseTo(hubSpacingAt(x, y, mid - dz, p))
    }
    expect(hubSpacingAt(100, 0, 0, p)).toBeCloseTo(
      OUTER_HUB_SPACING_BASE + OUTER_HUB_SPACING_GAIN * 100,
    )
  })

  it('bows each strand away from its chord and centres lighting on each segment', () => {
    const web = generateLatentWeb(smallParams)
    const { segments, midpoints, count } = web.hairline
    expect(count).toBe(web.strandCount * 2)
    for (let s = 0; s < count; s++) {
      const a = hub(segments, 2 * s)
      const b = hub(segments, 2 * s + 1)
      expect(hub(midpoints, s)).toEqual(a.map((x, i) => Math.fround((x + b[i]!) / 2)))
      // The small fixture has two segments per curve. The shared point must leave the chord.
      if (s % 2 === 0) {
        expect(b).toEqual(hub(segments, 2 * s + 2))
        const end = hub(segments, 2 * s + 3)
        const bow = Math.hypot(...b.map((x, i) => x - (a[i]! + end[i]!) / 2))
        expect(bow).toBeGreaterThan(0.01)
      }
    }
  })

  it('keeps both profiles within the backdrop with identical lens knots and cheaper mobile detail', () => {
    const web = generateLatentWeb(universeLatentWebParams(LATENT_WEB_DETAIL.web))
    const mobile = generateLatentWeb(universeLatentWebParams(LATENT_WEB_DETAIL.mobile))
    expect(mobile.motes.count).toBeLessThan(web.motes.count)
    expect(mobile.hairline.count).toBeLessThan(web.hairline.count)
    expect(web.knots.count).toBeGreaterThan(60)
    expect(mobile.knots).toEqual(web.knots)
    for (const [field, radius] of [
      [web, rendering.starFieldRadius],
      [mobile, rendering.starFieldRadiusMobile],
    ] as const) {
      for (const positions of [field.motes.positions, field.hairline.segments]) {
        let furthest = 0
        for (let i = 0; i < positions.length; i += 3) {
          furthest = Math.max(
            furthest,
            Math.hypot(positions[i]!, positions[i + 1]!, positions[i + 2]!),
          )
        }
        expect(furthest).toBeLessThan(radius)
      }
    }
  })
})
