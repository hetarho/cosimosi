import { describe, expect, it } from 'vitest'
import { Quaternion, Vector3 } from 'three/webgpu'

import { easeCrossing, lookQuaternion, stepCrossing, travelYaw } from './look-around.ts'

const forwardOf = (q: Quaternion) => new Vector3(0, 0, -1).applyQuaternion(q)
const upOf = (q: Quaternion) => new Vector3(0, 1, 0).applyQuaternion(q)

describe('look-around rig arithmetic', () => {
  it('looks along the heading with +z up and no roll', () => {
    const q = lookQuaternion(Math.PI / 2, 0, new Quaternion())
    const forward = forwardOf(q)
    expect(forward.x).toBeCloseTo(0)
    expect(forward.y).toBeCloseTo(1)
    expect(forward.z).toBeCloseTo(0)
    expect(upOf(q).z).toBeCloseTo(1)
  })

  it('pitches up off the flat', () => {
    const forward = forwardOf(lookQuaternion(0, 0.3, new Quaternion()))
    expect(forward.z).toBeCloseTo(Math.sin(0.3))
    expect(forward.x).toBeCloseTo(Math.cos(0.3))
  })

  it('faces the way the travel in points, and keeps a fallback straight down the axis', () => {
    expect(travelYaw({ x: 0, y: -80 }, [0, 0, 0], 9)).toBeCloseTo(Math.PI / 2)
    expect(travelYaw({ x: 0, y: 0 }, [0, 0, 0], 9)).toBe(9)
  })

  it('crosses in the set time, either way, and cuts under reduced motion', () => {
    let share = 0
    let frames = 0
    while (share < 1 && frames < 1000) {
      share = stepCrossing(share, 1, 1 / 60, 1.2, false)
      frames++
    }
    // 1.2 s at 60 fps, give or take one frame of float rounding.
    expect(Math.abs(frames - 72)).toBeLessThanOrEqual(1)
    expect(stepCrossing(1, 0, 1 / 60, 1.2, false)).toBeLessThan(1)
    expect(stepCrossing(0, 1, 1 / 60, 1.2, true)).toBe(1)
    // A stalled frame advances a tenth of a second at most.
    expect(stepCrossing(0, 1, 5, 1.2, false)).toBeCloseTo(0.1 / 1.2)
  })

  it('eases out of the start and into the end', () => {
    expect(easeCrossing(0)).toBe(0)
    expect(easeCrossing(1)).toBe(1)
    expect(easeCrossing(0.1)).toBeLessThan(0.1)
    expect(easeCrossing(0.9)).toBeGreaterThan(0.9)
  })
})
