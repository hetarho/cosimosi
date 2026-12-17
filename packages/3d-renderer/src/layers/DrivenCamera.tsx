import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3 } from 'three/webgpu'

/** A camera pose as three-component arrays: where it stands, where it looks, which way is up. */
export interface DrivenCameraPose {
  readonly position: Float32Array
  readonly forward: Float32Array
  readonly up: Float32Array
}

export interface DrivenCameraProps {
  /**
   * Writes this frame's pose into `out`. `start` is the pose the camera had when this layer took it
   * over, so a drive can travel away from it and land back on it exactly. Runs every frame before
   * the scene's layers; it must not set React state per frame (§3.2).
   */
  readonly drive: (delta: number, start: DrivenCameraPose, out: DrivenCameraPose) => void
}

/** Ahead of the default-priority layers, so whatever they derive from the camera reads this frame's. */
const DRIVE_PRIORITY = -2

function createPose(): DrivenCameraPose {
  return { position: new Float32Array(3), forward: new Float32Array(3), up: new Float32Array(3) }
}

/**
 * Shared R3F layer: a camera moved entirely by a caller's per-frame pose — a scripted travel or a
 * first-person look — with no DOM controls of its own. It takes the camera over on its first frame,
 * remembering the pose it found, and leaves the camera wherever the drive last put it when it
 * unmounts, so whichever controls mount next pick the view up from there.
 */
export function DrivenCamera({ drive }: DrivenCameraProps) {
  const camera = useThree((state) => state.camera)
  const start = useMemo(() => createPose(), [])
  const out = useMemo(() => createPose(), [])
  const captured = useRef(false)
  const target = useMemo(() => new Vector3(), [])
  const scratch = useMemo(() => new Vector3(), [])

  useFrame((_, delta) => {
    if (!captured.current) {
      captured.current = true
      start.position.set([camera.position.x, camera.position.y, camera.position.z])
      camera.getWorldDirection(scratch)
      start.forward.set([scratch.x, scratch.y, scratch.z])
      start.up.set([camera.up.x, camera.up.y, camera.up.z])
    }
    drive(delta, start, out)
    const [x = 0, y = 0, z = 0] = out.position
    const [fx = 0, fy = 0, fz = 1] = out.forward
    const [ux = 0, uy = 0, uz = 1] = out.up
    camera.position.set(x, y, z)
    camera.up.set(ux, uy, uz)
    target.set(x + fx, y + fy, z + fz)
    camera.lookAt(target)
  }, DRIVE_PRIORITY)

  return null
}
