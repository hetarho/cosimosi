import { hexToLinearRgb } from '@cosimosi/color'
import { moodColor } from '@cosimosi/emotion'
import { forceSimCoordinateOffset } from '@cosimosi/force-sim'
import type { EpisodicMemory } from '@cosimosi/memory'

// The inner sky, held as a passage (one-universe prototype, variant "depth of light"): the pure
// placement and navigation maths, with no `three` and no React. The renderer reads what this writes;
// nothing here is stored, sent or kept as state (VIS-17).
//
// The passage runs from the universe centre along world −z — down through the light, away from the
// elevated arrival camera — and is seen with world +y at the top of the frame, whichever way the
// viewer entered, so the inside always looks the same (stable directions and apparent distances).
//
// Where an inner star sits:
//   - around the passage: its memory's BEARING, the direction of its live episodic position from
//     the centre projected onto the lens plane. The lens is oblate (VIS-15), so the bearing is most
//     of that direction; the tilt out of the plane is the part the passage replaces with depth.
//   - along the passage: its ring. Rings come from the order of bearings alone — walk the gists
//     clockwise from the top of the view and deal them onto the rings in turn (rank mod ring count).
//     Nothing that ranks a memory (gist stage, price, strength, recency) reaches this function, and
//     dealing in turn puts neighbouring bearings on different rings, which keeps one ring's stars apart.
// Every ring has the same radius and every star the same size and light: a deeper ring is further
// along, never weightier.

const TAU = Math.PI * 2
/** A bearing for a memory with no live coordinate yet (or one sitting exactly on the axis). */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))
/** Below this distance from the axis a position has no usable bearing. */
const BEARING_EPSILON = 1e-4
/** Relaxation sweeps for one ring's spacing; a handful settle every realistic ring. */
const RING_SPREAD_SWEEPS = 48

/** World radius of every passage ring — equal across rings, so no ring reads as larger. */
export const PASSAGE_RING_RADIUS = 6
/** How much of the frame's smaller half-extent the ring the viewer stands at spans. */
export const PASSAGE_FRAME_FILL = 0.62
/** On-screen size of the next ring ahead relative to the current one; sets the ring spacing. */
export const PASSAGE_NEXT_RING_SCALE = 0.56
/** Fewest stars one ring holds; past 16 gists a ring holds about √n, so the passage grows both ways. */
export const PASSAGE_MIN_RING_CAPACITY = 4
/** Smallest gap between neighbours on one ring, as a share of an even spacing (hit-area room). */
export const PASSAGE_RING_GAP_SHARE = 0.6
/** World size of every inner star — one value, so no gist reads as weightier than another. */
export const INNER_STAR_SIZE = 1.1
/** How far the viewer may turn off the passage axis, sideways and up or down (radians). */
export const PASSAGE_LOOK_MAX_YAW = 0.3
export const PASSAGE_LOOK_MAX_PITCH = 0.22
/** Turn per dragged CSS pixel (radians). */
export const PASSAGE_LOOK_PER_PIXEL = 0.0025
/** The small turn toward a star that takes keyboard focus (radians). */
export const PASSAGE_FOCUS_LOOK = 0.1
/** Wheel travel, in CSS pixels, that makes one step. */
export const PASSAGE_WHEEL_STEP = 90
/** Pinch spread ratio that makes one step (its inverse steps back out). */
export const PASSAGE_PINCH_STEP_RATIO = 1.3
/** Faint guide rings drawn between two neighbouring star rings. */
export const PASSAGE_GUIDES_PER_STEP = 2
/** Steps of empty passage past the last ring, ending in the light. */
export const PASSAGE_TAIL_STEPS = 2

function wrapAngle(angle: number): number {
  const wrapped = angle % TAU
  return wrapped < 0 ? wrapped + TAU : wrapped
}

/** Clockwise angle from the top of the view (+y), 0..2π — the reading order around a ring. */
export function clockwiseFromTop(bearing: number): number {
  return wrapAngle(Math.PI / 2 - bearing)
}

/**
 * A memory's bearing around the passage: the counter-clockwise angle from +x of its live position's
 * xy offset from the centre. A slot with no coordinate (or one on the axis) takes a fixed fallback
 * from its index, so a gist is never stacked on another.
 */
export function innerSkyBearing(
  buffer: Float32Array | null,
  slot: number | undefined,
  fallbackIndex: number,
): number {
  if (buffer && slot !== undefined && slot >= 0) {
    const offset = forceSimCoordinateOffset(slot)
    const x = buffer[offset]
    const y = buffer[offset + 1]
    if (x !== undefined && y !== undefined && Math.hypot(x, y) > BEARING_EPSILON)
      return wrapAngle(Math.atan2(y, x))
  }
  return wrapAngle(fallbackIndex * GOLDEN_ANGLE)
}

/** How many rings a passage of `count` gists has: four of four for sixteen, about √n beyond. */
export function passageRingCount(count: number): number {
  if (count <= 0) return 0
  const capacity = Math.max(PASSAGE_MIN_RING_CAPACITY, Math.ceil(Math.sqrt(count)))
  return Math.ceil(count / capacity)
}

export interface PassageRings {
  readonly ringCount: number
  /** Ring index per gist, in gist order. */
  readonly ringOf: readonly number[]
  /** Per ring, its gists in clockwise order from the top of the view. Integers only: this is held
   *  as React state, and no angle or coordinate may be (VIS-17). */
  readonly members: readonly (readonly number[])[]
}

/**
 * Deal the gists onto the rings by the order of their bearings: clockwise from the top, the first
 * gist to ring 0, the next to ring 1, and so on round. The bearings are the only input.
 */
export function assignPassageRings(bearings: readonly number[]): PassageRings {
  const count = bearings.length
  const ringCount = passageRingCount(count)
  const order = bearings
    .map((_, index) => index)
    .sort(
      (a, b) => clockwiseFromTop(bearings[a] ?? 0) - clockwiseFromTop(bearings[b] ?? 0) || a - b,
    )
  const ringOf = new Array<number>(count).fill(0)
  const members = Array.from({ length: ringCount }, () => [] as number[])
  order.forEach((gist, rank) => {
    const ring = rank % ringCount
    ringOf[gist] = ring
    members[ring]?.push(gist)
  })
  return { ringCount, ringOf, members }
}

/**
 * Hold one ring's neighbours at least `minGap` apart. `keys` are clockwise angles in ascending order
 * (the first `length` entries); each sweep pushes every too-close pair apart symmetrically, which
 * keeps the order and moves a star only as far as its neighbour forces it. Writes in place.
 */
export function spreadRingKeys(keys: Float64Array, length: number, minGap: number): void {
  if (length < 2) return
  const gap = Math.min(minGap, TAU / length)
  for (let sweep = 0; sweep < RING_SPREAD_SWEEPS; sweep++) {
    let moved = false
    for (let i = 0; i < length; i++) {
      const j = (i + 1) % length
      const next = j === 0 ? (keys[0] ?? 0) + TAU : (keys[j] ?? 0)
      const deficit = gap - (next - (keys[i] ?? 0))
      if (deficit <= 1e-9) continue
      keys[i] = (keys[i] ?? 0) - deficit / 2
      keys[j] = (keys[j] ?? 0) + deficit / 2
      moved = true
    }
    if (!moved) return
  }
}

/** How far the viewer stands behind the ring in view, and how far apart the rings are. */
export interface PassageFit {
  readonly back: number
  readonly spacing: number
}

/**
 * Fit the passage to the frame: stand far enough behind a ring that it spans `PASSAGE_FRAME_FILL` of
 * the smaller half-extent (a phone held upright fits the ring to its width), and space the rings so
 * the next one ahead reads at `PASSAGE_NEXT_RING_SCALE` of it on every screen.
 */
export function passageFit(fovYDegrees: number, aspect: number): PassageFit {
  const tanHalf = Math.tan((fovYDegrees * Math.PI) / 360)
  const tanMin = Math.min(tanHalf, tanHalf * Math.max(aspect, 0.05))
  const back = PASSAGE_RING_RADIUS / (PASSAGE_FRAME_FILL * tanMin)
  return { back, spacing: back * (1 / PASSAGE_NEXT_RING_SCALE - 1) }
}

/** Distance along the passage (down −z from the centre) of ring `step`; fractional between rings. */
export function passageRingDepth(step: number, fit: PassageFit): number {
  return fit.back + step * fit.spacing
}

/** Every ring line the passage draws: the star rings, the guides between them and the tail. */
export function passageRingDepths(ringCount: number, fit: PassageFit): Float32Array {
  if (ringCount <= 0) return new Float32Array(0)
  const steps = ringCount - 1 + PASSAGE_TAIL_STEPS
  const per = PASSAGE_GUIDES_PER_STEP + 1
  const depths = new Float32Array(steps * per + 1)
  for (let i = 0; i < depths.length; i++) depths[i] = passageRingDepth(i / per, fit)
  return depths
}

/** Where the passage ends in the light, past the last ring. */
export function passageEndDepth(ringCount: number, fit: PassageFit): number {
  return passageRingDepth(Math.max(ringCount - 1, 0) + PASSAGE_TAIL_STEPS, fit)
}

/** One frame of inner star positions — a coordinate buffer the renderer reads, rewritten in place. */
export interface InnerSkyFrame {
  /** Interleaved world xyz per gist (stride 3). */
  current: Float32Array
  /** Bumps on every rewrite, so a layer can skip a clean frame. */
  version: number
  /** Per gist, the angle it is drawn at around the passage (radians, counter-clockwise from +x). */
  readonly angles: Float32Array
  readonly scratchKeys: Float64Array
  readonly scratchOrder: Int32Array
  measured: {
    buffer: Float32Array | null
    bufferVersion: number | undefined
    rings: PassageRings | null
    back: number
    spacing: number
    spread: number
    gatherStep: number
  }
}

export function createInnerSkyFrame(count: number): InnerSkyFrame {
  return {
    current: new Float32Array(count * 3),
    version: 0,
    angles: new Float32Array(count),
    scratchKeys: new Float64Array(count),
    scratchOrder: new Int32Array(count),
    measured: {
      buffer: null,
      bufferVersion: Number.NaN,
      rings: null,
      back: Number.NaN,
      spacing: Number.NaN,
      spread: Number.NaN,
      gatherStep: Number.NaN,
    },
  }
}

export interface InnerSkyFrameInput {
  /** The live sim buffer the bearings are read from. */
  readonly buffer: Float32Array | null
  readonly bufferVersion?: number
  /** Coordinate-buffer node index of each gist's memory, in gist order. */
  readonly slots: readonly (number | undefined)[]
  readonly rings: PassageRings
  readonly fit: PassageFit
  /** 0 = every star at the light on the axis (the overlap), 1 = each on its ring. */
  readonly spread: number
  /** The ring whose centre the overlap sits at — the one ahead of the viewer. */
  readonly gatherStep?: number
}

/**
 * Rewrite the frame from the live layout when an input moved; returns whether it did. Bearings follow
 * the live buffer, the ring each gist was dealt to stays, and each ring is spread to its minimum gap.
 * Allocation-free, so it may run every frame of a crossing.
 */
export function writeInnerSkyFrame(frame: InnerSkyFrame, input: InnerSkyFrameInput): boolean {
  const { buffer, bufferVersion, slots, rings, fit, spread, gatherStep = 0 } = input
  const measured = frame.measured
  const stable =
    measured.buffer === buffer &&
    (bufferVersion === undefined ? false : measured.bufferVersion === bufferVersion) &&
    measured.rings === rings &&
    measured.back === fit.back &&
    measured.spacing === fit.spacing &&
    measured.spread === spread &&
    measured.gatherStep === gatherStep
  if (stable) return false

  const count = Math.min(slots.length, frame.angles.length)
  const gatherDepth = passageRingDepth(gatherStep, fit)
  const keys = frame.scratchKeys
  const order = frame.scratchOrder
  for (let ring = 0; ring < rings.ringCount; ring++) {
    const members = rings.members[ring] ?? []
    let length = 0
    for (const gist of members) {
      if (gist >= count) continue
      order[length] = gist
      length++
    }
    // Ascending clockwise keys of the live bearings (insertion sort: a ring is a handful).
    for (let i = 0; i < length; i++) {
      const gist = order[i] ?? 0
      const key = clockwiseFromTop(innerSkyBearing(buffer, slots[gist], gist))
      let j = i - 1
      while (j >= 0 && (keys[j] ?? 0) > key) {
        keys[j + 1] = keys[j] ?? 0
        order[j + 1] = order[j] ?? 0
        j--
      }
      keys[j + 1] = key
      order[j + 1] = gist
    }
    spreadRingKeys(keys, length, (PASSAGE_RING_GAP_SHARE * TAU) / Math.max(length, 1))
    const depth = passageRingDepth(ring, fit)
    for (let i = 0; i < length; i++) {
      const gist = order[i] ?? 0
      const angle = Math.PI / 2 - (keys[i] ?? 0)
      frame.angles[gist] = angle
      const x = PASSAGE_RING_RADIUS * Math.cos(angle)
      const y = PASSAGE_RING_RADIUS * Math.sin(angle)
      // The overlap a crossing starts from or gathers to: every star at the centre of the ring ahead
      // of the viewer, on the axis.
      const offset = gist * 3
      frame.current[offset] = x * spread
      frame.current[offset + 1] = y * spread
      frame.current[offset + 2] = -(gatherDepth + (depth - gatherDepth) * spread)
    }
  }

  measured.buffer = buffer
  measured.bufferVersion = bufferVersion
  measured.rings = rings
  measured.back = fit.back
  measured.spacing = fit.spacing
  measured.spread = spread
  measured.gatherStep = gatherStep
  frame.version++
  return true
}

/** A camera pose the rig eases toward; written in place. */
export interface PassagePose {
  readonly position: [number, number, number]
  readonly forward: [number, number, number]
  readonly up: [number, number, number]
}

export function createPassagePose(): PassagePose {
  return { position: [0, 0, 0], forward: [0, 0, -1], up: [0, 1, 0] }
}

/**
 * Where the viewer stands at `step` (fractional while gliding) and where they look: on the axis, one
 * fit-distance behind that ring — so at the first ring the viewer stands at the centre — facing down
 * the passage, turned by `yaw` (+ right) and `pitch` (+ up), with +y kept at the top of the view.
 */
export function passageCameraPose(
  step: number,
  yaw: number,
  pitch: number,
  fit: PassageFit,
  out: PassagePose,
): void {
  out.position[0] = 0
  out.position[1] = 0
  out.position[2] = -(passageRingDepth(step, fit) - fit.back)
  const fx = Math.tan(yaw)
  const fy = Math.tan(pitch)
  const length = Math.hypot(fx, fy, 1)
  out.forward[0] = fx / length
  out.forward[1] = fy / length
  out.forward[2] = -1 / length
  // +y with its share along the view removed.
  const along = out.forward[1]
  const ux = -out.forward[0] * along
  const uy = 1 - out.forward[1] * along
  const uz = -out.forward[2] * along
  const upLength = Math.hypot(ux, uy, uz) || 1
  out.up[0] = ux / upLength
  out.up[1] = uy / upLength
  out.up[2] = uz / upLength
}

export function clampPassageStep(step: number, ringCount: number): number {
  return Math.min(Math.max(Math.round(step), 0), Math.max(ringCount - 1, 0))
}

export function clampPassageLook(yaw: number, pitch: number): [number, number] {
  return [
    Math.min(Math.max(yaw, -PASSAGE_LOOK_MAX_YAW), PASSAGE_LOOK_MAX_YAW),
    Math.min(Math.max(pitch, -PASSAGE_LOOK_MAX_PITCH), PASSAGE_LOOK_MAX_PITCH),
  ]
}

/** The small turn toward a star drawn at `angle` around the passage. */
export function passageFocusLook(angle: number): [number, number] {
  return clampPassageLook(
    Math.cos(angle) * PASSAGE_FOCUS_LOOK,
    Math.sin(angle) * PASSAGE_FOCUS_LOOK,
  )
}

/** Where keyboard focus goes from `position` on `ring`: along the ring, then onto the next or previous ring. */
export function passageFocusNeighbour(
  rings: PassageRings,
  ring: number,
  position: number,
  direction: 1 | -1,
): { ring: number; position: number } | null {
  const length = rings.members[ring]?.length ?? 0
  const next = position + direction
  if (next >= 0 && next < length) return { ring, position: next }
  const nextRing = ring + direction
  const nextLength = rings.members[nextRing]?.length ?? 0
  if (nextLength === 0) return null
  return { ring: nextRing, position: direction > 0 ? 0 : nextLength - 1 }
}

/**
 * Wheel travel into steps: accumulate until a full `PASSAGE_WHEEL_STEP`, then one step (wheel up goes
 * in, as a zoom does) and start over — a long flick still moves one ring at a time.
 */
export function passageWheelStep(
  accumulated: number,
  deltaY: number,
): { accumulated: number; step: -1 | 0 | 1 } {
  // A reversal starts a fresh count rather than cancelling travel the other way.
  const base = Math.sign(accumulated) === -Math.sign(deltaY) ? 0 : accumulated
  const total = base + deltaY
  if (total <= -PASSAGE_WHEEL_STEP) return { accumulated: 0, step: 1 }
  if (total >= PASSAGE_WHEEL_STEP) return { accumulated: 0, step: -1 }
  return { accumulated: total, step: 0 }
}

/** A pinch's spread against where it started: apart steps in, together steps out. */
export function passagePinchStep(startDistance: number, distance: number): -1 | 0 | 1 {
  if (startDistance <= 0) return 0
  const ratio = distance / startDistance
  if (ratio >= PASSAGE_PINCH_STEP_RATIO) return 1
  if (ratio <= 1 / PASSAGE_PINCH_STEP_RATIO) return -1
  return 0
}

/** Each gist's light: its memory's emotion colour (linear RGB, stride 3) — the only way two differ. */
export function innerSkyTints(memories: readonly EpisodicMemory[]): Float32Array {
  const tints = new Float32Array(memories.length * 3)
  memories.forEach((memory, i) => {
    const [r, g, b] = hexToLinearRgb(moodColor(memory.emotion.mood))
    tints[i * 3] = r
    tints[i * 3 + 1] = g
    tints[i * 3 + 2] = b
  })
  return tints
}
