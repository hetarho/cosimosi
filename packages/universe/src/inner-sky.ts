import { hexToLinearRgb } from '@cosimosi/color'
import { moodColor } from '@cosimosi/emotion'
import type { EpisodicMemory } from '@cosimosi/memory'

import { gistNodeId } from './gist-star-channels.ts'

// The inner sky (proposed UL-25 `inner-sky`): the first-person view from the centre of the universe,
// where each memory with a published gist shows as one star. Everything here is pure maths over the
// live coordinate buffer and a heading — no `three`, no React, no DOM — so the renderer, the camera
// rig and the bench's DOM chrome all read the same answer.
//
// Axes: the universe's own up is +z ([V9]), so a heading is a yaw about +z measured from +x, and a
// pitch is the rise off the flat. Turning RIGHT lowers the yaw: a viewer facing +x with +z up has −y
// on their right hand.
//
// What the inner sky must never do (the one-universe ideation): give a gist a second weight. A star's
// place is its memory's own direction from the centre, its size and light are the same as every other
// star's, and nothing here reads strength, recall or stage.

const TAU = Math.PI * 2

/** One star of the inner sky: a memory whose current gist is published. */
export interface InnerSkyInstance {
  readonly memoryId: string
  /** The gist selection id ([R8]) — the inner star and the old gist body name the same read. */
  readonly nodeId: string
  /** Emotion colour, linear RGB 0..1, through the single palette seam ([M3][I3]). */
  readonly color: readonly [number, number, number]
}

/** One star per memory whose gist is published (stage ≥ 1), in the memories' own order. */
export function innerSkyInstances(
  memories: readonly EpisodicMemory[],
): readonly InnerSkyInstance[] {
  const instances: InnerSkyInstance[] = []
  for (const memory of memories) {
    if (!Number.isFinite(memory.semanticStage) || Math.floor(memory.semanticStage) < 1) continue
    instances.push({
      memoryId: memory.id,
      nodeId: gistNodeId(memory.id),
      color: hexToLinearRgb(moodColor(memory.emotion.mood)),
    })
  }
  return instances
}

/**
 * The one colour of the light at the centre, where every published gist overlaps: the mean of their
 * colours, lifted so its brightest channel is 1. Lifting keeps the light's amplitude the same however
 * many gists it holds — a fuller universe reads as a differently tinted light, never a brighter one.
 * Null with no gist: there is no light to tint.
 */
export function gistGlowTint(
  instances: readonly InnerSkyInstance[],
): readonly [number, number, number] | null {
  if (instances.length === 0) return null
  let r = 0
  let g = 0
  let b = 0
  for (const { color } of instances) {
    r += color[0]
    g += color[1]
    b += color[2]
  }
  const peak = Math.max(r, g, b)
  if (peak <= 0) return [1, 1, 1]
  return [r / peak, g / peak, b / peak]
}

/**
 * A memory sitting exactly at the centre has no direction of its own. It takes the +x horizon
 * instead of vanishing, so it stays a reachable star. The seeded layout never puts a memory there in
 * practice (a memory sits at its neurons' centroid), but the inner sky must not lose one if it does.
 */
const CENTRED_DIRECTION: readonly [number, number, number] = [1, 0, 0]
/** Below this distance from the centre a memory counts as sitting at the centre, world units. */
const CENTRED_EPSILON = 1e-4

/**
 * Write the unit direction from `centre` to the memory at `slot` of the live buffer into `out` at
 * `offset`. False when the slot has no coordinate yet — that star waits rather than sitting at the
 * centre. Read per frame, so a direction follows the layout and holds still while it does.
 */
export function innerSkyDirection(
  buffer: Float32Array,
  slot: number | undefined,
  centre: readonly [number, number, number],
  out: Float32Array,
  offset = 0,
): boolean {
  if (slot === undefined || slot < 0) return false
  const at = slot * 3
  if (at + 2 >= buffer.length) return false
  const dx = (buffer[at] ?? 0) - centre[0]
  const dy = (buffer[at + 1] ?? 0) - centre[1]
  const dz = (buffer[at + 2] ?? 0) - centre[2]
  const length = Math.hypot(dx, dy, dz)
  if (!(length > CENTRED_EPSILON)) {
    out[offset] = CENTRED_DIRECTION[0]
    out[offset + 1] = CENTRED_DIRECTION[1]
    out[offset + 2] = CENTRED_DIRECTION[2]
    return true
  }
  out[offset] = dx / length
  out[offset + 1] = dy / length
  out[offset + 2] = dz / length
  return true
}

/**
 * How far from the centre every inner star stands, world units. One distance for all of them: a star
 * that stood nearer would read as weightier, and a gist adds no second weight to the sky.
 */
export const INNER_SKY_RADIUS = 30

/**
 * Where an inner star stands at this crossing progress: along its memory's own direction, parted out
 * from the centre to `INNER_SKY_RADIUS` as the viewer arrives. Written into `out`; false while its
 * memory has no coordinate.
 */
export function innerSkyPoint(
  buffer: Float32Array,
  slot: number | undefined,
  centre: readonly [number, number, number],
  progress: number,
  out: Float32Array,
): boolean {
  if (!innerSkyDirection(buffer, slot, centre, out)) return false
  const reach = INNER_SKY_RADIUS * innerSkySpread(progress)
  out[0] = centre[0] + (out[0] ?? 0) * reach
  out[1] = centre[1] + (out[1] ?? 0) * reach
  out[2] = centre[2] + (out[2] ?? 0) * reach
  return true
}

/** Yaw of a direction about +z, from +x, in (−π, π]. */
export function azimuthOf(x: number, y: number): number {
  return Math.atan2(y, x)
}

/** Rise of a unit direction off the flat, in [−π/2, π/2]. */
export function elevationOf(z: number): number {
  return Math.asin(Math.min(1, Math.max(-1, z)))
}

/** An angle folded into (−π, π]. */
export function wrapAngle(angle: number): number {
  let a = angle % TAU
  if (a <= -Math.PI) a += TAU
  else if (a > Math.PI) a -= TAU
  return a
}

/** How far to the RIGHT of `heading` a direction at `azimuth` sits, in (−π, π]; negative is left. */
export function rightwardOf(azimuth: number, heading: number): number {
  return wrapAngle(heading - azimuth)
}

/**
 * The order a sweep meets the stars in: the star nearest the home heading first, then on to the right
 * all the way round. Ties keep input order, so the order is stable for a stable layout. This is the
 * keyboard's order through the stars.
 */
export function innerSkySweepOrder(azimuths: ArrayLike<number>, home: number): number[] {
  const count = azimuths.length
  if (count === 0) return []
  const around = (i: number) => {
    const right = rightwardOf(azimuths[i] ?? 0, home)
    return right < 0 ? right + TAU : right
  }
  let start = 0
  let nearest = Number.POSITIVE_INFINITY
  for (let i = 0; i < count; i++) {
    const distance = Math.abs(rightwardOf(azimuths[i] ?? 0, home))
    if (distance < nearest) {
      nearest = distance
      start = i
    }
  }
  const origin = around(start)
  const key = (i: number) => (around(i) - origin + TAU) % TAU
  return Array.from({ length: count }, (_, i) => i).sort((a, b) => key(a) - key(b) || a - b)
}

/** The yaw equal to `home` that lies nearest `yaw`: the return by the shorter way round. */
export function homeYawNear(yaw: number, home: number): number {
  return yaw + wrapAngle(home - yaw)
}

/** What one previous/next direction press turns by. */
export const INNER_SKY_QUARTER_TURN = Math.PI / 2

/** The yaw a quarter turn to one side reaches. */
export function quarterTurnYaw(yaw: number, toward: 'left' | 'right'): number {
  return toward === 'left' ? yaw + INNER_SKY_QUARTER_TURN : yaw - INNER_SKY_QUARTER_TURN
}

/** How near the home heading still counts as at home, radians (about one degree). */
export const INNER_SKY_HOME_TOLERANCE = 0.018

/** Whether the view has left the heading it entered on — what shows the single way back. */
export function isAwayFromHome(yaw: number, pitch: number, home: number): boolean {
  return (
    Math.abs(wrapAngle(yaw - home)) > INNER_SKY_HOME_TOLERANCE ||
    Math.abs(pitch) > INNER_SKY_HOME_TOLERANCE
  )
}

/**
 * Where a heading sits on the horizon strip, 0 at its left end to 1 at its right: home is always the
 * middle and the strip's seam is home's opposite. So the way back home by the shorter way round is
 * always a straight slide toward the middle, and never crosses the seam.
 */
export function stripFraction(azimuth: number, home: number): number {
  return 0.5 + rightwardOf(azimuth, home) / TAU
}

/**
 * The current view's window on the strip as up to two segments (`out`: start0, end0, start1, end1 as
 * strip fractions). A window across the seam splits into a piece at each end; an unsplit window
 * leaves the second segment empty (start1 = end1 = 0). Returns how many segments it wrote.
 */
export function stripWindowSegments(
  yaw: number,
  home: number,
  horizontalFov: number,
  out: Float32Array,
): 1 | 2 {
  const centre = stripFraction(yaw, home)
  const half = Math.min(0.5, horizontalFov / TAU / 2)
  const start = centre - half
  const end = centre + half
  if (start < 0) {
    out[0] = 0
    out[1] = end
    out[2] = start + 1
    out[3] = 1
    return 2
  }
  if (end > 1) {
    out[0] = start
    out[1] = 1
    out[2] = 0
    out[3] = end - 1
    return 2
  }
  out[0] = start
  out[1] = end
  out[2] = 0
  out[3] = 0
  return 1
}

/** The horizontal field of view a vertical one gives at an aspect (width / height), radians. */
export function horizontalFovOf(verticalFovDegrees: number, aspect: number): number {
  return 2 * Math.atan(Math.tan((verticalFovDegrees * Math.PI) / 360) * aspect)
}

/** The narrowest horizontal view the inner sky aims for, degrees: enough sky to sweep across. */
export const INNER_SKY_MIN_HORIZONTAL_FOV = 64
/** The widest vertical view it allows to get there, degrees: past this a tall phone distorts. */
export const INNER_SKY_MAX_VERTICAL_FOV = 80

/**
 * The vertical field of view inside, degrees. A tall screen would otherwise see a slot of sky a
 * third as wide as a desktop's, so the view widens until the horizontal reaches
 * `INNER_SKY_MIN_HORIZONTAL_FOV` — never narrower than the outside view, never past the cap.
 */
export function innerSkyFov(aspect: number, outsideFov: number): number {
  if (!(aspect > 0)) return outsideFov
  const needed =
    (2 * Math.atan(Math.tan((INNER_SKY_MIN_HORIZONTAL_FOV * Math.PI) / 360) / aspect) * 180) /
    Math.PI
  return Math.min(INNER_SKY_MAX_VERTICAL_FOV, Math.max(outsideFov, needed))
}

/** The smallest pitch allowance the inside view keeps, radians (12°): only a small look up or down. */
export const INNER_SKY_PITCH_FLOOR = (12 * Math.PI) / 180
/** The largest it ever grows to, radians (35°). */
export const INNER_SKY_PITCH_CEILING = (35 * Math.PI) / 180
/** Room left between the highest star and the frame's edge once tilted to it, radians (6°). */
export const INNER_SKY_PITCH_MARGIN = (6 * Math.PI) / 180

/**
 * How far the inside view may tilt. Small by default; it grows only as far as the most raised (or
 * sunk) star needs to come inside the frame, so every star stays reachable without making the pitch
 * a second free axis.
 */
export function innerSkyPitchLimit(maxAbsElevation: number, verticalFov: number): number {
  const need = maxAbsElevation - verticalFov / 2 + INNER_SKY_PITCH_MARGIN
  return Math.min(INNER_SKY_PITCH_CEILING, Math.max(INNER_SKY_PITCH_FLOOR, need))
}

/** Share of the half-view a focused star is kept inside, so it never sits right at an edge. */
export const INNER_SKY_SAFE_SHARE = 0.7

/**
 * The smallest turn that brings a direction inside the safe part of the view. A direction already
 * inside leaves the look as it is, so moving focus between neighbours in view turns nothing.
 * The offsets are angular, which is exact at the view's middle and close enough at a small pitch.
 */
export function framingLook(
  look: { readonly yaw: number; readonly pitch: number },
  azimuth: number,
  elevation: number,
  safeHalfWidth: number,
  safeHalfHeight: number,
  pitchLimit: number,
): { yaw: number; pitch: number } {
  const right = rightwardOf(azimuth, look.yaw)
  let yaw = look.yaw
  if (right > safeHalfWidth) yaw -= right - safeHalfWidth
  else if (right < -safeHalfWidth) yaw -= right + safeHalfWidth
  const up = elevation - look.pitch
  let pitch = look.pitch
  if (up > safeHalfHeight) pitch += up - safeHalfHeight
  else if (up < -safeHalfHeight) pitch += up + safeHalfHeight
  return { yaw, pitch: Math.min(pitchLimit, Math.max(-pitchLimit, pitch)) }
}

/**
 * The star a press at (x, y) means: the nearest projected anchor within `radius` px, or −1. Anchors
 * are `screen` triples (x, y, in view 1 | 0) from `first` for `count`. Nearest rather than topmost,
 * so where two hit areas overlap each star keeps the half nearer to it.
 */
export function nearestAnchor(
  screen: Float32Array,
  first: number,
  count: number,
  x: number,
  y: number,
  radius: number,
): number {
  let best = -1
  let bestDistance = radius * radius
  for (let i = 0; i < count; i++) {
    const at = (first + i) * 3
    if (screen[at + 2] !== 1) continue
    const dx = (screen[at] ?? 0) - x
    const dy = (screen[at + 1] ?? 0) - y
    const distance = dx * dx + dy * dy
    if (distance <= bestDistance) {
      bestDistance = distance
      best = i
    }
  }
  return best
}

// --- The crossing -------------------------------------------------------------------------------
// One progress value, 0 at the outside pose and 1 at the centre, drives the light and the stars, so
// they can never disagree about where the viewer is.

/** How long the camera takes to travel into the light (and back out), seconds. */
export const INNER_SKY_CROSSING_SECONDS = 1.2

/** Crossing progress at which the overlapping points start to part around the viewer. */
export const INNER_SKY_PART_FROM = 0.72
/** Crossing progress at which the stars have reached their full size. */
export const INNER_SKY_GROWN_AT = 0.9
/** Crossing progress at which the light at the centre starts to give way to the parted stars. */
export const GIST_GLOW_FADE_FROM = 0.82
/** Crossing progress by which it is gone. */
export const GIST_GLOW_FADE_TO = 0.97
/**
 * Crossing progress past which the outside layers (stars, filaments, web, colour field) are hidden:
 * the light fills the frame here, so the swap happens behind it.
 */
export const INNER_SKY_VEIL_AT = 0.9

function smoothstep(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/** Share of the inner-sky radius a star has travelled out to at this crossing progress. */
export function innerSkySpread(progress: number): number {
  return smoothstep(INNER_SKY_PART_FROM, 1, progress)
}

/** Share of its full size a star has at this crossing progress. */
export function innerSkyStarGrowth(progress: number): number {
  return smoothstep(INNER_SKY_PART_FROM, INNER_SKY_GROWN_AT, progress)
}

/** How much of the light at the centre shows at this crossing progress, 0..1. */
export function gistGlowPresence(progress: number): number {
  return 1 - smoothstep(GIST_GLOW_FADE_FROM, GIST_GLOW_FADE_TO, progress)
}

// --- The heading --------------------------------------------------------------------------------
// The look the inside camera polls each frame. A drag moves it directly; a button or a focus move
// glides it; a held arrow key spins it. All of it is mutable in place: it changes every frame and
// must never become React state.

export interface InnerSkyGlide {
  fromYaw: number
  toYaw: number
  fromPitch: number
  toPitch: number
  elapsed: number
  duration: number
}

export interface InnerSkyLook {
  yaw: number
  pitch: number
  /** The heading the viewer had on entering — the one "처음 방향" returns to. */
  home: number
  glide: InnerSkyGlide | null
  /** A held turn: +1 left, −1 right, 0 still. */
  spin: number
}

/** The shortest glide, seconds; longer turns take longer, up to the cap. */
export const INNER_SKY_GLIDE_MIN_SECONDS = 0.32
/** Added glide time per radian turned. */
export const INNER_SKY_GLIDE_SECONDS_PER_RADIAN = 0.22
/** The longest glide, seconds — a half turn home lands inside one breath. */
export const INNER_SKY_GLIDE_MAX_SECONDS = 0.95
/** A held arrow key's turning speed, radians per second (75°/s). */
export const INNER_SKY_SPIN_SPEED = (75 * Math.PI) / 180

export function createInnerSkyLook(): InnerSkyLook {
  return { yaw: 0, pitch: 0, home: 0, glide: null, spin: 0 }
}

/** Stand at the centre facing `home`: the heading the travel in pointed along. */
export function enterInnerSkyLook(look: InnerSkyLook, home: number): void {
  look.yaw = home
  look.pitch = 0
  look.home = home
  look.glide = null
  look.spin = 0
}

/** Move the look directly, under the hand — a drag or a swipe. Cancels any glide. */
export function sweepInnerSkyLook(
  look: InnerSkyLook,
  deltaYaw: number,
  deltaPitch: number,
  pitchLimit: number,
): void {
  look.glide = null
  look.yaw += deltaYaw
  look.pitch = Math.min(pitchLimit, Math.max(-pitchLimit, look.pitch + deltaPitch))
}

/**
 * Turn to a look in one eased move (or at once under reduced motion). A glide that would end where
 * the look already is does nothing.
 */
export function glideInnerSkyLook(
  look: InnerSkyLook,
  yaw: number,
  pitch: number,
  pitchLimit: number,
  reducedMotion: boolean,
): void {
  const toPitch = Math.min(pitchLimit, Math.max(-pitchLimit, pitch))
  look.spin = 0
  if (reducedMotion) {
    look.glide = null
    look.yaw = yaw
    look.pitch = toPitch
    return
  }
  const turn = Math.hypot(yaw - look.yaw, toPitch - look.pitch)
  if (turn < 1e-6) {
    look.glide = null
    return
  }
  look.glide = {
    fromYaw: look.yaw,
    toYaw: yaw,
    fromPitch: look.pitch,
    toPitch,
    elapsed: 0,
    duration: Math.min(
      INNER_SKY_GLIDE_MAX_SECONDS,
      INNER_SKY_GLIDE_MIN_SECONDS + INNER_SKY_GLIDE_SECONDS_PER_RADIAN * turn,
    ),
  }
}

/** The glide's own target, or the look itself when nothing is gliding. */
export function innerSkyLookTarget(look: InnerSkyLook): { yaw: number; pitch: number } {
  return look.glide
    ? { yaw: look.glide.toYaw, pitch: look.glide.toPitch }
    : { yaw: look.yaw, pitch: look.pitch }
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}

/** Advance the look by one frame. True while it moved this frame. */
export function stepInnerSkyLook(look: InnerSkyLook, dt: number, pitchLimit: number): boolean {
  const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0
  if (look.spin !== 0) {
    look.glide = null
    look.yaw += look.spin * INNER_SKY_SPIN_SPEED * step
    return step > 0
  }
  const glide = look.glide
  if (!glide) {
    const clamped = Math.min(pitchLimit, Math.max(-pitchLimit, look.pitch))
    const moved = clamped !== look.pitch
    look.pitch = clamped
    return moved
  }
  glide.elapsed += step
  const t = Math.min(1, glide.elapsed / glide.duration)
  const eased = easeInOutCubic(t)
  look.yaw = glide.fromYaw + (glide.toYaw - glide.fromYaw) * eased
  look.pitch = glide.fromPitch + (glide.toPitch - glide.fromPitch) * eased
  if (t >= 1) look.glide = null
  return true
}
