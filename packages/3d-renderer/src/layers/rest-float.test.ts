import { describe, expect, it } from 'vitest'

import {
  createRestFloatState,
  resetRestFloat,
  stepRestFloat,
  type RestFloatConfig,
  type RestFloatFrame,
  type RestFloatState,
} from './rest-float.ts'

const CONFIG: RestFloatConfig = {
  floatAfter: 0.6,
  fadeIn: 1.6,
  fadeOut: 0.3,
  periods: [7.3, 9.7],
  maxAngle: 0.006,
  amplitude: 1.2,
  stillRate: 6e-5,
}

// A tilted, orthonormal view frame, so the plane test is not an axis-aligned accident.
const S = Math.SQRT1_2
const RIGHT = { x: S, y: S, z: 0 }
const UP = { x: -0.5, y: 0.5, z: S }

function frame(overrides: Partial<RestFloatFrame> = {}): RestFloatFrame {
  return {
    delta: 1 / 60,
    calm: true,
    reducedMotion: false,
    lookDistance: 150,
    right: RIGHT,
    up: UP,
    ...overrides,
  }
}

const length = (s: RestFloatState) => Math.hypot(s.offset.x, s.offset.y, s.offset.z)

function runCalm(state: RestFloatState, seconds: number, hz: number, input = frame()) {
  const step = { ...input, delta: 1 / hz }
  for (let i = 0; i < Math.round(seconds * hz); i++) stepRestFloat(state, step, CONFIG)
}

describe('stepRestFloat', () => {
  it('stays exactly at zero until the view has been calm for floatAfter', () => {
    const state = createRestFloatState()
    // 0.55 s of calm at 60 Hz — every step short of the threshold.
    for (let i = 0; i < 33; i++) {
      stepRestFloat(state, frame(), CONFIG)
      expect(state.offset).toEqual({ x: 0, y: 0, z: 0 })
      expect(state.weight).toBe(0)
    }
    runCalm(state, 1, 60)
    expect(length(state)).toBeGreaterThan(0)
  })

  it('never exceeds min(amplitude, maxAngle × look distance) and stays in the right/up plane', () => {
    for (const lookDistance of [20, 150, 420]) {
      const bound = Math.min(CONFIG.amplitude, CONFIG.maxAngle * lookDistance)
      const state = createRestFloatState()
      const step = frame({ lookDistance })
      let largest = 0
      for (let i = 0; i < 60 * 600; i++) {
        stepRestFloat(state, step, CONFIG)
        largest = Math.max(largest, length(state))
        // Normal of the right/up plane is right × up; the offset has no share of it.
        const nx = RIGHT.y * UP.z - RIGHT.z * UP.y
        const ny = RIGHT.z * UP.x - RIGHT.x * UP.z
        const nz = RIGHT.x * UP.y - RIGHT.y * UP.x
        const off = state.offset
        expect(Math.abs(off.x * nx + off.y * ny + off.z * nz)).toBeLessThan(1e-12)
      }
      expect(largest).toBeLessThanOrEqual(bound * (1 + 1e-12))
      // And it is a real drift, not a token one.
      expect(largest).toBeGreaterThan(bound * 0.5)
    }
  })

  it('fades to zero within the fade-out time once calm is lost and stays exactly zero', () => {
    const state = createRestFloatState()
    runCalm(state, 5, 60)
    expect(state.weight).toBe(1)
    const restless = frame({ calm: false })
    const steps = Math.ceil(CONFIG.fadeOut * 60)
    for (let i = 0; i < steps; i++) stepRestFloat(state, restless, CONFIG)
    expect(state.weight).toBe(0)
    for (let i = 0; i < 120; i++) {
      stepRestFloat(state, restless, CONFIG)
      expect(state.offset).toEqual({ x: 0, y: 0, z: 0 })
    }
  })

  it('keeps the fades in seconds at low frame rates', () => {
    const state = createRestFloatState()
    runCalm(state, 6, 60)
    expect(state.weight).toBe(1)
    // One 0.3 s frame that loses calm is the whole fade-out.
    stepRestFloat(state, frame({ calm: false, delta: CONFIG.fadeOut }), CONFIG)
    expect(state.weight).toBe(0)
    expect(state.offset).toEqual({ x: 0, y: 0, z: 0 })
    // At 4 Hz the float is fully in by floatAfter + fadeIn, give or take one frame.
    const slow = frame({ delta: 0.25 })
    let elapsed = 0
    while (state.weight < 1 && elapsed < 10) {
      stepRestFloat(state, slow, CONFIG)
      elapsed += slow.delta
    }
    expect(elapsed).toBeLessThanOrEqual(CONFIG.floatAfter + CONFIG.fadeIn + slow.delta)
  })

  it('fades in only by the calm time past floatAfter in the frame that crosses it', () => {
    // One first calm frame of 1.6 s: 1.0 s of it lies past the 0.6 s wait.
    const long = createRestFloatState()
    stepRestFloat(long, frame({ delta: 1.6 }), CONFIG)
    expect(long.weight).toBe(1.0 / CONFIG.fadeIn)
    // Calm for 0.5 s, then a 0.3 s frame: only its last 0.2 s counts.
    const crossing = createRestFloatState()
    stepRestFloat(crossing, frame({ delta: 0.5 }), CONFIG)
    expect(crossing.weight).toBe(0)
    stepRestFloat(crossing, frame({ delta: 0.3 }), CONFIG)
    expect(crossing.weight).toBeCloseTo(0.2 / CONFIG.fadeIn, 12)
    // From then on every calm frame counts whole.
    stepRestFloat(crossing, frame({ delta: 0.1 }), CONFIG)
    expect(crossing.weight).toBeCloseTo(0.3 / CONFIG.fadeIn, 12)
  })

  it('drops at once on reset and keeps its phase', () => {
    const state = createRestFloatState()
    runCalm(state, 5, 60)
    const time = state.time
    resetRestFloat(state)
    expect(state).toMatchObject({ still: 0, weight: 0, time, offset: { x: 0, y: 0, z: 0 } })
    // A reset is a lost calm: the float waits floatAfter again before rising.
    for (let i = 0; i < 33; i++) {
      stepRestFloat(state, frame(), CONFIG)
      expect(state.offset).toEqual({ x: 0, y: 0, z: 0 })
    }
  })

  it('yields exactly zero on every step under reduced motion', () => {
    const state = createRestFloatState()
    runCalm(state, 5, 60)
    const reduced = frame({ reducedMotion: true })
    for (let i = 0; i < 600; i++) {
      stepRestFloat(state, reduced, CONFIG)
      expect(state.offset).toEqual({ x: 0, y: 0, z: 0 })
      expect(state.weight).toBe(0)
    }
  })

  it('does not depend on the frame rate once the weight is 1', () => {
    const at = (hz: number) => {
      const state = createRestFloatState()
      runCalm(state, 12, hz)
      expect(state.weight).toBe(1)
      return state.offset
    }
    const reference = at(60)
    for (const hz of [30, 120]) {
      const other = at(hz)
      expect(Math.abs(other.x - reference.x)).toBeLessThan(1e-6)
      expect(Math.abs(other.y - reference.y)).toBeLessThan(1e-6)
      expect(Math.abs(other.z - reference.z)).toBeLessThan(1e-6)
    }
  })
})
