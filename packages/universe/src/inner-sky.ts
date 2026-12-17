// The inner sky's placement and navigation maths (one-universe prototype, panorama variant).
//
// From outside, every published gist overlaps as one `core-glow` at the universe centre. A press on
// it carries the camera through the light; inside, the viewer stands at the centre (INV-7: the
// centre is the self) and sweeps one continuous horizontal panorama of `inner-star`s — one per
// published gist, each sitting inward along the direction from the centre to its memory's live
// episodic position.
//
// Pure: no three, no DOM, no React. The renderer applies the pose this computes; the bench's DOM
// overlay projects the stars with the same functions, so the hit targets and the drawn stars agree.
// Coordinates are read from the live buffer at the moment they are needed and never kept (VIS-17).
//
// World frame: +z is the universe's own up (the lens's axis), so a heading (yaw) turns about z,
// measured from +x toward +y. A positive yaw change turns LEFT; a negative one turns right.

import { FORCE_SIM_COORDINATE_STRIDE } from '@cosimosi/force-sim'

const DEG = Math.PI / 180
const TAU = Math.PI * 2

// ── tunables ──────────────────────────────────────────────────────────────────────────────────

/** How long the camera takes to travel through the light, either way. */
export const INNER_SKY_CROSSING_SECONDS = 1.2
/** World distance of every inner star from the centre — one shell, so no star reads as nearer. */
export const INNER_STAR_DISTANCE = 4.5
/** Angular radius of an inner star's body seen from the centre; equal for every star. */
export const INNER_STAR_ANGULAR_RADIUS = 4 * DEG
/** World radius of the inner-star body that gives that angular radius at that distance. */
export const INNER_STAR_SIZE = INNER_STAR_DISTANCE * Math.sin(INNER_STAR_ANGULAR_RADIUS)
/** World radius of the core glow's haze. Its bright nucleus is a small share of this. */
export const CORE_GLOW_RADIUS = 12
/**
 * The narrowest horizontal field of view the inside takes. Wide on purpose: the next stars come into
 * view at the frame's edge well before the sweep arrives at them — this variant's early glimpse.
 */
export const INNER_SKY_MIN_HORIZONTAL_FOV = 100 * DEG
/** The widest vertical field of view, so a tall phone frame does not become a fish-eye. */
const INNER_SKY_MAX_VERTICAL_FOV = 100 * DEG
/** The narrowest vertical field of view, for very wide frames. */
const INNER_SKY_MIN_VERTICAL_FOV = 45 * DEG
/**
 * How far the view may tilt off the horizon, either way. Small, so the horizon never leaves the
 * frame; the vertical field of view widens instead when a star sits higher or lower than that reach.
 */
export const INNER_SKY_PITCH_LIMIT = 20 * DEG
/** Room kept between the highest (or lowest) star's rim and the frame edge at full pitch. */
const INNER_SKY_REACH_MARGIN = 3 * DEG
/** A memory this close to the centre has no direction of its own; it takes `FALLBACK_DIRECTION`. */
const DIRECTION_EPSILON = 1e-4
const FALLBACK_DIRECTION: readonly [number, number, number] = [1, 0, 0]

// Sweep feel. Angular speeds are radians per second.
/** Inertia's decay rate after a fling: the share of speed kept after t seconds is e^(-rate·t). */
const SWEEP_FRICTION = 3.2
/** Below this the coasting sweep stops outright instead of creeping. */
const SWEEP_STOP_SPEED = 0.02
/** The fastest fling a release may leave behind (about two turns a second would be disorienting). */
const SWEEP_MAX_FLING = 4
/** Natural frequency of the critically damped turn toward a target heading (quarter turns, focus). */
const SWEEP_SPRING = 6.5
/** A target counts as reached once both the angle and the speed are this small. */
const SWEEP_SETTLE = 1e-3
/** Steady turning speed while an arrow key is held, and how quickly the sweep reaches it. */
const SWEEP_KEY_SPEED = 1.6
const SWEEP_KEY_RESPONSE = 9
/** Under reduced motion each arrow press turns this far at once, with no easing. */
const SWEEP_REDUCED_KEY_STEP = 15 * DEG
/** The longest frame step the sweep integrates in one go; a slower frame is split up. */
const SWEEP_MAX_STEP = 1 / 30
/** How fast a drag's measured speed follows the pointer (per second), for the fling it leaves. */
const SWEEP_VELOCITY_SMOOTHING = 18
/** One quarter turn — what the left and right buttons sweep by. */
export const INNER_SKY_QUARTER_TURN = Math.PI / 2
/**
 * Where a star brought into frame by keyboard focus lands, as a share of the half-width from the
 * centre: off-centre toward the side it came from, so the stars beyond it are still glimpsed.
 */
const FOCUS_LANDING_SHARE = 0.45
/** A focused star counts as in frame while it sits within this share of the half-width. */
const FOCUS_IN_FRAME_SHARE = 0.82
/** How far beyond the frame edge a star still shows as a glimmer at that edge. */
export const INNER_SKY_GLIMPSE_ANGLE = 30 * DEG

// ── angles and directions ─────────────────────────────────────────────────────────────────────

/** An angle folded into (-π, π]. */
export function wrapAngle(angle: number): number {
  let wrapped = angle % TAU
  if (wrapped <= -Math.PI) wrapped += TAU
  else if (wrapped > Math.PI) wrapped -= TAU
  return wrapped
}

/**
 * The unit direction from the universe centre to a node's live position, written into `out`.
 * Returns false when the slot is not in the buffer. A node sitting on the centre has no direction of
 * its own and takes the fixed fallback, so its star stays reachable instead of vanishing.
 */
export function innerStarDirection(
  buffer: Float32Array,
  slot: number,
  out: Float32Array | number[],
): boolean {
  const offset = slot * FORCE_SIM_COORDINATE_STRIDE
  if (slot < 0 || offset + 2 >= buffer.length) return false
  const x = buffer[offset] ?? 0
  const y = buffer[offset + 1] ?? 0
  const z = buffer[offset + 2] ?? 0
  const length = Math.hypot(x, y, z)
  if (!(length > DIRECTION_EPSILON)) {
    out[0] = FALLBACK_DIRECTION[0]
    out[1] = FALLBACK_DIRECTION[1]
    out[2] = FALLBACK_DIRECTION[2]
    return true
  }
  out[0] = x / length
  out[1] = y / length
  out[2] = z / length
  return true
}

/** The heading a unit direction lies at. */
export function directionAzimuth(direction: ArrayLike<number>): number {
  return Math.atan2(direction[1] ?? 0, direction[0] ?? 0)
}

/** How far above (+) or below (−) the horizon a unit direction lies. */
export function directionElevation(direction: ArrayLike<number>): number {
  return Math.asin(Math.max(-1, Math.min(1, direction[2] ?? 0)))
}

/** How far off the horizon the inside view must reach to show every star's rim. */
export function innerSkyReach(elevations: Iterable<number>): number {
  let reach = 0
  for (const elevation of elevations) reach = Math.max(reach, Math.abs(elevation))
  return reach + INNER_STAR_ANGULAR_RADIUS + INNER_SKY_REACH_MARGIN
}

export interface InnerSkyFov {
  /** Vertical field of view, radians — what the camera wears. */
  readonly vertical: number
  /** Half the horizontal field of view, radians. */
  readonly halfHorizontal: number
}

/**
 * The inside field of view for a frame aspect (width / height) and a sky reach. Horizontally it is
 * at least `INNER_SKY_MIN_HORIZONTAL_FOV`; vertically it widens until the reach fits at full pitch,
 * within the vertical bounds.
 */
export function innerSkyFov(aspect: number, reach: number): InnerSkyFov {
  const safeAspect = aspect > 0 && Number.isFinite(aspect) ? aspect : 1
  const fromHorizontal = 2 * Math.atan(Math.tan(INNER_SKY_MIN_HORIZONTAL_FOV / 2) / safeAspect)
  const fromReach = 2 * Math.max(0, reach - INNER_SKY_PITCH_LIMIT)
  const vertical = Math.min(
    INNER_SKY_MAX_VERTICAL_FOV,
    Math.max(INNER_SKY_MIN_VERTICAL_FOV, fromHorizontal, fromReach),
  )
  return { vertical, halfHorizontal: Math.atan(Math.tan(vertical / 2) * safeAspect) }
}

// ── orientation (camera looks down its local −z with local +y up, as three's does) ─────────────

/** A world-space direction for a heading and pitch. */
export function headingForward(yaw: number, pitch: number, out: Float64Array | number[]): void {
  const cosPitch = Math.cos(pitch)
  out[0] = cosPitch * Math.cos(yaw)
  out[1] = cosPitch * Math.sin(yaw)
  out[2] = Math.sin(pitch)
}

/**
 * The camera quaternion (x, y, z, w) that looks along `forward` with `upHint` as the screen's up.
 * `forward` must be unit length and not parallel to `upHint`.
 */
export function lookQuaternion(
  forward: ArrayLike<number>,
  upHint: ArrayLike<number>,
  out: Float64Array | number[],
): void {
  // Camera basis: z points backward (−forward), x right, y up.
  const zx = -(forward[0] ?? 0)
  const zy = -(forward[1] ?? 0)
  const zz = -(forward[2] ?? 0)
  let xx = (upHint[1] ?? 0) * zz - (upHint[2] ?? 0) * zy
  let xy = (upHint[2] ?? 0) * zx - (upHint[0] ?? 0) * zz
  let xz = (upHint[0] ?? 0) * zy - (upHint[1] ?? 0) * zx
  const xLength = Math.hypot(xx, xy, xz) || 1
  xx /= xLength
  xy /= xLength
  xz /= xLength
  const yx = zy * xz - zz * xy
  const yy = zz * xx - zx * xz
  const yz = zx * xy - zy * xx
  // Rotation matrix columns [x y z] → quaternion (Shepperd's method).
  const trace = xx + yy + zz
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1)
    out[3] = 0.25 / s
    out[0] = (yz - zy) * s
    out[1] = (zx - xz) * s
    out[2] = (xy - yx) * s
  } else if (xx > yy && xx > zz) {
    const s = 2 * Math.sqrt(1 + xx - yy - zz)
    out[3] = (yz - zy) / s
    out[0] = 0.25 * s
    out[1] = (yx + xy) / s
    out[2] = (zx + xz) / s
  } else if (yy > zz) {
    const s = 2 * Math.sqrt(1 + yy - xx - zz)
    out[3] = (zx - xz) / s
    out[0] = (yx + xy) / s
    out[1] = 0.25 * s
    out[2] = (zy + yz) / s
  } else {
    const s = 2 * Math.sqrt(1 + zz - xx - yy)
    out[3] = (xy - yx) / s
    out[0] = (zx + xz) / s
    out[1] = (zy + yz) / s
    out[2] = 0.25 * s
  }
}

const WORLD_UP: readonly [number, number, number] = [0, 0, 1]

/** The inside camera's orientation for a heading and pitch: level, with the universe's +z up. */
export function innerSkyQuaternion(yaw: number, pitch: number, out: Float64Array | number[]): void {
  const forward = [0, 0, 0]
  headingForward(yaw, pitch, forward)
  lookQuaternion(forward, WORLD_UP, out)
}

/** Rotate a vector by a unit quaternion (x, y, z, w). */
function rotateByQuaternion(
  q: ArrayLike<number>,
  vx: number,
  vy: number,
  vz: number,
  out: Float64Array | number[],
): void {
  const qx = q[0] ?? 0
  const qy = q[1] ?? 0
  const qz = q[2] ?? 0
  const qw = q[3] ?? 1
  const tx = 2 * (qy * vz - qz * vy)
  const ty = 2 * (qz * vx - qx * vz)
  const tz = 2 * (qx * vy - qy * vx)
  out[0] = vx + qw * tx + (qy * tz - qz * ty)
  out[1] = vy + qw * ty + (qz * tx - qx * tz)
  out[2] = vz + qw * tz + (qx * ty - qy * tx)
}

/**
 * The heading a camera carries into the light: where it was looking, flattened onto the horizon.
 * Looking straight down (or up), it falls back to where the top of the frame pointed.
 */
export function entryYawOf(quaternion: ArrayLike<number>): number {
  const forward = [0, 0, 0]
  rotateByQuaternion(quaternion, 0, 0, -1, forward)
  if (Math.hypot(forward[0] ?? 0, forward[1] ?? 0) > 1e-3) {
    return Math.atan2(forward[1] ?? 0, forward[0] ?? 0)
  }
  const up = [0, 0, 0]
  rotateByQuaternion(quaternion, 0, 1, 0, up)
  // Looking down, the top of the frame is ahead; looking up, it is behind.
  const sign = (forward[2] ?? 0) < 0 ? 1 : -1
  return Math.atan2(sign * (up[1] ?? 0), sign * (up[0] ?? 0))
}

/** Spherical interpolation between two unit quaternions along the shorter arc. */
export function slerpQuaternion(
  a: ArrayLike<number>,
  b: ArrayLike<number>,
  t: number,
  out: Float64Array | number[],
): void {
  let bx = b[0] ?? 0
  let by = b[1] ?? 0
  let bz = b[2] ?? 0
  let bw = b[3] ?? 1
  const ax = a[0] ?? 0
  const ay = a[1] ?? 0
  const az = a[2] ?? 0
  const aw = a[3] ?? 1
  let cos = ax * bx + ay * by + az * bz + aw * bw
  if (cos < 0) {
    cos = -cos
    bx = -bx
    by = -by
    bz = -bz
    bw = -bw
  }
  let wa: number
  let wb: number
  if (cos > 0.9995) {
    wa = 1 - t
    wb = t
  } else {
    const angle = Math.acos(Math.min(1, cos))
    const sin = Math.sin(angle)
    wa = Math.sin((1 - t) * angle) / sin
    wb = Math.sin(t * angle) / sin
  }
  const x = ax * wa + bx * wb
  const y = ay * wa + by * wb
  const z = az * wa + bz * wb
  const w = aw * wa + bw * wb
  const length = Math.hypot(x, y, z, w) || 1
  out[0] = x / length
  out[1] = y / length
  out[2] = z / length
  out[3] = w / length
}

// ── projection (the DOM overlay's half of the agreement with the drawn stars) ──────────────────

/**
 * Where a unit direction lands in a frame of `width` × `height` CSS pixels, for a camera at the
 * centre looking along (yaw, pitch) with vertical field of view `fov`. Writes x, y into `out` and
 * returns whether the direction is in front of the camera (behind it, `out` is meaningless).
 */
export function projectInnerDirection(
  direction: ArrayLike<number>,
  yaw: number,
  pitch: number,
  fov: number,
  width: number,
  height: number,
  out: Float32Array | number[],
): boolean {
  const cosYaw = Math.cos(yaw)
  const sinYaw = Math.sin(yaw)
  const cosPitch = Math.cos(pitch)
  const sinPitch = Math.sin(pitch)
  const dx = direction[0] ?? 0
  const dy = direction[1] ?? 0
  const dz = direction[2] ?? 0
  // Camera basis: forward f, right r = f × up (level), up u = r × f.
  const depth = dx * cosPitch * cosYaw + dy * cosPitch * sinYaw + dz * sinPitch
  const right = dx * sinYaw - dy * cosYaw
  const up = -dx * sinPitch * cosYaw - dy * sinPitch * sinYaw + dz * cosPitch
  if (depth <= 1e-6) return false
  const focal = height / 2 / Math.tan(fov / 2)
  out[0] = width / 2 + (right / depth) * focal
  out[1] = height / 2 - (up / depth) * focal
  return true
}

// ── crossing ──────────────────────────────────────────────────────────────────────────────────

/** Ease in and out of the crossing (cubic). */
export function crossingEase(t: number): number {
  const clamped = Math.min(1, Math.max(0, t))
  return clamped < 0.5 ? 4 * clamped ** 3 : 1 - (-2 * clamped + 2) ** 3 / 2
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/**
 * How far the inner stars have spread from the centre toward their shell, for an eased crossing
 * `e` (0 outside, 1 inside). They separate only once the camera is deep in the light.
 */
export function innerStarSpread(e: number): number {
  return smoothstep(0.55, 1, e)
}

/** How lit the inner stars are for an eased crossing `e`. Dark outside, so they never compete with the glow. */
export function innerStarFade(e: number): number {
  return smoothstep(0.6, 0.95, e)
}

/** How lit the core glow is for an eased crossing `e`: whole outside, gone once the viewer stands inside it. */
export function coreGlowFade(e: number): number {
  return 1 - smoothstep(0.8, 1, e)
}

/** A camera pose in plain numbers, so this module stays free of three. */
export interface InnerSkyCameraPose {
  readonly position: Float64Array
  /** Unit quaternion x, y, z, w. */
  readonly quaternion: Float64Array
  /** The camera's up vector — what orbit-style controls rotate about. Rendering ignores it. */
  readonly up: Float64Array
  /** Vertical field of view, radians. */
  fov: number
}

export function createInnerSkyCameraPose(): InnerSkyCameraPose {
  return {
    position: new Float64Array(3),
    quaternion: new Float64Array([0, 0, 0, 1]),
    up: new Float64Array([0, 1, 0]),
    fov: 0,
  }
}

export function copyInnerSkyCameraPose(from: InnerSkyCameraPose, to: InnerSkyCameraPose): void {
  to.position.set(from.position)
  to.quaternion.set(from.quaternion)
  to.up.set(from.up)
  to.fov = from.fov
}

const scratchQuaternion = new Float64Array(4)

/**
 * The pose `e` of the way through the light (0 outside, 1 inside). The camera travels straight to
 * the centre. Its heading unwinds from wherever the sweep left it back to the entry heading on the
 * way out — a turn about the universe's up, never a roll — while the orientation blends into the
 * outside one.
 */
export function crossingPose(
  outside: InnerSkyCameraPose,
  entryYaw: number,
  sweepYaw: number,
  sweepPitch: number,
  insideFov: number,
  e: number,
  out: InnerSkyCameraPose,
): void {
  const toCentre = 1 - e
  out.position[0] = (outside.position[0] ?? 0) * toCentre
  out.position[1] = (outside.position[1] ?? 0) * toCentre
  out.position[2] = (outside.position[2] ?? 0) * toCentre
  const yaw = entryYaw + wrapAngle(sweepYaw - entryYaw) * e
  innerSkyQuaternion(yaw, sweepPitch * e, scratchQuaternion)
  slerpQuaternion(outside.quaternion, scratchQuaternion, e, out.quaternion)
  out.fov = outside.fov + (insideFov - outside.fov) * e
  if (e >= 1) {
    out.up[0] = WORLD_UP[0]
    out.up[1] = WORLD_UP[1]
    out.up[2] = WORLD_UP[2]
  } else {
    out.up.set(outside.up)
  }
}

// ── the sweep ─────────────────────────────────────────────────────────────────────────────────

/** The heading the inside view is turning through. Mutated in place; it runs every frame. */
export interface InnerSkySweep {
  /** Unbounded heading, radians: it keeps counting past a full turn so a target never wraps. */
  yaw: number
  pitch: number
  /** Angular speed of the heading, radians per second. */
  velocity: number
  /** A heading the sweep eases toward (a quarter turn, a focused star), or null to coast. */
  target: number | null
  /** A pitch the sweep eases toward alongside `target`, or null to hold the pitch. */
  pitchTarget: number | null
  /** Angular speed of the pitch while it eases toward `pitchTarget`. */
  pitchVelocity: number
  /** −1 (right), 0 or +1 (left) while an arrow key is held. */
  held: number
  /** True while a pointer is turning the sky by hand: no inertia, no spring, the hand rules. */
  dragging: boolean
}

export function createInnerSkySweep(yaw = 0, pitch = 0): InnerSkySweep {
  return {
    yaw,
    pitch,
    velocity: 0,
    target: null,
    pitchTarget: null,
    pitchVelocity: 0,
    held: 0,
    dragging: false,
  }
}

function clampPitch(pitch: number): number {
  return Math.min(INNER_SKY_PITCH_LIMIT, Math.max(-INNER_SKY_PITCH_LIMIT, pitch))
}

/** Bring the sweep to rest where it is. */
export function stopInnerSkySweep(sweep: InnerSkySweep): void {
  sweep.velocity = 0
  sweep.target = null
  sweep.pitchTarget = null
  sweep.pitchVelocity = 0
  sweep.held = 0
  sweep.dragging = false
}

/**
 * A pointer moved the sky by (`dYaw`, `dPitch`) over `dt` seconds. The heading follows the hand
 * exactly; the speed is measured so a release can leave inertia behind.
 */
export function dragInnerSkySweep(
  sweep: InnerSkySweep,
  dYaw: number,
  dPitch: number,
  dt: number,
): void {
  sweep.dragging = true
  sweep.target = null
  sweep.pitchTarget = null
  sweep.yaw += dYaw
  sweep.pitch = clampPitch(sweep.pitch + dPitch)
  if (dt > 0) {
    const measured = dYaw / dt
    const follow = 1 - Math.exp(-SWEEP_VELOCITY_SMOOTHING * dt)
    sweep.velocity += (measured - sweep.velocity) * follow
  }
}

/** The hand let go: the sweep coasts on, gently — or stops at once under reduced motion. */
export function releaseInnerSkySweep(sweep: InnerSkySweep, reducedMotion: boolean): void {
  sweep.dragging = false
  sweep.velocity = reducedMotion
    ? 0
    : Math.min(SWEEP_MAX_FLING, Math.max(-SWEEP_MAX_FLING, sweep.velocity))
}

/**
 * Turn by `delta` from wherever the sweep is heading — never snapped to a grid of headings. Repeated
 * presses accumulate onto the pending target. Under reduced motion the turn lands at once.
 */
export function turnInnerSkySweep(
  sweep: InnerSkySweep,
  delta: number,
  reducedMotion: boolean,
): void {
  sweep.dragging = false
  sweep.held = 0
  if (reducedMotion) {
    sweep.yaw = (sweep.target ?? sweep.yaw) + delta
    sweep.target = null
    sweep.velocity = 0
    return
  }
  sweep.target = (sweep.target ?? sweep.yaw) + delta
}

/**
 * An arrow key went down (`direction` ±1, +1 turning left) or up (0). Held, the sweep turns at a
 * steady speed; released, it coasts to rest. Under reduced motion each press is one fixed step.
 */
export function holdInnerSkySweep(
  sweep: InnerSkySweep,
  direction: number,
  reducedMotion: boolean,
): void {
  if (reducedMotion) {
    sweep.held = 0
    if (direction !== 0) turnInnerSkySweep(sweep, direction * SWEEP_REDUCED_KEY_STEP, true)
    return
  }
  sweep.held = Math.sign(direction)
  if (sweep.held !== 0) {
    sweep.target = null
    sweep.pitchTarget = null
  }
}

/** Ease toward `heading` (unbounded) and `pitch`, landing at once under reduced motion. */
export function aimInnerSkySweep(
  sweep: InnerSkySweep,
  heading: number,
  pitch: number | null,
  reducedMotion: boolean,
): void {
  sweep.dragging = false
  sweep.held = 0
  const clampedPitch = pitch === null ? null : clampPitch(pitch)
  if (reducedMotion) {
    sweep.yaw = heading
    if (clampedPitch !== null) sweep.pitch = clampedPitch
    sweep.target = null
    sweep.pitchTarget = null
    sweep.velocity = 0
    return
  }
  sweep.target = heading
  sweep.pitchTarget = clampedPitch
}

function stepSpring(value: number, speed: number, goal: number, dt: number): [number, number] {
  // Semi-implicit Euler on a critically damped spring: no overshoot, continuous speed.
  const acceleration = SWEEP_SPRING * SWEEP_SPRING * (goal - value) - 2 * SWEEP_SPRING * speed
  const nextSpeed = speed + acceleration * dt
  return [value + nextSpeed * dt, nextSpeed]
}

/** Advance the sweep by `dt` seconds. Returns whether the heading or pitch moved. */
export function stepInnerSkySweep(sweep: InnerSkySweep, dt: number): boolean {
  if (!(dt > 0)) return false
  const startYaw = sweep.yaw
  const startPitch = sweep.pitch
  let remaining = Math.min(dt, 0.25)
  while (remaining > 1e-9) {
    const step = Math.min(remaining, SWEEP_MAX_STEP)
    remaining -= step
    if (sweep.dragging) break
    if (sweep.target !== null) {
      const [yaw, velocity] = stepSpring(sweep.yaw, sweep.velocity, sweep.target, step)
      sweep.yaw = yaw
      sweep.velocity = velocity
      if (Math.abs(sweep.target - sweep.yaw) < SWEEP_SETTLE && Math.abs(velocity) < SWEEP_SETTLE) {
        sweep.yaw = sweep.target
        sweep.target = null
        sweep.velocity = 0
      }
    } else if (sweep.held !== 0) {
      const follow = 1 - Math.exp(-SWEEP_KEY_RESPONSE * step)
      sweep.velocity += (sweep.held * SWEEP_KEY_SPEED - sweep.velocity) * follow
      sweep.yaw += sweep.velocity * step
    } else if (sweep.velocity !== 0) {
      sweep.yaw += sweep.velocity * step
      sweep.velocity *= Math.exp(-SWEEP_FRICTION * step)
      if (Math.abs(sweep.velocity) < SWEEP_STOP_SPEED) sweep.velocity = 0
    }
    if (sweep.pitchTarget !== null) {
      const [pitch, speed] = stepSpring(sweep.pitch, sweep.pitchVelocity, sweep.pitchTarget, step)
      sweep.pitch = clampPitch(pitch)
      sweep.pitchVelocity = speed
      if (
        Math.abs(sweep.pitchTarget - sweep.pitch) < SWEEP_SETTLE &&
        Math.abs(speed) < SWEEP_SETTLE
      ) {
        sweep.pitch = sweep.pitchTarget
        sweep.pitchTarget = null
        sweep.pitchVelocity = 0
      }
    } else {
      sweep.pitchVelocity = 0
    }
  }
  return sweep.yaw !== startYaw || sweep.pitch !== startPitch
}

/** Whether the sweep is still moving on its own (inertia, a held key or an eased turn). */
export function isInnerSkySweepMoving(sweep: InnerSkySweep): boolean {
  return (
    !sweep.dragging &&
    (sweep.velocity !== 0 ||
      sweep.target !== null ||
      sweep.pitchTarget !== null ||
      sweep.held !== 0)
  )
}

/**
 * The unbounded heading that brings a star at `starYaw` into frame from `yaw`, or null when it is
 * already comfortably in frame. It lands off-centre on the side it came in from, so the stars beyond
 * it stay glimpsed at the edge.
 */
export function keepInFrameHeading(
  yaw: number,
  starYaw: number,
  halfHorizontal: number,
): number | null {
  const offset = wrapAngle(starYaw - yaw)
  if (Math.abs(offset) <= halfHorizontal * FOCUS_IN_FRAME_SHARE) return null
  const landing = Math.sign(offset) * halfHorizontal * FOCUS_LANDING_SHARE
  return yaw + offset - landing
}

/** The pitch that keeps a star at `elevation` in frame, or null when no tilt is needed. */
export function keepInFramePitch(
  pitch: number,
  elevation: number,
  halfVertical: number,
): number | null {
  const margin = INNER_STAR_ANGULAR_RADIUS + INNER_SKY_REACH_MARGIN
  const top = pitch + halfVertical - margin
  const bottom = pitch - halfVertical + margin
  if (elevation <= top && elevation >= bottom) return null
  return clampPitch(
    elevation > top ? elevation - halfVertical + margin : elevation + halfVertical - margin,
  )
}

/** The four quarters a heading is named by, relative to the heading at entry. */
export const INNER_SKY_QUARTERS = ['front', 'right', 'back', 'left'] as const
export type InnerSkyQuarter = (typeof INNER_SKY_QUARTERS)[number]

/** The quarter (front, right, back, left) nearest to `yaw`, relative to the entry heading. */
export function headingQuarter(yaw: number, entryYaw: number): InnerSkyQuarter {
  const relative = wrapAngle(yaw - entryYaw)
  // Positive is a left turn: +90° is the left quarter, −90° the right.
  const index = Math.round(-relative / INNER_SKY_QUARTER_TURN)
  return INNER_SKY_QUARTERS[((index % 4) + 4) % 4]
}

/**
 * The order the stars are met in a rightward sweep that starts at `startYaw` (the entry view's left
 * edge): the keyboard's tab order. Ties keep their input order.
 */
export function innerSkySweepOrder(azimuths: readonly number[], startYaw: number): number[] {
  const travelled = azimuths.map((azimuth) => {
    // A rightward sweep lowers the heading, so the distance travelled is start − azimuth, in [0, 2π).
    const distance = (startYaw - azimuth) % TAU
    return distance < 0 ? distance + TAU : distance
  })
  return azimuths
    .map((_, i) => i)
    .sort((a, b) => (travelled[a] ?? 0) - (travelled[b] ?? 0) || a - b)
}

/**
 * Which edge a star beyond the frame glimmers at and how brightly: +1 the left edge, −1 the right,
 * 0 when it is in frame or too far round to show. `strength` falls from 1 at the edge to 0 at the
 * end of the glimpse window.
 */
export function glimpseAt(
  yaw: number,
  starYaw: number,
  halfHorizontal: number,
): { readonly side: number; readonly strength: number } {
  const offset = wrapAngle(starYaw - yaw)
  const beyond = Math.abs(offset) - halfHorizontal
  if (beyond <= 0 || beyond >= INNER_SKY_GLIMPSE_ANGLE) return NO_GLIMPSE
  return { side: Math.sign(offset), strength: 1 - beyond / INNER_SKY_GLIMPSE_ANGLE }
}

const NO_GLIMPSE = { side: 0, strength: 0 } as const

/**
 * Push apart the active hit targets (xy pairs, stride 2) until no two centres are closer than
 * `minGap`, a few relaxation passes at most. Each overlapping pair moves apart symmetrically along
 * the line between them; a coincident pair splits sideways, lower index to the left.
 */
export function separateHitTargets(
  points: Float32Array,
  active: Uint8Array,
  count: number,
  minGap: number,
  passes = 4,
): void {
  for (let pass = 0; pass < passes; pass++) {
    let moved = false
    for (let i = 0; i < count; i++) {
      if (!active[i]) continue
      for (let j = i + 1; j < count; j++) {
        if (!active[j]) continue
        let dx = (points[j * 2] ?? 0) - (points[i * 2] ?? 0)
        let dy = (points[j * 2 + 1] ?? 0) - (points[i * 2 + 1] ?? 0)
        let distance = Math.hypot(dx, dy)
        if (distance >= minGap) continue
        if (distance < 1e-3) {
          dx = 1
          dy = 0
          distance = 1
        }
        const push = (minGap - distance) / 2
        const ux = dx / distance
        const uy = dy / distance
        points[i * 2] = (points[i * 2] ?? 0) - ux * push
        points[i * 2 + 1] = (points[i * 2 + 1] ?? 0) - uy * push
        points[j * 2] = (points[j * 2] ?? 0) + ux * push
        points[j * 2 + 1] = (points[j * 2 + 1] ?? 0) + uy * push
        moved = true
      }
    }
    if (!moved) return
  }
}

/**
 * Which side of its star each label sits on: 1 below, −1 above. A label whose neighbour to the left
 * sits close enough that their labels would collide flips above, so a crowded row alternates.
 */
export function labelSides(
  points: Float32Array,
  active: Uint8Array,
  count: number,
  labelWidth: number,
  labelHeight: number,
  out: Int8Array,
): void {
  const order: number[] = []
  for (let i = 0; i < count; i++) {
    out[i] = 1
    if (active[i]) order.push(i)
  }
  order.sort((a, b) => (points[a * 2] ?? 0) - (points[b * 2] ?? 0))
  for (let k = 1; k < order.length; k++) {
    const current = order[k] as number
    for (let back = k - 1; back >= 0; back--) {
      const previous = order[back] as number
      const dx = (points[current * 2] ?? 0) - (points[previous * 2] ?? 0)
      if (dx >= labelWidth) break
      const dy = Math.abs((points[current * 2 + 1] ?? 0) - (points[previous * 2 + 1] ?? 0))
      if (dy < labelHeight * 2 && out[previous] === out[current]) {
        out[current] = -(out[previous] ?? 1) as 1 | -1
        break
      }
    }
  }
}

// ── the navigator: one object the camera rig, the layers and the overlay all read ──────────────

export type InnerSkyPhase = 'outside' | 'entering' | 'inside' | 'leaving'

export interface InnerSkyNavigator {
  phase: InnerSkyPhase
  /** Linear crossing progress, 0 outside to 1 inside. */
  progress: number
  /** The crossing progress eased — what poses, spreads and fades read. */
  eased: number
  /** Moves every frame the crossing changes, so instanced layers know to recompose. */
  revision: number
  /** The outside pose the viewer entered from, held until the way back has landed on it. */
  readonly outside: InnerSkyCameraPose
  hasOutside: boolean
  entryYaw: number
  /** How far off the horizon the current sky reaches (see `innerSkyReach`). */
  reach: number
  /** The inside field of view the last frame wore. */
  fov: InnerSkyFov
  readonly sweep: InnerSkySweep
  /** Cut instead of travelling. Latched at the request, so a crossing never changes its mind. */
  cut: boolean
}

export function createInnerSkyNavigator(): InnerSkyNavigator {
  return {
    phase: 'outside',
    progress: 0,
    eased: 0,
    revision: 0,
    outside: createInnerSkyCameraPose(),
    hasOutside: false,
    entryYaw: 0,
    reach: 0,
    fov: { vertical: INNER_SKY_MIN_VERTICAL_FOV, halfHorizontal: INNER_SKY_MIN_HORIZONTAL_FOV / 2 },
    sweep: createInnerSkySweep(),
    cut: false,
  }
}

/** Start through the light. `reach` is the current sky's (see `innerSkyReach`). */
export function enterInnerSky(
  navigator: InnerSkyNavigator,
  reach: number,
  reducedMotion: boolean,
): boolean {
  if (navigator.phase !== 'outside') return false
  navigator.phase = 'entering'
  navigator.hasOutside = false
  navigator.reach = reach
  navigator.cut = reducedMotion
  return true
}

/** Start back out to the outside view the viewer entered from. */
export function leaveInnerSky(navigator: InnerSkyNavigator, reducedMotion: boolean): boolean {
  if (navigator.phase !== 'inside' && navigator.phase !== 'entering') return false
  if (!navigator.hasOutside) {
    // Asked back before the first crossing frame read the camera: nothing has moved yet.
    navigator.phase = 'outside'
    return true
  }
  navigator.phase = 'leaving'
  navigator.cut = reducedMotion
  stopInnerSkySweep(navigator.sweep)
  return true
}

/**
 * One frame. `camera` holds the pose the camera stands in and receives the pose to take; `aspect`
 * is the frame's. Returns whether the navigator drives the camera this frame — outside, the outside
 * controls own it.
 */
export function stepInnerSkyNavigator(
  navigator: InnerSkyNavigator,
  dt: number,
  camera: InnerSkyCameraPose,
  aspect: number,
): boolean {
  if (navigator.phase === 'outside') return false
  navigator.fov = innerSkyFov(aspect, navigator.reach)

  if (navigator.phase === 'entering') {
    if (!navigator.hasOutside) {
      copyInnerSkyCameraPose(camera, navigator.outside)
      navigator.hasOutside = true
      navigator.entryYaw = entryYawOf(camera.quaternion)
      const sweep = navigator.sweep
      stopInnerSkySweep(sweep)
      sweep.yaw = navigator.entryYaw
      sweep.pitch = 0
      navigator.progress = 0
    }
    navigator.progress = navigator.cut
      ? 1
      : Math.min(1, navigator.progress + dt / INNER_SKY_CROSSING_SECONDS)
    if (navigator.progress >= 1) navigator.phase = 'inside'
  } else if (navigator.phase === 'leaving') {
    navigator.progress = navigator.cut
      ? 0
      : Math.max(0, navigator.progress - dt / INNER_SKY_CROSSING_SECONDS)
  } else {
    stepInnerSkySweep(navigator.sweep, dt)
  }

  const eased = crossingEase(navigator.progress)
  if (eased !== navigator.eased) navigator.revision++
  navigator.eased = eased

  if (navigator.phase === 'leaving' && navigator.progress <= 0) {
    copyInnerSkyCameraPose(navigator.outside, camera)
    navigator.phase = 'outside'
    navigator.hasOutside = false
    navigator.revision++
    return true
  }
  crossingPose(
    navigator.outside,
    navigator.entryYaw,
    navigator.sweep.yaw,
    navigator.sweep.pitch,
    navigator.fov.vertical,
    eased,
    camera,
  )
  return true
}
