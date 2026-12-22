import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, Matrix4, Quaternion, Vector3, type Camera } from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { TrackballControls } from 'three/addons/controls/TrackballControls.js'

import { canAttachDomControls, observeElementResize } from './dom-controls.ts'
import { applyTrackballFeel } from './trackball-feel.ts'
import {
  createPinnedOffset,
  pinnedCameraPosition,
  readPinnedOffset,
  type PinnedEnvelope,
  type PinnedOffset,
} from './pinned-pose.ts'
import {
  createArrivalLatchState,
  stepArrivalLatch,
  type ArrivalLatchFrame,
  type NavigationPoseMode,
} from './navigation-latch.ts'
import {
  createRestFloatState,
  resetRestFloat,
  stepRestFloat,
  type RestFloatConfig,
  type RestFloatFrame,
} from './rest-float.ts'

export type { NavigationPoseMode }

export interface NavigationPose {
  readonly mode: NavigationPoseMode
  /** World position of the travel target; null keeps the rig in free navigation. */
  readonly target: readonly [number, number, number] | null
  /** Identity of the travel target; a change re-arms the arrival latch even mid-mode. */
  readonly targetId: string | null
}

export interface PinnedView {
  /** World point the pinned camera orbits — a held star, or the middle of the stars. */
  readonly center: readonly [number, number, number]
  /**
   * True while something is holding the camera at that point — a selected star, a spotlight. The
   * pose the viewer last chose is REMEMBERED rather than rewritten while this holds, so letting go
   * returns the camera to where they were looking from, not to wherever a glide left it.
   */
  readonly held: boolean
}

export interface NavigationRigProps {
  /** Polled each frame and immediately after onArrived to observe synchronous completion (§3.2). */
  readonly getPose: () => NavigationPose
  /** Fired once per glide when the camera lands on the target framing. */
  readonly onArrived?: () => void
  readonly minDistance: number
  readonly maxDistance: number
  /** Camera-to-target distance a glide lands at. */
  readonly framingDistance: number
  /** Exp-damp responsiveness per glide mode (higher = snappier). */
  readonly glideLambda: { readonly focusing: number; readonly flying: number }
  /** Camera-to-goal distance below which a glide counts as arrived. */
  readonly arriveEpsilon: number
  /** A glide that can't settle within this many seconds force-arrives (safety net). */
  readonly arriveTimeoutSeconds: number
  /**
   * Whether the universe is held flat. It changes only when a viewer says so, which is why it is a
   * prop and not a polled value: the two navigation modes wear different controls, and the swap
   * belongs to the effect that owns them.
   */
  readonly suspended?: boolean
  readonly pinned: boolean
  /** Polled once per frame while pinned — what the flat camera is orbiting right now. */
  readonly getPinnedView: () => PinnedView
  /** Largest rise above the flat the pinned camera may tilt to, in radians. */
  readonly pinnedTiltUp: number
  /** Largest dip below it — a positive number, like the rise. */
  readonly pinnedTiltDown: number
  /** Elevation the pinned view opens at, in radians — inside the tilt allowance. */
  readonly pinnedOpeningElevation: number
  /** Exp-damp responsiveness of the return to the pinned pose. */
  readonly pinnedReturnLambda: number
  readonly pinnedRotateSpeed: number
  readonly pinnedDampingFactor: number
  /**
   * The float at rest: while nothing moves the camera it drifts slowly along the view's right and
   * up. Absent, the rig never floats.
   */
  readonly restFloat?: RestFloatConfig
  /** Removes the float entirely (UI-10). */
  readonly reducedMotion?: boolean
}

/** What the frame loop needs from either control family; only the trackball is told about resizes. */
interface RigControls {
  enabled: boolean
  readonly target: Vector3
  update(): unknown
  dispose(): void
}

/** The universe's own up: the z axis the two memory bands are stacked along ([V9]). */
const WORLD_UP = new Vector3(0, 0, 1)
/** Orientation error below which the return glide counts as landed, in radians (~0.6°). */
const SETTLED_ANGLE = 0.01
/** The pinned step's view before its first frame reads one. */
const IDLE_PINNED_VIEW: PinnedView = { center: [0, 0, 0], held: false }
const UNIT_X = new Vector3(1, 0, 0)
const UNIT_Y = new Vector3(0, 1, 0)

type Mutable<T> = { -readonly [Key in keyof T]: T[Key] }

// Shared R3F layer: the product navigation rig, in either of the two shapes a viewer can hold the
// universe in.
//
// FREE navigation (zoom · rotate · pan) is TrackballControls over the canvas DOM element, which
// holds no fixed up-vector: the universe tumbles past the poles and keeps spinning infinitely in any
// direction, where OrbitControls would hard-clamp the polar angle and stick at top/bottom.
//
// PINNED navigation is that same clamp, wanted on purpose. The universe's own up is +z — memories
// lie in the hippocampus band with their gists floating in the neocortex band above ([V9]) — so the
// pinned camera makes z the orbit axis, bounds the tilt off the flat, refuses to pan, and holds the
// middle of the stars in the middle of the frame. What is left is azimuth and zoom: you walk around
// the universe and step toward it, and it never rolls out from under you.
//
// Both control families stay inert on hosts without DOM events (native gesture input is a future
// input sibling) — the pinned framing itself does not, because it is camera math rather than input.
// focus/fly glides are exp-damped camera moves toward the polled pose target; the control modes
// themselves live in the consumer's state machine, which this rig only reads. Damping needs update()
// every frame, so it runs in useFrame at default priority — before PostFX's priority-1 render.
export function NavigationRig({
  getPose,
  onArrived,
  minDistance,
  maxDistance,
  framingDistance,
  glideLambda,
  arriveEpsilon,
  arriveTimeoutSeconds,
  pinned,
  suspended = false,
  getPinnedView,
  pinnedTiltUp,
  pinnedTiltDown,
  pinnedOpeningElevation,
  pinnedReturnLambda,
  pinnedRotateSpeed,
  pinnedDampingFactor,
  restFloat,
  reducedMotion = false,
}: NavigationRigProps) {
  const camera = useThree((state) => state.camera)
  const gl = useThree((state) => state.gl)
  const controlsRef = useRef<RigControls | null>(null)
  const lookTarget = useMemo(() => new Vector3(), [])
  const targetVec = useMemo(() => new Vector3(), [])
  const approach = useMemo(() => new Vector3(), [])
  const cameraGoal = useMemo(() => new Vector3(), [])
  const latch = useRef(createArrivalLatchState())

  // Pinned-view scratch, allocated once (§3.3). `live` is this frame's reading of where the camera
  // stands; the memory below is everything the pinned view carries between frames.
  const pinnedCenter = useMemo(() => new Vector3(), [])
  const liveOffset = useMemo(() => createPinnedOffset(), [])
  const goalRotation = useMemo(() => new Matrix4(), [])
  const goalQuaternion = useMemo(() => new Quaternion(), [])
  const pinnedMemory = useMemo<PinnedMemory>(
    () => ({
      home: createPinnedOffset(),
      hasHome: false,
      settled: false,
      held: false,
      firstFrame: true,
    }),
    [],
  )
  const envelope = useMemo<PinnedEnvelope>(
    () => ({ maxTiltUp: pinnedTiltUp, maxTiltDown: pinnedTiltDown, minDistance, maxDistance }),
    [pinnedTiltUp, pinnedTiltDown, minDistance, maxDistance],
  )
  // The two per-frame step inputs, built once per configuration and rewritten field-wise each
  // frame, so the frame loop allocates no option objects (§3.3).
  const latchFrame = useMemo<Mutable<ArrivalLatchFrame>>(
    () => ({ mode: 'idle', targetId: null, withinEpsilon: false, delta: 0, arriveTimeoutSeconds }),
    [arriveTimeoutSeconds],
  )
  const pinnedStep = useMemo<Mutable<PinnedStep>>(
    () => ({
      controls: null,
      camera,
      delta: 0,
      view: IDLE_PINNED_VIEW,
      envelope,
      lookTarget,
      pinnedCenter,
      cameraGoal,
      memory: pinnedMemory,
      instant: false,
      openingElevation: pinnedOpeningElevation,
      liveOffset,
      goalRotation,
      goalQuaternion,
      returnLambda: pinnedReturnLambda,
      arriveEpsilon,
    }),
    [
      camera,
      envelope,
      lookTarget,
      pinnedCenter,
      cameraGoal,
      pinnedMemory,
      pinnedOpeningElevation,
      liveOffset,
      goalRotation,
      goalQuaternion,
      pinnedReturnLambda,
      arriveEpsilon,
    ],
  )

  const rest = useMemo<RestFloatMemory>(
    () => ({
      state: createRestFloatState(),
      frame: {
        delta: 0,
        calm: false,
        reducedMotion: false,
        lookDistance: 0,
        right: new Vector3(),
        up: new Vector3(),
      },
      base: new Vector3(),
      written: new Vector3(),
      quaternion: new Quaternion(),
      offset: new Vector3(),
      stepStart: new Vector3(),
      stepStartQuaternion: new Quaternion(),
      turn: new Quaternion(),
      recorded: false,
      pointers: new Map<number, string>(),
      idleFrame: false,
    }),
    [],
  )

  useEffect(() => {
    const el = gl.domElement
    if (!canAttachDomControls(el)) return
    // The pinned camera has to adopt the flat's up BEFORE its controls exist: OrbitControls reads
    // `object.up` once, as the axis it orbits around. Setting it is invisible on its own — nothing
    // renders from `up` — so the picture only moves when the frame loop eases the camera in.
    if (pinned) camera.up.copy(WORLD_UP)
    // Both families run one update() from inside their constructor, while their target is still the
    // origin — which re-aims the camera at the middle of the world the instant a mode is swapped.
    // The pose is put back below, so swapping controls moves nothing and every camera move stays the
    // frame loop's.
    const heldPosition = camera.position.clone()
    const heldQuaternion = camera.quaternion.clone()
    const controls = pinned ? new OrbitControls(camera, el) : new TrackballControls(camera, el)
    if (controls instanceof OrbitControls) {
      controls.enablePan = false
      controls.enableDamping = true
      controls.dampingFactor = pinnedDampingFactor
      controls.rotateSpeed = pinnedRotateSpeed
      // The polar angle is measured DOWN from the orbit axis, so the rise above the flat is the
      // smaller angle and the dip below it the larger one: the up allowance bounds the minimum and
      // the down allowance the maximum.
      controls.minPolarAngle = Math.PI / 2 - pinnedTiltUp
      controls.maxPolarAngle = Math.PI / 2 + pinnedTiltDown
      // The rig hands over only once the camera sits inside the envelope; until then its own return
      // glide owns the camera, so the clamp lands as an ease rather than as a snap.
      controls.enabled = false
    } else {
      applyTrackballFeel(controls)
      // Slower than the inspection controls' 1.8, and pan enabled: navigating a whole universe wants
      // a settled drift, not a quick tumble around one body.
      controls.rotateSpeed = 1.4
      controls.panSpeed = 0.6
    }
    controls.minDistance = minDistance
    controls.maxDistance = maxDistance
    controls.target.copy(lookTarget)
    camera.position.copy(heldPosition)
    camera.quaternion.copy(heldQuaternion)
    controlsRef.current = controls
    // OrbitControls moves the camera inside its own pointer, touch and wheel handlers, between
    // frames, and announces each gesture with `start` before touching the camera. The float is
    // taken off exactly there, so those handlers only ever see the un-floated pose — the same pose
    // a rig without the float would hand them.
    const onStart = () => {
      liftRestFloat(camera, rest)
      resetRestFloat(rest.state)
    }
    controls.addEventListener('start', onStart)
    // How long a gesture lasts is read from the pointers themselves, not from `start` / `end`:
    // TrackballControls sends `end` when any one finger of a pinch lifts and none on
    // `pointercancel`, and OrbitControls may send `start` more than once per gesture. While any
    // pointer is down, nothing is calm.
    const untrackPointers = trackPointers(el, rest.pointers)
    // A mode swap starts from the view it inherits rather than from a pose chosen in a previous one.
    pinnedMemory.hasHome = false
    pinnedMemory.settled = false
    // The trackball maps pointer motion through the element's on-screen size, so a canvas resize
    // must be announced or the rotation math drifts. OrbitControls measures the element itself and
    // has nothing to be told.
    const unobserve = observeElementResize(el, () => {
      if (controls instanceof TrackballControls) controls.handleResize()
    })
    return () => {
      controlsRef.current = null
      unobserve()
      controls.removeEventListener('start', onStart)
      untrackPointers()
      controls.dispose()
    }
  }, [
    camera,
    gl,
    lookTarget,
    maxDistance,
    minDistance,
    pinned,
    pinnedDampingFactor,
    pinnedMemory,
    pinnedRotateSpeed,
    pinnedTiltDown,
    pinnedTiltUp,
    rest,
  ])

  function recordIdle(targetId: string | null) {
    latchFrame.mode = 'idle'
    latchFrame.targetId = targetId
    latchFrame.withinEpsilon = false
    latchFrame.delta = 0
    stepArrivalLatch(latch.current, latchFrame)
  }

  // The float wraps the rig's step: it is taken off before anything reads the pose and put back
  // after, so the controls, the pinned step, the glide and the arrival latch all see the camera
  // exactly where it would be without it. While suspended (the inner-sky crossing owns the camera)
  // the float is neither stepped nor written, so it resumes where it stopped.
  useFrame((_, delta) => {
    if (suspended) {
      stepRig(delta)
      return
    }
    const movedBetween = liftRestFloat(camera, rest)
    if (!restFloat) {
      stepRig(delta)
      return
    }
    rest.stepStart.copy(camera.position)
    rest.stepStartQuaternion.copy(camera.quaternion)
    rest.idleFrame = false
    stepRig(delta)
    const lookDistance = camera.position.distanceTo(lookTarget)
    // Movement is what a viewer could see: faster than `stillRate` of the look distance per second,
    // or a turn faster than `stillRate` radians per second. Below it — a damped control's coast,
    // TrackballControls' endless 1 ± ulp zoom rescale — the pose is at rest, and it still follows
    // whatever the controls wrote. Gestures and between-frame writes end calm at any size.
    const reach = restFloat.stillRate * lookDistance * delta
    const movedWithin =
      camera.position.distanceToSquared(rest.stepStart) > reach * reach ||
      turnAngle(rest.turn, rest.stepStartQuaternion, camera.quaternion) >
        restFloat.stillRate * delta
    const frame = rest.frame
    frame.delta = delta
    frame.calm =
      rest.idleFrame &&
      rest.pointers.size === 0 &&
      !reducedMotion &&
      (!pinned || pinnedMemory.settled) &&
      !movedBetween &&
      !movedWithin
    frame.reducedMotion = reducedMotion
    frame.lookDistance = lookDistance
    frame.right.copy(UNIT_X).applyQuaternion(camera.quaternion)
    frame.up.copy(UNIT_Y).applyQuaternion(camera.quaternion)
    stepRestFloat(rest.state, frame, restFloat)
    lowerRestFloat(camera, rest)
  })

  function stepRig(delta: number) {
    if (suspended) {
      if (controlsRef.current) controlsRef.current.enabled = false
      return
    }
    const pose = getPose()
    const controls = controlsRef.current
    // Spent here rather than inside the pinned step, so a rig that opened free has already used its
    // opening frame by the time a viewer swaps into pinned and expects to watch the camera move.
    const opening = pinnedMemory.firstFrame
    pinnedMemory.firstFrame = false

    if (pose.mode === 'idle' || !pose.target) {
      rest.idleFrame = true
      recordIdle(pose.targetId)
      if (pinned) {
        pinnedStep.controls = controls
        pinnedStep.delta = delta
        pinnedStep.view = getPinnedView()
        pinnedStep.instant = opening
        stepPinnedView(pinnedStep)
        return
      }
      if (controls) {
        controls.enabled = true
        controls.update()
        lookTarget.copy(controls.target)
      }
      return
    }

    // The glide owns the camera. If the panel closes before arrival, the next idle frame
    // must return home before treating the current zoom and angle as the viewer's choice.
    pinnedMemory.settled = false
    if (controls) controls.enabled = false
    targetVec.set(pose.target[0], pose.target[1], pose.target[2])
    approach.copy(camera.position).sub(targetVec)
    if (approach.lengthSq() < 1e-6) approach.set(0, 0, 1)
    approach.normalize().multiplyScalar(framingDistance)
    cameraGoal.copy(targetVec).add(approach)

    const lambda = pose.mode === 'focusing' ? glideLambda.focusing : glideLambda.flying
    camera.position.x = MathUtils.damp(camera.position.x, cameraGoal.x, lambda, delta)
    camera.position.y = MathUtils.damp(camera.position.y, cameraGoal.y, lambda, delta)
    camera.position.z = MathUtils.damp(camera.position.z, cameraGoal.z, lambda, delta)
    lookTarget.x = MathUtils.damp(lookTarget.x, targetVec.x, lambda, delta)
    lookTarget.y = MathUtils.damp(lookTarget.y, targetVec.y, lambda, delta)
    lookTarget.z = MathUtils.damp(lookTarget.z, targetVec.z, lambda, delta)
    if (controls) controls.target.copy(lookTarget)
    camera.lookAt(lookTarget)

    // Arrival latch (pure reducer, unit-tested): fires ARRIVED once per glide when the camera
    // settles inside the epsilon shell, re-arms on drift out of it OR on a retarget (target id
    // change — even across an unobserved idle frame), and force-arrives past
    // arriveTimeoutSeconds so a glide can never strand the rig with controls disabled.
    latchFrame.mode = pose.mode
    latchFrame.targetId = pose.targetId
    latchFrame.withinEpsilon =
      camera.position.distanceTo(cameraGoal) < arriveEpsilon &&
      lookTarget.distanceTo(targetVec) < arriveEpsilon
    latchFrame.delta = delta
    if (stepArrivalLatch(latch.current, latchFrame) && onArrived) {
      onArrived()
      // The same command can arrive again before an idle frame. Only an observed idle
      // completes the glide, so an unacknowledged arrival stays latched.
      const next = getPose()
      if (next.mode === 'idle') recordIdle(next.targetId)
    }
  }

  return null
}

/** What the float carries between frames. Mutated in place — this runs every frame. */
interface RestFloatMemory {
  readonly state: ReturnType<typeof createRestFloatState>
  readonly frame: Mutable<RestFloatFrame> & { readonly right: Vector3; readonly up: Vector3 }
  /** The un-floated camera position: where the last step, or the last input, left the camera. */
  readonly base: Vector3
  /** What the camera holds as the rig last left it, compared exactly to tell any other writer apart. */
  readonly written: Vector3
  /** The camera orientation the rig last left; the float never changes it. */
  readonly quaternion: Quaternion
  /** This frame's offset, added once on top of `base`. */
  readonly offset: Vector3
  readonly stepStart: Vector3
  readonly stepStartQuaternion: Quaternion
  /** Scratch for the turn between the step's start and end. */
  readonly turn: Quaternion
  /** False until a frame has recorded the pose; nothing to compare against before that. */
  recorded: boolean
  /**
   * Pointers down on the canvas, id to pointer type: while any is, a gesture is live and nothing is
   * calm.
   */
  readonly pointers: Map<number, string>
  /** Set by the step when it ran an idle frame. */
  idleFrame: boolean
}

/** The slice of a pointer event the gesture tracker reads. */
interface PointerLike {
  readonly pointerId: number
  readonly pointerType?: string
  readonly isPrimary?: boolean
}
interface PointerEventTarget {
  addEventListener(type: string, listener: (event: PointerLike) => void): void
  removeEventListener(type: string, listener: (event: PointerLike) => void): void
}

/**
 * Keeps `pointers` to the ids down on `element`: added on `pointerdown` there, removed on
 * `pointerup` or `pointercancel` anywhere in its document (the controls capture the pointer, and
 * a release can land outside the canvas). A primary pointer going down means no older one of its
 * type is still down, so it also clears ids of that type whose release never arrived. Primary is
 * per pointer type: a mouse or pen goes down as primary while a touch is held, so ids of other
 * types are kept. Structural types keep this body typechecking in the native build, where it is
 * never reached (no DOM controls).
 */
function trackPointers(element: unknown, pointers: Map<number, string>): () => void {
  const target = element as PointerEventTarget & { readonly ownerDocument: PointerEventTarget }
  const doc = target.ownerDocument
  const down = (event: PointerLike) => {
    const type = event.pointerType ?? ''
    if (event.isPrimary) {
      for (const [id, held] of pointers) if (held === type) pointers.delete(id)
    }
    pointers.set(event.pointerId, type)
  }
  const up = (event: PointerLike) => {
    pointers.delete(event.pointerId)
  }
  target.addEventListener('pointerdown', down)
  doc.addEventListener('pointerup', up)
  doc.addEventListener('pointercancel', up)
  return () => {
    target.removeEventListener('pointerdown', down)
    doc.removeEventListener('pointerup', up)
    doc.removeEventListener('pointercancel', up)
    pointers.clear()
  }
}

/**
 * The angle of the turn from `from` to `to`, in radians. Read from the relative rotation's axis
 * and scalar parts with atan2 rather than `Quaternion.angleTo`'s acos of a dot product: near zero
 * the acos is blind below ~3e-8 rad and the dot shifts with any rounding in the quaternions' norm,
 * where this ratio stays exact enough for a per-frame threshold of a few 1e-7 rad.
 */
function turnAngle(scratch: Quaternion, from: Quaternion, to: Quaternion): number {
  scratch.copy(from).conjugate().multiply(to)
  const axis = Math.hypot(scratch.x, scratch.y, scratch.z)
  return 2 * Math.atan2(axis, Math.abs(scratch.w))
}

/**
 * Takes the float off the camera and reports whether something else moved it since the rig last
 * left it.
 *
 * When the camera still holds exactly what the rig wrote, the un-floated position is copied back,
 * so nothing is subtracted and nothing drifts by rounding. Anything else is another writer's pose
 * and is kept as it is — never adjusted by arithmetic on top — as the new un-floated pose, with the
 * float dropped. Controls never land here: their gestures lift the float at `start`, before they
 * touch the camera.
 */
function liftRestFloat(camera: Camera, rest: RestFloatMemory): boolean {
  if (!rest.recorded) return false
  if (camera.position.equals(rest.written) && camera.quaternion.equals(rest.quaternion)) {
    camera.position.copy(rest.base)
    rest.written.copy(rest.base)
    return false
  }
  resetRestFloat(rest.state)
  rest.base.copy(camera.position)
  rest.written.copy(camera.position)
  rest.quaternion.copy(camera.quaternion)
  return true
}

/** Puts the float on top of the pose the step left, remembering both to take it off again. */
function lowerRestFloat(camera: Camera, rest: RestFloatMemory) {
  const { offset } = rest.state
  rest.base.copy(camera.position)
  rest.quaternion.copy(camera.quaternion)
  rest.offset.set(offset.x, offset.y, offset.z)
  camera.position.add(rest.offset)
  rest.written.copy(camera.position)
  rest.recorded = true
}

/** What the pinned view remembers between frames. Mutated in place — this runs every frame. */
interface PinnedMemory {
  /** The pose the viewer chose for themselves, to come back to once nothing holds the frame. */
  readonly home: PinnedOffset
  /** False until the first pinned frame reads a pose, so turning the mode on adopts the view. */
  hasHome: boolean
  /** Whether last frame ended inside the envelope, with the camera in the controls' hands. */
  settled: boolean
  /** Whether last frame was held — the frame a hold is released on must not overwrite `home`. */
  held: boolean
  /**
   * True until this rig has drawn its first frame at all. Wherever the scene hands the camera in
   * from, a universe that OPENS pinned takes its seated pose outright rather than gliding into it —
   * easing there would spend the arrival on a swing nobody asked for. It is spent on the first
   * frame in either mode, so a later swap into pinned is a change the viewer made and gets to
   * watch happen.
   */
  firstFrame: boolean
}

interface PinnedStep {
  readonly controls: RigControls | null
  readonly camera: Camera
  readonly delta: number
  readonly view: PinnedView
  readonly envelope: PinnedEnvelope
  readonly lookTarget: Vector3
  readonly pinnedCenter: Vector3
  readonly cameraGoal: Vector3
  readonly memory: PinnedMemory
  /** This rig's opening frame — take the pose outright instead of easing into it. */
  readonly instant: boolean
  /** Elevation the opening pose is seated at (inside the tilt allowance). */
  readonly openingElevation: number
  readonly liveOffset: PinnedOffset
  readonly goalRotation: Matrix4
  readonly goalQuaternion: Quaternion
  readonly returnLambda: number
  readonly arriveEpsilon: number
}

/**
 * One frame of the pinned view.
 *
 * The camera orbits a centre that eases toward whatever the scene says it should hold — the middle
 * of the stars, or a star that has taken the frame. Where the camera stands relative to that centre
 * is one bounded offset (azimuth · tilt off the flat · distance), and the rig only ever does two
 * things with it:
 *
 * - **already there** — hand the camera to the orbit controls, which are what keep it inside the
 *   envelope, and keep reading the pose back out as the one to return to.
 * - **not there yet** — a glide has just let go, a hold has just been released, or the mode was only
 *   now turned on — ease position and slerp orientation toward the goal, with the controls off so
 *   nothing snaps.
 *
 * The reading-back is what makes a release a RETURN: while something holds the frame it stops, so
 * the pose that letting go comes back to is the one the viewer last chose rather than the one a
 * glide left them in. It resumes only a frame after the hold ends, once the return has landed.
 */
function stepPinnedView({
  controls,
  camera,
  delta,
  view,
  envelope,
  lookTarget,
  pinnedCenter,
  cameraGoal,
  memory,
  instant,
  openingElevation,
  liveOffset,
  goalRotation,
  goalQuaternion,
  returnLambda,
  arriveEpsilon,
}: PinnedStep): void {
  pinnedCenter.set(view.center[0], view.center[1], view.center[2])
  if (instant) {
    lookTarget.copy(pinnedCenter)
  } else {
    lookTarget.x = MathUtils.damp(lookTarget.x, pinnedCenter.x, returnLambda, delta)
    lookTarget.y = MathUtils.damp(lookTarget.y, pinnedCenter.y, returnLambda, delta)
    lookTarget.z = MathUtils.damp(lookTarget.z, pinnedCenter.z, returnLambda, delta)
  }

  readPinnedOffset(liveOffset, camera.position, lookTarget, envelope)
  // Reading the live pose BEFORE the goal is computed from it is what lets a drag run: the goal a
  // settled free camera is measured against is where it already is, so moving fast under the
  // viewer's own hand never reads as having left.
  if (!memory.hasHome || (!view.held && !memory.held && memory.settled)) {
    memory.home.azimuth = liveOffset.azimuth
    memory.home.elevation = liveOffset.elevation
    memory.home.radius = liveOffset.radius
    memory.hasHome = true
  }
  // Opening at the rig's own elevation rather than at whatever the incoming camera clamps to: the
  // clamp alone would seat the view against the TOP of the allowance with nothing left to rise
  // into, and dead level would put the eye in the lens's mid-plane where its depth collapses to a
  // line. The seated rise shows the lens on arrival and still leaves tilt to spend both ways.
  if (instant) memory.home.elevation = openingElevation
  // A held frame is orbited from wherever the viewer already is; a released one returns to the pose
  // they left. Both offsets were clamped on the way in, so either goal is inside the envelope.
  const goalOffset = view.held ? liveOffset : memory.home
  pinnedCameraPosition(cameraGoal, lookTarget, goalOffset)
  goalRotation.lookAt(cameraGoal, lookTarget, WORLD_UP)
  goalQuaternion.setFromRotationMatrix(goalRotation)

  if (instant) {
    camera.position.copy(cameraGoal)
    camera.quaternion.copy(goalQuaternion)
  }

  const settled =
    camera.position.distanceTo(cameraGoal) < arriveEpsilon &&
    camera.quaternion.angleTo(goalQuaternion) < SETTLED_ANGLE
  memory.settled = settled
  memory.held = view.held

  if (settled) {
    if (controls) {
      controls.enabled = true
      controls.target.copy(lookTarget)
      controls.update()
      lookTarget.copy(controls.target)
    }
    return
  }

  if (controls) controls.enabled = false
  camera.position.x = MathUtils.damp(camera.position.x, cameraGoal.x, returnLambda, delta)
  camera.position.y = MathUtils.damp(camera.position.y, cameraGoal.y, returnLambda, delta)
  camera.position.z = MathUtils.damp(camera.position.z, cameraGoal.z, returnLambda, delta)
  // Slerped rather than re-aimed with lookAt: coming out of a free tumble the camera can be rolled
  // right over, and easing the whole orientation rights the horizon on the way in instead of
  // snapping it level on the first frame.
  camera.quaternion.slerp(goalQuaternion, 1 - Math.exp(-returnLambda * delta))
}
