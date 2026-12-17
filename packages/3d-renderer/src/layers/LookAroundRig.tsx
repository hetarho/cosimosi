import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { Quaternion, Vector3, type PerspectiveCamera } from 'three/webgpu'

import { easeCrossing, lookQuaternion, stepCrossing, travelYaw } from './look-around.ts'

export interface LookAroundRigProps {
  /**
   * Whether this rig holds the camera at all. Disengaged it touches nothing, so another rig can own
   * the camera; engaging remembers the pose the camera has right then as the one to return to.
   */
  readonly engaged: boolean
  /** Which side of the crossing to travel to: true into `centre`, false back to the remembered pose. */
  readonly inside: boolean
  /** The point the camera stands at once inside. */
  readonly centre: readonly [number, number, number]
  readonly durationSeconds: number
  /** Cuts the crossing instead of travelling it. */
  readonly reducedMotion: boolean
  /** Written every frame: the travelled share, 0 at the remembered pose and 1 at the centre. */
  readonly progressRef: { current: number }
  /**
   * Polled every frame: where to look, as a yaw about +z from +x and a pitch off the flat (radians).
   * Inside, it is the whole orientation; on the way it is what the camera turns toward.
   */
  readonly getLook: () => { readonly yaw: number; readonly pitch: number }
  /** The vertical field of view to stand at inside, from the canvas aspect. */
  readonly insideFov: (aspect: number) => number
  /** Once per engagement, before the first step: the heading the travel in points along. */
  readonly onEnter?: (yaw: number) => void
  /** Once each time a crossing lands: true at the centre, false back at the remembered pose. */
  readonly onLanded?: (inside: boolean) => void
}

interface RigMemory {
  readonly position: Vector3
  readonly quaternion: Quaternion
  fov: number
  engaged: boolean
  share: number
  landed: 0 | 1 | null
}

// Shared R3F layer: a camera that carries the viewer from wherever they stood into one point and lets
// them look around from there, then carries them back to exactly the pose they left. One eased travel
// drives position, orientation and field of view together, so the camera turns toward the heading it
// will stand at while it travels; reduced motion cuts between the two poses. It reads no input —
// where to look is polled from the caller each frame — so the controls that turn the view (DOM,
// keyboard, a future native gesture) stay the caller's. Runs in useFrame at default priority, before
// PostFX's priority-1 render.
export function LookAroundRig({
  engaged,
  inside,
  centre,
  durationSeconds,
  reducedMotion,
  progressRef,
  getLook,
  insideFov,
  onEnter,
  onLanded,
}: LookAroundRigProps) {
  const memory = useMemo<RigMemory>(
    () => ({
      position: new Vector3(),
      quaternion: new Quaternion(),
      fov: 0,
      engaged: false,
      share: 0,
      landed: null,
    }),
    [],
  )
  const point = useMemo(() => new Vector3(), [])
  const look = useMemo(() => new Quaternion(), [])
  const forward = useMemo(() => new Vector3(), [])

  useFrame(({ camera }, delta) => {
    if (!engaged) {
      memory.engaged = false
      memory.share = 0
      memory.landed = null
      progressRef.current = 0
      return
    }
    const lens = camera as PerspectiveCamera
    if (!memory.engaged) {
      memory.engaged = true
      memory.position.copy(camera.position)
      memory.quaternion.copy(camera.quaternion)
      memory.fov = lens.isPerspectiveCamera ? lens.fov : 0
      memory.share = 0
      memory.landed = null
      forward.set(0, 0, -1).applyQuaternion(camera.quaternion)
      onEnter?.(travelYaw(camera.position, centre, Math.atan2(forward.y, forward.x)))
    }

    const target = inside ? 1 : 0
    memory.share = stepCrossing(memory.share, target, delta, durationSeconds, reducedMotion)
    const travelled = easeCrossing(memory.share)
    progressRef.current = travelled

    point.set(centre[0], centre[1], centre[2])
    camera.position.lerpVectors(memory.position, point, travelled)
    const heading = getLook()
    lookQuaternion(heading.yaw, heading.pitch, look)
    camera.quaternion.slerpQuaternions(memory.quaternion, look, travelled)
    if (lens.isPerspectiveCamera && memory.fov > 0) {
      const fov = memory.fov + (insideFov(lens.aspect) - memory.fov) * travelled
      if (Math.abs(lens.fov - fov) > 1e-4) {
        lens.fov = fov
        lens.updateProjectionMatrix()
      }
    }

    if (memory.share === target) {
      if (memory.landed !== target) {
        memory.landed = target
        onLanded?.(inside)
      }
    } else {
      memory.landed = null
    }
  })

  return null
}
