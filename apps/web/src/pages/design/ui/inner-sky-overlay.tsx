import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MutableRefObject,
  type PointerEvent,
} from 'react'

import type { CoordinateBufferRef } from '@cosimosi/3d-renderer'
import { moodColor } from '@cosimosi/emotion'
import type { EpisodicMemory } from '@cosimosi/memory'
import { BackIcon, Badge, Button, Card, Dialog, useReducedMotion } from '@cosimosi/ui'
import {
  INNER_SKY_QUARTER_TURN,
  aimInnerSkySweep,
  directionAzimuth,
  directionElevation,
  dragInnerSkySweep,
  enterInnerSky,
  glimpseAt,
  headingQuarter,
  holdInnerSkySweep,
  innerSkyReach,
  innerSkySweepOrder,
  innerStarDirection,
  keepInFrameHeading,
  keepInFramePitch,
  labelSides,
  leaveInnerSky,
  projectInnerDirection,
  releaseInnerSkySweep,
  separateHitTargets,
  stopInnerSkySweep,
  turnInnerSkySweep,
  type InnerSkyNavigator,
  type InnerSkyPhase,
  type InnerSkyQuarter,
} from '@cosimosi/universe/scene'
import type { InnerSkyShowcaseScene } from '@cosimosi/universe/showcase'

import { ChevronIcon } from './showcase-icons.tsx'
import { T } from '../lib/showcase-copy.ts'

/**
 * The inner sky's DOM half: the entrance over the core glow outside, and inside, one real button per
 * inner star laid over the canvas, the sweep's input, the "바라볼 방향" indicator, the quarter-turn
 * buttons and the quote → read dialog.
 *
 * The buttons are positioned every frame from the same pure projection the camera wears, written
 * straight to their style — coordinates never pass through React state (VIS-17). React state holds
 * only what changes rarely: the phase, the named quarter, the tab order and the open selection.
 */

/** A star's hit area, CSS px — at least the 44 px touch minimum. */
const STAR_HIT_SIZE = 48
/** The closest two hit-area centres may sit; crowded targets are pushed apart to this. */
const STAR_HIT_GAP = 52
/** A label's footprint, for deciding when two neighbours' labels would collide. */
const LABEL_WIDTH = 104
const LABEL_HEIGHT = 22
/** How far a pointer travels before a press becomes a sweep rather than a selection. */
const DRAG_THRESHOLD = 6
/** Within this share of the width from an edge, a mouse pointer lights that side's turn button. */
const EDGE_HINT_SHARE = 0.16
/** How far in from the frame edge a glimpse glimmers, CSS px. */
const GLIMPSE_INSET = 10
/** Wheel deltas in lines or pages, as pixels. */
const WHEEL_LINE_PX = 16

type Selection = { readonly id: string; readonly step: 'quote' | 'read' }
type Edge = 'left' | 'right' | null

interface DragState {
  readonly pointerId: number
  readonly pointerType: string
  readonly startX: number
  readonly startY: number
  lastX: number
  lastY: number
  lastTime: number
  active: boolean
}

export interface InnerSkyOverlayProps {
  readonly scene: InnerSkyShowcaseScene
  readonly positions: CoordinateBufferRef
  /** Memories with a published gist, in the order the inner-star layer draws them. */
  readonly published: readonly EpisodicMemory[]
  readonly navigator: InnerSkyNavigator
  readonly phase: InnerSkyPhase
  readonly onPhase: (phase: InnerSkyPhase) => void
  /** The overlay installs its per-frame work here; the canvas calls it after the camera moved. */
  readonly frameRef: MutableRefObject<() => void>
}

/** What the overlay reads off the sky each frame: every star's direction, and where it lands. */
interface SkyReading {
  readonly count: number
  readonly directions: Float32Array
  readonly azimuths: Float32Array
  readonly elevations: Float32Array
  /** 1 where the star's memory had a slot in the live buffer this frame. */
  readonly measured: Uint8Array
  readonly points: Float32Array
  readonly active: Uint8Array
  readonly sides: Int8Array
  readonly projected: Float32Array
  /** Re-read every direction from the live buffer. */
  measure(): void
}

function createSkyReading(
  published: readonly EpisodicMemory[],
  scene: InnerSkyShowcaseScene,
  positions: CoordinateBufferRef,
): SkyReading {
  const count = published.length
  const slots = published.map((memory) => scene.nodeIndex.episodicMemories[memory.id])
  const direction = new Float32Array(3)
  const reading: SkyReading = {
    count,
    directions: new Float32Array(count * 3),
    azimuths: new Float32Array(count),
    elevations: new Float32Array(count),
    measured: new Uint8Array(count),
    points: new Float32Array(count * 2),
    active: new Uint8Array(count),
    sides: new Int8Array(count),
    projected: new Float32Array(2),
    measure() {
      const buffer = positions.current
      for (let i = 0; i < count; i++) {
        const slot = slots[i]
        const ok =
          buffer !== null && slot !== undefined && innerStarDirection(buffer, slot, direction)
        reading.measured[i] = ok ? 1 : 0
        if (!ok) continue
        reading.directions.set(direction, i * 3)
        reading.azimuths[i] = directionAzimuth(direction)
        reading.elevations[i] = directionElevation(direction)
      }
    },
  }
  return reading
}

/**
 * Project every star into the frame, keep the hit areas apart, and write the buttons and the edge
 * glimmers straight to their style. A star out of frame is parked just past the edge it lies beyond,
 * still in the tab order: focusing it turns the sky toward it, and the next frame brings it in.
 */
function placeStars(
  reading: SkyReading,
  published: readonly EpisodicMemory[],
  navigator: InnerSkyNavigator,
  width: number,
  height: number,
  stars: ReadonlyMap<string, HTMLButtonElement>,
  glimmers: ReadonlyMap<string, HTMLSpanElement>,
): void {
  const { count, directions, azimuths, elevations, measured, points, active, sides, projected } =
    reading
  const { yaw, pitch } = navigator.sweep
  const { vertical, halfHorizontal } = navigator.fov
  const half = STAR_HIT_SIZE / 2
  for (let i = 0; i < count; i++) {
    active[i] = 0
    if (!measured[i]) continue
    const front = projectInnerDirection(
      directions.subarray(i * 3, i * 3 + 3),
      yaw,
      pitch,
      vertical,
      width,
      height,
      projected,
    )
    const x = projected[0] ?? 0
    const y = projected[1] ?? 0
    if (!front || x < -half || x > width + half || y < -half || y > height + half) continue
    points[i * 2] = x
    points[i * 2 + 1] = y
    active[i] = 1
  }
  separateHitTargets(points, active, count, STAR_HIT_GAP)
  labelSides(points, active, count, LABEL_WIDTH, LABEL_HEIGHT, sides)

  for (let i = 0; i < count; i++) {
    const id = published[i]?.id
    if (!id) continue
    const azimuth = azimuths[i] ?? 0
    const button = stars.get(id)
    if (button) {
      if (active[i]) {
        const x = (points[i * 2] ?? 0) - half
        const y = (points[i * 2 + 1] ?? 0) - half
        button.style.transform = `translate3d(${x}px, ${y}px, 0)`
        button.style.opacity = '1'
        button.style.pointerEvents = 'auto'
        button.dataset.side = (sides[i] ?? 1) < 0 ? 'above' : 'below'
      } else {
        const leftward = Math.sin(azimuth - yaw) > 0
        const parkX = leftward ? -STAR_HIT_SIZE : width
        button.style.transform = `translate3d(${parkX}px, ${height / 2 - half}px, 0)`
        button.style.opacity = '0'
        button.style.pointerEvents = 'none'
      }
    }
    const glimmer = glimmers.get(id)
    if (!glimmer) continue
    const glimpse = measured[i] ? glimpseAt(yaw, azimuth, halfHorizontal) : null
    if (!glimpse || glimpse.side === 0) {
      glimmer.style.opacity = '0'
      continue
    }
    // Its height as if it already stood at the edge it is coming in from.
    const elevation = elevations[i] ?? 0
    const edgeYaw = yaw + glimpse.side * halfHorizontal
    const atEdge = [
      Math.cos(elevation) * Math.cos(edgeYaw),
      Math.cos(elevation) * Math.sin(edgeYaw),
      Math.sin(elevation),
    ]
    projectInnerDirection(atEdge, yaw, pitch, vertical, width, height, projected)
    const x = glimpse.side > 0 ? GLIMPSE_INSET : width - GLIMPSE_INSET
    const y = Math.min(height - GLIMPSE_INSET, Math.max(GLIMPSE_INSET, projected[1] ?? height / 2))
    glimmer.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`
    glimmer.style.opacity = String(glimpse.strength)
  }
}

export function InnerSkyOverlay({
  scene,
  positions,
  published,
  navigator,
  phase,
  onPhase,
  frameRef,
}: InnerSkyOverlayProps) {
  const reducedMotion = useReducedMotion()
  const reducedRef = useRef(reducedMotion)
  useEffect(() => {
    reducedRef.current = reducedMotion
  }, [reducedMotion])

  const [quarter, setQuarter] = useState<InnerSkyQuarter>('front')
  const [order, setOrder] = useState<readonly string[]>([])
  const [selection, setSelection] = useState<Selection | null>(null)
  const [edge, setEdge] = useState<Edge>(null)

  const rootRef = useRef<HTMLDivElement>(null)
  const regionRef = useRef<HTMLDivElement>(null)
  const entranceRef = useRef<HTMLButtonElement>(null)
  const readRef = useRef<HTMLDivElement>(null)
  const starRefs = useRef(new Map<string, HTMLButtonElement>())
  const glimpseRefs = useRef(new Map<string, HTMLSpanElement>())
  const size = useRef({ width: 0, height: 0 })
  const sky = useRef<SkyReading | null>(null)
  const quarterRef = useRef<InnerSkyQuarter>('front')
  const edgeRef = useRef<Edge>(null)
  const drag = useRef<DragState | null>(null)
  const suppressClick = useRef(false)
  const heldKey = useRef<string | null>(null)
  const selectionPose = useRef({ yaw: 0, pitch: 0 })
  const lastFocusedStar = useRef<string | null>(null)

  const count = published.length
  const tones = useMemo(
    () => published.map((memory) => moodColor(memory.emotion.mood)),
    [published],
  )
  const indexById = useMemo(
    () => new Map(published.map((memory, index) => [memory.id, index])),
    [published],
  )

  // The per-frame work, built here so every array it fills belongs to this effect rather than to a
  // render: measure each star's direction from the live buffer, project, keep the hit areas apart,
  // write the DOM. The canvas calls it after the camera rig has moved this frame.
  useLayoutEffect(() => {
    const reading = createSkyReading(published, scene, positions)
    sky.current = reading
    let orderedFor = Number.NaN
    frameRef.current = () => {
      reading.measure()
      if (navigator.phase !== 'inside') {
        orderedFor = Number.NaN
        return
      }
      const { width, height } = size.current
      if (width <= 0 || height <= 0) return
      if (orderedFor !== navigator.entryYaw) {
        // The tab order: a rightward sweep from the entry view's left edge, set once per entry.
        orderedFor = navigator.entryYaw
        const start = navigator.entryYaw + navigator.fov.halfHorizontal
        const azimuths = Array.from(reading.azimuths)
        setOrder(innerSkySweepOrder(azimuths, start).map((i) => published[i]?.id ?? ''))
      }
      placeStars(
        reading,
        published,
        navigator,
        width,
        height,
        starRefs.current,
        glimpseRefs.current,
      )
      const named = headingQuarter(navigator.sweep.yaw, navigator.entryYaw)
      if (named !== quarterRef.current) {
        quarterRef.current = named
        setQuarter(named)
      }
    }
    return () => {
      frameRef.current = () => {}
      sky.current = null
    }
  }, [published, scene, positions, navigator, frameRef])

  useEffect(() => {
    const root = rootRef.current
    if (!root || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      size.current = { width: entry.contentRect.width, height: entry.contentRect.height }
    })
    observer.observe(root)
    return () => observer.disconnect()
  }, [])

  // ── crossing ─────────────────────────────────────────────────────────────────────────────────

  const enter = useCallback(() => {
    const reading = sky.current
    if (!reading) return
    reading.measure()
    const elevations: number[] = []
    reading.measured.forEach((ok, i) => {
      if (ok) elevations.push(reading.elevations[i] ?? 0)
    })
    if (!enterInnerSky(navigator, innerSkyReach(elevations), reducedRef.current)) return
    setSelection(null)
    quarterRef.current = 'front'
    setQuarter('front')
    onPhase('entering')
  }, [navigator, onPhase])

  const leave = useCallback(() => {
    setSelection(null)
    if (leaveInnerSky(navigator, reducedRef.current)) onPhase(navigator.phase)
  }, [navigator, onPhase])

  // Focus follows the viewer through the light: onto the sky inside, back onto the entrance outside.
  const previousPhase = useRef<InnerSkyPhase>(phase)
  useEffect(() => {
    const before = previousPhase.current
    previousPhase.current = phase
    if (phase === 'inside' && before !== 'inside') regionRef.current?.focus({ preventScroll: true })
    if (phase === 'outside' && before !== 'outside') {
      entranceRef.current?.focus({ preventScroll: true })
    }
  }, [phase])

  // ── selection ────────────────────────────────────────────────────────────────────────────────

  const select = useCallback(
    (id: string, fromKeyboard: boolean) => {
      // A press that turned into a sweep is not a selection; Enter or Space always is.
      if (!fromKeyboard && suppressClick.current) return
      // Navigation stops where it is, so closing the reading lands on this exact heading.
      stopInnerSkySweep(navigator.sweep)
      selectionPose.current = { yaw: navigator.sweep.yaw, pitch: navigator.sweep.pitch }
      lastFocusedStar.current = id
      setSelection({ id, step: 'quote' })
    },
    [navigator],
  )

  const closeSelection = useCallback(() => {
    aimInnerSkySweep(navigator.sweep, selectionPose.current.yaw, selectionPose.current.pitch, true)
    setSelection(null)
  }, [navigator])

  // Back on the star it came from, after the dialog's own focus restore has run; and onto the
  // reading's one action once the quote's buttons are gone.
  const wasOpen = useRef(false)
  useEffect(() => {
    const open = selection !== null
    if (wasOpen.current && !open && lastFocusedStar.current) {
      starRefs.current.get(lastFocusedStar.current)?.focus({ preventScroll: true })
    }
    wasOpen.current = open
    if (selection?.step === 'read') {
      readRef.current?.querySelector('button')?.focus({ preventScroll: true })
    }
  }, [selection])

  // ── sweep input ──────────────────────────────────────────────────────────────────────────────

  /** Radians the sky turns per CSS pixel of hand travel at the centre of the frame. */
  const radiansPerPixel = useCallback(() => {
    const height = size.current.height || 1
    return (2 * Math.tan(navigator.fov.vertical / 2)) / height
  }, [navigator])

  const onPointerDown = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    suppressClick.current = false
    drag.current = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      lastTime: event.timeStamp,
      active: false,
    }
  }, [])

  const onPointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const state = drag.current
      if (!state || state.pointerId !== event.pointerId) {
        if (event.pointerType !== 'mouse') return
        // A mouse near an edge lights the button that turns that way — where it reaches for more sky.
        const rect = event.currentTarget.getBoundingClientRect()
        const share = (event.clientX - rect.left) / (rect.width || 1)
        const next: Edge =
          share < EDGE_HINT_SHARE ? 'left' : share > 1 - EDGE_HINT_SHARE ? 'right' : null
        if (next !== edgeRef.current) {
          edgeRef.current = next
          setEdge(next)
        }
        return
      }
      if (!state.active) {
        const travelled = Math.hypot(event.clientX - state.startX, event.clientY - state.startY)
        if (travelled < DRAG_THRESHOLD) return
        state.active = true
        suppressClick.current = true
        event.currentTarget.setPointerCapture(event.pointerId)
        state.lastX = state.startX
        state.lastY = state.startY
      }
      const scale = radiansPerPixel()
      const dt = Math.max(1e-3, (event.timeStamp - state.lastTime) / 1000)
      // The sky follows the hand: a rightward drag pulls it right, which turns the view left.
      const dYaw = (event.clientX - state.lastX) * scale
      const dPitch = state.pointerType === 'touch' ? 0 : (event.clientY - state.lastY) * scale
      dragInnerSkySweep(navigator.sweep, dYaw, dPitch, dt)
      state.lastX = event.clientX
      state.lastY = event.clientY
      state.lastTime = event.timeStamp
    },
    [navigator, radiansPerPixel],
  )

  const onPointerEnd = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const state = drag.current
      if (!state || state.pointerId !== event.pointerId) return
      if (state.active) releaseInnerSkySweep(navigator.sweep, reducedRef.current)
      drag.current = null
    },
    [navigator],
  )

  const onPointerLeave = useCallback(() => {
    if (edgeRef.current === null) return
    edgeRef.current = null
    setEdge(null)
  }, [])

  // A sideways wheel or trackpad turns; an upright one still scrolls the page. Registered by hand
  // because React's wheel listener is passive and could not keep the page from scrolling sideways.
  useEffect(() => {
    const region = regionRef.current
    if (!region || phase !== 'inside') return
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
      event.preventDefault()
      const pixels =
        event.deltaMode === 1
          ? event.deltaX * WHEEL_LINE_PX
          : event.deltaMode === 2
            ? event.deltaX * size.current.width
            : event.deltaX
      turnInnerSkySweep(navigator.sweep, -pixels * radiansPerPixel(), reducedRef.current)
    }
    region.addEventListener('wheel', onWheel, { passive: false })
    return () => region.removeEventListener('wheel', onWheel)
  }, [phase, navigator, radiansPerPixel])

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      const direction = event.key === 'ArrowLeft' ? 1 : -1
      if (reducedRef.current) {
        holdInnerSkySweep(navigator.sweep, direction, true)
        return
      }
      if (event.repeat && heldKey.current === event.key) return
      heldKey.current = event.key
      holdInnerSkySweep(navigator.sweep, direction, false)
    },
    [navigator],
  )

  const releaseKey = useCallback(
    (key: string | null) => {
      if (key !== null && key !== heldKey.current) return
      heldKey.current = null
      holdInnerSkySweep(navigator.sweep, 0, reducedRef.current)
    },
    [navigator],
  )

  const turn = useCallback(
    (quarters: number) =>
      turnInnerSkySweep(navigator.sweep, quarters * INNER_SKY_QUARTER_TURN, reducedRef.current),
    [navigator],
  )

  // Keyboard focus walks the stars in sweep order and turns the sky to keep the focused one in frame.
  const onStarFocus = useCallback(
    (event: FocusEvent<HTMLButtonElement>, id: string) => {
      lastFocusedStar.current = id
      let keyboard = true
      try {
        keyboard = event.currentTarget.matches(':focus-visible')
      } catch {
        // An engine without :focus-visible treats every focus as a keyboard one.
      }
      const reading = sky.current
      const index = indexById.get(id)
      if (!keyboard || !reading || index === undefined || !reading.measured[index]) return
      const sweep = navigator.sweep
      const heading = keepInFrameHeading(
        sweep.yaw,
        reading.azimuths[index] ?? 0,
        navigator.fov.halfHorizontal,
      )
      const pitch = keepInFramePitch(
        sweep.pitch,
        reading.elevations[index] ?? 0,
        navigator.fov.vertical / 2,
      )
      if (heading === null && pitch === null) return
      aimInnerSkySweep(sweep, heading ?? sweep.target ?? sweep.yaw, pitch, reducedRef.current)
    },
    [indexById, navigator],
  )

  // ── render ───────────────────────────────────────────────────────────────────────────────────

  const inside = phase === 'inside'
  const outside = phase === 'outside'
  const ordered = useMemo(() => {
    const ids = order.length === count ? order : published.map((memory) => memory.id)
    return ids
      .map((id) => published[indexById.get(id) ?? -1])
      .filter((memory): memory is EpisodicMemory => memory !== undefined)
  }, [order, count, published, indexById])
  // A selection whose gist is gone (the bench emptied them) is no selection, and nothing opens
  // anywhere but inside.
  const selected =
    inside && selection && indexById.has(selection.id) ? scene.gists[selection.id] : undefined

  return (
    <div ref={rootRef} className="pointer-events-none absolute inset-0 overflow-clip text-text">
      {outside ? (
        <>
          <header className="absolute inset-x-0 top-0 flex items-center gap-2 p-4">
            <h3 className="text-base font-semibold">{T.innerSkyOutsideTitle}</h3>
            <Badge variant="neutral">{T.innerSkyOutsideBadge}</Badge>
          </header>
          {count > 0 ? (
            <button
              ref={entranceRef}
              type="button"
              aria-label={T.innerSkyEnterLabel}
              onClick={enter}
              /* UI-66: borderless hit circle over the glow; only the keyboard focus ring draws on it */ className="group pointer-events-auto absolute left-1/2 top-1/2 size-24 -translate-x-1/2 -translate-y-1/2 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            >
              <span
                aria-hidden="true"
                className="absolute left-1/2 top-full h-10 border-l border-dashed border-text-subtle"
              />
              <span
                aria-hidden="true"
                className="absolute left-1/2 top-full mt-10 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-border bg-surface px-4 py-2 text-sm text-text transition group-hover:bg-surface-raised group-focus-visible:bg-surface-raised"
              >
                {T.innerSkyEnterAction}
                <span className="inline-flex rotate-180">
                  <ChevronIcon />
                </span>
              </span>
            </button>
          ) : null}
          <footer className="absolute inset-x-0 bottom-0 p-4 text-center">
            <small className="text-xs text-text-muted">
              {count > 0 ? T.innerSkyOutsideNote : T.innerSkyNoGistNote}
            </small>
          </footer>
        </>
      ) : null}

      {inside ? (
        <>
          {/* The sky itself: every press, drag, wheel and arrow key lands here. */}
          <div
            ref={regionRef}
            role="region"
            tabIndex={0}
            aria-label={T.innerSkyRegionLabel}
            aria-describedby="inner-sky-hint"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            onPointerLeave={onPointerLeave}
            onKeyDown={onKeyDown}
            onKeyUp={(event) => releaseKey(event.key)}
            onBlur={() => releaseKey(null)}
            className="pointer-events-auto absolute inset-0 cursor-grab touch-pan-y select-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring active:cursor-grabbing"
          >
            {ordered.map((memory) => {
              const index = indexById.get(memory.id) ?? 0
              const tone = tones[index]
              return (
                <button
                  key={memory.id}
                  ref={(element) => {
                    if (element) starRefs.current.set(memory.id, element)
                    else starRefs.current.delete(memory.id)
                  }}
                  type="button"
                  aria-label={T.innerSkyStarLabel(memory.name)}
                  data-side="below"
                  onClick={(event) => select(memory.id, event.detail === 0)}
                  onFocus={(event) => onStarFocus(event, memory.id)}
                  style={{ opacity: 0, pointerEvents: 'none' }}
                  /* UI-66: borderless hit circle; the star is drawn by the canvas beneath it */ className="group absolute left-0 top-0 size-12 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-bg/70 px-2 py-0.5 text-xs text-text-muted transition-colors group-hover:text-text group-focus-visible:bg-surface-raised group-focus-visible:text-text group-data-[side=above]:bottom-full group-data-[side=above]:mb-1 group-data-[side=below]:top-full group-data-[side=below]:mt-1"
                  >
                    <span className="size-1.5 rounded-full" style={{ backgroundColor: tone }} />
                    {memory.name}
                  </span>
                </button>
              )
            })}
          </div>

          {/* The glimpse: a star just beyond either edge glimmers there before the sweep reaches it. */}
          {published.map((memory, index) => (
            <span
              key={memory.id}
              ref={(element) => {
                if (element) glimpseRefs.current.set(memory.id, element)
                else glimpseRefs.current.delete(memory.id)
              }}
              aria-hidden="true"
              className="absolute left-0 top-0 size-2 rounded-full"
              style={{
                opacity: 0,
                backgroundColor: tones[index],
                boxShadow: `0 0 10px 3px ${tones[index]}`,
              }}
            />
          ))}

          <header className="pointer-events-auto absolute left-0 top-0 flex items-center gap-3 p-4">
            <Button
              variant="outlined"
              color="neutral"
              size="sm"
              leadingIcon={<BackIcon />}
              onClick={leave}
            >
              {T.innerSkyLeave}
            </Button>
            <h3 className="text-base font-semibold">{T.innerSkyInsideTitle}</h3>
          </header>

          <footer className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 p-4">
            <div className="pointer-events-auto flex items-center gap-2">
              <Button
                variant={edge === 'left' ? 'contained' : 'outlined'}
                color={edge === 'left' ? 'primary' : 'neutral'}
                size="lg"
                aria-label={T.innerSkyTurnLeftLabel}
                leadingIcon={<ChevronIcon />}
                onClick={() => turn(1)}
              >
                {T.innerSkyTurnLeft}
              </Button>
              <div role="status" className="flex min-w-24 flex-col items-center px-3 py-1">
                <span className="text-xs text-text-subtle">{T.innerSkyHeadingLabel}</span>
                <span className="text-sm font-semibold">{T.innerSkyQuarters[quarter]}</span>
              </div>
              <Button
                variant={edge === 'right' ? 'contained' : 'outlined'}
                color={edge === 'right' ? 'primary' : 'neutral'}
                size="lg"
                aria-label={T.innerSkyTurnRightLabel}
                trailingIcon={
                  <span className="inline-flex rotate-180">
                    <ChevronIcon />
                  </span>
                }
                onClick={() => turn(-1)}
              >
                {T.innerSkyTurnRight}
              </Button>
            </div>
            <small id="inner-sky-hint" className="text-xs text-text-muted">
              {T.innerSkyRegionHint}
            </small>
          </footer>
        </>
      ) : null}

      <Dialog
        open={selected !== undefined}
        onClose={closeSelection}
        title={selected?.title}
        closeLabel={selection?.step === 'read' ? T.innerSkyCloseLabel : T.innerSkyCancelLabel}
      >
        {selected && selection?.step === 'quote' ? (
          <Card variant="solid" className="flex flex-col gap-3 px-3 py-3">
            <p className="text-sm text-text">
              {T.innerSkyQuoteLead}
              <strong className="tabular-nums">{T.innerSkyQuoteCount(selected.twinkleCost)}</strong>
              {T.innerSkyQuoteTail}
            </p>
            <small className="text-xs text-text-muted">{T.innerSkyQuoteNote}</small>
            <div className="flex justify-end gap-2">
              <Button color="neutral" size="sm" onClick={closeSelection}>
                {T.innerSkyCancel}
              </Button>
              <Button
                color="primary"
                size="sm"
                onClick={() => setSelection({ id: selection.id, step: 'read' })}
              >
                {T.innerSkyConfirm}
              </Button>
            </div>
          </Card>
        ) : selected ? (
          <div ref={readRef} className="flex flex-col gap-3">
            <small className="text-xs text-text-subtle">{T.innerSkyGistLabel}</small>
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-text">{selected.gist}</p>
            <small className="text-xs text-text-muted">{T.innerSkyFakedNote}</small>
            <div className="flex justify-end">
              <Button color="primary" size="sm" onClick={closeSelection}>
                {T.innerSkyLookAgain}
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  )
}
