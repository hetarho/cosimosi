import {
  AdaptiveDprLayer,
  FrameTick,
  NavigationRig,
  PostFX,
  STAR_FIELD_PROFILE,
  SkySphere,
  StarField,
  type BloomParams,
  type StarFieldProfile,
} from '@cosimosi/3d-renderer'
import {
  LATENT_WEB_DETAIL,
  UNIVERSE_CAMERA_RIG,
  type LatentWebDetail,
} from '@cosimosi/universe/scene'
import { useMemo, useRef } from 'react'
import {
  advanceSkyRate,
  gistGlow,
  useAdvanceAnnouncementStore,
  useAdvanceSweepStore,
  useEpisodicMemoryStore,
} from '@cosimosi/universe'

import { createArrivalLight, stepArrivalLight } from './arrival-light.ts'
import { AwakenNeuron } from './AwakenNeuron.tsx'
import { CellStarLayer } from './CellStarLayer.tsx'
import { FilamentLayer } from './FilamentLayer.tsx'
import { GistGlowLayer } from './GistGlowLayer.tsx'
import { CrossingCamera, InnerSkyScene } from './InnerSkyScene.tsx'
import type { InnerSkyVisit } from './use-inner-sky.ts'
import { LatentWebLayer } from './LatentWebLayer.tsx'
import { NebulaField } from './NebulaField.tsx'
import { SpotlightDim } from './SpotlightDim.tsx'
import { StarLayer } from './StarLayer.tsx'
import type { UniverseSceneState } from './use-universe-scene.ts'

const EMPTY_NODE_INDEX: Readonly<Record<string, number>> = {}

/** Everything the two ambient backdrop layers cost, as one platform bundle. */
export interface UniverseBackdropProfile {
  /** Background star count + shell radius — read together, they carry the nesting invariant. */
  readonly starField: StarFieldProfile
  /** How finely the latent web is strung and how far it runs. */
  readonly latentWeb: LatentWebDetail
}

/** The shipped backdrop fidelity per platform. A host states which one it is; there is no default,
 *  because a host that forgets would silently put the web budget on a phone (§3.5). */
export const UNIVERSE_BACKDROP = {
  web: { starField: STAR_FIELD_PROFILE.web, latentWeb: LATENT_WEB_DETAIL.web },
  mobile: { starField: STAR_FIELD_PROFILE.mobile, latentWeb: LATENT_WEB_DETAIL.mobile },
} as const satisfies Record<string, UniverseBackdropProfile>

export interface UniverseSceneLayersProps {
  /** Everything computed outside the canvas by `useUniverseScene`. */
  readonly scene: UniverseSceneState
  readonly visit: InnerSkyVisit
  readonly onEnterInnerSky: () => void
  /** From the active skin — a scene default, never a purchasable decoration ([V10][I11]). */
  readonly bloom: BloomParams
  /** This platform's ambient backdrop budget — `UNIVERSE_BACKDROP.web` or `.mobile`. */
  readonly backdrop: UniverseBackdropProfile
  readonly reducedMotion: boolean
  /** Lower-fidelity color field for the native MVP; omitted, the field uses its own default. */
  readonly nebulaResolution?: number
  /**
   * Where adaptive quality's pixel-ratio steps land. Required, not optional: both hosts resolve
   * their `dpr` PROP into the R3F store, so a shell that forgot this would silently render at a
   * fixed ratio and the adaptive walk would look like it was working (see `AdaptiveDprLayer`).
   * The shell holds the value in state; must be stable across renders.
   */
  readonly onPixelRatio: (pixelRatio: number) => void
}

/**
 * The universe scene itself: every layer, in the one order that works, for both platforms.
 *
 * It renders INSIDE the canvas host, which is why it takes everything as props — React context does
 * not cross the R3F reconciler, so nothing in here may reach for app context. `useUniverseScene`
 * runs outside and hands its result down.
 *
 * The sky stays mounted for the whole visit. During a crossing the outside universe keeps drawing
 * on the far part and gives way to the inner stars only on the near part, inside the swelling glow
 * (CONSOL-22); one camera owner holds the view across that swap. While a flight exists no outside
 * body takes a focus, a fly or an enter.
 * `PostFX` must come last because it takes over the render loop.
 */
export function UniverseSceneLayers({
  scene,
  visit,
  onEnterInnerSky,
  bloom,
  backdrop,
  reducedMotion,
  nebulaResolution,
  onPixelRatio,
}: UniverseSceneLayersProps) {
  // The arrival rise belongs to the layers' whole life, not to the outer scene: it carries on through
  // the inner sky and never rises a second time on return. Its stepper is the first frame callback
  // and `SpotlightDim`, the one exposure writer, mounts right after it in both branches, so each
  // frame applies the gain of the frames before it.
  const arrival = useRef(createArrivalLight(reducedMotion))
  const stepArrival = useMemo(
    () => (delta: number) => stepArrivalLight(arrival.current, delta, reducedMotion),
    [reducedMotion],
  )
  const advancePending = useAdvanceAnnouncementStore((state) => state.pending !== null)
  const sweeping = useAdvanceSweepStore((state) => state.sampledTime !== null)
  const arrivalIds = useEpisodicMemoryStore((state) => state.pendingIds)
  const {
    bridge,
    nodeIndex,
    neuronCount,
    latentWeb,
    newNeuronIds,
    paletteVersion,
    skyStops,
    wearing,
    sceneTime,
    pinned,
    getPose,
    getPinnedView,
    onArrived,
    pump,
    focusNeuron,
    flyToNeuron,
    focusMemory,
    flyToMemory,
    resolveAnchors,
  } = scene
  const { flight, near, memories } = visit
  const inner = !!flight && near
  const glow = useMemo(() => {
    void paletteVersion
    return gistGlow(memories)
  }, [memories, paletteVersion])

  return (
    <>
      <FrameTick onFrame={stepArrival} />
      <SpotlightDim reducedMotion={reducedMotion} arrival={arrival} suspended={inner} />
      {/* A chosen backdrop returns with the outer scene on the far part of each crossing. */}
      <SkySphere
        stops={skyStops}
        effect={inner ? 'galaxy' : wearing.BACKGROUND}
        followCamera={inner}
        radius={inner ? 14000 : undefined}
        reducedMotion={reducedMotion}
        rateRef={advanceSkyRate}
      />
      {flight && <CrossingCamera flight={flight} near={near} onFrame={visit.frame} />}
      {inner ? (
        <InnerSkyScene
          flight={flight}
          glow={glow}
          instances={visit.instances}
          shape={wearing.GIST_SHADER}
          compact={backdrop === UNIVERSE_BACKDROP.mobile}
        />
      ) : (
        <>
          {/* The backdrop is two worn choices poured together — a mote (form · colour) into a mote
          field (place · density · twinkle) — over this platform's own count and radius, which are a
          budget rather than a taste and so are never for sale. */}
          <StarField
            {...backdrop.starField}
            mote={wearing.MOTE}
            field={wearing.MOTE_FIELD}
            reducedMotion={reducedMotion}
          />
          {/* Emotion color field: additive mood-color blend behind the latent web and bodies
          (renderOrder -2). Memories share the star layer's buffer slots [neuronCount, …). */}
          <NebulaField
            paletteVersion={paletteVersion}
            positions={bridge.coordinates}
            firstNodeIndex={neuronCount}
            resolution={nebulaResolution}
          />
          {/* The latent web (renderOrder -1): the unlit tissue the latent neurons form, lit where the
          memories are and by the glow of the published gists from the world origin. It fills the
          lens and thins out evenly beyond it, so inside and outside are one volume. */}
          <LatentWebLayer
            web={latentWeb}
            positions={bridge.coordinates}
            firstNodeIndex={neuronCount}
            paletteVersion={paletteVersion}
            reducedMotion={reducedMotion}
          />
          <CellStarLayer
            positions={bridge.coordinates}
            onFocus={flight ? undefined : focusNeuron}
            onFly={flight ? undefined : flyToNeuron}
          />
          <StarLayer
            paletteVersion={paletteVersion}
            arrivalPaused={advancePending || sweeping}
            arrivalIds={arrivalIds}
            shape={wearing.STAR_SHADER}
            positions={bridge.coordinates}
            firstNodeIndex={neuronCount}
            universeTime={sceneTime}
            reducedMotion={reducedMotion}
            onFocus={flight ? undefined : focusMemory}
            onFly={flight ? undefined : flyToMemory}
          />
          <FilamentLayer
            positions={bridge.coordinates}
            neuronIndexById={nodeIndex?.neurons ?? EMPTY_NODE_INDEX}
            universeTime={sceneTime}
            reducedMotion={reducedMotion}
          />
          <GistGlowLayer
            memories={memories}
            paletteVersion={paletteVersion}
            positions={bridge.coordinates}
            memoryIndexById={nodeIndex?.episodicMemories ?? EMPTY_NODE_INDEX}
            onEnterInnerSky={flight ? undefined : onEnterInnerSky}
            flight={flight}
            reducedMotion={reducedMotion}
          />
          <AwakenNeuron
            field={latentWeb.knots}
            newNeuronIds={newNeuronIds}
            resolveAnchors={resolveAnchors}
            positions={bridge.coordinates}
            neuronIndexById={nodeIndex?.neurons ?? EMPTY_NODE_INDEX}
            reducedMotion={reducedMotion}
          />
        </>
      )}
      <NavigationRig
        suspended={!!flight}
        getPose={getPose}
        getPinnedView={getPinnedView}
        pinned={pinned}
        onArrived={onArrived}
        {...UNIVERSE_CAMERA_RIG}
      />
      <FrameTick onFrame={pump} />
      <AdaptiveDprLayer onPixelRatio={onPixelRatio} />
      <PostFX bloom={bloom} />
    </>
  )
}
