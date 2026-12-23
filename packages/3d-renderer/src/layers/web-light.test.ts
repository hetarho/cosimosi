import { describe, expect, it } from 'vitest'

import { UNIVERSE_SKINS } from '../assets/skins/presets.ts'
import {
  NO_WEB_LIGHTS,
  WEB_LIGHT_INTERVAL_S,
  buildWebPointGrid,
  createWebLightingPass,
  shadeWebPoints,
  webPointGridOf,
  type WebLights,
} from './web-light.ts'

// Four points on the x axis at 0, 5, 10, 30; one light at the buffer's slot 1.
const points = new Float32Array([0, 0, 0, 5, 0, 0, 10, 0, 0, 30, 0, 0])
const grid = buildWebPointGrid(points, 4, 4)
const base = [0.1, 0.2, 0.3] as const

const light = (nodeIndex: number, radius: number, lift = 0): WebLights => ({
  count: 1,
  nodeIndices: Int32Array.from([nodeIndex]),
  lifts: Float32Array.from([lift]),
  tints: Float32Array.from([1, 0.5, 0]),
  radii: Float32Array.from([radius]),
})

/** The base colour, as a Float32Array holds it. */
function expectBase(out: Float32Array, point: number) {
  expect(out[point * 3]).toBeCloseTo(base[0])
  expect(out[point * 3 + 1]).toBeCloseTo(base[1])
  expect(out[point * 3 + 2]).toBeCloseTo(base[2])
}

function shade(
  lights: WebLights,
  buffer: Float32Array | null,
  repeat = 1,
  dims: Float32Array | null = null,
  mask: Float32Array | null = null,
) {
  const out = new Float32Array(4 * repeat * 3)
  shadeWebPoints({
    grid,
    points,
    dims,
    mask,
    count: 4,
    base,
    litGain: 1,
    litLift: 0,
    lights,
    buffer,
    repeat,
    out,
  })
  return out
}

describe('shadeWebPoints', () => {
  it('writes the dimmed base everywhere when nothing is lit', () => {
    const dims = Float32Array.from([1, 0.5, 0.25, 0])
    const out = shade(NO_WEB_LIGHTS, null, 1, dims)
    expectBase(out, 0)
    expect(out[3]).toBeCloseTo(0.05)
    expect(out[8]).toBeCloseTo(0.075)
    expect(Array.from(out.subarray(9, 12))).toEqual([0, 0, 0])
  })

  it('adds a light’s tint with a (1 - d/R)² falloff and nothing past its radius', () => {
    // Slot 1 sits at x = 5: point 1 is at the centre, point 0 and 2 at distance 5, point 3 far away.
    const buffer = new Float32Array([99, 99, 99, 5, 0, 0])
    const out = shade(light(1, 10), buffer)
    expect(out[3]).toBeCloseTo(0.1 + 1)
    expect(out[4]).toBeCloseTo(0.2 + 0.5)
    expect(out[5]).toBeCloseTo(0.3)
    const half = (1 - 5 / 10) ** 2
    expect(out[0]).toBeCloseTo(0.1 + half)
    expect(out[6]).toBeCloseTo(0.1 + half)
    expect(out[9]).toBeCloseTo(0.1)
  })

  it('counts a source once even when it reaches two opposite grid cells', () => {
    // The former xor hash aliased (1, 1, 0) and (-1, -1, 0).
    const point = new Float32Array([5, 5, 0])
    const out = new Float32Array(3)
    shadeWebPoints({
      grid: buildWebPointGrid(point, 1, 4),
      points: point,
      count: 1,
      dims: null,
      mask: null,
      base,
      litGain: 1,
      litLift: 0,
      lights: light(0, 10),
      buffer: new Float32Array(3),
      repeat: 1,
      out,
    })
    expect(out[0]).toBeCloseTo(base[0] + (1 - Math.hypot(5, 5) / 10) ** 2, 6)
  })

  it('scales a saturated mix together, preserving dimming, spent masks and faint mixtures', () => {
    const lights = {
      count: 2,
      nodeIndices: new Int32Array(2),
      lifts: new Float32Array(2),
      tints: new Float32Array([1, 0, 0, 1, 0.5, 0]),
      radii: new Float32Array([10, 10]),
    }
    const buffer = new Float32Array([5, 0, 0])
    const out = shade(lights, buffer, 4)
    // Two half-radius contributions stay below the ceiling and retain their exact sum.
    expect(out[0]).toBeCloseTo(0.1 + 2 * 0.25, 6)
    const scale = (0.3 + 1) / (0.1 + 2)
    for (let corner = 0; corner < 4; corner++) {
      const offset = (4 + corner) * 3
      expect(out[offset]).toBeCloseTo(1.3, 6)
      expect(out[offset + 1]).toBeCloseTo((0.2 + 0.5) * scale, 6)
      expect(out[offset + 2]).toBeCloseTo(0.3 * scale, 6)
    }
    const dims = new Float32Array([1, 0.5, 1, 1])
    const mask = new Float32Array([1, 0.3, 1, 1])
    expect(shade(lights, buffer, 1, dims, mask)[3]).toBeCloseTo((0.3 * 0.5 + 1) * 0.3, 6)
    mask[1] = 0
    expect(shade(lights, buffer, 1, dims, mask).slice(3, 6)).toEqual(new Float32Array(3))
  })

  it.each([1, 2, 5])('keeps %i white lights under bloom at full twinkle', (count) => {
    const lights = {
      count,
      nodeIndices: new Int32Array(count),
      lifts: new Float32Array(count),
      tints: new Float32Array(count * 3).fill(1),
      radii: new Float32Array(count).fill(10),
    }
    const out = new Float32Array(12)
    shadeWebPoints({
      grid,
      points,
      count: 4,
      dims: null,
      mask: null,
      base: [0.06, 0.07, 0.095],
      litGain: 0.25,
      litLift: 0.04,
      lights,
      buffer: new Float32Array(3),
      repeat: 1,
      out,
    })
    expect(Math.max(...out)).toBeCloseTo(0.385, 6)
    expect(Math.max(...out)).toBeLessThan(UNIVERSE_SKINS.emotion.bloom.threshold)
  })

  it('lifts a light by its z offset, the way a gist sits above its memory', () => {
    const buffer = new Float32Array([0, 0, 0, 5, 0, -8])
    expect(shade(light(1, 10, 8), buffer)[3]).toBeCloseTo(1.1)
    expect(shade(light(1, 10, 0), buffer)[3]).toBeCloseTo(0.1 + (1 - 8 / 10) ** 2)
  })

  it('lights the origin only for an explicit central source', () => {
    const buffer = new Float32Array([90, 90, 90])
    expect(shade({ ...light(-1, 10), originIndex: 0 }, buffer)[0]).toBeGreaterThan(base[0])
  })

  it('skips a light whose node has no live coordinate rather than lighting the origin', () => {
    const buffer = new Float32Array([0, 0, 0])
    expectBase(shade(light(1, 10), buffer), 0)
    expectBase(shade(light(-1, 10), buffer), 0)
    expectBase(shade(light(0, 10), new Float32Array([Infinity, 0, 0])), 0)
  })

  it('applies the host’s mask to the base and the light alike, and skips a masked-out point', () => {
    const buffer = new Float32Array([99, 99, 99, 5, 0, 0])
    const mask = Float32Array.from([0.5, 0, 1, 1])
    const out = shade(light(1, 10), buffer, 1, null, mask)
    const half = (1 - 5 / 10) ** 2
    // Point 0 at half: half the base, half the light it would have taken.
    expect(out[0]).toBeCloseTo((0.1 + half) * 0.5)
    // Point 1 is masked out: nothing, not even under the light's centre.
    expect(Array.from(out.subarray(3, 6))).toEqual([0, 0, 0])
    // Point 2 is whole.
    expect(out[6]).toBeCloseTo(0.1 + half)
    // A dim and a mask multiply.
    const dims = Float32Array.from([0.5, 1, 1, 1])
    expect(shade(NO_WEB_LIGHTS, null, 1, dims, mask)[0]).toBeCloseTo(0.1 * 0.25)
  })

  it('repeats each point’s colour across its ribbon corners', () => {
    const buffer = new Float32Array([0, 0, 0, 5, 0, 0])
    const out = shade(light(1, 10), buffer, 4)
    const corner = (point: number, c: number) =>
      Array.from(out.subarray((point * 4 + c) * 3, (point * 4 + c) * 3 + 3))
    for (let c = 1; c < 4; c++) {
      expect(corner(1, c)).toEqual(corner(1, 0))
      expect(corner(3, c)).toEqual(corner(3, 0))
    }
    expect(corner(1, 0)[0]).toBeCloseTo(1.1)
  })
})

describe('createWebLightingPass', () => {
  const buffer = new Float32Array([0, 0, 0, 5, 0, 0])
  const make = () => {
    const out = new Float32Array(4 * 3)
    const step = createWebLightingPass({
      grid,
      points,
      dims: null,
      count: 4,
      base,
      litGain: 1,
      litLift: 0,
      repeat: 1,
      out,
    })
    return { out, step }
  }

  it('shades on the first frame, then only when something moved, at most once per interval', () => {
    const { out, step } = make()
    const lights = light(1, 10)
    expect(step(lights, buffer, 1, 0.016)).toBe(true)
    expect(out[3]).toBeCloseTo(1.1)
    // Nothing moved: no pass.
    expect(step(lights, buffer, 1, 0.016)).toBe(false)
    // The buffer moved, but the interval has not elapsed since the last pass.
    expect(step(lights, buffer, 2, 0.016)).toBe(false)
    expect(step(lights, buffer, 2, WEB_LIGHT_INTERVAL_S)).toBe(true)
    // New lights are a move too.
    expect(step(light(1, 2), buffer, 2, 0.016)).toBe(false)
    expect(step(light(1, 2), buffer, 2, WEB_LIGHT_INTERVAL_S)).toBe(true)
    expect(out[0]).toBeCloseTo(0.1)
  })

  it('re-shades an unversioned buffer every interval, never faster', () => {
    const { step } = make()
    const lights = light(1, 10)
    expect(step(lights, buffer, Number.NaN, 0)).toBe(true)
    expect(step(lights, buffer, Number.NaN, 0.1)).toBe(false)
    expect(step(lights, buffer, Number.NaN, 0.1)).toBe(false)
    expect(step(lights, buffer, Number.NaN, 0.1)).toBe(true)
  })

  it('re-shades on the frame a new mask arrives, inside the interval, then rests again', () => {
    const { out, step } = make()
    const lights = light(1, 10)
    expect(step(lights, buffer, 1, 0.016)).toBe(true)
    const mask = Float32Array.from([1, 0, 1, 1])
    expect(step(lights, buffer, 1, 0.016, mask)).toBe(true)
    expect(Array.from(out.subarray(3, 6))).toEqual([0, 0, 0])
    expect(step(lights, buffer, 1, 0.016, mask)).toBe(false)
    // Back to no mask is a change too; a same-content copy is as well (identity, never a scan).
    expect(step(lights, buffer, 1, 0.016)).toBe(true)
    expect(out[3]).toBeCloseTo(1.1)
    expect(step(lights, buffer, 1, 0.016, mask.slice())).toBe(true)
  })

  it('shades the unlit base once with no buffer at all', () => {
    const { out, step } = make()
    expect(step(NO_WEB_LIGHTS, null, Number.NaN, 0)).toBe(true)
    expectBase(out, 0)
    expect(step(NO_WEB_LIGHTS, null, Number.NaN, 1)).toBe(false)
  })
})

// The dense index against the sparse map walk, which stays here as the oracle: one shade through the
// module and one through the oracle, compared bit for bit.

type ShadeInput = Parameters<typeof shadeWebPoints>[0]

/** The cell width both layers build their grid with. */
const DEFAULT_CELL = 12
const KEY_STRIDE = 2 ** 17
const DENSE_CELL_LIMIT = 131_072

/**
 * The sparse map over the first `gridCount` points, then the pass that walks every cell a light's
 * box touches.
 */
function referenceShade(
  {
    points,
    dims,
    mask,
    count,
    base: unlit,
    litGain,
    litLift,
    lights,
    buffer,
    repeat,
    out,
  }: Omit<ShadeInput, 'grid'>,
  gridCount: number,
  cell: number,
) {
  const key = (ix: number, iy: number, iz: number) => (ix * KEY_STRIDE + iy) * KEY_STRIDE + iz
  const cells = new Map<number, number[]>()
  for (let i = 0; i < gridCount; i++) {
    const at = key(
      Math.floor((points[i * 3] ?? 0) / cell),
      Math.floor((points[i * 3 + 1] ?? 0) / cell),
      Math.floor((points[i * 3 + 2] ?? 0) / cell),
    )
    const list = cells.get(at)
    if (list) list.push(i)
    else cells.set(at, [i])
  }
  const stride = repeat * 3
  for (let i = 0; i < count; i++) {
    const dim = dims?.[i] ?? 1
    const offset = i * stride
    out[offset] = unlit[0] * dim
    out[offset + 1] = unlit[1] * dim
    out[offset + 2] = unlit[2] * dim
  }
  for (let l = 0; buffer && l < lights.count; l++) {
    const node = (lights.nodeIndices[l] ?? -1) * 3
    const centre = lights.originIndex === l
    if (!centre && (node < 0 || node + 2 >= buffer.length)) continue
    const radius = lights.radii[l] ?? 0
    if (radius <= 0) continue
    const lx = centre ? 0 : (buffer[node] ?? 0)
    const ly = centre ? 0 : (buffer[node + 1] ?? 0)
    const lz = centre ? 0 : (buffer[node + 2] ?? 0) + (lights.lifts[l] ?? 0)
    if (!Number.isFinite(lx) || !Number.isFinite(ly) || !Number.isFinite(lz)) continue
    const tr = (lights.tints[l * 3] ?? 0) * litGain
    const tg = (lights.tints[l * 3 + 1] ?? 0) * litGain
    const tb = (lights.tints[l * 3 + 2] ?? 0) * litGain
    const r2 = radius * radius
    const x0 = Math.floor((lx - radius) / cell)
    const x1 = Math.floor((lx + radius) / cell)
    const y0 = Math.floor((ly - radius) / cell)
    const y1 = Math.floor((ly + radius) / cell)
    const z0 = Math.floor((lz - radius) / cell)
    const z1 = Math.floor((lz + radius) / cell)
    for (let ix = x0; ix <= x1; ix++)
      for (let iy = y0; iy <= y1; iy++)
        for (let iz = z0; iz <= z1; iz++)
          for (const i of cells.get(key(ix, iy, iz)) ?? []) {
            if (i >= count) continue
            const dx = (points[i * 3] ?? 0) - lx
            const dy = (points[i * 3 + 1] ?? 0) - ly
            const dz = (points[i * 3 + 2] ?? 0) - lz
            const d2 = dx * dx + dy * dy + dz * dz
            if (d2 >= r2) continue
            const falloff = 1 - Math.sqrt(d2) / radius
            const w = falloff * falloff
            const offset = i * stride
            out[offset] = (out[offset] ?? 0) + (tr + litLift) * w
            out[offset + 1] = (out[offset + 1] ?? 0) + (tg + litLift) * w
            out[offset + 2] = (out[offset + 2] ?? 0) + (tb + litLift) * w
          }
  }
  const peakBase = Math.max(unlit[0], unlit[1], unlit[2])
  for (let i = 0; i < count; i++) {
    const offset = i * stride
    const r = out[offset] ?? 0
    const g = out[offset + 1] ?? 0
    const b = out[offset + 2] ?? 0
    const peak = Math.max(r, g, b)
    const ceiling = peakBase * (dims?.[i] ?? 1) + litGain + litLift
    const scale = (mask?.[i] ?? 1) * (peak > ceiling ? ceiling / peak : 1)
    for (let s = 0; s < repeat; s++) {
      out[offset + s * 3] = r * scale
      out[offset + s * 3 + 1] = g * scale
      out[offset + s * 3 + 2] = b * scale
    }
  }
}

interface Scene {
  readonly points: Float32Array
  /** Points to shade. */
  readonly count: number
  /** Points the grid is built over; the shaded count unless given. */
  readonly gridCount?: number
  /** Omitted, the grid takes its default cell, as the layers build it. */
  readonly cell?: number
  readonly lights: WebLights
  readonly buffer: Float32Array | null
  readonly dims?: Float32Array
  readonly mask?: Float32Array
  readonly repeat?: number
}

/** The production dust colours: a ceiling low enough for an overlap to reach it. */
const DUST = { base: [0.06, 0.07, 0.095], litGain: 0.25, litLift: 0.04 } as const

/** Bit patterns, so a rounding difference or a sign of zero cannot pass as equal. */
const bits = (colours: Float32Array) => new Uint32Array(colours.buffer)

/**
 * One scene through the module and through the oracle. `lit` counts the points whose colour a light
 * changed, against the oracle's unlit pass.
 */
function shadeBoth({
  points: scenePoints,
  count,
  gridCount = count,
  cell,
  lights,
  buffer,
  dims,
  mask,
  repeat = 1,
}: Scene) {
  const sceneGrid =
    cell === undefined
      ? buildWebPointGrid(scenePoints, gridCount)
      : buildWebPointGrid(scenePoints, gridCount, cell)
  const input = {
    points: scenePoints,
    dims: dims ?? null,
    mask: mask ?? null,
    count,
    ...DUST,
    lights,
    buffer,
    repeat,
  }
  // Room for every indexed point, so a write past the shaded count would show.
  const actual = new Float32Array(Math.max(1, count, gridCount) * repeat * 3)
  const expected = new Float32Array(actual.length)
  const dark = new Float32Array(actual.length)
  shadeWebPoints({ ...input, grid: sceneGrid, out: actual })
  referenceShade({ ...input, out: expected }, gridCount, cell ?? DEFAULT_CELL)
  referenceShade(
    { ...input, lights: NO_WEB_LIGHTS, buffer: null, out: dark },
    gridCount,
    cell ?? DEFAULT_CELL,
  )
  let lit = 0
  for (let i = 0; i < count; i++) if (actual[i * repeat * 3] !== dark[i * repeat * 3]) lit += 1
  return { grid: sceneGrid, actual, expected, lit }
}

/** Park-Miller, as the web's own generator: the same fixture on every run. */
function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state * 16807) % 2147483647
    return (state - 1) / 2147483646
  }
}

function scatter(seed: number, count: number, reach: readonly [number, number, number]) {
  const random = seeded(seed)
  const scattered = new Float32Array(count * 3)
  for (let i = 0; i < scattered.length; i++)
    scattered[i] = (random() * 2 - 1) * (reach[i % 3] as number)
  return scattered
}

/** `count` lights with their own buffer slots, radii in [min, min + span). */
function scatterLights(
  seed: number,
  count: number,
  reach: readonly [number, number, number],
  [min, span]: readonly [number, number],
) {
  const random = seeded(seed)
  const lights = {
    count,
    nodeIndices: Int32Array.from({ length: count }, (_, i) => i),
    lifts: new Float32Array(count),
    tints: Float32Array.from({ length: count * 3 }, () => random()),
    radii: Float32Array.from({ length: count }, () => min + random() * span),
  }
  return { lights, buffer: scatter(seed + 1, count, reach) }
}

/** The small web's spent glow, and how many of its points its lights reach at any cell width. */
const SPENT_GLOW = 107
const LIT_IN_SMALL_WEB = 232

/** A small web around the origin: every axis crosses zero, so half its cells are negative. */
function smallWeb() {
  const scattered = scatter(41, 600, [70, 70, 20])
  // Points on cell faces and a hair to either side, for the default cell and the custom ones.
  const faces = [0, -0, 12, -12, 11.999, 12.001, -11.999, -12.001, 4, -4, 7.5, -7.5, 30, -30, 60]
  const webPoints = new Float32Array(scattered.length + faces.length * 3)
  webPoints.set(scattered)
  faces.forEach((face, n) => webPoints.fill(face, scattered.length + n * 3))
  const count = webPoints.length / 3
  const random = seeded(43)
  const dims = Float32Array.from({ length: count }, () => 0.2 + 0.8 * random())
  // A spent knot: its dust thinned, its glow out.
  const mask = new Float32Array(count).fill(1)
  mask.fill(0.3, 100, SPENT_GLOW)
  mask[SPENT_GLOW] = 0
  return { points: webPoints, count, dims, mask }
}

describe('the dense point index', () => {
  const web = smallWeb()
  /** One point's slots, all of its ribbon corners. */
  const slots = (colours: Float32Array, point: number, repeat: number) =>
    Array.from(colours.subarray(point * repeat * 3, (point + 1) * repeat * 3))

  it.each([undefined, 4, 7.5, 30, 2.5])(
    'shades the bytes the sparse walk shades, at cell %s',
    (cell) => {
      const laid = scatterLights(7, 32, [80, 80, 24], [10, 14])
      // Sources the pass skips or that reach nothing: no radius, a node past the buffer, a far node.
      laid.lights.radii[3] = 0
      laid.lights.radii[4] = -5
      laid.lights.radii[5] = Number.NaN
      laid.lights.nodeIndices[6] = 4000
      laid.buffer.set([1e6, -1e6, 1e6], 7 * 3)
      // The gist glow at the origin, and one lifted source.
      laid.lights.nodeIndices[8] = -1
      laid.lights.lifts[9] = 6
      const lights = { ...laid.lights, originIndex: 8 }
      for (const repeat of [1, 4]) {
        const lit = shadeBoth({ ...web, cell, lights, buffer: laid.buffer, repeat })
        expect(lit.grid.dense).not.toBeNull()
        expect(lit.grid.cell).toBe(cell ?? DEFAULT_CELL)
        expect(bits(lit.actual)).toEqual(bits(lit.expected))
        expect(lit.lit).toBe(LIT_IN_SMALL_WEB)
        // The spent glow stays out under any light.
        expect(slots(lit.actual, SPENT_GLOW, repeat)).toEqual(new Array(repeat * 3).fill(0))
        const unlit = shadeBoth({ ...web, cell, lights: NO_WEB_LIGHTS, buffer: null, repeat })
        expect(bits(unlit.actual)).toEqual(bits(unlit.expected))
        expect(unlit.lit).toBe(0)
      }
    },
  )

  it('lights the points on either side of a cell face independently, negative cells included', () => {
    // Faces at 0 and 12: cells -1 | 0 | 1 along x.
    const pair = new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 11.5, 0, 0, 12.5, 0, 0])
    const shadeOne = (x: number, radius: number) => {
      const shaded = shadeBoth({
        points: pair,
        count: 4,
        lights: light(0, radius),
        buffer: new Float32Array([x, 0, 0]),
      })
      expect(shaded.grid.dense).toMatchObject({ minX: -1, nx: 3, ny: 1, nz: 1 })
      expect(bits(shaded.actual)).toEqual(bits(shaded.expected))
      return shaded
    }
    const gain = DUST.litGain + DUST.litLift
    const red = (shaded: Float32Array, point: number) => shaded[point * 3]

    // A box over both cells, reaching a point in each.
    const across = shadeOne(0, 1)
    expect(red(across.actual, 0)).toBeCloseTo(DUST.base[0] + gain * 0.25, 6)
    expect(red(across.actual, 1)).toBeCloseTo(DUST.base[0] + gain * 0.25, 6)
    expect(across.lit).toBe(2)
    // A box over both cells, reaching only the point on its own side of the face.
    const near = shadeOne(11.9, 0.5)
    expect(red(near.actual, 2)).toBeCloseTo(DUST.base[0] + gain * 0.04, 6)
    expect(near.lit).toBe(1)
    // A box inside one cell.
    const right = shadeOne(12.75, 0.5)
    expect(red(right.actual, 3)).toBeCloseTo(DUST.base[0] + gain * 0.25, 6)
    expect(right.lit).toBe(1)
    const left = shadeOne(-0.75, 0.5)
    expect(red(left.actual, 0)).toBeCloseTo(DUST.base[0] + gain * 0.25, 6)
    expect(left.lit).toBe(1)
  })

  it('cuts a light’s box to the grid: past an edge, across one, and around all of it', () => {
    const shadeOne = (position: readonly number[], radius: number) => {
      const shaded = shadeBoth({
        ...web,
        lights: light(0, radius),
        buffer: Float32Array.from(position),
      })
      expect(bits(shaded.actual)).toEqual(bits(shaded.expected))
      return shaded.lit
    }
    // Wholly outside the points' box on each side: nothing lit.
    for (const axis of [0, 1, 2])
      for (const side of [-500, 500]) {
        const position = [0, 0, 0]
        position[axis] = side
        expect(shadeOne(position, 24)).toBe(0)
      }
    // Across a corner of the box, and on its very last cells.
    expect(shadeOne([72, 72, 22], 24)).toBeGreaterThan(0)
    expect(shadeOne([-72, -72, -22], 24)).toBeGreaterThan(0)
    expect(shadeOne([69.9, -69.9, 19.9], 24)).toBeGreaterThan(0)
    expect(shadeOne([60, 60, 60], 1)).toBe(1)
    // Around the whole box: every point but the masked-out one.
    expect(shadeOne([1, -2, 3], 400)).toBe(web.count - 1)
  })

  it('holds an empty input in an empty index that lights nothing', () => {
    const none = new Float32Array(0)
    expect(buildWebPointGrid(none, 0).dense).toMatchObject({ nx: 0, ny: 0, nz: 0 })
    const laid = scatterLights(7, 8, [20, 20, 20], [10, 14])
    const empty = shadeBoth({ points: none, count: 0, ...laid })
    expect(bits(empty.actual)).toEqual(bits(empty.expected))
    expect(Array.from(empty.actual)).toEqual([0, 0, 0])
    // Points the grid never indexed keep their base, whatever shines on them.
    const unindexed = shadeBoth({ points: web.points, count: 40, gridCount: 0, ...laid })
    expect(unindexed.grid.dense).not.toBeNull()
    expect(bits(unindexed.actual)).toEqual(bits(unindexed.expected))
    expect(unindexed.lit).toBe(0)
  })

  it('shades only the counted points of a grid built over more', () => {
    const laid = scatterLights(7, 32, [80, 80, 24], [10, 14])
    const part = shadeBoth({ ...web, count: 300, gridCount: web.count, ...laid, repeat: 4 })
    expect(part.grid.dense).not.toBeNull()
    expect(bits(part.actual)).toEqual(bits(part.expected))
    expect(part.lit).toBeGreaterThan(50)
    expect(part.actual.subarray(300 * 4 * 3).every((slot) => slot === 0)).toBe(true)
  })

  it('stays dense up to the cell limit and keeps the sparse map one cell past it', () => {
    // 64 × 64 × 32 cells of width 1 are exactly the limit.
    expect(64 * 64 * 32).toBe(DENSE_CELL_LIMIT)
    const laid = { lights: light(0, 4), buffer: new Float32Array([62, 62, 30]) }
    const atLimit = new Float32Array([0, 0, 0, 63.5, 63.5, 31.5])
    const dense = shadeBoth({ points: atLimit, count: 2, cell: 1, ...laid })
    expect(dense.grid.dense).toMatchObject({ nx: 64, ny: 64, nz: 32 })
    expect(dense.grid.cells.size).toBe(0)
    expect(bits(dense.actual)).toEqual(bits(dense.expected))
    expect(dense.lit).toBe(1)
    const past = new Float32Array([0, 0, 0, 64.5, 63.5, 31.5])
    const sparse = shadeBoth({ points: past, count: 2, cell: 1, ...laid })
    expect(sparse.grid.dense).toBeNull()
    expect(sparse.grid.cells.size).toBe(2)
    expect(bits(sparse.actual)).toEqual(bits(sparse.expected))
    expect(sparse.lit).toBe(1)
  })

  it('shades a web too wide or too sparse for the index through the sparse map', () => {
    // 67 cells a side at the default width; the lights sit on the first points, so each reaches one.
    const wide = scatter(53, 300, [400, 400, 400])
    const random = seeded(59)
    const dims = Float32Array.from({ length: 300 }, () => 0.2 + 0.8 * random())
    const mask = new Float32Array(300).fill(1)
    mask[2] = 0
    mask[3] = 0.3
    const laid = scatterLights(61, 24, [0, 0, 0], [30, 60])
    laid.buffer.set(wide.subarray(0, 24 * 3))
    for (const repeat of [1, 4]) {
      const scene = { points: wide, count: 300, dims, mask, repeat }
      const lit = shadeBoth({ ...scene, ...laid })
      expect(lit.grid.dense).toBeNull()
      expect(bits(lit.actual)).toEqual(bits(lit.expected))
      expect(lit.lit).toBeGreaterThanOrEqual(23)
      expect(slots(lit.actual, 2, repeat)).toEqual(new Array(repeat * 3).fill(0))
      const unlit = shadeBoth({ ...scene, lights: NO_WEB_LIGHTS, buffer: null })
      expect(bits(unlit.actual)).toEqual(bits(unlit.expected))
    }
    // A fine cell under the small web: 141 × 141 × 91 cells, nearly all of them empty.
    const fine = scatterLights(7, 8, [0, 0, 0], [4, 6])
    fine.buffer.set(web.points.subarray(0, 8 * 3))
    const sparse = shadeBoth({ ...web, cell: 1, ...fine })
    expect(sparse.grid.dense).toBeNull()
    expect(bits(sparse.actual)).toEqual(bits(sparse.expected))
    expect(sparse.lit).toBeGreaterThanOrEqual(8)
  })

  it.each([
    { name: 'a point with no number', odd: [Number.NaN, 0, 0] },
    { name: 'a point at infinity', odd: [0, Number.NEGATIVE_INFINITY, 0] },
    { name: 'a cell width that is no number', odd: [1, 1, 1], cell: Number.NaN },
    { name: 'an unbounded cell width', odd: [1, 1, 1], cell: Number.POSITIVE_INFINITY },
    { name: 'a negative cell width', odd: [1, 1, 1], cell: -4 },
  ])('keeps the sparse map for $name', ({ odd, cell }) => {
    const odds = new Float32Array([0, 0, 0, 5, 0, 0, ...odd, 6.5, 0.75, 0.75])
    // One light by the plain points, one on the odd point and one whose box fits a single cell.
    const lights = {
      count: 3,
      nodeIndices: Int32Array.from([0, 1, 2]),
      lifts: new Float32Array(3),
      tints: Float32Array.from([1, 0.5, 0, 0.2, 1, 0.4, 0, 0.3, 1]),
      radii: Float32Array.from([10, 10, 0.5]),
    }
    const buffer = new Float32Array([4, 0, 0, ...odd, 6.5, 1, 1])
    const mask = Float32Array.from([1, 0.3, 1, 1])
    for (const repeat of [1, 4]) {
      const lit = shadeBoth({ points: odds, count: 4, cell, lights, buffer, mask, repeat })
      expect(lit.grid.dense).toBeNull()
      expect(bits(lit.actual)).toEqual(bits(lit.expected))
      // No number for a cell width lights nothing; every other case lights the last point.
      expect(lit.lit > 0).toBe(!Number.isNaN(cell))
    }
  })

  it('keeps the sparse map for a tight cluster past the packed key’s range', () => {
    // 2²⁴ cells out the key has no bits left for z, so the map answers for two z cells at once and
    // the light lands twice. The cluster would fit a dense box; the map's own answer stands.
    const far = 12 * 2 ** 24
    const cluster = new Float32Array([far, 0, 0, far, 5, 0, far + 16, 0, 5])
    const laid = { lights: light(0, 10), buffer: new Float32Array([far, 0, 0]) }
    const lit = shadeBoth({ points: cluster, count: 3, ...laid })
    expect(lit.grid.dense).toBeNull()
    expect(bits(lit.actual)).toEqual(bits(lit.expected))
    expect(lit.lit).toBe(2)
    const once = DUST.base[0] + (DUST.litGain + DUST.litLift) * 0.25
    expect(lit.actual[3]).toBeGreaterThan(once + 0.01)
  })

  it('keeps the sparse map for a cell of no width', () => {
    // Every light's box is unbounded at this width, so only the unlit pass has an answer.
    const unlit = shadeBoth({ ...web, cell: 0, lights: NO_WEB_LIGHTS, buffer: null })
    expect(unlit.grid.dense).toBeNull()
    expect(bits(unlit.actual)).toEqual(bits(unlit.expected))
  })
})

describe('the held point grid', () => {
  // A seeded scatter wide enough to fill many cells of the default width.
  function scatter(count: number, seed: number) {
    const out = new Float32Array(count * 3)
    let state = seed
    for (let i = 0; i < out.length; i++) {
      state = (state * 1664525 + 1013904223) >>> 0
      out[i] = (state / 2 ** 32 - 0.5) * 120
    }
    return out
  }
  const bytes = (array: Int32Array) => Array.from(array)

  it('is byte for byte the grid an unheld build gives, on the first call and the second', () => {
    const owner = { positions: scatter(400, 7) }
    const unheld = buildWebPointGrid(owner.positions, 400)
    const first = webPointGridOf(owner, owner.positions, 400)
    const second = webPointGridOf(owner, owner.positions, 400)
    expect(second).toBe(first)
    expect(first).not.toBe(unheld)
    expect(first.cell).toBe(unheld.cell)
    expect(first.dense).not.toBeNull()
    const { starts, order, ...box } = first.dense!
    const { starts: unheldStarts, order: unheldOrder, ...unheldBox } = unheld.dense!
    expect(box).toEqual(unheldBox)
    expect(bytes(starts)).toEqual(bytes(unheldStarts))
    expect(bytes(order)).toEqual(bytes(unheldOrder))
  })

  it('holds one grid per owner, and rebuilds for other points or another count', () => {
    const positions = scatter(60, 11)
    const one = { positions }
    const other = { positions }
    const grid = webPointGridOf(one, positions, 60)
    expect(webPointGridOf(other, positions, 60)).not.toBe(grid)
    expect(webPointGridOf(one, positions, 60)).toBe(grid)
    const fewer = webPointGridOf(one, positions, 30)
    expect(fewer).not.toBe(grid)
    expect(fewer.dense?.order.length).toBe(30)
    expect(webPointGridOf(one, scatter(60, 13), 30)).not.toBe(fewer)
  })
})
