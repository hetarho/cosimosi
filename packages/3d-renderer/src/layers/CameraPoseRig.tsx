import { useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, type Camera, type PerspectiveCamera } from 'three/webgpu'

/**
 * The camera as a frame hands it over: plain numbers, so the maths that drives it can live outside
 * the renderer. The driver reads it and writes the pose to take back into the same object.
 */
export interface CameraPoseFrame {
  readonly position: Float64Array
  /** Unit quaternion x, y, z, w. */
  readonly quaternion: Float64Array
  /** The camera's up vector — what orbit-style controls turn about. Rendering does not read it. */
  readonly up: Float64Array
  /** Vertical field of view, radians. */
  fov: number
  /** The frame's width over its height. Read-only for the driver. */
  aspect: number
}

export interface CameraPoseRigProps {
  /**
   * Called once per frame, before the scene's layers read the camera. Return true after writing the
   * pose to take into `frame`; return false to leave the camera to whatever else holds it.
   */
  readonly drivePose: (delta: number, frame: CameraPoseFrame) => boolean
}

/**
 * Runs ahead of the default frame callbacks, so every layer and overlay that reads the camera this
 * frame reads the pose this rig just applied. Negative, so R3F keeps rendering on its own.
 */
const CAMERA_POSE_PRIORITY = -1

/** three's own flag rather than `instanceof`, which a second copy of the class would defeat. */
function asPerspective(camera: Camera): PerspectiveCamera | null {
  return (camera as PerspectiveCamera).isPerspectiveCamera ? (camera as PerspectiveCamera) : null
}

// Shared R3F layer: a camera driven by a pose function rather than by DOM controls. It owns no
// input — whoever supplies `drivePose` decides where the camera stands, looks and how wide it sees,
// and this layer only reads the camera out and writes the answer back. While the driver declines,
// the camera is untouched, so it can sit beside controls that own the camera the rest of the time.
export function CameraPoseRig({ drivePose }: CameraPoseRigProps) {
  const camera = useThree((state) => state.camera)
  const frame = useMemo<CameraPoseFrame>(
    () => ({
      position: new Float64Array(3),
      quaternion: new Float64Array(4),
      up: new Float64Array(3),
      fov: 0,
      aspect: 1,
    }),
    [],
  )

  useFrame((_, delta) => {
    const perspective = asPerspective(camera)
    frame.position[0] = camera.position.x
    frame.position[1] = camera.position.y
    frame.position[2] = camera.position.z
    frame.quaternion[0] = camera.quaternion.x
    frame.quaternion[1] = camera.quaternion.y
    frame.quaternion[2] = camera.quaternion.z
    frame.quaternion[3] = camera.quaternion.w
    frame.up[0] = camera.up.x
    frame.up[1] = camera.up.y
    frame.up[2] = camera.up.z
    const fov = perspective ? perspective.fov * MathUtils.DEG2RAD : 0
    frame.fov = fov
    frame.aspect = perspective?.aspect ?? 1
    if (!drivePose(delta, frame)) return

    camera.position.set(frame.position[0] ?? 0, frame.position[1] ?? 0, frame.position[2] ?? 0)
    camera.quaternion.set(
      frame.quaternion[0] ?? 0,
      frame.quaternion[1] ?? 0,
      frame.quaternion[2] ?? 0,
      frame.quaternion[3] ?? 1,
    )
    camera.up.set(frame.up[0] ?? 0, frame.up[1] ?? 1, frame.up[2] ?? 0)
    camera.updateMatrixWorld()
    if (perspective && frame.fov > 0 && frame.fov !== fov) {
      perspective.fov = frame.fov * MathUtils.RAD2DEG
      perspective.updateProjectionMatrix()
    }
  }, CAMERA_POSE_PRIORITY)

  return null
}
