import { useCallback, useMemo } from 'react'

import {
  CameraControls,
  DrivenCamera,
  FrameTick,
  GIST_INSTANCE_DIFFUSE,
  GIST_INSTANCE_TINT,
  GatedGroup,
  HaloSprite,
  InstancedNodeLayer,
  PostFX,
  ScreenAnchors,
  SkySphere,
  StarField,
  createInnerStarBodySource,
  type BloomParams,
  type CoordinateBufferRef,
  type DrivenCameraPose,
  type InstanceChannels,
  type ScreenAnchorsProps,
} from '@cosimosi/3d-renderer'
import {
  CORE_GLOW_RADIUS,
  INNER_SKY_LIGHT_REACH,
  INNER_SKY_RADIUS,
  INNER_SKY_STAR_SIZE,
  UNIVERSE_CAMERA_ENVELOPE,
  coreGlowIntensity,
  innerSkyCameraPose,
  outerUniverseVisible,
  stepInnerSky,
  type InnerSkyRuntime,
  type InnerSkyStar,
} from '@cosimosi/universe/scene'

import { CellStarLayer } from './CellStarLayer.tsx'
import { FilamentLayer } from './FilamentLayer.tsx'
import { LatentWebLayer } from './LatentWebLayer.tsx'
import { NebulaField } from './NebulaField.tsx'
import { StarLayer } from './StarLayer.tsx'
import type { UniverseBackdropProfile } from './UniverseSceneLayers.tsx'
import type { SceneAssembly } from './use-scene-assembly.ts'

const EMPTY_NODE_INDEX: Readonly<Record<string, number>> = {}
const ORIGIN: readonly [number, number, number] = [0, 0, 0]
const orbitOrigin = () => ORIGIN
/** Runs before the camera's drive (−2) and the screen anchors (−1): both read what it writes. */
const INNER_SKY_STEP_PRIORITY = -3
/**
 * The core glow's two tones, linear RGB: a near-white heart with a faint lavender edge. Authored
 * light, outside the emotion seam: the glow is every gist at once, so it wears no one feeling.
 */
const CORE_GLOW_HEART: readonly [number, number, number] = [1, 0.93, 0.84]
const CORE_GLOW_EDGE: readonly [number, number, number] = [0.42, 0.34, 0.95]

/** One inner-sky frame over whatever layout the sim presents right now. */
function stepFromLayout(
  runtime: InnerSkyRuntime,
  coordinates: CoordinateBufferRef,
  delta: number,
  reducedMotion: boolean,
): void {
  stepInnerSky(runtime, coordinates.current, delta, reducedMotion)
}

export interface InnerSkySceneLayersProps {
  /** The universe assembled by `useSceneAssembly` over the bench's fixtures. */
  readonly assembly: SceneAssembly
  readonly universeTime: string | null
  /** The inner sky's per-frame state, owned by the host and never React state. */
  readonly runtime: InnerSkyRuntime
  /** One per published gist; empty means no glow and no entrance. */
  readonly stars: readonly InnerSkyStar[]
  /**
   * True from the press on the glow until the crossing back has landed: the camera is the crossing's
   * and then the inside view's. False hands it to the outside controls, which pick it up where the
   * crossing left it — exactly the pose it entered from.
   */
  readonly driven: boolean
  readonly bloom: BloomParams
  readonly backdrop: UniverseBackdropProfile
  readonly reducedMotion: boolean
  /** Where each inner star is on screen, every frame — the DOM hit areas follow it. */
  readonly onProject: ScreenAnchorsProps['onProject']
}

/**
 * The inner-sky bench's scene (one-universe prototype, variant c). The outside is the universe as it
 * is — sky, backdrop, colour field, latent web, neurons, stars and filaments — with ONE glow at the
 * centre in place of the lifted gist copies. Inside, the same sky and backdrop surround the viewer
 * and the gists sit around them, each on its memory's own direction.
 *
 * Layer order (VIS-29): sky, backdrop, then the outside bodies behind one gate (colour field, web,
 * cell-stars, stars, filaments — hidden once the light fills the frame), then the inner stars where
 * the gist bodies sat, then the core glow, the camera, and `PostFX` last.
 */
export function InnerSkySceneLayers({
  assembly,
  universeTime,
  runtime,
  stars,
  driven,
  bloom,
  backdrop,
  reducedMotion,
  onProject,
}: InnerSkySceneLayersProps) {
  const { bridge, nodeIndex, neuronCount, latentWeb, skyStops, paletteVersion, pump } = assembly
  const coordinates = bridge.coordinates
  const step = useCallback(
    (delta: number) => stepFromLayout(runtime, coordinates, delta, reducedMotion),
    [runtime, coordinates, reducedMotion],
  )
  const drive = useCallback(
    (_delta: number, start: DrivenCameraPose, out: DrivenCameraPose) =>
      innerSkyCameraPose(runtime, start, out),
    [runtime],
  )
  const outsideVisible = useCallback(() => outerUniverseVisible(runtime.depth), [runtime])
  // Only once a crossing has begun: outside, a camera zoomed close to the centre would otherwise
  // see every gist piled into one additive point on top of the glow.
  const insideVisible = useCallback(() => runtime.depth > 0, [runtime])
  const glow = useCallback(() => coreGlowIntensity(runtime.depth), [runtime])

  return (
    <>
      <SkySphere stops={skyStops} reducedMotion={reducedMotion} />
      <StarField {...backdrop.starField} reducedMotion={reducedMotion} />
      <FrameTick onFrame={step} priority={INNER_SKY_STEP_PRIORITY} />
      <GatedGroup isVisible={outsideVisible}>
        <NebulaField
          paletteVersion={paletteVersion}
          positions={bridge.coordinates}
          firstNodeIndex={neuronCount}
        />
        <LatentWebLayer
          web={latentWeb}
          positions={bridge.coordinates}
          firstNodeIndex={neuronCount}
          paletteVersion={paletteVersion}
          reducedMotion={reducedMotion}
        />
        <CellStarLayer positions={bridge.coordinates} />
        <StarLayer
          paletteVersion={paletteVersion}
          positions={bridge.coordinates}
          firstNodeIndex={neuronCount}
          universeTime={universeTime}
          reducedMotion={reducedMotion}
        />
        <FilamentLayer
          positions={bridge.coordinates}
          neuronIndexById={nodeIndex?.neurons ?? EMPTY_NODE_INDEX}
          universeTime={universeTime}
          reducedMotion={reducedMotion}
        />
      </GatedGroup>
      {/* Where the gist bodies sat: one inner star per published gist. On the way in they overlap
          at the centre inside the glow, then separate around the viewer as the light fills the
          frame. Gated rather than unmounted, so its pipeline outlives a crossing. */}
      <GatedGroup isVisible={insideVisible}>
        <InnerStarLayer runtime={runtime} stars={stars} />
      </GatedGroup>
      {stars.length > 0 ? (
        <HaloSprite
          center={ORIGIN}
          radius={CORE_GLOW_RADIUS}
          getIntensity={glow}
          coreColor={CORE_GLOW_HEART}
          edgeColor={CORE_GLOW_EDGE}
        />
      ) : null}
      {driven ? (
        <DrivenCamera drive={drive} />
      ) : (
        <CameraControls {...UNIVERSE_CAMERA_ENVELOPE} getInitialTarget={orbitOrigin} />
      )}
      <ScreenAnchors positions={runtime.output} count={stars.length} onProject={onProject} />
      <FrameTick onFrame={pump} />
      <PostFX bloom={bloom} />
    </>
  )
}

/** The inner stars: the gist body's light, one size for all, placed by the runtime each frame. */
function InnerStarLayer({
  runtime,
  stars,
}: {
  readonly runtime: InnerSkyRuntime
  readonly stars: readonly InnerSkyStar[]
}) {
  const source = useMemo(
    () =>
      createInnerStarBodySource({ nearDistance: INNER_SKY_RADIUS, reach: INNER_SKY_LIGHT_REACH }),
    [],
  )
  const channels = useMemo<InstanceChannels>(() => {
    const tint = new Float32Array(stars.length * 3)
    const softness = new Float32Array(stars.length)
    stars.forEach((star, i) => {
      tint[i * 3] = star.tint[0]
      tint[i * 3 + 1] = star.tint[1]
      tint[i * 3 + 2] = star.tint[2]
      softness[i] = star.softness
    })
    return {
      attributes: [
        { name: GIST_INSTANCE_TINT, array: tint, itemSize: 3 },
        { name: GIST_INSTANCE_DIFFUSE, array: softness, itemSize: 1 },
      ],
    }
  }, [stars])
  // The runtime already wrote this frame's places; a star with no coordinate yet stays hidden.
  const place = useCallback((index: number, buffer: Float32Array, out: Float32Array) => {
    const x = buffer[index * 3] ?? Number.NaN
    const y = buffer[index * 3 + 1] ?? Number.NaN
    const z = buffer[index * 3 + 2] ?? Number.NaN
    if (!Number.isFinite(x + y + z)) return false
    out[0] = x
    out[1] = y
    out[2] = z
    return true
  }, [])
  // The runtime bumps the buffer's version every frame it writes, so the layer keys on that.
  const settled = useCallback(() => false, [])

  return (
    <InstancedNodeLayer
      source={source}
      bodyId="inner-star"
      kind="shader"
      count={stars.length}
      positions={runtime.output}
      scale={INNER_SKY_STAR_SIZE}
      channels={channels}
      getInstancePosition={place}
      isPositionAnimating={settled}
    />
  )
}
