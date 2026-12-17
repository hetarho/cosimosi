import { useCallback, useMemo, useRef, useState } from 'react'

import { VALUES } from '@cosimosi/config'
import {
  CameraControls,
  ColorField,
  DEFAULT_STAR_SHAPE,
  FatLineLayer,
  FrameTick,
  InstancedNodeLayer,
  PostFX,
  SkinProvider,
  SkySphere,
  StarField,
  createCellStarBodySource,
  createFilamentBodySource,
  createStarShapeBodySource,
  resolveActiveSkin,
  useSkin,
  type BloomParams,
  type CoordinateBufferRef,
  type SkyEffectKey,
} from '@cosimosi/3d-renderer'
import type { EpisodicMemory } from '@cosimosi/memory'
import {
  InnerSkyLayers,
  LatentWebLayer,
  UNIVERSE_BACKDROP,
  memoryStarChannels,
} from '@cosimosi/universe-render'
import {
  LATENT_WEB_DETAIL,
  UNIVERSE_ARRIVAL_CAMERA_POSITION,
  UNIVERSE_CAMERA_ENVELOPE,
  buildContributors,
  cellStarChannels,
  createInnerSkyNavigator,
  generateLatentWeb,
  leaveInnerSky,
  latentWebLights,
  projectFilaments,
  universeEmotionSlices,
  universeLatentWebParams,
  type InnerSkyNavigator,
  type InnerSkyPhase,
} from '@cosimosi/universe/scene'
import {
  SHOWCASE_UNIVERSE_TIME,
  innerSkyShowcaseScene,
  type InnerSkyShowcaseScene,
} from '@cosimosi/universe/showcase'
import { Switch, useReducedMotion } from '@cosimosi/ui'

import { ShowcaseCanvas } from './ShowcaseCanvas.tsx'
import { InnerSkyOverlay } from './inner-sky-overlay.tsx'
import { T } from '../lib/showcase-copy.ts'

/**
 * The inner-sky bench (one-universe prototype, panorama variant).
 *
 * Outside: the universe's own look — sky, backdrop, colour field, latent web, neurons, episodic stars
 * and filaments — on the elevated arrival camera, with no z-lifted gist copies. In their place one
 * core glow at the centre stands for every published gist at once. Pressing it carries the camera
 * through the light; inside, the viewer sweeps one continuous panorama of inner stars and picks one
 * to read. The reading is faked: there is no transport here, nothing is quoted, fetched or spent.
 *
 * The canvas is as tall as the viewport, because first person needs the whole frame.
 */
export function InnerSkyPanel() {
  const reducedMotion = useReducedMotion()
  const [gistsOn, setGistsOn] = useState(true)
  const [forceWebGL, setForceWebGL] = useState(false)
  // One navigator per mounted device: the camera's whole crossing and sweep, mutated by the frame
  // loop and the overlay's input and read by the layers. Never React state's contents.
  const [navigator, setNavigator] = useState(createInnerSkyNavigator)
  const [phase, setPhase] = useState<InnerSkyPhase>('outside')
  // The fixture universe, laid out once by the seeded force-sim (VIS-16). Coordinates stay in the
  // scene's one Float32Array and are never stored anywhere else (VIS-17).
  const scene = useMemo(() => innerSkyShowcaseScene(), [])

  const onGistsChange = (on: boolean) => {
    setGistsOn(on)
    // No gist left: no light and no entrance, and a viewer inside is carried back out.
    if (!on && leaveInnerSky(navigator, reducedMotion)) setPhase(navigator.phase)
  }
  const onBackendChange = (webgl: boolean) => {
    setForceWebGL(webgl)
    // A new device starts outside again, on a fresh navigator.
    setNavigator(createInnerSkyNavigator())
    setPhase('outside')
  }

  return (
    <SkinProvider defaultSkin={resolveActiveSkin(VALUES.rendering.activeSkin)}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <Switch checked={gistsOn} onCheckedChange={onGistsChange} label={T.innerSkyGistsLabel} />
          <Switch
            checked={forceWebGL}
            onCheckedChange={onBackendChange}
            label={T.innerSkyWebglLabel}
          />
        </div>
        <p className="max-w-measure text-xs leading-5 text-text-subtle">{T.innerSkyLegend}</p>
        <InnerSkyStage
          key={forceWebGL ? 'webgl2' : 'auto'}
          scene={scene}
          gistsOn={gistsOn}
          forceWebGL={forceWebGL}
          navigator={navigator}
          phase={phase}
          onPhase={setPhase}
        />
      </div>
    </SkinProvider>
  )
}

const NO_MEMORIES: readonly EpisodicMemory[] = []
/** A bench shows its web whole: spent knots belong to the universe's own web, not this one. */
const NO_CONSUMED_KNOTS: ReadonlySet<number> = new Set()
/** The episodic stars at the universe's own size — the bench is seen from the universe's own camera. */
const STAR_MAGNIFICATION = 1

function InnerSkyStage({
  scene,
  gistsOn,
  forceWebGL,
  navigator,
  phase,
  onPhase,
}: {
  scene: InnerSkyShowcaseScene
  gistsOn: boolean
  forceWebGL: boolean
  navigator: InnerSkyNavigator
  phase: InnerSkyPhase
  onPhase: (phase: InnerSkyPhase) => void
}) {
  const { skin } = useSkin()
  const reducedMotion = useReducedMotion()
  // The published gists: every fixture memory has one; the bench switch empties them all.
  const published = useMemo(
    () => (gistsOn ? scene.memories.filter((memory) => memory.semanticStage >= 1) : NO_MEMORIES),
    [scene, gistsOn],
  )
  // Versioned once: the fixture layout is settled, so a clean frame recomposes nothing.
  const positions = useMemo<CoordinateBufferRef>(
    () => ({ current: scene.positions, version: 1 }),
    [scene],
  )
  const overlayFrame = useRef<() => void>(() => {})
  const onOverlayFrame = useCallback(() => overlayFrame.current(), [])

  return (
    <div className="card-surface relative h-dvh overflow-hidden rounded-2xl">
      <ShowcaseCanvas
        dpr={[1, VALUES.rendering.maxPixelRatio]}
        fov={skin.camera.fov}
        clearColor={skin.sky.night}
        cameraPosition={UNIVERSE_ARRIVAL_CAMERA_POSITION}
        forceWebGL={forceWebGL}
      >
        <InnerSkyScene
          scene={scene}
          positions={positions}
          published={published}
          navigator={navigator}
          phase={phase}
          onPhase={onPhase}
          onFrame={onOverlayFrame}
          bloom={skin.bloom}
          skyEffect={skin.sky.effect}
          reducedMotion={reducedMotion}
        />
      </ShowcaseCanvas>
      <InnerSkyOverlay
        scene={scene}
        positions={positions}
        published={published}
        navigator={navigator}
        phase={phase}
        onPhase={onPhase}
        frameRef={overlayFrame}
      />
    </div>
  )
}

/**
 * Inside the canvas. Context does not cross the R3F reconciler, so everything arrives as props.
 *
 * Layer order (VIS-29): sky, backdrop, colour field, latent web, neurons, episodic stars, filaments,
 * then the inner sky where the gist bodies sat — core glow, inner stars, the crossing rig — then the
 * outside inspection controls, the overlay's frame hook, and the post pass last.
 */
function InnerSkyScene({
  scene,
  positions,
  published,
  navigator,
  phase,
  onPhase,
  onFrame,
  bloom,
  skyEffect,
  reducedMotion,
}: {
  scene: InnerSkyShowcaseScene
  positions: CoordinateBufferRef
  published: readonly EpisodicMemory[]
  navigator: InnerSkyNavigator
  phase: InnerSkyPhase
  onPhase: (phase: InnerSkyPhase) => void
  onFrame: () => void
  bloom: BloomParams
  skyEffect: SkyEffectKey
  reducedMotion: boolean
}) {
  const firstNodeIndex = scene.neuronCount
  const skyStops = useMemo(() => universeEmotionSlices(scene.memories), [scene])
  // The universe's own web, generated once from the same seed and detail the live universe uses.
  const latentWeb = useMemo(
    () => generateLatentWeb(universeLatentWebParams(LATENT_WEB_DETAIL.web)),
    [],
  )
  // Lit by the memories where they are. Their z-lifted gist lights are left out with the z-copies.
  const lights = useMemo(
    () =>
      latentWebLights(
        scene.memories.map((memory) => ({ ...memory, semanticStage: 0 })),
        { firstNodeIndex },
      ),
    [scene, firstNodeIndex],
  )
  const contributors = useMemo(
    () => buildContributors(scene.memories, { firstNodeIndex }),
    [scene, firstNodeIndex],
  )
  const cellStarSource = useMemo(() => createCellStarBodySource(), [])
  const starSource = useMemo(
    () => createStarShapeBodySource(DEFAULT_STAR_SHAPE, { animate: !reducedMotion }),
    [reducedMotion],
  )
  const starChannels = useMemo(
    () => memoryStarChannels(scene.memories, SHOWCASE_UNIVERSE_TIME, STAR_MAGNIFICATION),
    [scene],
  )
  const filamentSource = useMemo(
    () => createFilamentBodySource({ animate: !reducedMotion }),
    [reducedMotion],
  )
  const filaments = useMemo(
    () => projectFilaments(scene.synapses, scene.nodeIndex.neurons, SHOWCASE_UNIVERSE_TIME),
    [scene],
  )

  return (
    <>
      <SkySphere stops={skyStops} effect={skyEffect} reducedMotion={reducedMotion} />
      <StarField {...UNIVERSE_BACKDROP.web.starField} reducedMotion={reducedMotion} />
      <ColorField
        positions={positions}
        count={contributors.count}
        nodeIndices={contributors.nodeIndices}
        tints={contributors.tints}
        radii={contributors.radii}
        falloffExponent={VALUES.nebula.falloffExponent}
        baseIntensity={VALUES.nebula.baseIntensity}
        resolution={VALUES.nebula.fieldResolutionWeb}
      />
      <LatentWebLayer
        web={latentWeb}
        positions={positions}
        firstNodeIndex={firstNodeIndex}
        lights={lights}
        consumed={NO_CONSUMED_KNOTS}
        reducedMotion={reducedMotion}
      />
      <InstancedNodeLayer
        source={cellStarSource}
        bodyId="cell-star"
        kind="primitive"
        count={scene.neuronCount}
        positions={positions}
        scale={cellStarChannels().size}
      />
      <InstancedNodeLayer
        source={starSource}
        bodyId={DEFAULT_STAR_SHAPE}
        kind="shader"
        count={scene.memories.length}
        positions={positions}
        firstNodeIndex={firstNodeIndex}
        channels={starChannels}
      />
      <FatLineLayer
        source={filamentSource}
        bodyId="filament"
        kind="shader"
        endpointPairs={filaments.endpointPairs}
        count={filaments.count}
        positions={positions}
        widths={filaments.widths}
        colors={filaments.colors}
      />
      <InnerSkyLayers
        positions={positions}
        memories={published}
        memoryIndexById={scene.nodeIndex.episodicMemories}
        navigator={navigator}
        onPhase={onPhase}
      />
      {/* Outside, the bench's usual inspection camera; the crossing rig owns the camera otherwise. */}
      {phase === 'outside' ? <CameraControls {...UNIVERSE_CAMERA_ENVELOPE} /> : null}
      <FrameTick onFrame={onFrame} />
      <PostFX bloom={bloom} />
    </>
  )
}
