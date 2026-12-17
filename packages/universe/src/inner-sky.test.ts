import { describe, expect, it } from 'vitest'

import {
  PASSAGE_FRAME_FILL,
  PASSAGE_LOOK_MAX_YAW,
  PASSAGE_NEXT_RING_SCALE,
  PASSAGE_RING_GAP_SHARE,
  PASSAGE_RING_RADIUS,
  PASSAGE_WHEEL_STEP,
  assignPassageRings,
  clampPassageStep,
  clockwiseFromTop,
  createInnerSkyFrame,
  createPassagePose,
  innerSkyBearing,
  passageCameraPose,
  passageFit,
  passageFocusLook,
  passageFocusNeighbour,
  passagePinchStep,
  passageRingCount,
  passageRingDepth,
  passageRingDepths,
  passageWheelStep,
  spreadRingKeys,
  writeInnerSkyFrame,
} from './inner-sky.ts'

const TAU = Math.PI * 2

/** Sixteen bearings spread unevenly around the lens, the way a settled layout leaves them. */
const SIXTEEN = [0.1, 0.5, 0.62, 1.2, 1.9, 2.05, 2.6, 3.0, 3.4, 3.45, 4.0, 4.4, 5.0, 5.3, 5.9, 6.1]

function bufferFor(bearings: readonly number[], radius = 20): Float32Array {
  const buffer = new Float32Array(bearings.length * 3)
  bearings.forEach((bearing, i) => {
    buffer[i * 3] = Math.cos(bearing) * radius
    buffer[i * 3 + 1] = Math.sin(bearing) * radius
    buffer[i * 3 + 2] = (i % 3) - 1
  })
  return buffer
}

function cyclicGaps(keys: readonly number[]): number[] {
  return keys.map((key, i) => (i === keys.length - 1 ? keys[0]! + TAU : keys[i + 1]!) - key)
}

describe('inner sky bearings', () => {
  it('reads the xy direction from the centre and ignores the height', () => {
    const buffer = new Float32Array([0, 5, 9, -3, 0, -7])
    expect(innerSkyBearing(buffer, 0, 0)).toBeCloseTo(Math.PI / 2)
    expect(innerSkyBearing(buffer, 1, 1)).toBeCloseTo(Math.PI)
  })

  it('falls back to a fixed bearing per gist when there is no coordinate yet', () => {
    const a = innerSkyBearing(null, 0, 3)
    expect(innerSkyBearing(null, 0, 3)).toBe(a)
    expect(innerSkyBearing(new Float32Array(3), 0, 4)).not.toBe(a)
  })

  it('orders clockwise from the top of the view', () => {
    expect(clockwiseFromTop(Math.PI / 2)).toBeCloseTo(0)
    expect(clockwiseFromTop(0)).toBeCloseTo(Math.PI / 2)
    expect(clockwiseFromTop(Math.PI)).toBeCloseTo((3 * Math.PI) / 2)
  })
})

describe('passage rings', () => {
  it('holds sixteen gists on four rings of four, and grows about √n past that', () => {
    expect(passageRingCount(0)).toBe(0)
    expect(passageRingCount(1)).toBe(1)
    expect(passageRingCount(4)).toBe(1)
    expect(passageRingCount(5)).toBe(2)
    expect(passageRingCount(16)).toBe(4)
    expect(passageRingCount(100)).toBe(10)
  })

  it('deals the gists in bearing order, so neighbouring bearings land on different rings', () => {
    const rings = assignPassageRings(SIXTEEN)
    expect(rings.ringCount).toBe(4)
    expect(rings.members.map((members) => members.length)).toEqual([4, 4, 4, 4])
    const clockwise = SIXTEEN.map((_, i) => i).sort(
      (a, b) => clockwiseFromTop(SIXTEEN[a]!) - clockwiseFromTop(SIXTEEN[b]!),
    )
    clockwise.forEach((gist, rank) => expect(rings.ringOf[gist]).toBe(rank % 4))
    // Each ring reads clockwise from the top.
    for (const members of rings.members) {
      const keys = members.map((gist) => clockwiseFromTop(SIXTEEN[gist]!))
      expect(keys).toEqual([...keys].sort((a, b) => a - b))
    }
  })

  it('depends on the bearings alone: the same bearings give the same rings', () => {
    expect(assignPassageRings(SIXTEEN)).toEqual(assignPassageRings([...SIXTEEN]))
  })

  it('spreads one ring to its minimum gap while keeping the order', () => {
    const keys = new Float64Array([0, 0.05, 0.1, 3])
    const minGap = (PASSAGE_RING_GAP_SHARE * TAU) / 4
    spreadRingKeys(keys, 4, minGap)
    const gaps = cyclicGaps([...keys])
    for (const gap of gaps) expect(gap).toBeGreaterThanOrEqual(minGap - 1e-6)
    expect([...keys]).toEqual([...keys].sort((a, b) => a - b))
  })

  it('leaves a ring that already has room exactly where its bearings put it', () => {
    const keys = new Float64Array([0.2, 1.8, 3.4, 5.0])
    spreadRingKeys(keys, 4, (PASSAGE_RING_GAP_SHARE * TAU) / 4)
    expect([...keys]).toEqual([0.2, 1.8, 3.4, 5.0])
  })
})

describe('passage fit', () => {
  it('spans the same share of the smaller half-extent on a wide and a tall frame', () => {
    for (const aspect of [1.8, 0.46]) {
      const fit = passageFit(55, aspect)
      const tanHalf = Math.tan((55 * Math.PI) / 360)
      const tanMin = Math.min(tanHalf, tanHalf * aspect)
      expect(PASSAGE_RING_RADIUS / (fit.back * tanMin)).toBeCloseTo(PASSAGE_FRAME_FILL)
      // The next ring ahead reads at the same scale on both.
      expect(fit.back / (fit.back + fit.spacing)).toBeCloseTo(PASSAGE_NEXT_RING_SCALE)
    }
  })

  it('stands the viewer at the centre on the first ring and one spacing further per step', () => {
    const fit = passageFit(55, 1.5)
    const pose = createPassagePose()
    passageCameraPose(0, 0, 0, fit, pose)
    for (const [axis, expected] of [
      [pose.position, [0, 0, 0]],
      [pose.forward, [0, 0, -1]],
      [pose.up, [0, 1, 0]],
    ] as const)
      axis.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!))
    passageCameraPose(2, 0, 0, fit, pose)
    expect(pose.position[2]).toBeCloseTo(-2 * fit.spacing)
  })

  it('turns without rolling: +y stays at the top and the view stays unit length', () => {
    const fit = passageFit(55, 1.5)
    const pose = createPassagePose()
    passageCameraPose(1, PASSAGE_LOOK_MAX_YAW, -0.2, fit, pose)
    expect(Math.hypot(...pose.forward)).toBeCloseTo(1)
    expect(Math.hypot(...pose.up)).toBeCloseTo(1)
    expect(
      pose.forward[0] * pose.up[0] + pose.forward[1] * pose.up[1] + pose.forward[2] * pose.up[2],
    ).toBeCloseTo(0)
    expect(pose.forward[0]).toBeGreaterThan(0)
    // No roll: the view's right-hand direction stays level.
    const [fx, , fz] = pose.forward
    const [ux, uy, uz] = pose.up
    expect(fz * ux - fx * uz).toBeCloseTo(0)
    expect(uy).toBeGreaterThan(0.9)
  })

  it('draws the star rings, the guides between them and a tail into the light', () => {
    const fit = passageFit(55, 1.5)
    const depths = passageRingDepths(4, fit)
    expect(depths[0]).toBeCloseTo(passageRingDepth(0, fit))
    expect(depths.at(-1)).toBeCloseTo(passageRingDepth(5, fit))
    expect(depths).toContain(Math.fround(passageRingDepth(3, fit)))
    expect(passageRingDepths(0, fit)).toHaveLength(0)
  })
})

describe('inner sky frame', () => {
  const rings = assignPassageRings(SIXTEEN)
  const slots = SIXTEEN.map((_, i) => i)
  const fit = passageFit(55, 1.5)

  it('puts each star on its ring at its own bearing, all at one radius', () => {
    const frame = createInnerSkyFrame(16)
    const buffer = bufferFor(SIXTEEN)
    expect(
      writeInnerSkyFrame(frame, { buffer, bufferVersion: 1, slots, rings, fit, spread: 1 }),
    ).toBe(true)
    for (let gist = 0; gist < 16; gist++) {
      const [x, y, z] = [
        frame.current[gist * 3]!,
        frame.current[gist * 3 + 1]!,
        frame.current[gist * 3 + 2]!,
      ]
      expect(Math.hypot(x, y)).toBeCloseTo(PASSAGE_RING_RADIUS, 4)
      expect(-z).toBeCloseTo(passageRingDepth(rings.ringOf[gist]!, fit), 4)
    }
    // A ring whose bearings already have room keeps them exactly.
    const roomy = rings.members.find((members) => {
      const keys = members.map((gist) => clockwiseFromTop(SIXTEEN[gist]!))
      return Math.min(...cyclicGaps(keys)) > (PASSAGE_RING_GAP_SHARE * TAU) / members.length
    })
    for (const gist of roomy ?? [])
      expect(frame.angles[gist]).toBeCloseTo(Math.PI / 2 - clockwiseFromTop(SIXTEEN[gist]!), 5)
  })

  it('starts every star overlapped on the axis and skips a frame nothing moved in', () => {
    const frame = createInnerSkyFrame(16)
    const buffer = bufferFor(SIXTEEN)
    writeInnerSkyFrame(frame, { buffer, bufferVersion: 1, slots, rings, fit, spread: 0 })
    for (let gist = 0; gist < 16; gist++) {
      expect(frame.current[gist * 3]).toBeCloseTo(0)
      expect(frame.current[gist * 3 + 1]).toBeCloseTo(0)
      expect(frame.current[gist * 3 + 2]).toBeCloseTo(-fit.back)
    }
    const version = frame.version
    expect(
      writeInnerSkyFrame(frame, { buffer, bufferVersion: 1, slots, rings, fit, spread: 0 }),
    ).toBe(false)
    expect(frame.version).toBe(version)
  })

  it('places a star by where its memory is, not by anything that ranks it', () => {
    // Same bearings, different slots order: each gist follows its own memory's coordinate.
    const frame = createInnerSkyFrame(16)
    const buffer = bufferFor([...SIXTEEN].reverse())
    const reversedSlots = slots.map((slot) => 15 - slot)
    writeInnerSkyFrame(frame, {
      buffer,
      bufferVersion: 1,
      slots: reversedSlots,
      rings,
      fit,
      spread: 1,
    })
    const reference = createInnerSkyFrame(16)
    writeInnerSkyFrame(reference, {
      buffer: bufferFor(SIXTEEN),
      bufferVersion: 1,
      slots,
      rings,
      fit,
      spread: 1,
    })
    expect([...frame.current]).toEqual([...reference.current])
  })
})

describe('passage navigation', () => {
  const rings = assignPassageRings(SIXTEEN)

  it('clamps a step to the rings there are', () => {
    expect(clampPassageStep(-1, 4)).toBe(0)
    expect(clampPassageStep(7, 4)).toBe(3)
    expect(clampPassageStep(2, 0)).toBe(0)
  })

  it('moves focus along a ring, then onto the next ring at its end and back at its start', () => {
    expect(passageFocusNeighbour(rings, 0, 1, 1)).toEqual({ ring: 0, position: 2 })
    expect(passageFocusNeighbour(rings, 0, 3, 1)).toEqual({ ring: 1, position: 0 })
    expect(passageFocusNeighbour(rings, 2, 0, -1)).toEqual({ ring: 1, position: 3 })
    expect(passageFocusNeighbour(rings, 0, 0, -1)).toBeNull()
    expect(passageFocusNeighbour(rings, 3, 3, 1)).toBeNull()
  })

  it('turns a little toward a focused star', () => {
    const [yaw, pitch] = passageFocusLook(0)
    expect(yaw).toBeGreaterThan(0)
    expect(pitch).toBeCloseTo(0)
  })

  it('takes one step per full wheel travel, and one step per flick however long', () => {
    let state = passageWheelStep(0, -PASSAGE_WHEEL_STEP / 2)
    expect(state.step).toBe(0)
    state = passageWheelStep(state.accumulated, -PASSAGE_WHEEL_STEP / 2)
    expect(state).toEqual({ accumulated: 0, step: 1 })
    expect(passageWheelStep(0, PASSAGE_WHEEL_STEP * 6).step).toBe(-1)
    // A reversal starts over instead of eating the travel.
    expect(passageWheelStep(-60, 30)).toEqual({ accumulated: 30, step: 0 })
  })

  it('steps in on a pinch apart and out on a pinch together', () => {
    expect(passagePinchStep(100, 140)).toBe(1)
    expect(passagePinchStep(100, 70)).toBe(-1)
    expect(passagePinchStep(100, 110)).toBe(0)
    expect(passagePinchStep(0, 110)).toBe(0)
  })
})

describe('inner sky gathering', () => {
  it('gathers the stars to the centre of the ring ahead of the viewer, not behind them', () => {
    const rings = assignPassageRings(SIXTEEN)
    const fit = passageFit(55, 1.5)
    const frame = createInnerSkyFrame(16)
    writeInnerSkyFrame(frame, {
      buffer: bufferFor(SIXTEEN),
      bufferVersion: 1,
      slots: SIXTEEN.map((_, i) => i),
      rings,
      fit,
      spread: 0,
      gatherStep: 2,
    })
    const pose = createPassagePose()
    passageCameraPose(2, 0, 0, fit, pose)
    for (let gist = 0; gist < 16; gist++) {
      expect(frame.current[gist * 3 + 2]).toBeCloseTo(-passageRingDepth(2, fit))
      // Ahead of the viewer standing at that ring.
      expect(frame.current[gist * 3 + 2]!).toBeLessThan(pose.position[2])
    }
  })
})
