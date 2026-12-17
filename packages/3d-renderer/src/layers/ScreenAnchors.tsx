import { useMemo, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { Vector3 } from 'three/webgpu'

import type { CoordinateBufferRef } from './InstancedNodeLayer.tsx'

/** How far past the frame edge (in clip units) an anchor still counts as on screen. */
const ON_SCREEN_MARGIN = 1.15

export interface ScreenAnchorsProps {
  /** World points, interleaved xyz (stride 3). */
  readonly positions: CoordinateBufferRef
  readonly count: number
  /**
   * Per point per frame: its canvas position in CSS pixels and whether it is in front of the camera
   * and near the frame. Runs inside the frame loop — write straight to the DOM, never to React state.
   */
  readonly onProject: (index: number, x: number, y: number, onScreen: boolean) => void
}

// Shared R3F layer: hands each world point's projected canvas position to the host every frame, so
// DOM controls (hit areas, labels) can sit over 3D bodies without a raycast. Mount it AFTER whatever
// moves the camera this frame, so the controls never trail the view by a frame.
export function ScreenAnchors({ positions, count, onProject }: ScreenAnchorsProps) {
  const point = useMemo(() => new Vector3(), [])
  useFrame(({ camera, size }) => {
    const buffer = positions.current
    if (!buffer || count <= 0) return
    camera.updateMatrixWorld()
    for (let i = 0; i < count; i++) {
      const offset = i * 3
      if (offset + 2 >= buffer.length) break
      point.set(buffer[offset]!, buffer[offset + 1]!, buffer[offset + 2]!)
      point.applyMatrix4(camera.matrixWorldInverse)
      const inFront = point.z < 0
      point.applyMatrix4(camera.projectionMatrix)
      const onScreen =
        inFront && Math.abs(point.x) <= ON_SCREEN_MARGIN && Math.abs(point.y) <= ON_SCREEN_MARGIN
      onProject(i, ((point.x + 1) / 2) * size.width, ((1 - point.y) / 2) * size.height, onScreen)
    }
  })
  return null
}

/**
 * A group whose whole subtree is drawn or skipped together — how a host shows one side of a crossing
 * without unmounting (and recompiling) the other.
 */
export function LayerGroup({
  visible,
  children,
}: {
  readonly visible: boolean
  readonly children: ReactNode
}) {
  return <group visible={visible}>{children}</group>
}
