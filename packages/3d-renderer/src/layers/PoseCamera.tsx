import { useLayoutEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'

type Vec3 = [number, number, number]
// The camera a mount takes over, in world units: its position and the world directions of its
// right, up and view axes.
export interface CameraAxes {
  readonly position: Vec3
  readonly right: Vec3
  readonly up: Vec3
  readonly forward: Vec3
}

// Far plane reach as a multiple of the eye's distance to the world origin, so whatever
// surrounds the origin stays inside the frustum from any distance.
const FAR_REACH = 1.5

// Drives the R3F camera from a caller-owned pose buffer (position xyz, then quaternion xyzw)
// while mounted, and gives back the prior pose and far plane on unmount. `onFrame` runs first
// each frame (priority -1, before the scene layers), so the pose it writes is the one drawn.
export function PoseCamera({
  pose,
  minFar,
  onBegin,
  onFrame,
}: {
  pose: Float32Array
  minFar: number
  onBegin: (camera: CameraAxes) => void
  onFrame: (delta: number, width: number, height: number) => void
}) {
  const camera = useThree((state) => state.camera)
  useLayoutEffect(() => {
    const position = camera.position.clone()
    const quaternion = camera.quaternion.clone()
    const far = camera.far
    camera.updateMatrixWorld()
    const e = camera.matrixWorld.elements
    onBegin({
      position: [position.x, position.y, position.z],
      right: [e[0], e[1], e[2]],
      up: [e[4], e[5], e[6]],
      forward: [-e[8], -e[9], -e[10]],
    })
    return () => {
      camera.position.copy(position)
      camera.quaternion.copy(quaternion)
      camera.far = far
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
    }
  }, [camera, pose, onBegin])
  useFrame(({ size }, delta) => {
    onFrame(delta, size.width, size.height)
    camera.position.set(pose[0], pose[1], pose[2])
    camera.quaternion.set(pose[3], pose[4], pose[5], pose[6])
    const far = Math.max(minFar, FAR_REACH * Math.hypot(pose[0], pose[1], pose[2]))
    if (camera.far !== far) {
      camera.far = far
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
  }, -1)
  return null
}
