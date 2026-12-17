import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'

import type { CoordinateBufferRef } from './InstancedNodeLayer.tsx'
import { SCREEN_ANCHOR_STRIDE, projectScreenAnchors } from './screen-anchors.ts'

export { SCREEN_ANCHOR_STRIDE } from './screen-anchors.ts'

export interface ScreenAnchorsProps {
  /** World points, interleaved xyz. A NaN point is reported as not in front. */
  readonly positions: CoordinateBufferRef
  /** How many points to project, from slot 0. */
  readonly count: number
  /**
   * Receives this frame's projection: per point, CSS px from the canvas's top-left and whether it
   * lies in front of the camera. A point behind the camera is reported far out along its bearing,
   * so clamping it to the frame puts it on the edge it would come in from. The array is reused
   * every frame; read it, never keep it. Write DOM directly here — never React state (§3.2).
   */
  readonly onProject: (
    projected: Float32Array,
    count: number,
    width: number,
    height: number,
  ) => void
}

/** After the camera's own drive (−2), before the default-priority layers. */
const PROJECT_PRIORITY = -1

/**
 * Shared R3F layer: the screen position of world points, every frame, for a DOM layer laid over the
 * canvas — hit areas, labels, focus rings — so what can be pressed sits exactly on what is drawn.
 * Nothing about the points leaves the frame loop except through the callback.
 */
export function ScreenAnchors({ positions, count, onProject }: ScreenAnchorsProps) {
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const projected = useRef(new Float32Array(0))

  useFrame(() => {
    if (projected.current.length < count * SCREEN_ANCHOR_STRIDE) {
      projected.current = new Float32Array(count * SCREEN_ANCHOR_STRIDE)
    }
    camera.updateMatrixWorld()
    projectScreenAnchors(
      camera,
      positions.current,
      count,
      size.width,
      size.height,
      projected.current,
    )
    onProject(projected.current, count, size.width, size.height)
  }, PROJECT_PRIORITY)

  return null
}
