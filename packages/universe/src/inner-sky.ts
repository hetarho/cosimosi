import { moodColor, type Color } from '@cosimosi/emotion'
import type { EpisodicMemory } from '@cosimosi/memory'

import { gistStarInstances } from './gist-star-channels.ts'
import { hueFamilyOf, type HueFamilyKey } from './hue-family.ts'

// The inner sky (one-universe prototype, variant c — "follow the colour"): the pure placement and
// navigation maths behind entering the centre glow, looking around from the universe's centre, and
// gathering the stars of one remembered colour into an arch ahead. No `three`, no React: the R3F
// side reads the mutable runtime below once per frame, and every number that moves lives in a
// Float32Array or a plain field — never in React state or a store ([I5], VIS-17).
//
// Geometry. The viewer stands at the world origin, the centre that is the self ([I7]). An inner star
// sits on the ray from the centre toward its memory's LIVE episodic position, so its gist lies inward
// along its own direction and moves only when the layout does. Every inner star sits at one distance
// and one size: a gist adds no second weight to the sky.
//
// Prototype vocabulary: `core-glow`, `inner-sky` and `inner-star` need UL-25 rows before they ship.

// ── tunables ───────────────────────────────────────────────────────────────────────────────────

/** How far every inner star sits from the viewer, in world units. One distance for all of them. */
export const INNER_SKY_RADIUS = 12
/** Where a star outside the chosen colour steps back to — its own direction, farther away, so its
 *  light falls with the distance (the body dims by distance; nothing recolours it). */
export const INNER_SKY_RECEDE_RADIUS = 21
/** Past this distance an inner star gives no light: collapsed at the centre and seen from outside,
 *  the overlapping gists are the core glow's to show. */
export const INNER_SKY_LIGHT_REACH = 34
/** One world size for every inner star — strength, stage and recency never scale it. */
export const INNER_SKY_STAR_SIZE = 0.9
/** How far up or down the inside view may look, in radians. Short of the poles, so "up" holds. */
export const INNER_SKY_PITCH_LIMIT = (75 * Math.PI) / 180
/** One arrow-key turn, in radians. */
export const INNER_SKY_TURN_STEP = (15 * Math.PI) / 180
/** Exp-damp responsiveness of a stepped turn (arrow key, focus turn). A drag is direct. */
export const INNER_SKY_TURN_LAMBDA = 10
/** How long the camera takes to cross into (or out of) the light. */
export const INNER_SKY_CROSSING_SECONDS = 1.2
/** How long a colour's stars take to glide into the arch, or back to their places. */
export const INNER_SKY_GATHER_SECONDS = 0.7
/** Crossing depth from which the outside universe is no longer drawn: the light fills the frame. */
export const INNER_SKY_OUTER_HIDDEN_DEPTH = 0.85
/** Crossing depth at which the overlapping points begin to separate around the viewer. */
export const INNER_SKY_SPREAD_START = 0.78
/** Crossing depth at which the view begins to turn from the travel line to the level heading. */
export const INNER_SKY_ORIENT_START = 0.65
/** World radius of the core glow. From the arrival distance it is a bright point with soft wings;
 *  the crossing camera passes inside it, where it becomes a veil filling the frame. */
export const CORE_GLOW_RADIUS = 7
/** How far the glow swells (× its resting light) as the camera reaches it. */
export const CORE_GLOW_SWELL = 1.35
/** Crossing depths over which the glow swells: from leaving the outside view to filling the frame. */
export const CORE_GLOW_SWELL_FROM = 0.35
export const CORE_GLOW_SWELL_TO = 0.8
/** Crossing depth at which the glow starts to give way to the separated inner stars. */
export const CORE_GLOW_FADE_FROM = 0.86
/** The arch's radius as a share of the view's shorter side. */
export const GATHER_ARC_RADIUS_FRACTION = 0.3
/** How far below the horizontal each end of the arch reaches, in radians. */
export const GATHER_ARC_DIP = (15 * Math.PI) / 180
/** Least distance between neighbouring stars on the arch, in CSS px: a 44 px hit area plus room for
 *  its title. A colour with more stars than one arch holds opens a wider arch outside it. */
export const GATHER_SLOT_SPACING_PX = 76
/** Gap between one arch and the next, in CSS px — no less than the spacing along an arch. */
export const GATHER_ROW_GAP_PX = 80

const UP_X = 0
const UP_Y = 0
const UP_Z = 1

// ── small maths ────────────────────────────────────────────────────────────────────────────────

export function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value
}

export function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp01((value - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

export function easeInOutCubic(value: number): number {
  const t = clamp01(value)
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}

/** An angle folded into (−π, π]. */
export function wrapAngle(angle: number): number {
  const turn = Math.PI * 2
  let wrapped = angle % turn
  if (wrapped <= -Math.PI) wrapped += turn
  if (wrapped > Math.PI) wrapped -= turn
  return wrapped
}

function moveToward(value: number, target: number, step: number): number {
  if (value < target) return Math.min(target, value + step)
  if (value > target) return Math.max(target, value - step)
  return value
}

type Vec3 = Float32Array | number[]

function normalizeInto(out: Vec3, x: number, y: number, z: number, offset = 0): boolean {
  const length = Math.hypot(x, y, z)
  if (!(length > 1e-9)) return false
  out[offset] = x / length
  out[offset + 1] = y / length
  out[offset + 2] = z / length
  return true
}

/**
 * Spherical interpolation between two unit vectors, written into `out` at `offset`. Opposite
 * vectors turn about the axis that keeps the world's up, so the swing is never a roll.
 */
export function slerpUnit(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  t: number,
  out: Vec3,
  offset = 0,
): void {
  const dot = Math.max(-1, Math.min(1, ax * bx + ay * by + az * bz))
  if (t <= 0) {
    out[offset] = ax
    out[offset + 1] = ay
    out[offset + 2] = az
    return
  }
  if (t >= 1) {
    out[offset] = bx
    out[offset + 1] = by
    out[offset + 2] = bz
    return
  }
  if (dot > 0.9999) {
    if (!normalizeInto(out, ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t, offset)) {
      out[offset] = bx
      out[offset + 1] = by
      out[offset + 2] = bz
    }
    return
  }
  const theta = Math.acos(dot)
  const sin = Math.sin(theta)
  if (sin < 1e-4) {
    // Opposite: swing through the perpendicular that lies in the horizontal plane.
    let px = ay * UP_Z - az * UP_Y
    let py = az * UP_X - ax * UP_Z
    let pz = ax * UP_Y - ay * UP_X
    if (Math.hypot(px, py, pz) < 1e-6) {
      px = 0
      py = az
      pz = -ay
    }
    const length = Math.hypot(px, py, pz) || 1
    const angle = Math.PI * t
    out[offset] = ax * Math.cos(angle) + (px / length) * Math.sin(angle)
    out[offset + 1] = ay * Math.cos(angle) + (py / length) * Math.sin(angle)
    out[offset + 2] = az * Math.cos(angle) + (pz / length) * Math.sin(angle)
    return
  }
  const wa = Math.sin((1 - t) * theta) / sin
  const wb = Math.sin(t * theta) / sin
  out[offset] = ax * wa + bx * wb
  out[offset + 1] = ay * wa + by * wb
  out[offset + 2] = az * wa + bz * wb
}

// ── which stars ────────────────────────────────────────────────────────────────────────────────

/** One memory's current published gist, as the inner sky shows it. */
export interface InnerSkyStar {
  readonly memoryId: string
  /** The memory's node slot in the live coordinate buffer — the direction's source each frame. */
  readonly slot: number
  /** The colour the memory's star already wears (its source mood through the palette seam). */
  readonly color: Color
  /** Which remembered light that colour reads as; null for a colour with no hue. */
  readonly family: HueFamilyKey | null
  /** The gist body's tint, linear RGB — the same projection the gist layer uses. */
  readonly tint: readonly [number, number, number]
  /** The gist body's softness — deeper stages read more diffuse, as everywhere else. */
  readonly softness: number
  readonly stage: number
}

/**
 * Exactly one inner star per memory with a published gist (stage ≥ 1), in input order. A memory
 * whose slot the layout does not know yet is left out rather than drawn at the centre.
 */
export function innerSkyStars(
  memories: readonly EpisodicMemory[],
  memoryIndexById: Readonly<Record<string, number>>,
): readonly InnerSkyStar[] {
  const byId = new Map(memories.map((memory) => [memory.id, memory]))
  const stars: InnerSkyStar[] = []
  for (const instance of gistStarInstances(memories)) {
    const slot = memoryIndexById[instance.memoryId]
    const memory = byId.get(instance.memoryId)
    if (slot === undefined || !memory) continue
    const color = moodColor(memory.emotion.mood)
    stars.push({
      memoryId: instance.memoryId,
      slot,
      color,
      family: hueFamilyOf(color),
      tint: instance.color,
      softness: instance.softness,
      stage: instance.stage,
    })
  }
  return stars
}

// ── heading ────────────────────────────────────────────────────────────────────────────────────

/** Where the inside view looks: yaw about the universe's own up (+z), pitch off the level. */
export interface InnerSkyHeading {
  yaw: number
  pitch: number
}

export function clampPitch(pitch: number): number {
  return Math.max(-INNER_SKY_PITCH_LIMIT, Math.min(INNER_SKY_PITCH_LIMIT, pitch))
}

export function headingForward(heading: InnerSkyHeading, out: Vec3, offset = 0): void {
  const cosPitch = Math.cos(heading.pitch)
  out[offset] = cosPitch * Math.cos(heading.yaw)
  out[offset + 1] = cosPitch * Math.sin(heading.yaw)
  out[offset + 2] = Math.sin(heading.pitch)
}

/** The heading that looks along a direction, its pitch held inside the limit. */
export function headingToward(x: number, y: number, z: number): InnerSkyHeading {
  const length = Math.hypot(x, y, z) || 1
  const flat = Math.hypot(x, y)
  return {
    yaw: flat > 1e-9 ? Math.atan2(y, x) : Math.PI / 2,
    pitch: clampPitch(Math.asin(Math.max(-1, Math.min(1, z / length)))),
  }
}

/** The level heading a crossing hands over to: the travel line's bearing, pitch zero. */
export function levelHeadingFrom(forward: Vec3): InnerSkyHeading {
  const x = forward[0] ?? 0
  const y = forward[1] ?? 0
  return { yaw: Math.hypot(x, y) > 1e-6 ? Math.atan2(y, x) : Math.PI / 2, pitch: 0 }
}

/** Turning left raises the yaw; looking up raises the pitch. */
export function turnHeading(
  heading: InnerSkyHeading,
  deltaYaw: number,
  deltaPitch: number,
): InnerSkyHeading {
  return { yaw: wrapAngle(heading.yaw + deltaYaw), pitch: clampPitch(heading.pitch + deltaPitch) }
}

/**
 * A drag turns the sky under the finger: the stars follow the pointer, so dragging right turns the
 * view left and dragging down looks up. One pixel is one pixel's worth of the vertical field of view.
 */
export function dragTurn(
  heading: InnerSkyHeading,
  deltaXPx: number,
  deltaYPx: number,
  viewportHeightPx: number,
  fovYRadians: number,
): InnerSkyHeading {
  const perPixel = viewportHeightPx > 0 ? fovYRadians / viewportHeightPx : 0
  return turnHeading(heading, deltaXPx * perPixel, deltaYPx * perPixel)
}

/** The turn an arrow key asks for, or null for any other key. */
export function arrowKeyTurn(key: string): readonly [number, number] | null {
  switch (key) {
    case 'ArrowLeft':
      return [INNER_SKY_TURN_STEP, 0]
    case 'ArrowRight':
      return [-INNER_SKY_TURN_STEP, 0]
    case 'ArrowUp':
      return [0, INNER_SKY_TURN_STEP]
    case 'ArrowDown':
      return [0, -INNER_SKY_TURN_STEP]
    default:
      return null
  }
}

/** Ease `current` toward `target` in place, yaw along the shorter way round. */
export function dampHeading(
  current: InnerSkyHeading,
  target: InnerSkyHeading,
  lambda: number,
  delta: number,
): void {
  const k = 1 - Math.exp(-lambda * Math.max(0, delta))
  const yawGap = wrapAngle(target.yaw - current.yaw)
  const pitchGap = target.pitch - current.pitch
  if (Math.abs(yawGap) < 1e-4 && Math.abs(pitchGap) < 1e-4) {
    current.yaw = target.yaw
    current.pitch = target.pitch
    return
  }
  current.yaw = wrapAngle(current.yaw + yawGap * k)
  current.pitch = current.pitch + pitchGap * k
}

// ── the arch ───────────────────────────────────────────────────────────────────────────────────

/** The inside view's frame, as the overlay measures it. */
export interface InnerSkyViewport {
  readonly widthPx: number
  readonly heightPx: number
  readonly fovYRadians: number
}

/**
 * Screen offsets (CSS px from the view centre, +y up) of `count` places on an arch ahead, left end
 * first. The arch bows over the middle of the view and leaves the middle itself open; places are
 * spread evenly and never closer than `GATHER_SLOT_SPACING_PX`, so a crowded colour opens a second,
 * wider arch rather than stacking hit areas.
 */
export function gatherArcSlots(count: number, viewport: InnerSkyViewport): Float32Array {
  const slots = new Float32Array(Math.max(0, count) * 2)
  const shorter = Math.max(1, Math.min(viewport.widthPx, viewport.heightPx))
  const span = Math.PI + 2 * GATHER_ARC_DIP
  const start = Math.PI + GATHER_ARC_DIP
  let placed = 0
  let row = 0
  while (placed < count) {
    const radius = shorter * GATHER_ARC_RADIUS_FRACTION + row * GATHER_ROW_GAP_PX
    // Neighbours are measured by the straight line between them, not along the arch.
    const chord = GATHER_SLOT_SPACING_PX / (2 * radius)
    const capacity = chord >= 1 ? 1 : Math.max(1, Math.floor(span / (2 * Math.asin(chord))))
    const inRow = Math.min(count - placed, capacity)
    for (let k = 0; k < inRow; k++) {
      const angle = start - ((k + 0.5) * span) / inRow
      slots[(placed + k) * 2] = radius * Math.cos(angle)
      slots[(placed + k) * 2 + 1] = radius * Math.sin(angle)
    }
    placed += inRow
    row += 1
  }
  return slots
}

/** The world direction a screen offset from the view centre looks along, at `heading`. */
export function screenOffsetDirection(
  heading: InnerSkyHeading,
  xPx: number,
  yPx: number,
  viewport: InnerSkyViewport,
  out: Vec3,
  offset = 0,
): void {
  const tanY = Math.tan(viewport.fovYRadians / 2)
  const aspect = viewport.heightPx > 0 ? viewport.widthPx / viewport.heightPx : 1
  const nx = viewport.widthPx > 0 ? (xPx / (viewport.widthPx / 2)) * tanY * aspect : 0
  const ny = viewport.heightPx > 0 ? (yPx / (viewport.heightPx / 2)) * tanY : 0
  const f: number[] = [0, 0, 0]
  headingForward(heading, f)
  // right = forward × up(+z); camera up = right × forward — three's lookAt basis with up = +z.
  const right: number[] = [0, 0, 0]
  normalizeInto(right, f[1]!, -f[0]!, 0)
  const ux = right[1]! * f[2]! - right[2]! * f[1]!
  const uy = right[2]! * f[0]! - right[0]! * f[2]!
  const uz = right[0]! * f[1]! - right[1]! * f[0]!
  normalizeInto(
    out,
    f[0]! + right[0]! * nx + ux * ny,
    f[1]! + right[1]! * nx + uy * ny,
    f[2]! + right[2]! * nx + uz * ny,
    offset,
  )
}

/** Signed bearing of a direction off the heading, negative to the left — the arch's seating order. */
export function bearingFromHeading(heading: InnerSkyHeading, x: number, y: number, z: number) {
  const f: number[] = [0, 0, 0]
  headingForward(heading, f)
  const right: number[] = [0, 0, 0]
  normalizeInto(right, f[1]!, -f[0]!, 0)
  return Math.atan2(
    x * right[0]! + y * right[1]! + z * right[2]!,
    x * f[0]! + y * f[1]! + z * f[2]!,
  )
}

// ── the crossing ───────────────────────────────────────────────────────────────────────────────

/** The core glow's light at a crossing depth (0 outside … 1 inside): steady while it is the
 *  entrance, swelling as the camera reaches it, gone once the inner stars have separated. */
export function coreGlowIntensity(depth: number): number {
  const swell = smoothstep(CORE_GLOW_SWELL_FROM, CORE_GLOW_SWELL_TO, depth)
  const fade = 1 - smoothstep(CORE_GLOW_FADE_FROM, 1, depth)
  return (1 + (CORE_GLOW_SWELL - 1) * swell) * fade
}

/** How far the overlapping points have separated: 0 overlapping at the centre, 1 at their places. */
export function innerSkySpread(depth: number): number {
  return smoothstep(INNER_SKY_SPREAD_START, 1, depth)
}

/** Whether the outside universe is drawn at a crossing depth. */
export function outerUniverseVisible(depth: number): boolean {
  return depth < INNER_SKY_OUTER_HIDDEN_DEPTH
}

/** A camera pose as three components each: where it stands, where it looks, which way is up. */
export interface InnerSkyCameraPose {
  readonly position: Float32Array
  readonly forward: Float32Array
  readonly up: Float32Array
}

/**
 * The camera at a crossing depth: it travels the straight line from the outside pose into the
 * centre, eased at both ends, and turns from the travel line to the inside heading only once it is
 * inside the light, so the turn is hidden by the veil. Depth 0 is exactly the outside pose — which is
 * what lets leaving land on the view it entered from.
 */
export function crossingCameraPose(
  start: InnerSkyCameraPose,
  insideForward: Vec3,
  depth: number,
  out: InnerSkyCameraPose,
): void {
  const travel = easeInOutCubic(depth)
  out.position[0] = start.position[0]! * (1 - travel)
  out.position[1] = start.position[1]! * (1 - travel)
  out.position[2] = start.position[2]! * (1 - travel)
  const turn = smoothstep(INNER_SKY_ORIENT_START, 1, depth)
  slerpUnit(
    start.forward[0]!,
    start.forward[1]!,
    start.forward[2]!,
    insideForward[0] ?? 0,
    insideForward[1] ?? 0,
    insideForward[2] ?? 1,
    turn,
    out.forward,
  )
  const ux = start.up[0]! + (UP_X - start.up[0]!) * turn
  const uy = start.up[1]! + (UP_Y - start.up[1]!) * turn
  const uz = start.up[2]! + (UP_Z - start.up[2]!) * turn
  if (!normalizeInto(out.up, ux, uy, uz)) {
    out.up[0] = UP_X
    out.up[1] = UP_Y
    out.up[2] = UP_Z
  }
  // An up parallel to the view would leave lookAt without a horizon; fall back to whichever of the
  // two ups is not.
  const f = out.forward
  const along = Math.abs(f[0]! * out.up[0]! + f[1]! * out.up[1]! + f[2]! * out.up[2]!)
  if (along > 0.999) {
    const startAlong = Math.abs(f[0]! * start.up[0]! + f[1]! * start.up[1]! + f[2]! * start.up[2]!)
    if (startAlong < 0.999) out.up.set(start.up)
    else out.up.set([0, 1, 0])
  }
}

// ── the runtime ────────────────────────────────────────────────────────────────────────────────

/** Where the inner stars are this frame — the buffer the inner-star layer and the hit areas read. */
export interface InnerSkyOutput {
  current: Float32Array
  version: number
}

/**
 * Everything the inner sky carries between frames. Mutated in place by the step below and by the
 * commands after it; owned by the surface that mounts the inner sky and never put in React state.
 */
export interface InnerSkyRuntime {
  /** Crossing depth: 0 outside, 1 inside. Moves linearly in time; the curves above shape it. */
  depth: number
  depthTarget: 0 | 1
  /** Called once when a crossing lands (on 1 inside, on 0 outside). */
  onCrossed: ((depth: 0 | 1) => void) | null
  readonly heading: InnerSkyHeading
  readonly headingTarget: InnerSkyHeading
  /** True from the press until the camera hands in the outside pose the inside heading levels off. */
  headingFromStart: boolean
  count: number
  slots: Int32Array
  /** Per star: how far it has glided onto the arch (0 at its own place, 1 on the arch). */
  gather: Float32Array
  gatherTarget: Uint8Array
  /** Per star: how far it has stepped back (0 at the inner radius, 1 at the recede radius). */
  recede: Float32Array
  recedeTarget: Uint8Array
  /** Per star: its place on the arch, as a unit direction (written when its colour is chosen). */
  gatherDirections: Float32Array
  /** Per star: the direction toward its memory's live position, refreshed every frame. */
  baseDirections: Float32Array
  /** Per star: 1 when its memory had a coordinate this frame. */
  valid: Uint8Array
  readonly output: InnerSkyOutput
}

export function createInnerSkyRuntime(): InnerSkyRuntime {
  return {
    depth: 0,
    depthTarget: 0,
    onCrossed: null,
    heading: { yaw: Math.PI / 2, pitch: 0 },
    headingTarget: { yaw: Math.PI / 2, pitch: 0 },
    headingFromStart: false,
    count: 0,
    slots: new Int32Array(0),
    gather: new Float32Array(0),
    gatherTarget: new Uint8Array(0),
    recede: new Float32Array(0),
    recedeTarget: new Uint8Array(0),
    gatherDirections: new Float32Array(0),
    baseDirections: new Float32Array(0),
    valid: new Uint8Array(0),
    output: { current: new Float32Array(0), version: 0 },
  }
}

/** Re-seat the runtime on a new set of inner stars. Any gathering is released. */
export function setInnerSkyStars(runtime: InnerSkyRuntime, stars: readonly InnerSkyStar[]): void {
  const count = stars.length
  runtime.count = count
  runtime.slots = Int32Array.from(stars, (star) => star.slot)
  runtime.gather = new Float32Array(count)
  runtime.gatherTarget = new Uint8Array(count)
  runtime.recede = new Float32Array(count)
  runtime.recedeTarget = new Uint8Array(count)
  runtime.gatherDirections = new Float32Array(count * 3)
  runtime.baseDirections = new Float32Array(count * 3)
  runtime.valid = new Uint8Array(count)
  runtime.output.current = new Float32Array(count * 3).fill(Number.NaN)
  runtime.output.version += 1
}

/** Listen for crossings landing (1 inside, 0 outside); returns the way to stop listening. */
export function onInnerSkyCrossed(
  runtime: InnerSkyRuntime,
  listener: (depth: 0 | 1) => void,
): () => void {
  runtime.onCrossed = listener
  return () => {
    if (runtime.onCrossed === listener) runtime.onCrossed = null
  }
}

/** Start the crossing into the light. The inside heading levels off from the outside pose. */
export function enterInnerSky(runtime: InnerSkyRuntime): void {
  runtime.depthTarget = 1
  runtime.headingFromStart = true
}

/** Start the crossing back out. Any gathered colour is released on the way. */
export function leaveInnerSky(runtime: InnerSkyRuntime): void {
  runtime.depthTarget = 0
  releaseHueFamily(runtime)
}

/** Step the heading's target; the current heading eases after it (or snaps, under reduced motion). */
export function turnInnerSky(runtime: InnerSkyRuntime, deltaYaw: number, deltaPitch: number) {
  const next = turnHeading(runtime.headingTarget, deltaYaw, deltaPitch)
  runtime.headingTarget.yaw = next.yaw
  runtime.headingTarget.pitch = next.pitch
}

/** A direct turn under the viewer's hand: current and target move together. */
export function dragInnerSky(
  runtime: InnerSkyRuntime,
  deltaXPx: number,
  deltaYPx: number,
  viewport: InnerSkyViewport,
): void {
  const next = dragTurn(
    runtime.headingTarget,
    deltaXPx,
    deltaYPx,
    viewport.heightPx,
    viewport.fovYRadians,
  )
  runtime.headingTarget.yaw = next.yaw
  runtime.headingTarget.pitch = next.pitch
  runtime.heading.yaw = next.yaw
  runtime.heading.pitch = next.pitch
}

/** Turn the view toward one inner star where it is drawn now. */
export function faceInnerStar(runtime: InnerSkyRuntime, index: number): void {
  if (index < 0 || index >= runtime.count) return
  const p = runtime.output.current
  const x = p[index * 3] ?? Number.NaN
  const y = p[index * 3 + 1] ?? Number.NaN
  const z = p[index * 3 + 2] ?? Number.NaN
  if (!Number.isFinite(x + y + z) || Math.hypot(x, y, z) < 1e-6) return
  const next = headingToward(x, y, z)
  runtime.headingTarget.yaw = next.yaw
  runtime.headingTarget.pitch = next.pitch
}

/**
 * Every star's index, left to right around the viewer from where the view is settling: the order a
 * keyboard walks them and the order a colour takes its places on the arch. The sweep starts at
 * `startBearing` (−π: directly behind, so the arch reads strictly left to right; the left edge of the
 * view: the first step lands on a star already in sight) and goes once round. Stars with no
 * coordinate yet come last.
 */
export function innerSkyReadingOrder(runtime: InnerSkyRuntime, startBearing = -Math.PI): number[] {
  const heading = runtime.headingTarget
  const base = runtime.baseDirections
  const turn = Math.PI * 2
  const key = (i: number) => {
    if (!runtime.valid[i]) return Number.POSITIVE_INFINITY
    const bearing = bearingFromHeading(heading, base[i * 3]!, base[i * 3 + 1]!, base[i * 3 + 2]!)
    return (((bearing - startBearing) % turn) + turn) % turn
  }
  return Array.from({ length: runtime.count }, (_, i) => i).sort((a, b) => key(a) - key(b) || a - b)
}

/** The bearing of the view's left edge — where a keyboard sweep starts. */
export function viewLeftBearing(viewport: InnerSkyViewport): number {
  const aspect = viewport.heightPx > 0 ? viewport.widthPx / viewport.heightPx : 1
  return -Math.atan(Math.tan(viewport.fovYRadians / 2) * aspect)
}

/**
 * Gather the stars whose `members[i]` is true onto an arch ahead of where the view is settling, and
 * send every other star a step back along its own direction. Members take the arch's places in the
 * order they already stand left to right, so the glide never crosses itself.
 */
export function gatherHueFamily(
  runtime: InnerSkyRuntime,
  members: readonly boolean[],
  viewport: InnerSkyViewport,
): void {
  const heading = runtime.headingTarget
  const order = innerSkyReadingOrder(runtime).filter((i) => members[i] === true)
  const slots = gatherArcSlots(order.length, viewport)
  order.forEach((index, k) => {
    screenOffsetDirection(
      heading,
      slots[k * 2]!,
      slots[k * 2 + 1]!,
      viewport,
      runtime.gatherDirections,
      index * 3,
    )
  })
  for (let i = 0; i < runtime.count; i++) {
    const member = members[i] === true
    runtime.gatherTarget[i] = member ? 1 : 0
    runtime.recedeTarget[i] = member ? 0 : 1
  }
}

/** Every star back to its own place at the inner radius. */
export function releaseHueFamily(runtime: InnerSkyRuntime): void {
  runtime.gatherTarget.fill(0)
  runtime.recedeTarget.fill(0)
}

/**
 * One frame of the inner sky: advance the crossing, the heading and each star's glide, then write
 * where every inner star is drawn into `runtime.output`. `buffer` is the live layout (stride 3).
 */
export function stepInnerSky(
  runtime: InnerSkyRuntime,
  buffer: Float32Array | null,
  delta: number,
  reducedMotion: boolean,
): void {
  const dt = Math.max(0, delta)
  // With no gist left there is nothing to stand among: the view goes back out on its own.
  if (runtime.count === 0 && runtime.depthTarget === 1) leaveInnerSky(runtime)
  if (runtime.depth !== runtime.depthTarget) {
    runtime.depth = reducedMotion
      ? runtime.depthTarget
      : moveToward(runtime.depth, runtime.depthTarget, dt / INNER_SKY_CROSSING_SECONDS)
    if (runtime.depth === runtime.depthTarget) runtime.onCrossed?.(runtime.depthTarget)
  }

  if (reducedMotion) {
    runtime.heading.yaw = runtime.headingTarget.yaw
    runtime.heading.pitch = runtime.headingTarget.pitch
  } else {
    dampHeading(runtime.heading, runtime.headingTarget, INNER_SKY_TURN_LAMBDA, dt)
  }

  const glide = reducedMotion ? 1 : dt / INNER_SKY_GATHER_SECONDS
  const spread = innerSkySpread(runtime.depth)
  const out = runtime.output.current
  const base = runtime.baseDirections
  const arc = runtime.gatherDirections
  for (let i = 0; i < runtime.count; i++) {
    runtime.gather[i] = moveToward(runtime.gather[i]!, runtime.gatherTarget[i]!, glide)
    runtime.recede[i] = moveToward(runtime.recede[i]!, runtime.recedeTarget[i]!, glide)

    const offset = (runtime.slots[i] ?? -1) * 3
    const o = i * 3
    const inBuffer = buffer !== null && offset >= 0 && offset + 2 < buffer.length
    if (
      !inBuffer ||
      !normalizeInto(base, buffer[offset]!, buffer[offset + 1]!, buffer[offset + 2]!, o)
    ) {
      runtime.valid[i] = 0
      out[o] = Number.NaN
      out[o + 1] = Number.NaN
      out[o + 2] = Number.NaN
      continue
    }
    runtime.valid[i] = 1
    const gathered = smoothstep(0, 1, runtime.gather[i]!)
    slerpUnit(
      base[o]!,
      base[o + 1]!,
      base[o + 2]!,
      arc[o]!,
      arc[o + 1]!,
      arc[o + 2]!,
      gathered,
      out,
      o,
    )
    const stepBack = smoothstep(0, 1, runtime.recede[i]!)
    const radius =
      (INNER_SKY_RADIUS + (INNER_SKY_RECEDE_RADIUS - INNER_SKY_RADIUS) * stepBack) * spread
    out[o] = out[o]! * radius
    out[o + 1] = out[o + 1]! * radius
    out[o + 2] = out[o + 2]! * radius
  }
  runtime.output.version += 1
}

/** Per-frame scratch for the inside heading's forward vector — the frame loop allocates nothing. */
const scratchForward = new Float32Array(3)

/**
 * The camera for this frame, from the outside pose the crossing started at. The first call after a
 * press levels the inside heading off that pose, so the view enters facing the way it travelled.
 */
export function innerSkyCameraPose(
  runtime: InnerSkyRuntime,
  start: InnerSkyCameraPose,
  out: InnerSkyCameraPose,
): void {
  if (runtime.headingFromStart) {
    const level = levelHeadingFrom(start.forward)
    runtime.heading.yaw = level.yaw
    runtime.heading.pitch = level.pitch
    runtime.headingTarget.yaw = level.yaw
    runtime.headingTarget.pitch = level.pitch
    runtime.headingFromStart = false
  }
  headingForward(runtime.heading, scratchForward)
  crossingCameraPose(start, scratchForward, runtime.depth, out)
}

/** Whether star `index` is one of the chosen colour's, on its way to or on the arch. */
export function isGathered(runtime: InnerSkyRuntime, index: number): boolean {
  return runtime.gatherTarget[index] === 1
}
