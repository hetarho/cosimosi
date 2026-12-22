import { SPOTLIGHT_FADE_LAMBDA } from '@cosimosi/universe/scene'

/**
 * The universe's light rising on arrival: each mount of the scene brings its light up from dark to
 * full once, through the exposure path, so arriving reads as eyes adjusting to the night instead of
 * a frame cutting in.
 *
 * The rise runs on its own clock of summed frame deltas, each clamped to one 30 fps frame. That
 * clamp is the contract, not a shortcut: the rise is meant to be seen, so a compile hitch on the
 * first frames must not swallow it, and below 30 frames a second the rise takes proportionally
 * longer than its nominal time. Never swap it for wall-clock time.
 */

/** The most one frame may add to the arrival clock, in seconds. */
export const ARRIVAL_LIGHT_MAX_STEP_SECONDS = 1 / 30

/** How close to full the gain must come before it is called full and stops moving. */
export const ARRIVAL_LIGHT_SETTLE_TOLERANCE = 0.001

/** Accumulated seconds from which the gain is exactly 1. */
export const ARRIVAL_LIGHT_SETTLE_SECONDS =
  Math.log(1 / ARRIVAL_LIGHT_SETTLE_TOLERANCE) / SPOTLIGHT_FADE_LAMBDA

/**
 * The scene's light gain after `elapsed` accumulated seconds: `1 − exp(−λ·elapsed)`, exactly 0 at
 * 0 and exactly 1 once it is within the settle tolerance. Reduced motion is fully lit throughout —
 * the rise is a change of light the viewer can do without, and it carries nothing they would miss.
 */
export function arrivalLightGain(elapsed: number, reducedMotion = false): number {
  if (reducedMotion || elapsed >= ARRIVAL_LIGHT_SETTLE_SECONDS) return 1
  const gain = 1 - Math.exp(-SPOTLIGHT_FADE_LAMBDA * elapsed)
  return 1 - gain <= ARRIVAL_LIGHT_SETTLE_TOLERANCE ? 1 : gain
}

/** The arrival clock after one more frame: `min(delta, 1/30)` seconds are added, never more. */
export function accumulateArrivalLight(elapsed: number, delta: number): number {
  return elapsed + Math.max(0, Math.min(delta, ARRIVAL_LIGHT_MAX_STEP_SECONDS))
}

/** The arrival clock and the gain the current frame applies. Held in a ref, stepped once a frame. */
export interface ArrivalLight {
  /** Seconds accumulated over the frames before the current one. */
  elapsed: number
  /** The gain the current frame applies — the gain at `elapsed` before this frame's delta. */
  gain: number
}

export function createArrivalLight(reducedMotion: boolean): ArrivalLight {
  return { elapsed: 0, gain: arrivalLightGain(0, reducedMotion) }
}

/**
 * Steps the clock for one frame. The gain is taken BEFORE this frame's delta is added, so the n-th
 * frame applies the gain at the time accumulated over frames 1 to n−1 and the frame that mounts the
 * scene applies 0, whatever its own delta. Once the gain is 1 it stays there: a settled arrival
 * never dims again, not even when reduced motion is switched off afterwards.
 */
export function stepArrivalLight(light: ArrivalLight, delta: number, reducedMotion: boolean): void {
  if (light.gain === 1) return
  light.gain = arrivalLightGain(light.elapsed, reducedMotion)
  light.elapsed = accumulateArrivalLight(light.elapsed, delta)
}
