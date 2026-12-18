import { describe, expect, it } from 'vitest'

import { UNIVERSE_SKINS } from '../assets/skins/presets.ts'
import {
  NO_WEB_LIGHTS,
  WEB_LIGHT_INTERVAL_S,
  buildWebPointGrid,
  createWebLightingPass,
  shadeWebPoints,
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
