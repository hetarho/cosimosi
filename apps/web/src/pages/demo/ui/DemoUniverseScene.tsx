import { GistExplorer } from '../../../features/explore-gists/index.ts'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { VALUES } from '@cosimosi/config'
import {
  ADAPTIVE_DPR_FLOOR,
  AdaptiveDprLayer,
  CameraControls,
  DustChromeLayer,
  FrameTick,
  FocusPulse,
  PostFX,
  SkinProvider,
  SkySphere,
  StarField,
  UniverseCanvas,
  resolveActiveSkin,
  useSkin,
} from '@cosimosi/3d-renderer'
import {
  UNIVERSE_ARRIVAL_CAMERA_POSITION,
  UNIVERSE_CAMERA_ENVELOPE,
} from '@cosimosi/universe/scene'
import {
  advanceSkyRate,
  gistGlow,
  useEpisodicMemoryStore,
  useNeuronStore,
  useSynapseStore,
} from '@cosimosi/universe'
import {
  AwakenNeuron,
  CellStarLayer,
  FilamentLayer,
  GistGlowLayer,
  InnerSkyScene,
  useInnerSky,
  LatentWebLayer,
  NebulaField,
  StarLayer,
  UNIVERSE_BACKDROP,
  UniverseFraming,
  useSceneAssembly,
} from '@cosimosi/universe-render'
import type { CaptionSlotKind, SequenceViewport } from '@cosimosi/sequence'
import { dustRegistry, useDustHostAnnouncement, useReducedMotion } from '@cosimosi/ui'

import { useDocumentVisible } from '../../../shared/lib/document-visibility.ts'
import {
  OVERVIEW_EDGE_PX,
  framingTopInset,
  overviewHudInsets,
  type OverviewHudBands,
} from '../model/framing-insets.ts'
import type { DemoScene, DemoTaste } from '../model/use-demo-run.ts'

const EMPTY_NEURON_INDEX: Readonly<Record<string, number>> = {}
const NO_VIEWPORT: SequenceViewport = { width: 0, height: 0 }
const NO_HUD_BANDS: OverviewHudBands = { hudTop: 0, hudBottom: 0 }
const noAnchors = () => []

// pages/demo ui: the demo's OWN canvas host, following the product widget's layer composition rather
// than the `/test` bench — the demo's entire value is that the visitor sees the real universe, so it
// mounts the real layers over the real force sim.
//
// One deliberate divergence from the product: `CameraControls` (free fly-around) replaces
// `NavigationRig`: the guided overview frames both memory bands and hands its pose to free navigation. The product
// widget itself is never mounted here — its `useUniverse()` throws without a session, and the demo
// has none.
//
// Positions, sky and the latent web come from `useSceneAssembly`, the product canvas's own assembly.
function DemoCanvasHost({
  scene,
  taste,
  displayTime,
  onVisit,
  cameraFree,
  overviewHold,
  hudBands,
  rightInset,
  bottomInset,
  viewport,
  captionRoom,
  captionBandHeight,
  onSelectMemory,
  recallFocusId,
  recallPulsing,
  onRecallFocusReady,
  onRecallComplete,
  decorationFocusId,
}: {
  scene: DemoScene
  taste: DemoTaste
  displayTime: string
  onVisit?: (inside: boolean) => void
  cameraFree: boolean
  overviewHold: boolean
  hudBands: OverviewHudBands
  rightInset: number
  bottomInset: number
  viewport: SequenceViewport
  captionRoom: CaptionSlotKind | null
  captionBandHeight: number
  onSelectMemory: (memoryId: string) => void
  recallFocusId: string | null
  recallPulsing: boolean
  onRecallFocusReady: () => void
  onRecallComplete: () => void
  decorationFocusId: string | null
}) {
  const { skin } = useSkin()
  const reducedMotion = useReducedMotion()
  // The renderer below starts asynchronously, and this canvas will draw the page's chrome: say so
  // before the first paint, so the chrome waits for its gather instead of painting whole in CSS
  // and being taken over a moment later.
  const visible = useDocumentVisible()
  useDustHostAnnouncement(visible)
  // The canvas reapplies this range on host renders. Keep the last sustained step through clock
  // and taste changes while the layer collects individual frame samples outside React state.
  const [pixelRatioCap, setPixelRatioCap] = useState<number>(VALUES.rendering.maxPixelRatio)
  const dpr = useMemo<[number, number]>(() => [ADAPTIVE_DPR_FLOOR, pixelRatioCap], [pixelRatioCap])

  const focusId = recallFocusId ?? decorationFocusId
  const targetRef = useRef<[number, number, number]>([0, 0, 0])
  const getInitialTarget = useCallback(() => targetRef.current, [])
  // The overview starts below a phone's eyeline caption, so the line never lies across the memories
  // it describes; a recall focus keeps its own frame.
  const insets = useMemo(() => {
    const base = {
      left: OVERVIEW_EDGE_PX,
      top: 96,
      right: rightInset + OVERVIEW_EDGE_PX,
      bottom: bottomInset + 128,
    }
    if (recallFocusId) return { ...base, bottom: 96 }
    if (overviewHold) return overviewHudInsets({ base, viewport, ...hudBands })
    return {
      ...base,
      top: framingTopInset({ top: base.top, viewport, captionRoom, captionBandHeight }),
    }
  }, [
    rightInset,
    bottomInset,
    recallFocusId,
    overviewHold,
    viewport,
    hudBands,
    captionRoom,
    captionBandHeight,
  ])

  // A picked star opens its entry, the demo's one reading surface. The layers hand back instance
  // indexes counted off the memory store (the product widget's own mapping); the demo has no
  // navigation rig, so focus and fly both land on the same read — free navigation is the camera
  // story here, not choreography.
  const episodicIds = useEpisodicMemoryStore((state) => state.ids)
  const selectMemoryAt = useCallback(
    (index: number) => {
      const memoryId = episodicIds[index]
      if (memoryId) onSelectMemory(memoryId)
    },
    [episodicIds, onSelectMemory],
  )

  const snapshot = useMemo(
    () => ({
      memories: scene.memories,
      neurons: scene.neurons,
      synapses: scene.synapses,
      universeTime: scene.universeTime,
    }),
    [scene],
  )

  // The product's own assembly over the demo's fixtures: the same graph, layout and sky. The INLINE
  // main-thread bridge (no spawner): a public trailer that spawns a worker to lay out eighteen nodes
  // buys latency, not smoothness.
  const { bridge, nodeIndex, neuronCount, latentWeb, skyStops, pump, paletteVersion } =
    useSceneAssembly({
      universe: snapshot,
      simSpawner: null,
      latentWebDetail: UNIVERSE_BACKDROP.web.latentWeb,
    })

  // Bloom and the camera's field of view stay the fixed skin's: the taster offers every kind the
  // catalog has, and those two were deliberately left outside it.
  const visit = useInnerSky(
    { bridge, nodeIndex, paletteVersion },
    skin.camera.fov,
    reducedMotion,
    onVisit,
  )
  const { quote, close } = visit
  const glow = useMemo(() => {
    void paletteVersion
    return gistGlow(visit.memories)
  }, [visit.memories, paletteVersion])

  useEffect(() => {
    if (quote) {
      onSelectMemory(quote)
      close()
    }
  }, [quote, close, onSelectMemory])
  const skyEffect = taste.background ?? undefined
  const bodyShape = taste.bodyShape ?? undefined
  const summaryShape = taste.summaryShape ?? undefined
  const mote = taste.mote ?? undefined
  const moteField = taste.moteField ?? undefined

  return (
    <>
      <UniverseCanvas
        active={visible}
        dpr={dpr}
        fov={skin.camera.fov}
        clearColor={skin.sky.night}
        cameraPosition={UNIVERSE_ARRIVAL_CAMERA_POSITION}
      >
        {/* `rateRef` is the shared sky-rate ref the demo's time presentation writes per frame while a
          jump plays, so the backdrop flows and eases back — the product widget's own wiring. */}
        <SkySphere
          stops={skyStops}
          effect={visit.flight ? 'galaxy' : skyEffect}
          followCamera={!!visit.flight}
          radius={visit.flight ? 14000 : undefined}
          reducedMotion={reducedMotion}
          rateRef={advanceSkyRate}
        />
        {visit.flight ? (
          <InnerSkyScene
            flight={visit.flight}
            glow={glow}
            instances={visit.instances}
            onFrame={visit.frame}
            shape={summaryShape}
          />
        ) : (
          <>
            <StarField mote={mote} field={moteField} reducedMotion={reducedMotion} />
            <NebulaField
              paletteVersion={paletteVersion}
              positions={bridge.coordinates}
              firstNodeIndex={neuronCount}
              reducedMotion={reducedMotion}
            />
            <LatentWebLayer
              web={latentWeb}
              positions={bridge.coordinates}
              firstNodeIndex={neuronCount}
              paletteVersion={paletteVersion}
              reducedMotion={reducedMotion}
            />
            <CellStarLayer positions={bridge.coordinates} />
            {/* The layers project at the DISPLAYED clock — while a time jump plays, the page hands in
          the sweep's sampled date, so forgetting is watched happening rather than found after. */}
            <StarLayer
              paletteVersion={paletteVersion}
              arrivalPaused={displayTime < scene.universeTime}
              shape={bodyShape}
              positions={bridge.coordinates}
              firstNodeIndex={neuronCount}
              universeTime={displayTime}
              reducedMotion={reducedMotion}
              onFocus={selectMemoryAt}
              onFly={selectMemoryAt}
            />
            <FilamentLayer
              positions={bridge.coordinates}
              neuronIndexById={nodeIndex?.neurons ?? EMPTY_NEURON_INDEX}
              universeTime={displayTime}
              reducedMotion={reducedMotion}
            />
            <GistGlowLayer
              memories={visit.memories}
              paletteVersion={paletteVersion}
              positions={bridge.coordinates}
              memoryIndexById={nodeIndex?.episodicMemories ?? EMPTY_NEURON_INDEX}
              onEnterInnerSky={cameraFree ? visit.enter : undefined}
              reducedMotion={reducedMotion}
            />
            {/* The awaken's anchors are positions of recently-active neurons on the product canvas. The
          demo hands back none, so the birth knot is picked at random from the web's lens — which
          is the right choice for a universe whose first launch has no history to grow out of. */}
            <AwakenNeuron
              field={latentWeb.knots}
              newNeuronIds={displayTime < scene.universeTime ? [] : scene.newNeuronIds}
              resolveAnchors={noAnchors}
              positions={bridge.coordinates}
              neuronIndexById={nodeIndex?.neurons ?? EMPTY_NEURON_INDEX}
              reducedMotion={reducedMotion}
            />
            {/* After a skip, frame the new memories as they settle, then hand the camera's
          current pose to free navigation through targetRef. */}
            <UniverseFraming
              positions={bridge.coordinates}
              memoryIndexById={nodeIndex?.episodicMemories ?? EMPTY_NEURON_INDEX}
              insets={insets}
              enabled={!cameraFree || overviewHold || !!focusId}
              reducedMotion={reducedMotion}
              targetRef={targetRef}
              focusMemoryId={focusId}
              onFocusReady={recallFocusId ? onRecallFocusReady : undefined}
            />
            {recallPulsing &&
              recallFocusId &&
              nodeIndex?.episodicMemories[recallFocusId] !== undefined && (
                <FocusPulse
                  positions={bridge.coordinates}
                  nodeIndex={nodeIndex.episodicMemories[recallFocusId]!}
                  radius={VALUES.rendering.starSizeMax * 1.25}
                  reducedMotion={reducedMotion}
                  onComplete={onRecallComplete}
                />
              )}
            {cameraFree && !overviewHold && !focusId && (
              <CameraControls {...UNIVERSE_CAMERA_ENVELOPE} getInitialTarget={getInitialTarget} />
            )}
          </>
        )}
        <FrameTick onFrame={pump} />
        <AdaptiveDprLayer onPixelRatio={setPixelRatioCap} />
        {/* The chrome's dust: the design system's surface registry handed to the renderer here, at
          the one boundary where both are in reach. Declared before PostFX, which stays the last
          layer; it draws AFTER it, over the composed frame, by its own frame priority. */}
        <DustChromeLayer source={dustRegistry} reducedMotion={reducedMotion} />
        <PostFX bloom={skin.bloom} />
      </UniverseCanvas>
      <GistExplorer visit={visit} available={cameraFree} />
    </>
  )
}

export function DemoUniverseScene({
  scene,
  taste,
  displayTime,
  onVisit,
  cameraFree,
  overviewHold = false,
  hudBands = NO_HUD_BANDS,
  rightInset = 0,
  bottomInset = 0,
  viewport = NO_VIEWPORT,
  captionRoom = null,
  captionBandHeight = 0,
  onSelectMemory,
  recallFocusId,
  recallPulsing,
  onRecallFocusReady,
  onRecallComplete,
  decorationFocusId,
}: {
  scene: DemoScene
  taste: DemoTaste
  /** The clock the layers project at — the sweep's sampled date while a jump plays, else the
   *  committed demo clock. */
  displayTime: string
  /** Free-play only: drag/zoom navigation stays unmounted while the tour runs. */
  onVisit?: (inside: boolean) => void
  cameraFree: boolean
  overviewHold?: boolean
  hudBands?: OverviewHudBands
  rightInset?: number
  bottomInset?: number
  /** The tracked window size the caption band's position is measured against. */
  viewport?: SequenceViewport
  /** Where the tutorial caption sits on this screen; `null` while none shows. */
  captionRoom?: CaptionSlotKind | null
  /** The caption band's rendered height, which an eyeline caption makes the frame clear. */
  captionBandHeight?: number
  /** A star (or gist body) was picked on the canvas. */
  onSelectMemory: (memoryId: string) => void
  recallFocusId: string | null
  recallPulsing: boolean
  onRecallFocusReady: () => void
  onRecallComplete: () => void
  decorationFocusId: string | null
}) {
  // The three read-model singletons are owned for as long as this scene is mounted. They are the same
  // stores the product fills from `GetUniverse`; the demo writes DOMAIN shapes straight in, skipping
  // the proto/DTO mappers, so no `bigint`↔`int64` handling and no api-client type is involved.
  const setMemories = useEpisodicMemoryStore((state) => state.setAll)
  const setNeurons = useNeuronStore((state) => state.setAll)
  const setSynapses = useSynapseStore((state) => state.setAll)

  useEffect(() => {
    setMemories(scene.memories)
    setNeurons(scene.neurons)
    setSynapses(scene.synapses)
  }, [scene, setMemories, setNeurons, setSynapses])

  return (
    <SkinProvider defaultSkin={resolveActiveSkin(VALUES.rendering.activeSkin)}>
      <DemoCanvasHost
        scene={scene}
        taste={taste}
        displayTime={displayTime}
        onVisit={onVisit}
        cameraFree={cameraFree}
        overviewHold={overviewHold}
        hudBands={hudBands}
        rightInset={rightInset}
        bottomInset={bottomInset}
        viewport={viewport}
        captionRoom={captionRoom}
        captionBandHeight={captionBandHeight}
        onSelectMemory={onSelectMemory}
        recallFocusId={recallFocusId}
        recallPulsing={recallPulsing}
        onRecallFocusReady={onRecallFocusReady}
        onRecallComplete={onRecallComplete}
        decorationFocusId={decorationFocusId}
      />
    </SkinProvider>
  )
}
