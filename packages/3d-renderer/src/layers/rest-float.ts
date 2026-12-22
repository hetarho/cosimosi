// The outer camera's float at rest: a slow, small drift along the view's right and up once the
// view has been still for a moment, so near stars, the web, the backdrop and the sky separate by
// parallax the way they already do inside the inner sky (CONSOL-24). Pure and allocation-free —
// the rig owns the camera and only asks this reducer how far off its un-floated pose to sit.

import type { MutableVec3, Vec3Like } from './pinned-pose.ts'

/** Feel constants of the float; the universe passes `UNIVERSE_CAMERA_RIG.restFloat`. */
export interface RestFloatConfig {
  /** Seconds the view must stay calm before the float starts to rise. */
  readonly floatAfter: number
  /** Seconds the weight takes to rise from 0 to 1. */
  readonly fadeIn: number
  /** Seconds the weight takes to fall from 1 to 0 once calm is lost. */
  readonly fadeOut: number
  /** Periods of the two sines along right and up, in seconds. */
  readonly periods: readonly [number, number]
  /** Largest angle the look target may swing through, in radians (bounds the offset by distance). */
  readonly maxAngle: number
  /** Largest offset length, in world units. */
  readonly amplitude: number
  /**
   * Per second: the un-floated pose moving slower than this share of the look distance (or turning
   * slower than this many radians) is at rest. The rig applies it; the reducer only carries it.
   */
  readonly stillRate: number
}

export interface RestFloatState {
  /** Seconds the view has been calm without a break. */
  still: number
  /** 0..1 — how much of the float is on. */
  weight: number
  /** The float's own clock; it only advances while the reducer is stepped. */
  time: number
  /** World-space offset from the un-floated camera position. */
  readonly offset: MutableVec3
}

export interface RestFloatFrame {
  readonly delta: number
  /** Nothing moved the view this frame and nothing holds it. */
  readonly calm: boolean
  readonly reducedMotion: boolean
  /** Camera-to-look-target distance, so the drift's angle stays within `maxAngle`. */
  readonly lookDistance: number
  /** Unit world direction of the view's right. */
  readonly right: Vec3Like
  /** Unit world direction of the view's up, orthogonal to `right`. */
  readonly up: Vec3Like
}

/** A weight this close to an end is that end, so summed steps cannot strand it a hair off. */
const WEIGHT_SNAP = 1e-9
/** Phase between the two sines, so the drift starts on a curve rather than a line. */
const SECOND_PHASE = 1.3

export function createRestFloatState(): RestFloatState {
  return { still: 0, weight: 0, time: 0, offset: { x: 0, y: 0, z: 0 } }
}

/** Drops the float at once — a gesture has taken the camera. The clock keeps its phase. */
export function resetRestFloat(state: RestFloatState): void {
  state.still = 0
  state.weight = 0
  zero(state)
}

function zero(state: RestFloatState) {
  state.offset.x = 0
  state.offset.y = 0
  state.offset.z = 0
}

/** Advances the float by one frame and writes `state.offset`. */
export function stepRestFloat(
  state: RestFloatState,
  frame: RestFloatFrame,
  config: RestFloatConfig,
): void {
  if (frame.reducedMotion) {
    state.still = 0
    state.weight = 0
    zero(state)
    return
  }
  // Whole elapsed time, however long the frame: the fades are promised in seconds, not frames.
  const dt = Math.max(frame.delta, 0)
  state.time += dt
  state.still = frame.calm ? state.still + dt : 0
  // The fade-in counts only the calm time past `floatAfter` — in the frame that crosses it, the
  // part after the crossing — while the fade-out counts the whole frame.
  let weight =
    frame.calm && state.still >= config.floatAfter
      ? state.weight + Math.min(dt, state.still - config.floatAfter) / config.fadeIn
      : state.weight - dt / config.fadeOut
  if (weight < WEIGHT_SNAP) weight = 0
  else if (weight > 1 - WEIGHT_SNAP) weight = 1
  state.weight = weight
  if (weight === 0) {
    zero(state)
    return
  }
  const a = Math.sin((2 * Math.PI * state.time) / config.periods[0])
  const b = Math.sin((2 * Math.PI * state.time) / config.periods[1] + SECOND_PHASE)
  // Normalised so the length (|k|·hypot(a, b) on orthonormal axes) never exceeds the bound.
  const eased = weight * weight * (3 - 2 * weight)
  const bound = Math.min(config.amplitude, config.maxAngle * Math.max(frame.lookDistance, 0))
  const k = (eased * bound) / Math.max(1, Math.hypot(a, b))
  const { right, up } = frame
  state.offset.x = k * (a * right.x + b * up.x)
  state.offset.y = k * (a * right.y + b * up.y)
  state.offset.z = k * (a * right.z + b * up.z)
}
