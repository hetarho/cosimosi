import { expect, it } from 'vitest'
import { INNER_SKY, INNER_SKY_CROSSING } from '@cosimosi/universe'
import {
  INNER_SKY_SWELL,
  INNER_SKY_SWELL_LEAD,
  crossingCameraPose,
  crossingSwell,
} from './InnerSkyScene.tsx'

const { handoff } = INNER_SKY_CROSSING

// The origin as the camera sees it: the unit direction to (0, 0, 0) in the camera's own axes.
function originInView(pose: Float32Array) {
  const [px, py, pz, qx, qy, qz, qw] = pose
  const length = Math.hypot(px, py, pz)
  const v = [-px / length, -py / length, -pz / length]
  // rotate by the conjugate quaternion (world → camera)
  const [x, y, z, w] = [-qx, -qy, -qz, qw]
  const tx = 2 * (y * v[2] - z * v[1]),
    ty = 2 * (z * v[0] - x * v[2]),
    tz = 2 * (x * v[1] - y * v[0])
  return [
    v[0] + w * tx + (y * tz - z * ty),
    v[1] + w * ty + (z * tx - x * tz),
    v[2] + w * tz + (x * ty - y * tx),
  ]
}

it('puts the far part in outside units and the near part in inner units, same orientation (CONSOL-22)', () => {
  const s = Math.SQRT1_2 * 0.6
  const view = Float32Array.of(1200, -800, 3100, 0.1, s, -0.2, Math.sqrt(1 - 0.01 - s * s - 0.04))
  const far = crossingCameraPose(view, false, new Float32Array(7))
  const near = crossingCameraPose(view, true, new Float32Array(7))
  for (let i = 0; i < 3; i++) {
    expect(far[i]).toBeCloseTo(view[i] / INNER_SKY.scale, 5)
    expect(near[i]).toBe(view[i])
  }
  expect([...far.subarray(3)]).toEqual([...view.subarray(3)])
  expect([...near.subarray(3)]).toEqual([...view.subarray(3)])
  const a = originInView(far),
    b = originInView(near)
  for (let i = 0; i < 3; i++) expect(a[i]).toBeCloseTo(b[i], 6)
})

it('swells the glow into one light at the handoff from both sides (CONSOL-22)', () => {
  expect(crossingSwell(handoff, 'outside')).toBe(INNER_SKY_SWELL)
  expect(crossingSwell(handoff, 'inside')).toBe(INNER_SKY_SWELL)
  expect(crossingSwell(handoff, 'outside')).toBe(crossingSwell(handoff, 'inside'))
  expect(crossingSwell(INNER_SKY_SWELL_LEAD * handoff, 'outside')).toBe(1)
  expect(crossingSwell(100 * handoff, 'outside')).toBe(1)
  expect(crossingSwell(INNER_SKY.arrival, 'inside')).toBe(0)
  expect(crossingSwell(INNER_SKY.arrival / 2, 'inside')).toBe(0)
  // smooth and monotone along each side
  let last = 1
  for (let d = INNER_SKY_SWELL_LEAD * handoff; d >= handoff; d -= 37) {
    const g = crossingSwell(d, 'outside')
    expect(g).toBeGreaterThanOrEqual(last)
    last = g
  }
  last = INNER_SKY_SWELL
  for (let d = handoff; d >= INNER_SKY.arrival; d -= 11) {
    const g = crossingSwell(d, 'inside')
    expect(g).toBeLessThanOrEqual(last)
    last = g
  }
})
