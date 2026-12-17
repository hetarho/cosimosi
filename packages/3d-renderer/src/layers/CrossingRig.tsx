import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { Matrix4, Quaternion, Vector3, type Camera } from 'three/webgpu'

import {
  createCrossingSample,
  sampleCrossing,
  type CrossingDirection,
} from './crossing-timeline.ts'

/** Where the viewer is relative to the light: outside it, crossing in, inside it, crossing out. */
export type CrossingPhase = 'outside' | 'entering' | 'inside' | 'leaving'

/** A camera pose: where it stands, where it looks, which way is up. */
export interface CrossingPose {
  readonly position: readonly [number, number, number]
  readonly forward: readonly [number, number, number]
  readonly up: readonly [number, number, number]
}

/** What the crossing shows this frame, for the layers that draw it. Written by the rig. */
export interface CrossingState {
  /** How much of the frame the light covers, 0..1. */
  veil: number
  /** 0 = the inner bodies overlap at one point, 1 = each at its own place. */
  spread: number
}

export interface CrossingRigProps {
  readonly phase: CrossingPhase
  /** World point of the light the camera passes through. */
  readonly through: readonly [number, number, number]
  /** Polled each frame while inside (and on the inside leg): the pose the camera eases toward. */
  readonly getInsidePose: () => CrossingPose
  /** Written each frame: the light's cover and the inner bodies' separation. */
  readonly crossingRef: { current: CrossingState }
  readonly durationSeconds: number
  /** How close to `through` the outside leg ends — inside the light, so it fills the frame. */
  readonly passDistance: number
  /** How far back along the view the inside leg starts, so the camera keeps moving forward. */
  readonly entryPullback: number
  /** Exp-damp responsiveness of the glide between inside poses (higher = snappier). */
  readonly insideLambda: number
  /** Cuts straight between the two views and snaps inside poses. */
  readonly reducedMotion: boolean
  /** The scene changes sides here, under full light. */
  readonly onSwap: (side: 'inside' | 'outside') => void
  /** The crossing is over; the host may hand the camera back to its outside controls. */
  readonly onSettled: (side: 'inside' | 'outside') => void
}

/** Longest frame step the crossing advances by, so a hitch cannot skip the swap's frame of light. */
const MAX_CROSSING_STEP = 1 / 20

// Shared R3F layer: a camera that passes THROUGH a light between two views. Outside it does
// nothing — the host's own controls hold the camera — and it remembers the outside pose the moment a
// crossing starts, so coming back out restores exactly that pose (position, orientation and up).
// Inside it eases toward whatever pose the host reports, so a step or a turn glides; reduced motion
// snaps instead. The choreography is `crossing-timeline.ts`; this file only applies it to the camera.
// It runs at default frame priority, before PostFX's priority-1 render; layers that read the camera
// this frame (the veil, screen anchors) mount after it.
export function CrossingRig({
  phase,
  through,
  getInsidePose,
  crossingRef,
  durationSeconds,
  passDistance,
  entryPullback,
  insideLambda,
  reducedMotion,
  onSwap,
  onSettled,
}: CrossingRigProps) {
  const rig = useMemo(
    () => ({
      phase: 'outside' as CrossingPhase,
      elapsed: 0,
      swapped: false,
      settled: false,
      saved: {
        position: new Vector3(),
        quaternion: new Quaternion(),
        up: new Vector3(0, 1, 0),
        valid: false,
      },
      sample: createCrossingSample(),
      pass: new Vector3(),
      eye: new Vector3(),
      look: new Vector3(),
      up: new Vector3(),
      forward: new Vector3(),
      matrix: new Matrix4(),
      aim: new Quaternion(),
    }),
    [],
  )

  // The pose → (eye, aim, up) the camera should take, with an optional pullback along the view.
  function resolveInside(pullback: number) {
    const pose = getInsidePose()
    rig.forward.set(...pose.forward)
    rig.up.set(...pose.up)
    rig.eye.set(...pose.position).addScaledVector(rig.forward, -pullback)
    rig.look.copy(rig.eye).add(rig.forward)
    rig.matrix.lookAt(rig.eye, rig.look, rig.up)
    rig.aim.setFromRotationMatrix(rig.matrix)
  }

  function save(camera: Camera) {
    rig.saved.position.copy(camera.position)
    rig.saved.quaternion.copy(camera.quaternion)
    rig.saved.up.copy(camera.up)
    rig.saved.valid = true
  }

  useFrame(({ camera }, delta) => {
    if (phase !== rig.phase) {
      if (phase === 'entering' && rig.phase === 'outside') save(camera)
      if (!rig.saved.valid) save(camera)
      rig.phase = phase
      rig.elapsed = 0
      rig.swapped = false
      rig.settled = false
      // Where the outside leg meets the light: on the line back toward the remembered pose.
      rig.pass.set(...through)
      rig.forward.copy(rig.saved.position).sub(rig.pass)
      if (rig.forward.lengthSq() < 1e-9) rig.forward.set(0, -1, 1)
      rig.pass.addScaledVector(rig.forward.normalize(), passDistance)
    }

    const crossing = crossingRef.current
    if (phase === 'outside') {
      crossing.veil = 0
      crossing.spread = 0
      return
    }

    if (phase === 'inside') {
      crossing.veil = 0
      crossing.spread = 1
      resolveInside(0)
      const blend = reducedMotion ? 1 : 1 - Math.exp(-insideLambda * Math.min(delta, 0.1))
      camera.position.lerp(rig.eye, blend)
      camera.quaternion.slerp(rig.aim, blend)
      camera.up.copy(rig.up)
      return
    }

    const direction: CrossingDirection = phase === 'entering' ? 'in' : 'out'
    rig.elapsed = reducedMotion ? durationSeconds : rig.elapsed + Math.min(delta, MAX_CROSSING_STEP)
    const sample = sampleCrossing(rig.elapsed / durationSeconds, direction, rig.sample)
    if (sample.swapped && !rig.swapped) {
      rig.swapped = true
      onSwap(direction === 'in' ? 'inside' : 'outside')
    }
    crossing.veil = sample.veil
    crossing.spread = sample.spread

    if (sample.leg === 'outside') {
      camera.position.lerpVectors(rig.saved.position, rig.pass, sample.outsideMix)
      camera.quaternion.copy(rig.saved.quaternion)
      camera.up.copy(rig.saved.up)
    } else {
      resolveInside(entryPullback * sample.insideMix)
      camera.position.copy(rig.eye)
      camera.quaternion.copy(rig.aim)
      camera.up.copy(rig.up)
    }

    if (sample.done && !rig.settled) {
      rig.settled = true
      onSettled(direction === 'in' ? 'inside' : 'outside')
    }
  })

  return null
}
