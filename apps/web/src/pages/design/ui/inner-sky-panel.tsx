import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from 'react'

import { VALUES } from '@cosimosi/config'
import {
  SCREEN_ANCHOR_STRIDE,
  SkinProvider,
  resolveActiveSkin,
  useSkin,
} from '@cosimosi/3d-renderer'
import { useEpisodicMemoryStore, useNeuronStore, useSynapseStore } from '@cosimosi/universe'
import {
  HUE_FAMILIES,
  UNIVERSE_ARRIVAL_CAMERA_POSITION,
  arrowKeyTurn,
  createInnerSkyRuntime,
  dragInnerSky,
  enterInnerSky,
  faceInnerStar,
  gatherHueFamily,
  innerSkyReadingOrder,
  innerSkyStars,
  leaveInnerSky,
  onInnerSkyCrossed,
  releaseHueFamily,
  setInnerSkyStars,
  turnInnerSky,
  viewLeftBearing,
  type HueFamilyKey,
  type InnerSkyRuntime,
  type InnerSkyStar,
  type InnerSkyViewport,
} from '@cosimosi/universe/scene'
import { SHOWCASE_UNIVERSE_TIME, innerSkyShowcaseUniverse } from '@cosimosi/universe/showcase'
import { InnerSkySceneLayers, UNIVERSE_BACKDROP, useSceneAssembly } from '@cosimosi/universe-render'
import { Button, Card, Dialog, Switch, cx, useReducedMotion } from '@cosimosi/ui'

import { ShowcaseCanvas } from './ShowcaseCanvas.tsx'
import { T } from '../lib/showcase-copy.ts'

/**
 * The inner-sky bench — one-universe prototype, variant c: follow the colour.
 *
 * The canvas is the real universe over the sixteen wireframe memories, laid out by the real force
 * sim. Outside, the published gists are one glow at the centre; a press on it (or Enter on the
 * control over it) carries the camera through. Inside, a DOM layer lies over the canvas: one 48 px
 * hit area per inner star, moved onto the star every frame by the renderer's screen anchors (never
 * through React state), the colour chips at the bottom, and the way back out at the top.
 *
 * Nothing here talks to a server: the quote and the reading are the wireframe's own words, and the
 * reading step says so.
 */

type Phase = 'outside' | 'entering' | 'inside' | 'leaving'
type Step = 'quote' | 'read'

const EMPTY_NODE_INDEX: Readonly<Record<string, number>> = {}
/** Half a hit area: how close to the frame's edge a star's hit area may sit. */
const EDGE_PX = 24
/** Pointer travel (px) after which a press is a drag that turns the view, not a selection. */
const DRAG_SLOP_PX = 6

const COPY = T.innerSky

export function InnerSkyPanel() {
  const [published, setPublished] = useState(true)
  const [previewReduced, setPreviewReduced] = useState(false)

  return (
    <SkinProvider defaultSkin={resolveActiveSkin(VALUES.rendering.activeSkin)}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <Switch checked={published} onCheckedChange={setPublished} label={T.innerSkyPublished} />
          <Switch
            checked={previewReduced}
            onCheckedChange={setPreviewReduced}
            label={T.innerSkyReducedMotion}
          />
        </div>
        <InnerSkyBench published={published} forceReducedMotion={previewReduced} />
        <p className="text-xs text-text-subtle">{T.innerSkyLegend}</p>
      </div>
    </SkinProvider>
  )
}

function InnerSkyBench({
  published,
  forceReducedMotion,
}: {
  published: boolean
  forceReducedMotion: boolean
}) {
  const { skin } = useSkin()
  const reducedMotion = useReducedMotion() || forceReducedMotion
  const universe = useMemo(() => innerSkyShowcaseUniverse(published), [published])

  // The real layers read the three read-model stores; the bench writes its fixture straight in, as
  // the demo does, and takes it back out when it goes. The outside layers get the memories without
  // their stage: the gist's light lives at the centre now, so the web must not light up at the
  // lifted spot a gist copy used to occupy (VIS-54). The inner sky reads the stages from `universe`.
  const outsideMemories = useMemo(
    () => universe.memories.map((memory) => ({ ...memory, semanticStage: 0 })),
    [universe],
  )
  const setMemories = useEpisodicMemoryStore((state) => state.setAll)
  const setNeurons = useNeuronStore((state) => state.setAll)
  const setSynapses = useSynapseStore((state) => state.setAll)
  useEffect(() => {
    setMemories(outsideMemories)
    setNeurons(universe.neurons)
    setSynapses(universe.synapses)
  }, [universe, outsideMemories, setMemories, setNeurons, setSynapses])
  useEffect(
    () => () => {
      setMemories([])
      setNeurons([])
      setSynapses([])
    },
    [setMemories, setNeurons, setSynapses],
  )

  // The product's own assembly, inline: sixteen memories need no worker.
  const assembly = useSceneAssembly({
    universe,
    simSpawner: null,
    latentWebDetail: UNIVERSE_BACKDROP.web.latentWeb,
  })
  const memoryIndex = assembly.nodeIndex?.episodicMemories ?? EMPTY_NODE_INDEX
  const stars = useMemo(() => {
    void assembly.paletteVersion
    return innerSkyStars(universe.memories, memoryIndex)
  }, [universe, memoryIndex, assembly.paletteVersion])

  const runtime = useMemo(() => createInnerSkyRuntime(), [])
  useLayoutEffect(() => setInnerSkyStars(runtime, stars), [runtime, stars])

  const [crossing, setPhase] = useState<Phase>('outside')
  // With no gist left the runtime takes the view back out on its own; until that lands, the inside
  // chrome is already gone.
  const phase: Phase = crossing === 'inside' && stars.length === 0 ? 'leaving' : crossing

  const frameRef = useRef<HTMLDivElement>(null)
  const entranceRef = useRef<HTMLButtonElement>(null)
  const starButtons = useRef<(HTMLButtonElement | null)[]>([])
  const onScreen = useRef<boolean[]>([])

  // Every frame: move each hit area onto its star. Off-screen ones are clamped to the edge they would
  // come in from and fade out, so a keyboard focus never scrolls anything.
  const onProject = useCallback(
    (projected: Float32Array, count: number, width: number, height: number) => {
      for (let i = 0; i < count; i++) {
        const button = starButtons.current[i]
        if (!button) continue
        const o = i * SCREEN_ANCHOR_STRIDE
        const x = projected[o] ?? 0
        const y = projected[o + 1] ?? 0
        const inFront = projected[o + 2] === 1
        const visible =
          inFront && x >= EDGE_PX && x <= width - EDGE_PX && y >= EDGE_PX && y <= height - EDGE_PX
        const cx = Math.min(Math.max(x, EDGE_PX), Math.max(EDGE_PX, width - EDGE_PX))
        const cy = Math.min(Math.max(y, EDGE_PX), Math.max(EDGE_PX, height - EDGE_PX))
        button.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) translate(-50%, -50%)`
        const view = visible ? 'on' : 'off'
        if (button.dataset.view !== view) button.dataset.view = view
        onScreen.current[i] = visible
      }
    },
    [],
  )

  const [family, setFamily] = useState<HueFamilyKey | null>(null)
  const [order, setOrder] = useState<readonly number[]>([])
  const [announcement, setAnnouncement] = useState('')
  const [selected, setSelected] = useState<number | null>(null)
  const [step, setStep] = useState<Step>('quote')
  const returnFocus = useRef<number | null>(null)

  const enter = useCallback(() => {
    if (stars.length === 0) return
    enterInnerSky(runtime)
    setPhase('entering')
  }, [runtime, stars.length])

  const leave = useCallback(() => {
    leaveInnerSky(runtime)
    setFamily(null)
    setSelected(null)
    setAnnouncement('')
    setPhase('leaving')
  }, [runtime])

  const viewport = useCallback((): InnerSkyViewport => {
    const frame = frameRef.current
    return {
      widthPx: frame?.clientWidth ?? 0,
      heightPx: frame?.clientHeight ?? 0,
      fovYRadians: (skin.camera.fov * Math.PI) / 180,
    }
  }, [skin.camera.fov])

  // A crossing that lands outside leaves nothing chosen behind it. A selection whose star is gone
  // reads as no selection below, so its dialog closes with it.
  useEffect(
    () =>
      onInnerSkyCrossed(runtime, (depth) => {
        setPhase(depth === 1 ? 'inside' : 'outside')
        if (depth === 1) {
          // The keyboard sweeps the stars left to right from the left edge of the landing view.
          setOrder(innerSkyReadingOrder(runtime, viewLeftBearing(viewport())))
        } else {
          setFamily(null)
          setSelected(null)
        }
      }),
    [runtime, viewport],
  )

  // Focus follows the crossing: into the sky once inside, back to the glow once outside.
  const previousPhase = useRef<Phase>(phase)
  useEffect(() => {
    const before = previousPhase.current
    previousPhase.current = phase
    if (phase === 'inside' && before !== 'inside') {
      frameRef.current
        ?.querySelector<HTMLElement>('[data-inner-sky-region]')
        ?.focus({ preventScroll: true })
    }
    if (phase === 'outside' && before === 'leaving') {
      entranceRef.current?.focus({ preventScroll: true })
    }
  }, [phase])

  const chooseFamily = useCallback(
    (next: HueFamilyKey | null) => {
      setFamily(next)
      if (next === null) {
        releaseHueFamily(runtime)
        setOrder(innerSkyReadingOrder(runtime, viewLeftBearing(viewport())))
        setAnnouncement(COPY.released)
        return
      }
      const members = stars.map((star) => star.family === next)
      gatherHueFamily(runtime, members, viewport())
      setOrder(innerSkyReadingOrder(runtime))
      setAnnouncement(COPY.gathered(COPY.families[next], members.filter(Boolean).length))
    },
    [runtime, stars, viewport],
  )

  const select = useCallback((index: number) => {
    returnFocus.current = index
    setStep('quote')
    setSelected(index)
  }, [])

  const closeReading = useCallback(() => setSelected(null), [])

  // Closing the quote or the reading returns to the same star; the heading was never touched.
  useEffect(() => {
    if (selected !== null || returnFocus.current === null) return
    const index = returnFocus.current
    returnFocus.current = null
    starButtons.current[index]?.focus({ preventScroll: true })
  }, [selected])

  const familyCounts = useMemo(() => {
    const counts = new Map<HueFamilyKey, InnerSkyStar[]>()
    for (const star of stars) {
      if (!star.family) continue
      counts.set(star.family, [...(counts.get(star.family) ?? []), star])
    }
    return counts
  }, [stars])

  const selectedStar = selected !== null ? stars[selected] : undefined
  const selectedCopy = selectedStar ? COPY.memories[selectedStar.memoryId] : undefined

  return (
    <div ref={frameRef} className="card-surface relative h-dvh overflow-clip rounded-2xl">
      <ShowcaseCanvas
        dpr={[1, VALUES.rendering.maxPixelRatio]}
        fov={skin.camera.fov}
        clearColor={skin.sky.night}
        cameraPosition={UNIVERSE_ARRIVAL_CAMERA_POSITION}
      >
        <InnerSkySceneLayers
          assembly={assembly}
          universeTime={SHOWCASE_UNIVERSE_TIME}
          runtime={runtime}
          stars={stars}
          driven={phase !== 'outside'}
          bloom={skin.bloom}
          backdrop={UNIVERSE_BACKDROP.web}
          reducedMotion={reducedMotion}
          onProject={onProject}
        />
      </ShowcaseCanvas>

      {phase === 'outside' ? (
        <Outside entranceRef={entranceRef} hasGlow={stars.length > 0} onEnter={enter} />
      ) : null}

      {phase === 'inside' ? (
        <Inside
          runtime={runtime}
          stars={stars}
          order={order}
          family={family}
          familyCounts={familyCounts}
          announcement={announcement}
          starButtons={starButtons}
          onScreen={onScreen}
          viewport={viewport}
          onChoose={chooseFamily}
          onSelect={select}
          onLeave={leave}
        />
      ) : null}

      <Dialog
        open={selectedStar !== undefined && selectedCopy !== undefined}
        onClose={closeReading}
        title={selectedCopy?.title}
        closeLabel={step === 'quote' ? COPY.quoteClose : COPY.back}
      >
        {selectedCopy ? (
          step === 'quote' ? (
            <Card variant="solid" className="flex flex-col gap-3 px-3 py-3">
              <p className="text-sm text-text">{COPY.quote(selectedCopy.twinkleCost)}</p>
              <p className="text-xs text-text-subtle">{COPY.quoteNote}</p>
              <div className="flex justify-end gap-2">
                <Button color="neutral" size="sm" onClick={closeReading}>
                  {COPY.cancel}
                </Button>
                <Button color="primary" size="sm" onClick={() => setStep('read')}>
                  {COPY.proceed}
                </Button>
              </div>
            </Card>
          ) : (
            <div className="flex flex-col gap-4">
              <span className="text-xs font-semibold uppercase tracking-wide text-text-subtle">
                {COPY.readEyebrow}
              </span>
              <p className="text-sm leading-relaxed whitespace-pre-wrap text-text">
                {selectedCopy.gist}
              </p>
              <p className="text-xs text-text-subtle">{COPY.readFaked}</p>
              <div className="flex justify-end">
                <Button color="primary" size="sm" onClick={closeReading}>
                  {COPY.back}
                </Button>
              </div>
            </div>
          )
        ) : null}
      </Dialog>
    </div>
  )
}

function Outside({
  entranceRef,
  hasGlow,
  onEnter,
}: {
  entranceRef: RefObject<HTMLButtonElement | null>
  hasGlow: boolean
  onEnter: () => void
}) {
  return (
    <>
      {hasGlow ? (
        // The glow always sits at the middle of the frame: the outside controls orbit the centre.
        <button
          ref={entranceRef}
          type="button"
          aria-label={COPY.enter}
          onClick={onEnter}
          className="absolute left-1/2 top-1/2 size-24 -translate-x-1/2 -translate-y-1/2 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          <span
            aria-hidden="true"
            className="absolute left-1/2 top-full mt-2 -translate-x-1/2 whitespace-nowrap text-sm text-text"
          >
            {COPY.enterLabel}
          </span>
        </button>
      ) : null}
      <p className="pointer-events-none absolute inset-x-4 bottom-6 text-center text-sm text-text-muted">
        {hasGlow ? COPY.outsideCaption : COPY.emptyCaption}
      </p>
    </>
  )
}

function Inside({
  runtime,
  stars,
  order,
  family,
  familyCounts,
  announcement,
  starButtons,
  onScreen,
  viewport,
  onChoose,
  onSelect,
  onLeave,
}: {
  runtime: InnerSkyRuntime
  stars: readonly InnerSkyStar[]
  order: readonly number[]
  family: HueFamilyKey | null
  familyCounts: ReadonlyMap<HueFamilyKey, readonly InnerSkyStar[]>
  announcement: string
  starButtons: RefObject<(HTMLButtonElement | null)[]>
  onScreen: RefObject<boolean[]>
  viewport: () => InnerSkyViewport
  onChoose: (family: HueFamilyKey | null) => void
  onSelect: (index: number) => void
  onLeave: () => void
}) {
  const drag = useRef<{ id: number; x: number; y: number; travel: number } | null>(null)
  const suppressClick = useRef(false)

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // A touch drag fires no click to consume the last suppression, so every press starts clean.
    suppressClick.current = false
    if (event.button !== 0) return
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, travel: 0 }
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current || current.id !== event.pointerId) return
    const dx = event.clientX - current.x
    const dy = event.clientY - current.y
    current.x = event.clientX
    current.y = event.clientY
    const wasDragging = current.travel > DRAG_SLOP_PX
    current.travel += Math.hypot(dx, dy)
    if (current.travel <= DRAG_SLOP_PX) return
    if (!wasDragging) event.currentTarget.setPointerCapture(event.pointerId)
    dragInnerSky(runtime, dx, dy, viewport())
  }
  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current || current.id !== event.pointerId) return
    if (current.travel > DRAG_SLOP_PX) suppressClick.current = true
    drag.current = null
  }
  const onClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (!suppressClick.current) return
    suppressClick.current = false
    event.preventDefault()
    event.stopPropagation()
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const turn = arrowKeyTurn(event.key)
    if (!turn) return
    event.preventDefault()
    turnInnerSky(runtime, turn[0], turn[1])
  }

  const gathering = family !== null
  const labelId = useId()

  return (
    <>
      <div className="absolute left-4 top-4 z-20">
        <Button variant="outlined" color="neutral" leadingIcon={<BackIcon />} onClick={onLeave}>
          {COPY.leave}
        </Button>
      </div>

      <div
        data-inner-sky-region=""
        role="group"
        aria-label={COPY.region}
        aria-describedby={labelId}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={onClickCapture}
        onKeyDown={onKeyDown}
        className="absolute inset-0 z-10 cursor-grab touch-none select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring active:cursor-grabbing"
      >
        <p id={labelId} className="sr-only">
          {COPY.regionHint}
        </p>
        {order.map((index) => {
          const star = stars[index]
          if (!star) return null
          const copy = COPY.memories[star.memoryId]
          const title = copy?.title ?? star.memoryId
          const gathered = gathering && star.family === family
          const dimmed = gathering && !gathered
          return (
            <button
              key={star.memoryId}
              ref={(button) => {
                starButtons.current[index] = button
              }}
              type="button"
              data-view="off"
              aria-label={COPY.starLabel(title)}
              // While a colour is chosen the dimmed stars leave the keyboard order; a pointer can
              // still pick one it can see.
              tabIndex={dimmed ? -1 : 0}
              onFocus={() => {
                if (!onScreen.current[index]) faceInnerStar(runtime, index)
              }}
              onClick={() => onSelect(index)}
              className={cx(
                'group absolute left-0 top-0 size-12 rounded-full transition-opacity',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring',
                // Off the frame a hit area fades out at the edge its star would come in from; a
                // keyboard focus still shows it there while the view turns toward the star.
                'data-[view=off]:pointer-events-none data-[view=off]:opacity-0 data-[view=off]:focus-visible:opacity-100',
                gathered ? 'z-20' : 'z-10',
              )}
            >
              <span
                aria-hidden="true"
                className={cx(
                  'pointer-events-none absolute left-1/2 top-full -translate-x-1/2 whitespace-nowrap rounded-md px-1.5 text-xs text-text',
                  gathered
                    ? 'opacity-100'
                    : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100',
                )}
              >
                {title}
              </span>
            </button>
          )
        })}
        {family ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-xs text-text-muted"
          >
            {COPY.families[family]}
          </span>
        ) : null}
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex flex-col items-center gap-2 px-4">
        <div
          role="group"
          aria-label={COPY.chips}
          className="pointer-events-auto flex flex-wrap justify-center gap-2"
        >
          <Button
            variant="outlined"
            color={family === null ? 'primary' : 'neutral'}
            aria-pressed={family === null}
            className="h-11"
            onClick={() => onChoose(null)}
          >
            {COPY.allStars}
          </Button>
          {HUE_FAMILIES.map(({ key }) => {
            const members = familyCounts.get(key)
            if (!members || members.length === 0) return null
            const worn = [...new Set(members.map((star) => star.color))]
            const pressed = family === key
            return (
              <Button
                key={key}
                variant="outlined"
                color={pressed ? 'primary' : 'neutral'}
                aria-pressed={pressed}
                className="h-11"
                onClick={() => onChoose(pressed ? null : key)}
              >
                {/* The swatches are the colours these stars already wear, not the family's. */}
                <span aria-hidden="true" className="flex -space-x-1">
                  {worn.map((color) => (
                    <span
                      key={color}
                      className="size-2.5 rounded-full ring-1 ring-bg"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </span>
                {COPY.families[key]}
              </Button>
            )
          })}
        </div>
        <small className="text-xs text-text-muted">{COPY.chipHint}</small>
      </div>

      <p role="status" className="sr-only">
        {announcement}
      </p>
    </>
  )
}

function BackIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 12H4m6-6-6 6 6 6" />
    </svg>
  )
}
