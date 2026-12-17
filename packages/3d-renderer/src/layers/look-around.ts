import { Matrix4, Quaternion, Vector3 } from 'three/webgpu'

// The arithmetic of the look-around rig: a camera that travels from wherever it stood into a point
// and, standing there, looks along a heading. Generic — it names no universe concept. The world's up
// is +z (the frame every universe surface holds, [V9]); a heading is a yaw about +z from +x and a
// pitch off the flat.

const WORLD_UP = new Vector3(0, 0, 1)
const ORIGIN = new Vector3()
const direction = new Vector3()
const rotation = new Matrix4()

/** A camera orientation looking along (yaw, pitch) with +z up, written into `out`. */
export function lookQuaternion(yaw: number, pitch: number, out: Quaternion): Quaternion {
  const flat = Math.cos(pitch)
  direction.set(flat * Math.cos(yaw), flat * Math.sin(yaw), Math.sin(pitch))
  // A camera looks down its own −z, which is what lookAt(eye, target) builds.
  rotation.lookAt(ORIGIN, direction, WORLD_UP)
  return out.setFromRotationMatrix(rotation)
}

/**
 * The heading a travel from `from` to `to` points along — the way the viewer faces on arriving. A
 * travel straight down the up axis has no heading of its own and keeps `fallback`.
 */
export function travelYaw(
  from: { readonly x: number; readonly y: number },
  to: readonly [number, number, number],
  fallback: number,
): number {
  const dx = to[0] - from.x
  const dy = to[1] - from.y
  return Math.hypot(dx, dy) > 1e-6 ? Math.atan2(dy, dx) : fallback
}

/** The longest frame one crossing step will take, seconds, so a stalled frame cannot skip it. */
const MAX_CROSSING_STEP = 0.1

/**
 * Advance a crossing's time share (0 at the outer pose, 1 at the point) toward `target`. Reduced
 * motion and a zero duration cut straight to it.
 */
export function stepCrossing(
  share: number,
  target: 0 | 1,
  delta: number,
  durationSeconds: number,
  reducedMotion: boolean,
): number {
  if (reducedMotion || !(durationSeconds > 0)) return target
  const step = Math.min(MAX_CROSSING_STEP, Math.max(0, Number.isFinite(delta) ? delta : 0))
  const moved = step / durationSeconds
  return target > share ? Math.min(target, share + moved) : Math.max(target, share - moved)
}

/** The travelled share at a time share: eased in and out, so the camera leaves and lands gently. */
export function easeCrossing(share: number): number {
  const t = Math.min(1, Math.max(0, share))
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}
