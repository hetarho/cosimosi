import {
  AdaptiveDprLayer,
  FrameTick,
  NavigationRig,
  MemoryPassage,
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
import {
  advanceSkyRate,
  tickFlight,
  projectFlight,
  useAdvanceAnnouncementStore,
  useAdvanceSweepStore,
  useEpisodicMemoryStore,
} from '@cosimosi/universe'

import { AwakenNeuron } from './AwakenNeuron.tsx'
import { CellStarLayer } from './CellStarLayer.tsx'
import { FilamentLayer } from './FilamentLayer.tsx'
import { GistStarLayer } from './GistStarLayer.tsx'
import { GistGlowLayer } from './GistGlowLayer.tsx'
import { InnerSkyScene } from './InnerSkyScene.tsx'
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
 * The sky stays mounted while the outer field and web give way to the inner stars.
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

  const travelling = !visit.panorama && visit.flight
  const sky = (
    <SkySphere
      stops={skyStops}
      effect={travelling ? 'galaxy' : wearing.BACKGROUND}
      followCamera={!!travelling}
      radius={travelling ? 14000 : undefined}
      reducedMotion={reducedMotion}
      rateRef={advanceSkyRate}
    />
  )
  const world = (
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
          memories and their gists are. It runs from well outside the lens up through the gist sheet,
          so the two stores are one tissue with a lit floor and a lit ceiling. */}
      <LatentWebLayer
        web={latentWeb}
        positions={bridge.coordinates}
        firstNodeIndex={neuronCount}
        paletteVersion={paletteVersion}
        reducedMotion={reducedMotion}
      />
      <CellStarLayer positions={bridge.coordinates} onFocus={focusNeuron} onFly={flyToNeuron} />
      <StarLayer
        paletteVersion={paletteVersion}
        arrivalPaused={advancePending || sweeping}
        arrivalIds={arrivalIds}
        shape={wearing.STAR_SHADER}
        positions={bridge.coordinates}
        firstNodeIndex={neuronCount}
        universeTime={sceneTime}
        reducedMotion={reducedMotion}
        onFocus={focusMemory}
        onFly={flyToMemory}
      />
      <FilamentLayer
        positions={bridge.coordinates}
        neuronIndexById={nodeIndex?.neurons ?? EMPTY_NODE_INDEX}
        universeTime={sceneTime}
        reducedMotion={reducedMotion}
      />
      <GistGlowLayer
        memories={visit.memories}
        paletteVersion={paletteVersion}
        positions={bridge.coordinates}
        memoryIndexById={nodeIndex?.episodicMemories ?? EMPTY_NODE_INDEX}
        onEnterInnerSky={onEnterInnerSky}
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
      <SpotlightDim reducedMotion={reducedMotion} />
    </>
  )
  const flight = visit.flight
  return (
    <>
      {visit.panorama ? (
        <MemoryPassage
          exterior={
            <>
              {sky}
              {world}
            </>
          }
          flight={flight}
          advance={(dt, w, h) => {
            if (!flight) return
            tickFlight(flight, dt)
            projectFlight(flight, w, h)
            visit.frame()
          }}
        >
          {flight && <GistStarLayer layout={flight.map} instances={visit.instances} recall />}
        </MemoryPassage>
      ) : (
        <>
          {sky}
          {visit.flight ? (
            <InnerSkyScene
              flight={visit.flight}
              instances={visit.instances}
              shape={wearing.GIST_SHADER}
              compact={backdrop === UNIVERSE_BACKDROP.mobile}
              onFrame={visit.frame}
            />
          ) : (
            world
          )}
        </>
      )}
      <NavigationRig
        suspended={!!visit.flight}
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
