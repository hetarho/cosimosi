import { Vector3, type Camera } from 'three/webgpu'

/** Values per anchor in the projected array: x px, y px, in front (1) or behind / missing (0). */
export const SCREEN_ANCHOR_STRIDE = 3
/** How far out a point behind the camera is reported, in px — well past any frame edge. */
const BEHIND_REACH_PX = 100_000

const scratch = new Vector3()

/**
 * Project `count` world points (interleaved xyz) to CSS px from the canvas's top-left, through a
 * camera whose world matrix is current. A point behind the camera is reported far out along its
 * bearing, so clamping it to the frame lands it on the edge it would come in from; a missing (NaN)
 * point is reported far off the top-left and not in front.
 */
export function projectScreenAnchors(
  camera: Camera,
  buffer: ArrayLike<number> | null,
  count: number,
  width: number,
  height: number,
  out: Float32Array,
): void {
  const halfWidth = width / 2
  const halfHeight = height / 2
  for (let i = 0; i < count; i++) {
    const o = i * SCREEN_ANCHOR_STRIDE
    const x = buffer?.[i * 3] ?? Number.NaN
    const y = buffer?.[i * 3 + 1] ?? Number.NaN
    const z = buffer?.[i * 3 + 2] ?? Number.NaN
    if (!Number.isFinite(x + y + z)) {
      out[o] = -BEHIND_REACH_PX
      out[o + 1] = -BEHIND_REACH_PX
      out[o + 2] = 0
      continue
    }
    scratch.set(x, y, z).applyMatrix4(camera.matrixWorldInverse)
    if (scratch.z < -1e-4) {
      scratch.applyMatrix4(camera.projectionMatrix)
      out[o] = (scratch.x + 1) * halfWidth
      out[o + 1] = (1 - scratch.y) * halfHeight
      out[o + 2] = 1
    } else {
      const length = Math.hypot(scratch.x, scratch.y) || 1
      out[o] = halfWidth + (scratch.x / length) * BEHIND_REACH_PX
      out[o + 1] = halfHeight - (scratch.y / length) * BEHIND_REACH_PX
      out[o + 2] = 0
    }
  }
}
