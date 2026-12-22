import { useEffect, useMemo, useRef } from 'react'

import { FrameTick, SceneExposure } from '@cosimosi/3d-renderer'
import {
  SPOTLIGHT_FADE_LAMBDA,
  SPOTLIGHT_HOLD_SECONDS,
  SPOTLIGHT_SCENE_DIM,
  useSpotlightStore,
} from '@cosimosi/universe/scene'

import type { ArrivalLight } from './arrival-light.ts'

type ArrivalRef = { readonly current: Pick<ArrivalLight, 'gain'> }

/** The gain this frame applies; a dim with no arrival clock is fully lit. */
function arrivalGain(arrival: ArrivalRef | undefined): number {
  return arrival ? arrival.current.gain : 1
}

/**
 * Holds the rest of the sky back while a spotlight is on, and gives it its light back afterwards.
 *
 * This owns only the easing — how far down the scene's light is right now — and hands that to
 * `SceneExposure`, which is where a renderer is allowed to be touched (§3.4). Taking the light down
 * at the exposure rather than over the finished picture is what makes the dim behave like less
 * light: `StarLayer`'s lift on a spotlit body then composes with it, instead of the two acting on
 * opposite sides of the tone curve.
 *
 * The hold is bounded by this layer's own clock rather than by the camera's arrival, because the
 * navigation rig can force-arrive while chasing a body that is still settling; tying the dark to
 * that would let a timeout strand the universe in it.
 *
 * Reduced motion gets the same darkness with no ramp: the fade is a change of light rather than a
 * movement, and a viewer who asked for less motion still needs to be shown which memories these are.
 *
 * It is also the scene's one exposure writer for the arrival rise: the level it hands on is the
 * spotlight's dim times the gain of `arrival`, a clock the scene owns and steps before this layer's
 * frame. The scene keeps this layer mounted across the swap to the inner sky, so the rise carries
 * on there; `suspended` drops the spotlight as leaving the outer scene always has — cleared the way
 * an unmount clears it, the dim given back at once — and leaves only the gain on the exposure.
 */
export function SpotlightDim({
  reducedMotion = false,
  arrival,
  suspended = false,
}: {
  readonly reducedMotion?: boolean
  /** The scene's arrival light; omitted, the scene is fully lit. */
  readonly arrival?: ArrivalRef
  /** The inner sky is shown: no spotlight is held or eased, only the arrival gain is written. */
  readonly suspended?: boolean
}) {
  const memoryIds = useSpotlightStore((state) => state.memoryIds)
  const clear = useSpotlightStore((state) => state.clear)
  const active = memoryIds.length > 0 && !suspended
  const elapsed = useRef(0)
  // The spotlight's own eased dim, and the level written to the exposure: dim × arrival gain.
  const dim = useRef(1)
  const level = useRef(1)
  const pendingClear = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Restart the hold whenever a NEW spotlight is armed, so a second jump gets a full turn rather
  // than the tail of the previous one.
  useEffect(() => {
    elapsed.current = 0
  }, [memoryIds])

  // A spotlight belongs to the arrival it announces, so it does not outlive this layer, nor the
  // outer scene: suspending runs the same cleanup an unmount does. The clear waits one macrotask
  // because StrictMode immediately re-runs this effect after its development cleanup; a real
  // unmount or a suspend has no setup to cancel it. The identity guard also keeps a later arm from
  // being erased by an older mount's pending cleanup.
  useEffect(() => {
    if (suspended) return
    if (pendingClear.current !== null) {
      clearTimeout(pendingClear.current)
      pendingClear.current = null
    }
    return () => {
      const observed = useSpotlightStore.getState().memoryIds
      pendingClear.current = setTimeout(() => {
        pendingClear.current = null
        const spotlight = useSpotlightStore.getState()
        if (spotlight.memoryIds === observed) spotlight.clear()
      }, 0)
    }
  }, [suspended])

  const onFrame = useMemo(
    () => (delta: number) => {
      const gain = arrivalGain(arrival)
      // Leaving the outer scene gives the dim back at once, as the exposure's restore on unmount did.
      if (suspended) dim.current = 1
      if (active) {
        elapsed.current += delta
        if (elapsed.current >= SPOTLIGHT_HOLD_SECONDS) {
          clear()
          level.current = dim.current * gain
          return
        }
      } else if (dim.current === 1) {
        // No dim to ease: only the arrival gain moves the level, and once it is 1 nothing does.
        level.current = gain
        return
      }
      const target = active ? SPOTLIGHT_SCENE_DIM : 1
      dim.current = reducedMotion
        ? target
        : dim.current + (target - dim.current) * Math.min(1, SPOTLIGHT_FADE_LAMBDA * delta)
      // Settle exactly at rest, so a scene with no spotlight in it stops writing the renderer.
      if (Math.abs(dim.current - 1) < 0.001) dim.current = 1
      level.current = dim.current * gain
    },
    [active, arrival, clear, reducedMotion, suspended],
  )

  return (
    <>
      <FrameTick onFrame={onFrame} />
      <SceneExposure scaleRef={level} />
    </>
  )
}
