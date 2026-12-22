import { useEffect, useState, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { float, uniform } from 'three/tsl'
import * as THREE from 'three/webgpu'

import {
  buildEmotionGradientTexture,
  updateEmotionGradientTexture,
  type GradientStop,
} from '../assets/sky/emotion-gradient.ts'
import { loadGalaxyTexture } from '../assets/sky/galaxy-texture'
import type { SkyFrameSpin } from '../assets/sky/sky-domain.ts'
import { DEFAULT_SKY_EFFECT, resolveSkyEffect, type SkyEffect } from '../assets/sky/sky-effects.ts'
import {
  createLiveEmotionSlots,
  emotionAnchors,
  LIVE_EMOTION_CAPACITY,
} from '../assets/sky/sky-emotion.ts'
import type { SkyNodeArgs } from '../assets/sky/sky-node.ts'
import { SKY_SPHERE_RADIUS } from '../backdrop-scale.ts'
import { REDUCED_MOTION_FROZEN_TIME } from './reduced-motion.ts'

// The emotion sky: a large sphere drawn on its INNER surface (BackSide), enclosing the whole
// universe scene, shaded by a TSL effect. Not a flat screen-space wash — a real body wrapping
// the camera, so the background has depth and the effect wraps around as you look about.
// Emotion palette drives the color (via the ramp texture); the effect motion is host-timed so
// reduced motion freezes it at a developed frame.

export interface SkySphereProps {
  /** The universe's emotions (color + weight); reshapes the palette ramp. */
  readonly stops: readonly GradientStop[]
  /** Reuse one Grainient shader for frequent small palette changes in the guide. */
  readonly livePalette?: boolean
  /** Which effect shades the sphere (defaults to Galaxy). A plain key rather than the narrow
   *  union, because the effect a universe wears arrives as an opaque decoration id from outside the
   *  renderer; resolution — including the fallback for a retired key — belongs here (§3.4). */
  readonly effect?: string
  /** Centre the distant sky on a freely moving camera. */
  readonly followCamera?: boolean
  /** Freeze the animation to a static frame. */
  readonly reducedMotion?: boolean
  /**
   * How much faster the sky's own time should run right now, read every frame — 1 at rest.
   *
   * A ref rather than a value because the host writes it per frame during a time acceleration, and a
   * per-frame value may never be React state. The sky is what says time is passing: running its
   * seconds uniform fast is the effect, where a sheet over the canvas would say the transition is
   * happening to the viewer rather than to the place.
   */
  readonly rateRef?: { readonly current: number }
  /** Alpha override; when omitted, the selected effect's generated tuning is used. */
  readonly opacity?: number
  /**
   * Sphere radius. It sits between the star shell and the canvas far plane (see `UniverseCanvas`):
   * the sky is drawn on its INNER surface, so a camera that leaves the sphere loses the background
   * entirely, and a sphere past the far plane is clipped into a hole straight ahead.
   */
  readonly radius?: number
  /**
   * Which slice of `stops` the sky turns onto −Z: the whole mesh rotates so that slice's
   * `emotionAnchors` direction, the centre of its territory, lies on −Z, which is the frame centre
   * for a canvas camera looking down −Z (see `VIEW_DIRECTION`). When the effect spins its own
   * frame, the mesh turns with that spin every frame, so the faced territory holds still on −Z.
   * Absent, the mesh keeps its identity orientation. A facing that appears or disappears is taken
   * at once, since there is no previous facing to turn from; a change between two slices eases at
   * `facingLambda`. An index outside `stops` faces nothing.
   */
  readonly facing?: number
  /** Exp-damp responsiveness of a turn between two facings, per second (higher is snappier), the
   *  way the camera rig's glides take theirs. Absent or non-positive, the sky takes the new facing at
   *  once, as it does under reduced motion. */
  readonly facingLambda?: number
}

interface SkyMaterialOptions {
  readonly painting?: THREE.Texture
  readonly gradient: THREE.Texture
  readonly time: SkyNodeArgs['time']
  readonly effect: string
  readonly count: number
  readonly weights: SkyNodeArgs['weights']
  readonly opacity: number
  readonly headroom: number
}

/** A recipe's committed material, with the painting that version read. */
interface VisitedSky {
  readonly material: THREE.MeshBasicNodeMaterial
  readonly painting: THREE.Texture | undefined
}

/** The painting a recipe's material is built from. Only Galaxy reads one. */
function paintingOf(recipe: SkyEffect, painting: THREE.Texture | undefined) {
  return recipe.key === 'galaxy' ? painting : undefined
}

// Package-internal construction seam: the emotion layer uses normal alpha over the black void and
// never writes depth. It still tests depth because Three renders transparent materials after opaque
// ones; the far sphere must fail behind already-drawn stars instead of washing over them.
export function createSkyMaterial({
  gradient,
  painting,
  time,
  effect,
  count,
  weights,
  opacity,
  headroom,
}: SkyMaterialOptions): THREE.MeshBasicNodeMaterial {
  const mat = new THREE.MeshBasicNodeMaterial()
  const alpha = Math.max(0, Math.min(1, opacity))
  mat.side = THREE.BackSide
  mat.transparent = alpha < 1
  mat.depthWrite = false
  mat.depthTest = true
  mat.opacityNode = float(alpha)
  mat.colorNode = resolveSkyEffect(effect).build({
    gradient,
    painting,
    time,
    count,
    weights,
    headroom,
  })
  return mat
}

/**
 * Emotion weights as a share of the whole, so the effect reads proportions rather than raw
 * magnitudes. An all-zero (or empty-of-weight) universe spreads evenly instead of dividing by zero.
 */
export function normalizeSkyWeights(stops: readonly GradientStop[]): number[] {
  const total = stops.reduce((sum, stop) => sum + Math.max(stop.weight, 0), 0)
  return stops.map((stop) =>
    total > 0 ? Math.max(stop.weight, 0) / total : 1 / Math.max(stops.length, 1),
  )
}

/**
 * The material memo's key. Fixed precision rather than raw `toString`, so a weight that differs only
 * in float noise below what a shader can express does not buy a recompile.
 */
export function skyWeightsKey(weights: readonly number[]): string {
  return weights.map((weight) => weight.toFixed(6)).join(',')
}

/**
 * The direction a facing turns its slice toward. It is the frame centre only for a canvas camera
 * that looks down −Z, as a staged scene's straight-down camera does (the landing walkthrough's); a
 * host whose camera looks elsewhere gets the slice on −Z, wherever that falls in its frame.
 */
const VIEW_DIRECTION = new THREE.Vector3(0, 0, -1)

/**
 * The orientation that turns slice `index` of a `count`-slice sky to face the view direction, or
 * null when the index names no slice. The shortest rotation, so a territory near the horizon arrives
 * without a roll; the effects still read the local `skyDir`, so the painted sky turns as one body.
 */
export function skyFacingQuaternion(count: number, index: number): THREE.Quaternion | null {
  if (!Number.isInteger(index) || index < 0 || index >= count) return null
  const [x, y, z] = emotionAnchors(count)[index]
  return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(x, y, z), VIEW_DIRECTION)
}

// Scratch for `skyFacingAt`, which runs every frame and so allocates nothing.
const spinAxis = new THREE.Vector3()

/**
 * The facing as it stands `seconds` into the sky's clock: the static facing composed with the
 * effect's own frame spin. The shader reads its territories at the spun direction, so turning the
 * mesh by that same spin keeps the faced anchor on the view direction at every moment; without a
 * spin it is the static facing. Written into `out`, since it is evaluated every frame.
 */
export function skyFacingAt(
  facing: THREE.Quaternion,
  spin: SkyFrameSpin | undefined,
  seconds: number,
  out: THREE.Quaternion,
): THREE.Quaternion {
  if (spin === undefined) return out.copy(facing)
  spinAxis.set(spin.axis[0], spin.axis[1], spin.axis[2]).normalize()
  return out.setFromAxisAngle(spinAxis, spin.rate * seconds).premultiply(facing)
}

/** The fraction of the remaining turn one frame of `delta` seconds covers: an exponential approach,
 *  as `MathUtils.damp` takes it, so a turn can be retargeted mid-way at any frame rate. */
export function skyFacingStep(delta: number, lambda: number | undefined): number {
  if (lambda === undefined || !(lambda > 0)) return 1
  return 1 - Math.exp(-lambda * Math.max(delta, 0))
}

/**
 * One frame of the sky's facing, applied to `orientation` in place. `held` says whether a facing was
 * already applied; the return value is the same flag for the next frame. With no goal and nothing
 * held, the orientation is never touched.
 */
export function advanceSkyFacing(
  orientation: THREE.Quaternion,
  goal: THREE.Quaternion | null,
  held: boolean,
  step: number,
): boolean {
  if (goal === null) {
    if (held) orientation.identity()
    return false
  }
  if (held && step < 1) orientation.slerp(goal, step)
  else orientation.copy(goal)
  return true
}

/** What a sphere's facing reads each frame and only changes when its props do. */
export interface SkyFacingPlan {
  /** The static facing, or null when the sphere faces nothing. */
  readonly facing: THREE.Quaternion | null
  readonly spin: SkyFrameSpin | undefined
  readonly lambda: number | undefined
  /** Take the facing at once (reduced motion). */
  readonly instant: boolean
  /** Written every frame, so a frame allocates nothing. */
  readonly scratch: THREE.Quaternion
}

/**
 * One frame of the sphere's facing, applied to `orientation` in place; returns whether a facing is
 * held afterwards. While nothing is faced and nothing is still held it returns before any work, so a
 * sky that never faces pays nothing per frame.
 */
export function frameSkyFacing(
  orientation: THREE.Quaternion,
  held: boolean,
  plan: SkyFacingPlan,
  seconds: number,
  delta: number,
): boolean {
  if (plan.facing === null && !held) return false
  const goal = plan.facing && skyFacingAt(plan.facing, plan.spin, seconds, plan.scratch)
  const step = plan.instant ? 1 : skyFacingStep(delta, plan.lambda)
  return advanceSkyFacing(orientation, goal, held, step)
}

export function SkySphere({
  stops,
  livePalette = false,
  effect = livePalette ? 'grainient' : DEFAULT_SKY_EFFECT,
  reducedMotion = false,
  opacity,
  radius = SKY_SPHERE_RADIUS,
  rateRef,
  followCamera = false,
  facing,
  facingLambda,
}: SkySphereProps) {
  // Allocated once and repainted in place: a fresh texture per stops change would orphan a GPU
  // texture AND move the material memo's identity, recompiling the sky's TSL shader on every
  // refetch. It is allocated bare and painted by the layout effect below, so the memo depends on
  // nothing and the ramp is still correct before the first frame draws.
  const gradient = useMemo(() => buildEmotionGradientTexture(), [])
  const time = useMemo(() => uniform(0), [])
  const geometry = useMemo(() => new THREE.SphereGeometry(radius, 96, 48), [radius])

  // Count-structured effects (one line / eye / ring per emotion) bake structure from these, so the
  // material must rebuild when they change — a mere color swap still just repaints the ramp (below).
  const count = stops.length
  const resolved: SkyEffect = resolveSkyEffect(effect)
  const [painting, setPainting] = useState<THREE.Texture>()
  const needsPainting = resolved.key === 'galaxy' && !painting
  useEffect(() => {
    if (!needsPainting) return
    let cancelled = false
    void loadGalaxyTexture().then(
      (image) => {
        if (cancelled) {
          image.dispose()
          return
        }
        image.colorSpace = THREE.SRGBColorSpace
        image.wrapS = THREE.RepeatWrapping
        setPainting(image)
      },
      () => {
        /* Keep the bare night when the asset is unavailable. */
      },
    )
    return () => {
      cancelled = true
    }
  }, [needsPainting])
  useEffect(() => () => painting?.dispose(), [painting])

  // The weights are re-derived from their own VALUE key, so the array's identity moves only when a
  // weight actually moves. `stops` is rebuilt from every GetUniverse response, and keying the
  // material on that identity recompiles the sky's TSL shader on any refetch — including one that
  // carried the same emotions, which is the most expensive work in the scene bought by the cheapest
  // event. Round-tripping through the key rather than memoizing on `stops` keeps the material memo's
  // dependency list honest instead of hiding the real key behind a lint suppression.
  const weightsKey = skyWeightsKey(normalizeSkyWeights(stops))
  const weights = useMemo(() => weightsKey.split(',').map(Number), [weightsKey])

  // Grainient uses the blended colour alone. Count-driven recipes and larger palettes
  // keep their own full, unrolled structure. Commit the uniforms alongside the ramp.
  const slotsEnabled =
    livePalette && resolved.key === 'grainient' && count > 0 && count <= LIVE_EMOTION_CAPACITY
  const live = useMemo(() => (slotsEnabled ? createLiveEmotionSlots() : null), [slotsEnabled])
  const materialWeights = live ?? weights
  const materialCount = live ? LIVE_EMOTION_CAPACITY : count
  useLayoutEffect(() => {
    live?.update(weights)
  }, [live, weights])

  // A sphere owns only the registered recipes it visits for this set of shader inputs. Colours
  // are painted into the same texture, so changing only the colours keeps those materials valid.
  // The galaxy painting is not one of those inputs: Galaxy alone reads it, so its arrival replaces
  // that one recipe's material and leaves every other visited recipe in place.
  const palette = useMemo(
    () => ({
      materials: new Map<SkyEffect, VisitedSky>(),
      build: (recipe: SkyEffect, image: THREE.Texture | undefined) =>
        createSkyMaterial({
          gradient,
          painting: image,
          time,
          count: materialCount,
          weights: materialWeights,
          effect: recipe.key,
          opacity: opacity ?? recipe.opacity,
          headroom: recipe.headroom,
        }),
    }),
    [gradient, time, materialCount, materialWeights, opacity],
  )
  const recipePainting = paintingOf(resolved, painting)
  const material = useMemo(() => {
    const visited = palette.materials.get(resolved)
    return visited && visited.painting === recipePainting
      ? visited.material
      : palette.build(resolved, recipePainting)
  }, [palette, resolved, recipePainting])
  // A render that suspends may never attach its material. Only a committed choice is retained, and
  // a version this commit leaves behind is released with it: Galaxy's bare night once the painting
  // is in, whether or not Galaxy is the recipe shown.
  useLayoutEffect(() => {
    for (const [recipe, visited] of palette.materials) {
      const current =
        recipe === resolved
          ? visited.material === material
          : visited.painting === paintingOf(recipe, painting)
      if (current) continue
      palette.materials.delete(recipe)
      visited.material.dispose()
    }
    if (!palette.materials.has(resolved)) {
      palette.materials.set(resolved, { material, painting: paintingOf(resolved, painting) })
    }
  }, [palette, resolved, material, painting])

  // Repaint the ramp when the emotions change (no material rebuild). A LAYOUT effect, so the first
  // paint lands before R3F's first rendered frame rather than after it — a passive effect would let
  // one frame draw the unpainted (black) ramp.
  useLayoutEffect(() => updateEmotionGradientTexture(gradient, stops), [gradient, stops])

  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => gradient.dispose(), [gradient])
  const activePalette = useRef<typeof palette | null>(null)
  useEffect(() => {
    activePalette.current = palette
    return () => {
      activePalette.current = null
      // StrictMode reconnects the same owner before this microtask. A replaced palette or an
      // unmounted sphere has no further use for its visited materials.
      queueMicrotask(() => {
        if (activePalette.current === palette) return
        for (const visited of palette.materials.values()) visited.material.dispose()
        palette.materials.clear()
      })
    }
  }, [palette])

  const frozen = useRef(false)
  useFrame((_, delta) => {
    if (reducedMotion) {
      if (!frozen.current) {
        time.value = REDUCED_MOTION_FROZEN_TIME
        frozen.current = true
      }
      return
    }
    frozen.current = false
    // A non-finite or negative rate would strand or rewind the sky, so it is coerced rather than
    // trusted — the host writing it is a rAF loop in another widget.
    const rate = rateRef ? rateRef.current : 1
    time.value += delta * (Number.isFinite(rate) && rate > 0 ? rate : 1)
  })

  const mesh = useRef<THREE.Mesh>(null)
  const staticFacing = useMemo(
    () => (facing === undefined ? null : skyFacingQuaternion(count, facing)),
    [count, facing],
  )
  const facingHeld = useRef(false)
  const facingScratch = useMemo(() => new THREE.Quaternion(), [])
  const spin = resolved.spin
  const facingPlan = useMemo<SkyFacingPlan>(
    () => ({
      facing: staticFacing,
      spin,
      lambda: facingLambda,
      instant: reducedMotion,
      scratch: facingScratch,
    }),
    [staticFacing, spin, facingLambda, reducedMotion, facingScratch],
  )
  // Registered after the clock's frame above, so the spin is read at the time this frame draws.
  useFrame(({ camera }, delta) => {
    const body = mesh.current
    if (!body) return
    if (followCamera) body.position.copy(camera.position)
    else body.position.set(0, 0, 0)
    facingHeld.current = frameSkyFacing(
      body.quaternion,
      facingHeld.current,
      facingPlan,
      time.value,
      delta,
    )
  })

  // The rigs that move the camera mount after the sky and run later in the same frame, so the copy
  // above can hold last frame's eye. The renderer calls this with the camera the frame is drawn
  // with, after every frame callback, so a followed sphere is centred on the final pose. The frame
  // copy stays: without a draw (a parked or headless host) the sphere still sits where it did.
  const followAtDraw = useMemo<THREE.Object3D['onBeforeRender']>(
    () =>
      followCamera
        ? (_renderer, _scene, camera) => {
            const body = mesh.current
            if (!body) return
            body.position.copy(camera.position)
            body.updateMatrixWorld()
          }
        : () => {},
    [followCamera],
  )

  return (
    <mesh
      ref={mesh}
      visible={count > 0 || resolved.key === 'galaxy'}
      geometry={geometry}
      material={material}
      frustumCulled={false}
      renderOrder={-3}
      onBeforeRender={followAtDraw}
    />
  )
}
