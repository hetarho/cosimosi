import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react'

import { VALUES } from '@cosimosi/config'
import {
  CameraControls,
  CrossingRig,
  CrossingVeil,
  FrameTick,
  LayerGroup,
  PostFX,
  ScreenAnchors,
  SkinProvider,
  SkySphere,
  StarField,
  resolveActiveSkin,
  useSkin,
  type CrossingPhase,
  type CrossingPose,
  type CrossingState,
} from '@cosimosi/3d-renderer'
import { moodColor } from '@cosimosi/emotion'
import type { EpisodicMemory, UniverseSnapshot } from '@cosimosi/memory'
import { useEpisodicMemoryStore, useNeuronStore, useSynapseStore } from '@cosimosi/universe'
import {
  CellStarLayer,
  FilamentLayer,
  GistGlow,
  InnerSkyLayer,
  LatentWebLayer,
  NebulaField,
  StarLayer,
  UNIVERSE_BACKDROP,
  useSceneAssembly,
} from '@cosimosi/universe-render'
import {
  PASSAGE_LOOK_PER_PIXEL,
  UNIVERSE_ARRIVAL_CAMERA_POSITION,
  UNIVERSE_CAMERA_ENVELOPE,
  assignPassageRings,
  clampPassageLook,
  clampPassageStep,
  createInnerSkyFrame,
  createPassagePose,
  innerSkyBearing,
  innerSkyTints,
  passageCameraPose,
  passageFit,
  passageFocusLook,
  passageFocusNeighbour,
  passagePinchStep,
  passageWheelStep,
  type PassageRings,
} from '@cosimosi/universe/scene'
import { innerSkyShowcaseScene, type InnerSkyShowcaseGist } from '@cosimosi/universe/showcase'
import { Button, Card, Dialog, Switch, cx, useReducedMotion } from '@cosimosi/ui'

import { ShowcaseCanvas } from './ShowcaseCanvas.tsx'
import { T } from '../lib/showcase-copy.ts'

/**
 * The inner-sky bench, variant b — 05 Depth of light.
 *
 * Outside: the real universe (sky, backdrop, colour field, latent web, stars, filaments) over the
 * sixteen wireframe memories, laid out by the real sim, with no z-lifted gist copy — one light at the
 * centre instead, where every published gist overlaps. Pressing it crosses through the light.
 *
 * Inside: a round passage of equal rings down from the centre. The viewer steps one ring deeper or
 * back (buttons, wheel, pinch, ↑/↓), turns a little (drag), and picks a star on the ring they stand
 * at. Only that ring's stars are buttons, so hit areas never compete across depth. A pick opens the
 * existing quote-first reading in the GistViewSheet's primitives, faked: no transport, nothing spent.
 *
 * Coordinates never become React state (VIS-17): the inner positions are one Float32Array the layer
 * rewrites, and the DOM hit areas are moved from the frame loop. What React holds is ids and integers —
 * which ring each gist was dealt to on entry, the ring the viewer stands at, what is open.
 */

/** How long the crossing through the light takes. */
const CROSSING_SECONDS = 1.2
/** How close to the centre the outside leg ends: inside the glow, so the light fills the frame. */
const CROSSING_PASS_DISTANCE = 1.5
/** How far back along the passage the inside leg starts, so the camera keeps moving forward. */
const CROSSING_ENTRY_PULLBACK = 6
/** The light filling the frame at the swap: the glow's warm white, held under the bloom threshold. */
const CROSSING_VEIL_COLOR: readonly [number, number, number] = [0.38, 0.33, 0.27]
/** Responsiveness of the glide between rings and of a turn (higher = snappier). */
const PASSAGE_GLIDE_LAMBDA = 3.2
/** After a wheel step, further wheel travel is ignored this long: one flick moves one ring. */
const PASSAGE_WHEEL_COOLDOWN_MS = 420
/** CSS pixels per wheel line, for a wheel that reports lines instead of pixels. */
const WHEEL_LINE_PIXELS = 16
/** The aspect the passage is fitted to before the stage reports its size. */
const DEFAULT_STAGE_ASPECT = 1.6
const CENTRE: readonly [number, number, number] = [0, 0, 0]
const NO_GISTS: readonly InnerSkyShowcaseGist[] = []
const NO_ARRIVALS: ReadonlySet<string> = new Set()
const NO_CONSUMED_KNOTS: ReadonlySet<number> = new Set()
const NO_NODE_INDEX: Readonly<Record<string, number>> = {}

type Side = 'inside' | 'outside'
type PendingFocus =
  | { readonly kind: 'star'; readonly position: number }
  | { readonly kind: 'keep' }
  | { readonly kind: 'entrance' }
  | null

interface Reading {
  readonly gist: number
  readonly stage: 'quote' | 'read'
}

export function InnerSkyPanel() {
  return (
    <SkinProvider defaultSkin={resolveActiveSkin(VALUES.rendering.activeSkin)}>
      <InnerSkyBench />
    </SkinProvider>
  )
}

/**
 * The fixture universe in the three read-model stores the outside layers read, for as long as the
 * bench is mounted; what was there before is put back on unmount, so the bench spends no live state.
 */
function useBenchUniverse(snapshot: UniverseSnapshot) {
  useEffect(() => {
    const memories = useEpisodicMemoryStore.getState()
    const neurons = useNeuronStore.getState()
    const synapses = useSynapseStore.getState()
    const found = {
      memories: memories.ids.flatMap((id) => memories.byId[id] ?? []),
      neurons: neurons.ids.flatMap((id) => neurons.byId[id] ?? []),
      synapses: synapses.ids.flatMap((id) => synapses.byId[id] ?? []),
    }
    memories.setAll(snapshot.memories)
    neurons.setAll(snapshot.neurons)
    synapses.setAll(snapshot.synapses)
    return () => {
      useEpisodicMemoryStore.getState().setAll(found.memories)
      useNeuronStore.getState().setAll(found.neurons)
      useSynapseStore.getState().setAll(found.synapses)
    }
  }, [snapshot])
}

function pointerSpread(pointers: ReadonlyMap<number, { x: number; y: number }>): number {
  const [a, b] = [...pointers.values()]
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
}

function InnerSkyBench() {
  const { skin } = useSkin()
  const systemReducedMotion = useReducedMotion()
  const [withGists, setWithGists] = useState(true)
  const [motion, setMotion] = useState(true)
  const reducedMotion = systemReducedMotion || !motion

  const scene = useMemo(() => innerSkyShowcaseScene(), [])
  useBenchUniverse(scene.snapshot)
  // The product's own assembly over the fixture: the same graph, seeded layout, sky and web (VIS-16).
  // The inline bridge — a worker buys nothing for twenty-eight nodes.
  const { bridge, nodeIndex, neuronCount, latentWeb, skyStops, pump, paletteVersion } =
    useSceneAssembly({
      universe: scene.snapshot,
      simSpawner: null,
      latentWebDetail: UNIVERSE_BACKDROP.web.latentWeb,
    })

  const gists = withGists ? scene.gists : NO_GISTS
  const gistMemories = useMemo(() => {
    const byId = new Map(scene.snapshot.memories.map((memory) => [memory.id, memory]))
    return gists.flatMap((gist): EpisodicMemory[] => {
      const memory = byId.get(gist.episodicMemoryId)
      return memory ? [memory] : []
    })
  }, [gists, scene])
  const slots = useMemo(
    () => gistMemories.map((memory) => nodeIndex?.episodicMemories[memory.id]),
    [gistMemories, nodeIndex],
  )
  const tints = useMemo(() => {
    // A genuine input: moodColor reads the palette this version stamps.
    void paletteVersion
    return innerSkyTints(gistMemories)
  }, [gistMemories, paletteVersion])
  const tones = useMemo(() => {
    void paletteVersion
    return gistMemories.map((memory) => moodColor(memory.emotion.mood))
  }, [gistMemories, paletteVersion])
  const frame = useMemo(() => createInnerSkyFrame(gistMemories.length), [gistMemories.length])

  const [phase, setPhase] = useState<CrossingPhase>('outside')
  const [side, setSide] = useState<Side>('outside')
  const [rings, setRings] = useState<PassageRings | null>(null)
  const [step, setStep] = useState(0)
  const [reading, setReading] = useState<Reading | null>(null)
  const [readingOpen, setReadingOpen] = useState(false)
  const [aspect, setAspect] = useState(DEFAULT_STAGE_ASPECT)
  const fit = useMemo(() => passageFit(skin.camera.fov, aspect), [skin.camera.fov, aspect])
  const ringCount = rings?.ringCount ?? 0

  const stageRef = useRef<HTMLDivElement>(null)
  const entranceRef = useRef<HTMLButtonElement>(null)
  const starButtonsRef = useRef<(HTMLButtonElement | null)[]>([])
  const crossingRef = useRef<CrossingState>({ veil: 0, spread: 0 })
  const lookRef = useRef({ yaw: 0, pitch: 0 })
  const poseRef = useRef(createPassagePose())
  const pendingFocusRef = useRef<PendingFocus>(null)
  const pointersRef = useRef(new Map<number, { x: number; y: number }>())
  const pinchRef = useRef(0)
  const wheelRef = useRef({ accumulated: 0, quietUntil: 0 })

  const insideActive = phase === 'inside' && !readingOpen

  // The canvas fills the stage, so the stage's shape is the camera's: the passage is fitted to it.
  useEffect(() => {
    const stage = stageRef.current
    if (!stage || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      const box = entry?.contentRect
      if (box && box.width > 0 && box.height > 0) setAspect(box.width / box.height)
    })
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  const getInsidePose = useCallback((): CrossingPose => {
    const look = lookRef.current
    passageCameraPose(step, look.yaw, look.pitch, fit, poseRef.current)
    return poseRef.current
  }, [step, fit])

  const enter = useCallback(() => {
    if (gistMemories.length === 0 || phase !== 'outside') return
    // Read once, at the press: which ring each gist stands on is dealt from the bearings it has now.
    const buffer = bridge.coordinates.current
    const bearings = gistMemories.map((_, i) => innerSkyBearing(buffer, slots[i], i))
    setRings(assignPassageRings(bearings))
    setStep(0)
    lookRef.current = { yaw: 0, pitch: 0 }
    pendingFocusRef.current = { kind: 'star', position: 0 }
    setPhase('entering')
  }, [bridge, gistMemories, phase, slots])

  const leave = useCallback(() => {
    setReadingOpen(false)
    pendingFocusRef.current = { kind: 'entrance' }
    setPhase((current) => (current === 'outside' || current === 'leaving' ? current : 'leaving'))
  }, [])

  const onSwap = useCallback((next: Side) => setSide(next), [])
  const onSettled = useCallback((next: Side) => {
    if (next === 'outside') lookRef.current = { yaw: 0, pitch: 0 }
    setPhase(next)
  }, [])

  const toggleGists = (next: boolean) => {
    setWithGists(next)
    // With no gist left there is nothing inside: go back out, and the entrance goes with the glow.
    if (!next && phase !== 'outside') {
      setReadingOpen(false)
      pendingFocusRef.current = null
      setPhase('leaving')
    }
  }

  const stepTo = useCallback(
    (next: number, focus: PendingFocus) => {
      if (!rings) return
      const clamped = clampPassageStep(next, rings.ringCount)
      if (clamped === step) return
      pendingFocusRef.current = focus
      setStep(clamped)
    },
    [rings, step],
  )
  const stepBy = useCallback(
    (delta: number) => {
      // A star keeps the focus on the new ring's first star; anything else keeps its own focus.
      const active = document.activeElement
      const onStar = active instanceof HTMLElement && active.dataset.position !== undefined
      stepTo(step + delta, onStar ? { kind: 'star', position: 0 } : { kind: 'keep' })
    },
    [step, stepTo],
  )

  // Focus follows the viewer: onto a star after entering or stepping, back to the entrance after leaving.
  useEffect(() => {
    const pending = pendingFocusRef.current
    if (!pending) return
    if (pending.kind === 'entrance') {
      if (phase !== 'outside') return
      pendingFocusRef.current = null
      entranceRef.current?.focus()
      return
    }
    if (phase !== 'inside' || !rings) return
    pendingFocusRef.current = null
    const active = document.activeElement
    if (pending.kind === 'keep' && active && active !== document.body && active.isConnected) return
    const members = rings.members[step] ?? []
    const position = pending.kind === 'star' ? Math.min(pending.position, members.length - 1) : 0
    const gist = members[Math.max(position, 0)]
    if (gist !== undefined) starButtonsRef.current[gist]?.focus()
  }, [phase, rings, step])

  // The wheel steps rings while inside. Non-passive, so the page does not scroll under the passage.
  useEffect(() => {
    const stage = stageRef.current
    if (!stage || !insideActive) return
    // Kept in a ref: stepping re-subscribes this listener, and the cooldown must outlive that.
    const wheel = wheelRef.current
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const now = performance.now()
      if (now < wheel.quietUntil) return
      const scale =
        event.deltaMode === 1 ? WHEEL_LINE_PIXELS : event.deltaMode === 2 ? stage.clientHeight : 1
      const result = passageWheelStep(wheel.accumulated, event.deltaY * scale)
      wheel.accumulated = result.accumulated
      if (result.step === 0) return
      wheel.quietUntil = now + PASSAGE_WHEEL_COOLDOWN_MS
      stepBy(result.step)
    }
    stage.addEventListener('wheel', onWheel, { passive: false })
    return () => stage.removeEventListener('wheel', onWheel)
  }, [insideActive, stepBy])

  // One finger turns a little; two pinch a step. A press on a control is the control's.
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!insideActive) return
    if (event.target instanceof Element && event.target.closest('button')) return
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    event.currentTarget.setPointerCapture?.(event.pointerId)
    if (pointersRef.current.size === 2) pinchRef.current = pointerSpread(pointersRef.current)
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const pointers = pointersRef.current
    const last = pointers.get(event.pointerId)
    if (!last || !insideActive) return
    const dx = event.clientX - last.x
    const dy = event.clientY - last.y
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.size === 1) {
      const look = lookRef.current
      const [yaw, pitch] = clampPassageLook(
        look.yaw - dx * PASSAGE_LOOK_PER_PIXEL,
        look.pitch + dy * PASSAGE_LOOK_PER_PIXEL,
      )
      lookRef.current = { yaw, pitch }
    } else if (pointers.size === 2) {
      const spread = pointerSpread(pointers)
      const pinch = passagePinchStep(pinchRef.current, spread)
      if (pinch !== 0) {
        pinchRef.current = spread
        stepBy(pinch)
      }
    }
  }
  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId)
    if (pointersRef.current.size < 2) pinchRef.current = 0
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!insideActive || !rings) return
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      stepBy(event.key === 'ArrowUp' ? 1 : -1)
      return
    }
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    const target = event.target
    if (!(target instanceof HTMLElement) || target.dataset.position === undefined) return
    event.preventDefault()
    const next = passageFocusNeighbour(
      rings,
      step,
      Number(target.dataset.position),
      event.key === 'ArrowRight' ? 1 : -1,
    )
    if (!next) return
    if (next.ring !== step) {
      stepTo(next.ring, { kind: 'star', position: next.position })
      return
    }
    const gist = rings.members[step]?.[next.position]
    if (gist !== undefined) starButtonsRef.current[gist]?.focus()
  }

  // Keyboard focus on a star turns the view a little toward it; a pointer press does not.
  const onStarFocus = (gist: number, button: HTMLButtonElement) => {
    if (reducedMotion || !button.matches(':focus-visible')) return
    const [yaw, pitch] = passageFocusLook(frame.angles[gist] ?? 0)
    lookRef.current = { yaw, pitch }
  }

  // Hit areas ride their stars: written straight to the DOM from the frame loop, never to state.
  const onProject = useCallback((index: number, x: number, y: number, onScreen: boolean) => {
    const button = starButtonsRef.current[index]
    if (!button) return
    button.style.transform = `translate3d(${x}px, ${y}px, 0)`
    button.style.visibility = onScreen ? 'visible' : 'hidden'
  }, [])

  const openQuote = (gist: number) => {
    setReading({ gist, stage: 'quote' })
    setReadingOpen(true)
  }
  const confirmQuote = () =>
    setReading((current) => (current ? { gist: current.gist, stage: 'read' } : current))
  const closeReading = () => setReadingOpen(false)

  const readingMemory = reading ? gistMemories[reading.gist] : undefined
  const readingGist = reading ? gists[reading.gist] : undefined

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-4">
        <Switch checked={withGists} onCheckedChange={toggleGists} label={T.innerSkyGistsLabel} />
        <Switch checked={motion} onCheckedChange={setMotion} label={T.innerSkyMotionLabel} />
      </div>

      <div
        ref={stageRef}
        className={cx(
          'card-surface relative h-dvh overflow-hidden rounded-2xl',
          phase !== 'outside' && 'touch-none select-none',
        )}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onKeyDown={onKeyDown}
      >
        <ShowcaseCanvas
          dpr={[1, VALUES.rendering.maxPixelRatio]}
          fov={skin.camera.fov}
          clearColor={skin.sky.night}
          cameraPosition={UNIVERSE_ARRIVAL_CAMERA_POSITION}
        >
          <SkySphere stops={skyStops} effect={skin.sky.effect} reducedMotion={reducedMotion} />
          <StarField reducedMotion={reducedMotion} />
          {/* Outside: the universe as it is, minus the z-lifted gist copies — the glow takes their
              place in the order (VIS-29's gist-body slot). Hidden, not unmounted, while inside. */}
          <LayerGroup visible={side === 'outside'}>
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
              consumed={NO_CONSUMED_KNOTS}
              gistLights={false}
              reducedMotion={reducedMotion}
            />
            <CellStarLayer positions={bridge.coordinates} />
            <StarLayer
              paletteVersion={paletteVersion}
              positions={bridge.coordinates}
              firstNodeIndex={neuronCount}
              universeTime={scene.snapshot.universeTime}
              arrivalIds={NO_ARRIVALS}
              reducedMotion={reducedMotion}
            />
            <FilamentLayer
              positions={bridge.coordinates}
              neuronIndexById={nodeIndex?.neurons ?? NO_NODE_INDEX}
              universeTime={scene.snapshot.universeTime}
              reducedMotion={reducedMotion}
            />
            <GistGlow visible={gistMemories.length > 0} />
          </LayerGroup>
          {/* Inside: the passage, in the same gist-body slot. */}
          <LayerGroup visible={side === 'inside'}>
            <InnerSkyLayer
              positions={bridge.coordinates}
              slots={slots}
              tints={tints}
              rings={rings}
              fit={fit}
              step={step}
              frame={frame}
              crossingRef={crossingRef}
            />
          </LayerGroup>
          {/* The rig moves the camera; the veil and the hit areas read the camera it placed. */}
          <CrossingRig
            phase={phase}
            through={CENTRE}
            getInsidePose={getInsidePose}
            crossingRef={crossingRef}
            durationSeconds={CROSSING_SECONDS}
            passDistance={CROSSING_PASS_DISTANCE}
            entryPullback={CROSSING_ENTRY_PULLBACK}
            insideLambda={PASSAGE_GLIDE_LAMBDA}
            reducedMotion={reducedMotion}
            onSwap={onSwap}
            onSettled={onSettled}
          />
          <CrossingVeil crossingRef={crossingRef} color={CROSSING_VEIL_COLOR} />
          <ScreenAnchors positions={frame} count={gistMemories.length} onProject={onProject} />
          <FrameTick onFrame={pump} />
          {phase === 'outside' ? <CameraControls {...UNIVERSE_CAMERA_ENVELOPE} /> : null}
          <PostFX bloom={skin.bloom} />
        </ShowcaseCanvas>

        {phase === 'outside' && gistMemories.length > 0 ? (
          <OutsideChrome entranceRef={entranceRef} onEnter={enter} />
        ) : null}

        {phase === 'inside' && rings ? (
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute left-4 top-4">
              <Button
                variant="outlined"
                color="neutral"
                size="sm"
                className="pointer-events-auto"
                onClick={leave}
              >
                <ArrowIcon direction="left" />
                {T.innerSkyLeave}
              </Button>
            </div>

            <div role="region" aria-label={T.innerSkyRegionLabel} className="absolute inset-0">
              {(rings.members[step] ?? []).map((gist, position) => (
                <button
                  key={gist}
                  ref={(button) => {
                    starButtonsRef.current[gist] = button
                  }}
                  type="button"
                  data-position={position}
                  aria-label={T.innerSkyStarLabel(gistMemories[gist]?.name ?? '')}
                  // The ring around a pointed or focused star wears that star's own light.
                  style={{ color: tones[gist] }}
                  // 56px: past the 44px floor, and a ring's neighbours sit far wider apart than that.
                  className="group pointer-events-auto invisible absolute left-0 top-0 -ml-7 -mt-7 flex size-14 items-center justify-center rounded-full border border-transparent outline-none transition-colors hover:border-current focus-visible:border-current focus-visible:ring-2 focus-visible:ring-focus-ring"
                  onClick={() => openQuote(gist)}
                  onFocus={(event) => onStarFocus(gist, event.currentTarget)}
                >
                  <span className="pointer-events-none absolute top-full mt-1.5 whitespace-nowrap rounded-full bg-overlay px-2.5 py-0.5 text-xs text-text opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    {gistMemories[gist]?.name}
                  </span>
                </button>
              ))}
            </div>

            {step < ringCount - 1 ? (
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                <Button
                  variant="outlined"
                  color="neutral"
                  size="sm"
                  className="pointer-events-auto"
                  onClick={() => stepTo(step + 1, { kind: 'keep' })}
                >
                  {T.innerSkyDeeper}
                </Button>
              </div>
            ) : null}

            <div className="absolute inset-x-0 bottom-6 flex flex-col items-center gap-2 px-4 text-center">
              <nav
                aria-label={T.innerSkyNavLabel}
                className="pointer-events-auto flex items-center gap-1 rounded-full bg-overlay p-1"
              >
                {step > 0 ? (
                  <Button
                    variant="text"
                    color="neutral"
                    size="sm"
                    onClick={() => stepTo(step - 1, { kind: 'keep' })}
                  >
                    <ArrowIcon direction="left" />
                    {T.innerSkyStepOut}
                  </Button>
                ) : null}
                <span
                  aria-current="location"
                  aria-live="polite"
                  className="rounded-full bg-surface px-3 py-1 text-sm tabular-nums text-text"
                >
                  {T.innerSkyStepCount(step + 1, ringCount)}
                </span>
                {step === ringCount - 1 && ringCount > 1 ? (
                  <Button
                    variant="text"
                    color="neutral"
                    size="sm"
                    onClick={() => stepTo(0, { kind: 'keep' })}
                  >
                    {T.innerSkyFirst}
                  </Button>
                ) : null}
              </nav>
              <p className="text-xs text-text-muted">{T.innerSkyInsideHint}</p>
              <p className="text-xs text-text-subtle">{T.innerSkyControlsHint}</p>
            </div>
          </div>
        ) : null}
      </div>

      <p className="text-xs text-text-subtle">{T.innerSkyLegend}</p>
      <p className="text-xs text-text-subtle">{T.innerSkyCost}</p>

      {/* The quote-first reading, in the GistViewSheet's own primitives. Faked: nothing is fetched or
          spent — the text is fixture copy and the reading step says so. Closing keeps the ring and the
          turn, and the dialog hands focus back to the star it opened from. */}
      <Dialog
        open={readingOpen}
        onClose={closeReading}
        title={readingMemory?.name}
        closeLabel={T.innerSkyClose}
      >
        {reading?.stage === 'read' ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-text">
              {readingGist?.gistText}
            </p>
            <p className="text-xs text-text-subtle">{T.innerSkyReadNote}</p>
            <div className="flex justify-end">
              <Button color="primary" size="sm" onClick={closeReading}>
                {T.innerSkyLookAgain}
              </Button>
            </div>
          </div>
        ) : (
          <Card variant="solid" className="flex flex-col gap-3 px-3 py-3">
            <p className="text-sm text-text">{T.innerSkyQuote(readingGist?.twinkleCost ?? 0)}</p>
            <p className="text-xs text-text-subtle">{T.innerSkyQuoteNote}</p>
            <div className="flex justify-end gap-2">
              <Button color="neutral" size="sm" onClick={closeReading}>
                {T.innerSkyCancel}
              </Button>
              <Button color="primary" size="sm" onClick={confirmQuote}>
                {T.innerSkyProceed}
              </Button>
            </div>
          </Card>
        )}
      </Dialog>
    </div>
  )
}

/** The entrance over the glow: the glow is the camera's target, so it always sits at the centre. */
function OutsideChrome({
  entranceRef,
  onEnter,
}: {
  entranceRef: RefObject<HTMLButtonElement | null>
  onEnter: () => void
}) {
  return (
    <div className="pointer-events-none absolute inset-0">
      <button
        ref={entranceRef}
        type="button"
        aria-label={T.innerSkyEnterLabel}
        className="group pointer-events-auto absolute left-1/2 top-1/2 size-28 -translate-x-1/2 -translate-y-1/2 rounded-full border border-transparent outline-none transition-colors hover:border-border focus-visible:border-border focus-visible:ring-2 focus-visible:ring-focus-ring"
        onClick={onEnter}
      >
        <span className="absolute left-1/2 top-full mt-10 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-border bg-overlay px-5 py-2 text-sm text-text transition-colors group-hover:bg-surface group-focus-visible:bg-surface">
          {T.innerSkyEnter}
          <ArrowIcon direction="right" />
        </span>
      </button>
      <p className="absolute inset-x-0 bottom-6 px-4 text-center text-xs text-text-muted">
        {T.innerSkyOutsideHint}
      </p>
    </div>
  )
}

function ArrowIcon({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={direction === 'left' ? 'M20 12H4m6-6-6 6 6 6' : 'M4 12h16m-6-6 6 6-6 6'} />
    </svg>
  )
}
