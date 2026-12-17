// The crossing through a light, as pure numbers: where along each leg the camera is, how much of the
// frame the light covers, and how far the inner bodies have separated. No `three`, so a unit test
// holds the choreography; `CrossingRig` only applies it.
//
// One crossing is two legs either side of a swap. Going in: the outside leg accelerates the camera
// into the light while the light rises to fill the frame; at the swap — the frame fully lit — the
// scene changes sides; the inside leg settles the camera on its first pose while the light clears
// and the bodies separate from the one point they overlapped at. Going out plays the mirror image.

/** Where in the crossing the scene changes sides: the frame is fully lit here. */
export const CROSSING_SWAP_AT = 0.5
/** The light starts rising this far into the outside leg (going in) — near the end, when the light is already close. */
const VEIL_RISE_FROM = 0.28
/** …and is gone this far into the crossing. */
const VEIL_CLEAR_BY = 0.82
/** The bodies start separating a moment after the swap, so the overlap reads first. */
const SPREAD_FROM = 0.55

export type CrossingDirection = 'in' | 'out'

export interface CrossingSample {
  /** Which leg the camera is on. */
  leg: 'outside' | 'inside'
  /** On the outside leg: 0 at the outside pose, 1 at the pass point in the light. */
  outsideMix: number
  /** On the inside leg: 0 at the inside pose, 1 pulled back into the light. */
  insideMix: number
  /** How much of the frame the light covers, 0..1. */
  veil: number
  /** 0 = the inner bodies overlap at one point, 1 = each at its own place. */
  spread: number
  /** Past the swap. */
  swapped: boolean
  /** The crossing is over. */
  done: boolean
}

export function createCrossingSample(): CrossingSample {
  return {
    leg: 'outside',
    outsideMix: 0,
    insideMix: 0,
    veil: 0,
    spread: 0,
    swapped: false,
    done: false,
  }
}

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1)
}

function smoothstep(from: number, to: number, value: number): number {
  const t = clamp01((value - from) / (to - from))
  return t * t * (3 - 2 * t)
}

const easeIn = (t: number) => t * t
const easeOut = (t: number) => 1 - (1 - t) ** 3

/** Sample the crossing at `t` (0..1 of its duration), written in place. */
export function sampleCrossing(
  t: number,
  direction: CrossingDirection,
  out: CrossingSample,
): CrossingSample {
  const time = clamp01(t)
  const first = time < CROSSING_SWAP_AT
  const firstLeg = easeIn(time / CROSSING_SWAP_AT)
  const secondLeg = easeOut((time - CROSSING_SWAP_AT) / (1 - CROSSING_SWAP_AT))
  out.swapped = !first
  out.done = time >= 1
  // The light rises over the end of the first leg and clears over the start of the second.
  out.veil = first
    ? smoothstep(VEIL_RISE_FROM, CROSSING_SWAP_AT, time)
    : 1 - smoothstep(CROSSING_SWAP_AT, VEIL_CLEAR_BY, time)
  if (direction === 'in') {
    out.leg = first ? 'outside' : 'inside'
    out.outsideMix = first ? firstLeg : 1
    out.insideMix = first ? 1 : 1 - secondLeg
    out.spread = first ? 0 : easeOut(clamp01((time - SPREAD_FROM) / (1 - SPREAD_FROM)))
  } else {
    out.leg = first ? 'inside' : 'outside'
    out.insideMix = first ? firstLeg : 1
    out.outsideMix = first ? 1 : 1 - secondLeg
    // The bodies gather back to their one point before the light closes over them.
    out.spread = first ? 1 - easeIn(clamp01(time / (CROSSING_SWAP_AT * 0.9))) : 0
  }
  return out
}
