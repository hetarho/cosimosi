import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { Vector3 } from 'three/webgpu'

export interface ScreenAnchorsProps {
  /** How many anchors to project each frame. */
  readonly count: number
  /** Writes anchor `index`'s world position into `out`; false when it has none this frame. */
  readonly getAnchor: (index: number, out: Float32Array) => boolean
  /**
   * Each frame, after the camera has moved: per anchor, its canvas-pixel x and y and 1 when it sits in
   * front of the camera (0 behind it or without a position), stride 3. The array is reused every
   * frame — read it, never keep it.
   */
  readonly onProjected: (screen: Float32Array, count: number, width: number, height: number) => void
}

// Shared R3F layer: projects world points to canvas pixels every frame and hands them out, so DOM
// controls can sit exactly over what the scene draws — a hit target over a body, a label beside it —
// without a coordinate ever passing through React state (the caller writes element styles directly).
// Mount it after the rig that moves the camera: frame callbacks at one priority run in mount order, and
// the matrices are refreshed here so the projection is this frame's, not the last one's.
export function ScreenAnchors({ count, getAnchor, onProjected }: ScreenAnchorsProps) {
  const screen = useMemo(() => new Float32Array(Math.max(1, count) * 3), [count])
  const world = useMemo(() => new Float32Array(3), [])
  const point = useMemo(() => new Vector3(), [])

  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld()
    for (let i = 0; i < count; i++) {
      const at = i * 3
      if (!getAnchor(i, world)) {
        screen[at + 2] = 0
        continue
      }
      point.set(world[0] ?? 0, world[1] ?? 0, world[2] ?? 0).applyMatrix4(camera.matrixWorldInverse)
      // A camera looks down its own −z: anything at or behind the eye has no place on the screen.
      const inFront = point.z < 0
      point.applyMatrix4(camera.projectionMatrix)
      screen[at] = (point.x * 0.5 + 0.5) * size.width
      screen[at + 1] = (-point.y * 0.5 + 0.5) * size.height
      screen[at + 2] = inFront ? 1 : 0
    }
    onProjected(screen, count, size.width, size.height)
  })

  return null
}
