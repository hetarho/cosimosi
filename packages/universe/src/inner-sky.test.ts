import { describe, expect, it } from 'vitest'

import {
  INNER_SKY_CROSSING_SECONDS,
  INNER_SKY_MIN_HORIZONTAL_FOV,
  INNER_SKY_PITCH_LIMIT,
  INNER_SKY_QUARTER_TURN,
  coreGlowFade,
  createInnerSkyCameraPose,
  createInnerSkyNavigator,
  createInnerSkySweep,
  dragInnerSkySweep,
  enterInnerSky,
  entryYawOf,
  glimpseAt,
  headingQuarter,
  holdInnerSkySweep,
  innerSkyFov,
  innerSkyQuaternion,
  innerSkyReach,
  innerSkySweepOrder,
  innerStarDirection,
  innerStarFade,
  innerStarSpread,
  keepInFrameHeading,
  keepInFramePitch,
  labelSides,
  leaveInnerSky,
  lookQuaternion,
  projectInnerDirection,
  releaseInnerSkySweep,
  separateHitTargets,
  stepInnerSkyNavigator,
  stepInnerSkySweep,
  turnInnerSkySweep,
  wrapAngle,
} from './inner-sky.ts'

const DEG = Math.PI / 180

/** Rotate v by the conjugate of q: world → camera space. */
function toCamera(q: ArrayLike<number>, v: readonly number[]): number[] {
  const [qx, qy, qz, qw] = [-(q[0] ?? 0), -(q[1] ?? 0), -(q[2] ?? 0), q[3] ?? 1]
  const [vx, vy, vz] = v as [number, number, number]
  const tx = 2 * (qy * vz - qz * vy)
  const ty = 2 * (qz * vx - qx * vz)
  const tz = 2 * (qx * vy - qy * vx)
  return [
    vx + qw * tx + (qy * tz - qz * ty),
    vy + qw * ty + (qz * tx - qx * tz),
    vz + qw * tz + (qx * ty - qy * tx),
  ]
}

function run(steps: number, dt: number, step: (dt: number) => void) {
  for (let i = 0; i < steps; i++) step(dt)
}

describe('inner-sky placement', () => {
  it('points each star from the centre toward its live position, with a fallback at the centre', () => {
    const buffer = new Float32Array([0, 0, 0, 3, 4, 0, 0, 0, -2])
    const out = [0, 0, 0]
    expect(innerStarDirection(buffer, 1, out)).toBe(true)
    expect(out).toEqual([0.6, 0.8, 0])
    expect(innerStarDirection(buffer, 2, out)).toBe(true)
    expect(out).toEqual([0, 0, -1])
    // A source on the centre keeps a direction rather than disappearing.
    expect(innerStarDirection(buffer, 0, out)).toBe(true)
    expect(Math.hypot(...out)).toBeCloseTo(1)
    expect(innerStarDirection(buffer, 3, out)).toBe(false)
  })

  it('widens the vertical view only as far as the highest star needs at full pitch', () => {
    const wide = innerSkyFov(16 / 9, 30 * DEG)
    expect(2 * wide.halfHorizontal).toBeCloseTo(INNER_SKY_MIN_HORIZONTAL_FOV)
    const tall = innerSkyFov(16 / 9, innerSkyReach([57 * DEG, -46 * DEG]))
    expect(tall.vertical / 2 + INNER_SKY_PITCH_LIMIT).toBeGreaterThanOrEqual(
      innerSkyReach([57 * DEG]) - 1e-9,
    )
    expect(2 * tall.halfHorizontal).toBeGreaterThan(INNER_SKY_MIN_HORIZONTAL_FOV)
    // The horizon stays in frame at full pitch on every aspect.
    for (const aspect of [0.46, 1, 1.27, 16 / 9, 3]) {
      expect(innerSkyFov(aspect, 0).vertical / 2).toBeGreaterThan(INNER_SKY_PITCH_LIMIT)
    }
  })

  it('projects a direction where the camera quaternion draws it', () => {
    const quaternion = [0, 0, 0, 1]
    const out = [0, 0]
    const fov = 70 * DEG
    const [width, height] = [1200, 800]
    for (const [yaw, pitch] of [
      [0, 0],
      [1.1, 0.2],
      [-2.5, -0.3],
      [3, 0.1],
    ] as const) {
      innerSkyQuaternion(yaw, pitch, quaternion)
      for (const direction of [
        [Math.cos(yaw + 0.3), Math.sin(yaw + 0.3), 0.2],
        [Math.cos(yaw - 0.5), Math.sin(yaw - 0.5), -0.4],
      ]) {
        const length = Math.hypot(...direction)
        const unit = direction.map((v) => v / length)
        const view = toCamera(quaternion, unit) as [number, number, number]
        expect(projectInnerDirection(unit, yaw, pitch, fov, width, height, out)).toBe(view[2] < 0)
        const focal = height / 2 / Math.tan(fov / 2)
        expect(out[0]).toBeCloseTo(width / 2 + (view[0] / -view[2]) * focal, 3)
        expect(out[1]).toBeCloseTo(height / 2 - (view[1] / -view[2]) * focal, 3)
      }
    }
  })

  it('reads the entry heading from where the camera looks, even looking straight down', () => {
    const quaternion = [0, 0, 0, 1]
    // The universe's arrival camera looks at the centre from −y.
    const forward = [0, 80, -42]
    const length = Math.hypot(...forward)
    lookQuaternion(
      forward.map((v) => v / length),
      [0, 1, 0],
      quaternion,
    )
    expect(entryYawOf(quaternion)).toBeCloseTo(90 * DEG)
    // Straight down with the top of the frame toward +x: ahead is +x.
    lookQuaternion([0, 0, -1], [1, 0, 0], quaternion)
    expect(entryYawOf(quaternion)).toBeCloseTo(0)
  })
})

describe('inner-sky sweep', () => {
  it('names the quarter relative to the heading at entry', () => {
    const entry = 1
    expect(headingQuarter(entry + 0.2, entry)).toBe('front')
    expect(headingQuarter(entry - Math.PI / 2, entry)).toBe('right')
    expect(headingQuarter(entry + Math.PI, entry)).toBe('back')
    expect(headingQuarter(entry - Math.PI, entry)).toBe('back')
    expect(headingQuarter(entry + Math.PI / 2 + 0.1, entry)).toBe('left')
    expect(headingQuarter(entry + 4 * Math.PI - Math.PI / 2, entry)).toBe('right')
  })

  it('turns a quarter smoothly from wherever it is, with no overshoot, and lands on it', () => {
    const sweep = createInnerSkySweep(0.37)
    turnInnerSkySweep(sweep, -INNER_SKY_QUARTER_TURN, false)
    const goal = 0.37 - INNER_SKY_QUARTER_TURN
    let previous = sweep.yaw
    run(120, 1 / 60, (dt) => {
      stepInnerSkySweep(sweep, dt)
      expect(sweep.yaw).toBeLessThanOrEqual(previous + 1e-9)
      expect(sweep.yaw).toBeGreaterThanOrEqual(goal - 1e-6)
      previous = sweep.yaw
    })
    expect(sweep.yaw).toBe(goal)
    expect(sweep.target).toBeNull()
    // Two presses accumulate onto the pending turn rather than restarting it.
    turnInnerSkySweep(sweep, INNER_SKY_QUARTER_TURN, false)
    stepInnerSkySweep(sweep, 1 / 60)
    turnInnerSkySweep(sweep, INNER_SKY_QUARTER_TURN, false)
    expect(sweep.target).toBeCloseTo(goal + Math.PI)
  })

  it('cuts every turn under reduced motion and leaves no inertia after a drag', () => {
    const sweep = createInnerSkySweep(0)
    turnInnerSkySweep(sweep, INNER_SKY_QUARTER_TURN, true)
    expect(sweep.yaw).toBe(INNER_SKY_QUARTER_TURN)
    holdInnerSkySweep(sweep, -1, true)
    expect(sweep.yaw).toBeCloseTo(INNER_SKY_QUARTER_TURN - 15 * DEG)
    expect(stepInnerSkySweep(sweep, 1 / 60)).toBe(false)
    dragInnerSkySweep(sweep, 0.05, 0, 1 / 60)
    releaseInnerSkySweep(sweep, true)
    expect(stepInnerSkySweep(sweep, 1 / 60)).toBe(false)
  })

  it('coasts after a fling and comes to rest on its own', () => {
    const sweep = createInnerSkySweep(0)
    run(6, 1 / 60, (dt) => dragInnerSkySweep(sweep, 0.03, 0, dt))
    releaseInnerSkySweep(sweep, false)
    const released = sweep.yaw
    expect(sweep.velocity).toBeGreaterThan(0)
    run(240, 1 / 60, (dt) => stepInnerSkySweep(sweep, dt))
    expect(sweep.yaw).toBeGreaterThan(released)
    expect(sweep.velocity).toBe(0)
  })

  it('keeps the pitch small whatever the hand does', () => {
    const sweep = createInnerSkySweep(0)
    dragInnerSkySweep(sweep, 0, 2, 1 / 60)
    expect(sweep.pitch).toBe(INNER_SKY_PITCH_LIMIT)
    dragInnerSkySweep(sweep, 0, -5, 1 / 60)
    expect(sweep.pitch).toBe(-INNER_SKY_PITCH_LIMIT)
  })

  it('turns at a steady speed while an arrow key is held', () => {
    const sweep = createInnerSkySweep(0)
    holdInnerSkySweep(sweep, 1, false)
    run(60, 1 / 60, (dt) => stepInnerSkySweep(sweep, dt))
    const speed = sweep.velocity
    run(30, 1 / 60, (dt) => stepInnerSkySweep(sweep, dt))
    expect(sweep.velocity).toBeCloseTo(speed, 3)
    holdInnerSkySweep(sweep, 0, false)
    run(240, 1 / 60, (dt) => stepInnerSkySweep(sweep, dt))
    expect(sweep.velocity).toBe(0)
  })

  it('brings a focused star into frame off-centre on the side it came from, else stays', () => {
    const half = 50 * DEG
    expect(keepInFrameHeading(0, 20 * DEG, half)).toBeNull()
    const left = keepInFrameHeading(0, 120 * DEG, half)
    expect(left).not.toBeNull()
    expect(wrapAngle(120 * DEG - (left ?? 0))).toBeCloseTo(0.45 * half)
    const right = keepInFrameHeading(10, 10 - 170 * DEG, half)
    expect(wrapAngle(10 - 170 * DEG - (right ?? 0))).toBeCloseTo(-0.45 * half)
    expect(keepInFramePitch(0, 10 * DEG, 35 * DEG)).toBeNull()
    expect(keepInFramePitch(0, 55 * DEG, 35 * DEG)).toBeGreaterThan(0)
  })

  it('orders the stars as a rightward sweep from the left edge meets them', () => {
    const start = 0
    const azimuths = [-0.5, 0.2, -3, 1.5]
    // Rightward lowers the heading: -0.5, then -3, then 1.5 (wrapped), then 0.2 last.
    expect(innerSkySweepOrder(azimuths, start)).toEqual([0, 2, 3, 1])
  })

  it('glimmers a star just beyond an edge on that edge, and nothing further round', () => {
    const half = 50 * DEG
    expect(glimpseAt(0, 60 * DEG, half).side).toBe(1)
    expect(glimpseAt(0, -60 * DEG, half).side).toBe(-1)
    expect(glimpseAt(0, 60 * DEG, half).strength).toBeGreaterThan(
      glimpseAt(0, 75 * DEG, half).strength,
    )
    expect(glimpseAt(0, 30 * DEG, half).side).toBe(0)
    expect(glimpseAt(0, 120 * DEG, half).side).toBe(0)
  })
})

describe('inner-sky hit targets', () => {
  it('pushes crowded targets apart to the minimum gap and leaves spaced ones alone', () => {
    const points = new Float32Array([100, 100, 100, 100, 104, 102, 400, 100])
    const active = new Uint8Array([1, 1, 1, 1])
    separateHitTargets(points, active, 4, 48, 12)
    for (let i = 0; i < 3; i++) {
      for (let j = i + 1; j < 3; j++) {
        const gap = Math.hypot(
          points[j * 2]! - points[i * 2]!,
          points[j * 2 + 1]! - points[i * 2 + 1]!,
        )
        expect(gap).toBeGreaterThan(47)
      }
    }
    expect([points[6], points[7]]).toEqual([400, 100])
  })

  it('flips a label above when its left neighbour would collide with it', () => {
    const points = new Float32Array([100, 100, 150, 104, 400, 100])
    const sides = new Int8Array(3)
    labelSides(points, new Uint8Array([1, 1, 1]), 3, 96, 18, sides)
    expect([...sides]).toEqual([1, -1, 1])
  })
})

describe('inner-sky navigator', () => {
  function arrivalCamera() {
    const camera = createInnerSkyCameraPose()
    camera.position.set([0, -80, 42])
    const forward = [0, 80, -42]
    const length = Math.hypot(...forward)
    lookQuaternion(
      forward.map((v) => v / length),
      [0, 1, 0],
      camera.quaternion,
    )
    camera.up.set([0, 1, 0])
    camera.fov = 55 * DEG
    return camera
  }

  it('travels into the centre in about the crossing time and stands there level', () => {
    const navigator = createInnerSkyNavigator()
    const camera = arrivalCamera()
    expect(stepInnerSkyNavigator(navigator, 1 / 60, camera, 1.5)).toBe(false)
    expect(enterInnerSky(navigator, innerSkyReach([0.4]), false)).toBe(true)
    const frames = Math.round(INNER_SKY_CROSSING_SECONDS * 60)
    let previousDistance = Infinity
    let steps = 0
    while (navigator.phase === 'entering' && steps < frames * 2) {
      stepInnerSkyNavigator(navigator, 1 / 60, camera, 1.5)
      steps++
      const distance = Math.hypot(...camera.position)
      expect(distance).toBeLessThanOrEqual(previousDistance)
      previousDistance = distance
    }
    expect(navigator.phase).toBe('inside')
    expect(Math.abs(steps - frames)).toBeLessThanOrEqual(1)
    expect(Math.hypot(...camera.position)).toBe(0)
    expect([...camera.up]).toEqual([0, 0, 1])
    // Level: the camera's right vector lies in the horizon.
    const right = toCamera(
      [
        -camera.quaternion[0]!,
        -camera.quaternion[1]!,
        -camera.quaternion[2]!,
        camera.quaternion[3]!,
      ],
      [1, 0, 0],
    )
    expect(right[2]).toBeCloseTo(0)
    expect(navigator.sweep.yaw).toBeCloseTo(90 * DEG)
  })

  it('returns to exactly the outside pose it entered from, even after sweeping round', () => {
    const navigator = createInnerSkyNavigator()
    const camera = arrivalCamera()
    const before = {
      position: [...camera.position],
      quaternion: [...camera.quaternion],
      up: [...camera.up],
      fov: camera.fov,
    }
    enterInnerSky(navigator, 0.5, true)
    stepInnerSkyNavigator(navigator, 1 / 60, camera, 1.5)
    expect(navigator.phase).toBe('inside')
    turnInnerSkySweep(navigator.sweep, Math.PI, true)
    stepInnerSkyNavigator(navigator, 1 / 60, camera, 1.5)
    expect(leaveInnerSky(navigator, false)).toBe(true)
    run(Math.ceil(INNER_SKY_CROSSING_SECONDS * 60) + 1, 1 / 60, (dt) =>
      stepInnerSkyNavigator(navigator, dt, camera, 1.5),
    )
    expect(navigator.phase).toBe('outside')
    expect([...camera.position]).toEqual(before.position)
    expect([...camera.quaternion]).toEqual(before.quaternion)
    expect([...camera.up]).toEqual(before.up)
    expect(camera.fov).toBe(before.fov)
  })

  it('cuts straight between the two views under reduced motion', () => {
    const navigator = createInnerSkyNavigator()
    const camera = arrivalCamera()
    enterInnerSky(navigator, 0.5, true)
    stepInnerSkyNavigator(navigator, 1 / 60, camera, 1.5)
    expect(navigator.phase).toBe('inside')
    expect(navigator.eased).toBe(1)
    leaveInnerSky(navigator, true)
    stepInnerSkyNavigator(navigator, 1 / 60, camera, 1.5)
    expect(navigator.phase).toBe('outside')
    expect(camera.position[1]).toBe(-80)
  })

  it('separates the stars only once the camera is deep in the light, as the glow lets go', () => {
    expect(innerStarSpread(0)).toBe(0)
    expect(innerStarFade(0)).toBe(0)
    expect(coreGlowFade(0)).toBe(1)
    expect(innerStarSpread(1)).toBe(1)
    expect(innerStarFade(1)).toBe(1)
    expect(coreGlowFade(1)).toBe(0)
    expect(innerStarSpread(0.5)).toBe(0)
  })
})
