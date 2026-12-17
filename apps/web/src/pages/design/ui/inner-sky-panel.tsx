import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { FocusEvent, KeyboardEvent, PointerEvent } from 'react'

import { VALUES } from '@cosimosi/config'
import {
  ColorField,
  DEFAULT_STAR_SHAPE,
  FatLineLayer,
  FrameTick,
  FrameVisibility,
  InstancedNodeLayer,
  LookAroundRig,
  NavigationRig,
  PostFX,
  ScreenAnchors,
  SkinProvider,
  SkySphere,
  StarField,
  createCellStarBodySource,
  createFilamentBodySource,
  createStarShapeBodySource,
  resolveActiveSkin,
  useSkin,
  type CoordinateBufferRef,
  type NavigationPose,
  type PinnedView,
} from '@cosimosi/3d-renderer'
import { moodColor } from '@cosimosi/emotion'
import {
  GistGlowLayer,
  InnerSkyLayer,
  LatentWebLayer,
  memoryStarChannels,
} from '@cosimosi/universe-render'
import {
  INNER_SKY_CROSSING_SECONDS,
  INNER_SKY_PITCH_FLOOR,
  INNER_SKY_RADIUS,
  INNER_SKY_SAFE_SHARE,
  INNER_SKY_VEIL_AT,
  UNIVERSE_ARRIVAL_CAMERA_POSITION,
  UNIVERSE_CAMERA_RIG,
  buildContributors,
  cellStarChannels,
  createInnerSkyLook,
  elevationOf,
  azimuthOf,
  enterInnerSkyLook,
  framingLook,
  glideInnerSkyLook,
  homeYawNear,
  horizontalFovOf,
  innerSkyDirection,
  innerSkyFov,
  innerSkyInstances,
  innerSkyLookTarget,
  innerSkyPitchLimit,
  innerSkyPoint,
  innerSkySweepOrder,
  isAwayFromHome,
  latentWebLights,
  nearestAnchor,
  quarterTurnYaw,
  rightwardOf,
  stepInnerSkyLook,
  stripFraction,
  stripWindowSegments,
  sweepInnerSkyLook,
  universeEmotionSlices,
  type InnerSkyInstance,
  type InnerSkyLook,
} from '@cosimosi/universe/scene'
import {
  SHOWCASE_UNIVERSE_TIME,
  innerSkyShowcaseScene,
  type InnerSkyShowcaseRow,
  type InnerSkyShowcaseScene,
} from '@cosimosi/universe/showcase'
import { Badge, Button, Switch, cx, useReducedMotion } from '@cosimosi/ui'

import { InnerSkyReading, type InnerSkyReadingStep } from './inner-sky-reading.tsx'
import { ShowcaseCanvas } from './ShowcaseCanvas.tsx'
import { T } from '../lib/showcase-copy.ts'

/**
 * The inner-sky bench, variant d — the returning sky.
 *
 * Outside: the universe on the product's elevated arrival camera, with every published gist
 * overlapping as one light at the centre. A press on that light carries the camera through it; inside,
 * the viewer stands at the centre and sweeps the sky around them — drag, swipe, a sideways wheel or
 * the arrow keys — and one "처음 방향" control turns them back to the heading they entered on by the
 * shorter way round. A slim horizon strip keeps that heading in its middle and shows the current
 * window on it, so how far the view has wandered from home reads at a glance.
 *
 * The bench spends no live state: the universe is a fixture laid out by the seeded sim, no store is
 * read or written, and the read is faked — nothing here reaches the API or Twinkle.
 */

type Phase = 'outside' | 'entering' | 'inside' | 'leaving'

/** The universe centre — the self ([INV-7]) — where the light sits and the viewer stands. */
const UNIVERSE_CENTRE: readonly [number, number, number] = [0, 0, 0]
/** A press on the sky reaches the nearest star within this many px: a 60 px target, over the 44 px floor. */
const INNER_SKY_HIT_RADIUS_PX = 30
/** How far a press may move and still be a press rather than the start of a sweep, px. */
const INNER_SKY_DRAG_THRESHOLD_PX = 6
/** A line-mode wheel step in px, so a notched wheel turns as far as a trackpad would. */
const INNER_SKY_WHEEL_LINE_PX = 16
/** One arrow-key turn under reduced motion, radians (10°): a step instead of a spin. */
const INNER_SKY_KEY_STEP = (10 * Math.PI) / 180
/** One up/down arrow tilt, radians (6°). */
const INNER_SKY_PITCH_STEP = (6 * Math.PI) / 180
/** How far past the canvas edge a star still counts as on screen, px. */
const INNER_SKY_EDGE_MARGIN_PX = 24
/** Below this many degrees off home the heading reads as home in the announcement. */
const INNER_SKY_AT_HOME_DEGREES = 3
/** Past this many degrees off home the heading reads as facing away from it. */
const INNER_SKY_BEHIND_DEGREES = 165

/** A bench shows its web whole: spent knots belong to the universe's own web, not this one. */
const NO_CONSUMED_KNOTS: ReadonlySet<number> = new Set()

const IDLE_POSE: NavigationPose = { mode: 'idle', target: null, targetId: null }
const CENTRED_VIEW: PinnedView = { center: UNIVERSE_CENTRE, held: false }

export function InnerSkyPanel() {
  const scene = useMemo(() => innerSkyShowcaseScene(), [])
  return (
    <SkinProvider defaultSkin={resolveActiveSkin(VALUES.rendering.activeSkin)}>
      <InnerSkyStage scene={scene} />
    </SkinProvider>
  )
}

/** Everything the frame loop reads and writes, outside React (VIS-17: no coordinate is state). */
interface FrameState {
  width: number
  height: number
  verticalFov: number
  horizontalFov: number
  pitchLimit: number
  maxElevation: number
  /** The last projected anchors: [glow, …stars, home mark], stride 3. */
  screen: Float32Array
  moving: boolean
}

/** The DOM the frame loop positions directly, and what it last wrote, so a still frame writes nothing. */
interface Chrome {
  entrance: HTMLElement | null
  stars: (HTMLElement | null)[]
  homeMark: HTMLElement | null
  dots: (HTMLElement | null)[]
  windows: [HTMLElement | null, HTMLElement | null]
  written: Map<HTMLElement, string>
}

interface Press {
  id: number
  startX: number
  startY: number
  lastX: number
  lastY: number
  left: number
  top: number
  sweeping: boolean
}

function InnerSkyStage({ scene }: { scene: InnerSkyShowcaseScene }) {
  const { skin } = useSkin()
  const reducedMotion = useReducedMotion()
  const outsideFov = skin.camera.fov

  // --- what the bench shows ------------------------------------------------------------------
  const [gistsShown, setGistsShown] = useState(true)
  const memories = useMemo(
    () =>
      gistsShown
        ? scene.memories
        : scene.memories.map((memory) => ({ ...memory, semanticStage: 0 })),
    [scene, gistsShown],
  )
  const instances = useMemo(() => innerSkyInstances(memories), [memories])
  const rows = useMemo(() => new Map(scene.rows.map((row) => [row.id, row])), [scene])
  const slots = useMemo(
    () => instances.map((instance) => scene.memoryIndexById[instance.memoryId]),
    [instances, scene],
  )

  // --- the journey --------------------------------------------------------------------------
  const [phase, setPhase] = useState<Phase>('outside')
  const [order, setOrder] = useState<readonly number[]>([])
  const [away, setAway] = useState(false)
  // Kept after closing (open: false) so the dialog still shows its star on the way out.
  const [reading, setReading] = useState<{
    index: number
    step: InnerSkyReadingStep
    open: boolean
  } | null>(null)
  const [announcement, setAnnouncement] = useState('')
  // The outer rig re-seats its opening elevation only the first time; coming back it adopts the
  // exact pose the viewer left from.
  const [returned, setReturned] = useState(false)

  const progressRef = useRef(0)
  const lookRef = useRef<InnerSkyLook>(createInnerSkyLook())
  const frameRef = useRef<FrameState>({
    width: 1,
    height: 1,
    verticalFov: outsideFov,
    horizontalFov: horizontalFovOf(outsideFov, 1),
    pitchLimit: INNER_SKY_PITCH_FLOOR,
    maxElevation: 0,
    screen: new Float32Array(0),
    moving: false,
  })
  const chromeRef = useRef<Chrome>({
    entrance: null,
    stars: [],
    homeMark: null,
    dots: [],
    windows: [null, null],
    written: new Map(),
  })
  const pressRef = useRef<Press | null>(null)
  const hoverRef = useRef(-1)
  const awayRef = useRef(false)
  const phaseRef = useRef<Phase>('outside')
  const instancesRef = useRef(instances)
  const slotsRef = useRef(slots)
  const lastStarRef = useRef(-1)
  const homeFocusRef = useRef(false)
  const focusOnLandRef = useRef<'region' | 'entrance' | null>(null)
  const surfaceRef = useRef<HTMLDivElement>(null)
  const entranceRef = useRef<HTMLDivElement>(null)
  const directionScratch = useRef(new Float32Array(3))
  const stripScratch = useRef(new Float32Array(4))

  useEffect(() => {
    phaseRef.current = phase
  }, [phase])
  useEffect(() => {
    instancesRef.current = instances
    slotsRef.current = slots
  }, [instances, slots])

  // --- outside layers (bench projections over the fixture; no store is read) -----------------
  const positions = useMemo<CoordinateBufferRef>(() => ({ current: scene.positions }), [scene])
  const skyStops = useMemo(() => universeEmotionSlices(scene.memories), [scene])
  const contributors = useMemo(
    () => buildContributors(scene.memories, { firstNodeIndex: scene.neuronCount }),
    [scene],
  )
  // The web is lit by the memories where they are. No light sits at a lifted gist height: this
  // bench has no upper copy, its gists are the light at the centre.
  const webLights = useMemo(
    () =>
      latentWebLights(
        scene.memories.map((memory) => ({ ...memory, semanticStage: 0 })),
        { firstNodeIndex: scene.neuronCount },
      ),
    [scene],
  )
  const starChannels = useMemo(
    () => memoryStarChannels(scene.memories, SHOWCASE_UNIVERSE_TIME, 1),
    [scene],
  )
  const starSource = useMemo(
    () => createStarShapeBodySource(DEFAULT_STAR_SHAPE, { animate: !reducedMotion }),
    [reducedMotion],
  )
  const cellStarSource = useMemo(() => createCellStarBodySource(), [])
  const filamentSource = useMemo(
    () => createFilamentBodySource({ animate: !reducedMotion }),
    [reducedMotion],
  )
  const outsideShown = useCallback(() => progressRef.current < INNER_SKY_VEIL_AT, [])

  // --- camera hand-offs ------------------------------------------------------------------------
  const getPose = useCallback(() => IDLE_POSE, [])
  const getPinnedView = useCallback(() => CENTRED_VIEW, [])
  const getLook = useCallback(() => lookRef.current, [])
  const insideFov = useCallback((aspect: number) => innerSkyFov(aspect, outsideFov), [outsideFov])

  const directionOf = useCallback(
    (index: number): readonly [number, number] | null => {
      const out = directionScratch.current
      if (!innerSkyDirection(scene.positions, slotsRef.current[index], UNIVERSE_CENTRE, out))
        return null
      return [azimuthOf(out[0] ?? 0, out[1] ?? 0), elevationOf(out[2] ?? 0)]
    },
    [scene],
  )

  const onEnter = useCallback(
    (yaw: number) => {
      const look = lookRef.current
      enterInnerSkyLook(look, yaw)
      awayRef.current = false
      setAway(false)
      const count = instancesRef.current.length
      const azimuths = new Float32Array(count)
      let maxElevation = 0
      for (let i = 0; i < count; i++) {
        const direction = directionOf(i)
        azimuths[i] = direction?.[0] ?? 0
        maxElevation = Math.max(maxElevation, Math.abs(direction?.[1] ?? 0))
      }
      frameRef.current.maxElevation = maxElevation
      setOrder(innerSkySweepOrder(azimuths, yaw))
    },
    [directionOf],
  )

  const onLanded = useCallback((inside: boolean) => {
    if (inside) {
      focusOnLandRef.current = 'region'
      setAnnouncement(T.innerSky.arrived)
      setPhase('inside')
      return
    }
    focusOnLandRef.current = 'entrance'
    setReturned(true)
    setPhase('outside')
  }, [])

  useEffect(() => {
    const target = focusOnLandRef.current
    if (phase === 'inside' && target === 'region') {
      focusOnLandRef.current = null
      surfaceRef.current?.focus({ preventScroll: true })
    } else if (phase === 'outside' && target === 'entrance') {
      focusOnLandRef.current = null
      entranceRef.current?.querySelector('button')?.focus({ preventScroll: true })
    }
  }, [phase])

  // --- the look, per frame ----------------------------------------------------------------------
  const announceHeading = useCallback(() => {
    const look = lookRef.current
    const right = (rightwardOf(look.yaw, look.home) * 180) / Math.PI
    const degrees = Math.round(Math.abs(right) / 5) * 5
    setAnnouncement(
      Math.abs(right) < INNER_SKY_AT_HOME_DEGREES
        ? T.innerSky.atHome
        : Math.abs(right) > INNER_SKY_BEHIND_DEGREES
          ? T.innerSky.behind
          : T.innerSky.away(right > 0 ? 'right' : 'left', degrees),
    )
  }, [])

  const stepLook = useCallback(
    (dt: number) => {
      if (phaseRef.current !== 'inside') return
      const frame = frameRef.current
      const look = lookRef.current
      const moved = stepInnerSkyLook(look, dt, frame.pitchLimit)
      const isAway = isAwayFromHome(look.yaw, look.pitch, look.home)
      if (isAway !== awayRef.current) {
        awayRef.current = isAway
        setAway(isAway)
      }
      const sweeping = pressRef.current?.sweeping ?? false
      if (moved || sweeping) frame.moving = true
      else if (frame.moving) {
        frame.moving = false
        announceHeading()
      }
    },
    [announceHeading],
  )

  // --- anchors: the light, each star, and the home mark ------------------------------------------
  const anchorCount = instances.length + 2
  const getAnchor = useCallback(
    (index: number, out: Float32Array) => {
      if (index === 0) {
        out[0] = UNIVERSE_CENTRE[0]
        out[1] = UNIVERSE_CENTRE[1]
        out[2] = UNIVERSE_CENTRE[2]
        return true
      }
      const star = index - 1
      if (star < slotsRef.current.length)
        return innerSkyPoint(
          scene.positions,
          slotsRef.current[star],
          UNIVERSE_CENTRE,
          progressRef.current,
          out,
        )
      const home = lookRef.current.home
      out[0] = UNIVERSE_CENTRE[0] + Math.cos(home) * INNER_SKY_RADIUS
      out[1] = UNIVERSE_CENTRE[1] + Math.sin(home) * INNER_SKY_RADIUS
      out[2] = UNIVERSE_CENTRE[2]
      return true
    },
    [scene],
  )

  const onProjected = useCallback(
    (screen: Float32Array, count: number, width: number, height: number) => {
      const frame = frameRef.current
      const chrome = chromeRef.current
      frame.width = Math.max(1, width)
      frame.height = Math.max(1, height)
      const aspect = frame.width / frame.height
      frame.verticalFov = innerSkyFov(aspect, outsideFov)
      frame.horizontalFov = horizontalFovOf(frame.verticalFov, aspect)
      frame.pitchLimit = innerSkyPitchLimit(frame.maxElevation, (frame.verticalFov * Math.PI) / 180)
      if (frame.screen.length !== count * 3) frame.screen = new Float32Array(count * 3)
      frame.screen.set(screen.subarray(0, count * 3))

      const place = (element: HTMLElement | null, at: number) => {
        if (!element) return
        const x = screen[at * 3] ?? 0
        const y = screen[at * 3 + 1] ?? 0
        const shown =
          screen[at * 3 + 2] === 1 &&
          x > -INNER_SKY_EDGE_MARGIN_PX &&
          x < frame.width + INNER_SKY_EDGE_MARGIN_PX &&
          y > -INNER_SKY_EDGE_MARGIN_PX &&
          y < frame.height + INNER_SKY_EDGE_MARGIN_PX
        const value = shown
          ? `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`
          : 'hidden'
        if (chrome.written.get(element) === value) return
        chrome.written.set(element, value)
        if (shown) {
          element.style.transform = value
          element.removeAttribute('data-offscreen')
        } else {
          element.setAttribute('data-offscreen', '')
        }
      }
      place(chrome.entrance, 0)
      if (phaseRef.current !== 'inside') return
      const stars = instancesRef.current.length
      for (let i = 0; i < stars; i++) place(chrome.stars[i] ?? null, i + 1)
      place(chrome.homeMark, stars + 1)

      // The horizon strip: home fixed in the middle, the stars where a sweep meets them, and the
      // window the view is looking through.
      const look = lookRef.current
      const direction = directionScratch.current
      for (let i = 0; i < stars; i++) {
        const dot = chrome.dots[i]
        if (!dot) continue
        if (!innerSkyDirection(scene.positions, slotsRef.current[i], UNIVERSE_CENTRE, direction))
          continue
        const azimuth = azimuthOf(direction[0] ?? 0, direction[1] ?? 0)
        const left = `${(stripFraction(azimuth, look.home) * 100).toFixed(2)}%`
        if (chrome.written.get(dot) === left) continue
        chrome.written.set(dot, left)
        dot.style.left = left
      }
      const segments = stripScratch.current
      const pieces = stripWindowSegments(look.yaw, look.home, frame.horizontalFov, segments)
      chrome.windows.forEach((element, piece) => {
        if (!element) return
        const start = segments[piece * 2] ?? 0
        const end = segments[piece * 2 + 1] ?? 0
        const shown = piece < pieces && end > start
        const value = shown
          ? `${(start * 100).toFixed(2)}%|${((end - start) * 100).toFixed(2)}%`
          : 'none'
        if (chrome.written.get(element) === value) return
        chrome.written.set(element, value)
        element.style.display = shown ? '' : 'none'
        if (shown) {
          element.style.left = `${(start * 100).toFixed(2)}%`
          element.style.width = `${((end - start) * 100).toFixed(2)}%`
        }
      })
    },
    [outsideFov, scene],
  )

  // --- moving the view ----------------------------------------------------------------------------
  const glideTo = useCallback(
    (yaw: number, pitch: number) => {
      glideInnerSkyLook(lookRef.current, yaw, pitch, frameRef.current.pitchLimit, reducedMotion)
      frameRef.current.moving = true
    },
    [reducedMotion],
  )

  const turnQuarter = useCallback(
    (toward: 'left' | 'right') => {
      const target = innerSkyLookTarget(lookRef.current)
      glideTo(quarterTurnYaw(target.yaw, toward), target.pitch)
    },
    [glideTo],
  )

  const goHome = useCallback(() => {
    const look = lookRef.current
    // From where the view is now, by the shorter way round.
    glideTo(homeYawNear(look.yaw, look.home), 0)
  }, [glideTo])

  const frameStar = useCallback(
    (index: number) => {
      const direction = directionOf(index)
      if (!direction) return
      const frame = frameRef.current
      const look = lookRef.current
      const from = innerSkyLookTarget(look)
      const to = framingLook(
        from,
        direction[0],
        direction[1],
        (frame.horizontalFov / 2) * INNER_SKY_SAFE_SHARE,
        ((frame.verticalFov * Math.PI) / 360) * INNER_SKY_SAFE_SHARE,
        frame.pitchLimit,
      )
      if (to.yaw !== from.yaw || to.pitch !== from.pitch) glideTo(to.yaw, to.pitch)
    },
    [directionOf, glideTo],
  )

  const select = useCallback((index: number) => {
    lastStarRef.current = index
    setReading({ index, step: 'quote', open: true })
  }, [])

  const closeReading = useCallback(() => {
    setReading((current) => current && { ...current, open: false })
  }, [])

  // Closing the read returns to the same star: the heading never moved, and focus lands on its
  // button once the dialog has handed focus back.
  const readingOpen = reading?.open ?? false
  useEffect(() => {
    if (readingOpen || phase !== 'inside') return
    const index = lastStarRef.current
    if (index < 0) return
    lastStarRef.current = -1
    chromeRef.current.stars[index]?.focus({ preventScroll: true })
  }, [readingOpen, phase])

  // The single way back hides once the view is home; if it held focus, focus stays in the sky.
  useEffect(() => {
    if (away || !homeFocusRef.current) return
    homeFocusRef.current = false
    surfaceRef.current?.focus({ preventScroll: true })
  }, [away])

  const enter = useCallback(() => {
    if (phaseRef.current !== 'outside' || instancesRef.current.length === 0) return
    setPhase('entering')
  }, [])

  const leave = useCallback(() => {
    setReading((current) => current && { ...current, open: false })
    lastStarRef.current = -1
    lookRef.current.spin = 0
    setPhase('leaving')
  }, [])

  const onGistsChange = useCallback(
    (shown: boolean) => {
      setGistsShown(shown)
      // With no gist left there is nothing inside: restore the outside view, without an entrance.
      if (!shown && phaseRef.current !== 'outside') leave()
    },
    [leave],
  )

  // --- input on the sky -----------------------------------------------------------------------------
  const pickAt = useCallback((x: number, y: number) => {
    return nearestAnchor(
      frameRef.current.screen,
      1,
      instancesRef.current.length,
      x,
      y,
      INNER_SKY_HIT_RADIUS_PX,
    )
  }, [])

  const setHover = useCallback((index: number) => {
    if (hoverRef.current === index) return
    chromeRef.current.stars[hoverRef.current]?.removeAttribute('data-hover')
    hoverRef.current = index
    chromeRef.current.stars[index]?.setAttribute('data-hover', '')
    if (surfaceRef.current) surfaceRef.current.style.cursor = index >= 0 ? 'pointer' : ''
  }, [])

  const onPointerDown = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    const surface = event.currentTarget
    const box = surface.getBoundingClientRect()
    surface.setPointerCapture(event.pointerId)
    pressRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      left: box.left,
      top: box.top,
      sweeping: false,
    }
  }, [])

  const onPointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const press = pressRef.current
      if (!press || press.id !== event.pointerId) {
        if (event.pointerType === 'mouse') {
          const box = event.currentTarget.getBoundingClientRect()
          setHover(pickAt(event.clientX - box.left, event.clientY - box.top))
        }
        return
      }
      const dx = event.clientX - press.lastX
      const dy = event.clientY - press.lastY
      press.lastX = event.clientX
      press.lastY = event.clientY
      if (
        !press.sweeping &&
        Math.hypot(event.clientX - press.startX, event.clientY - press.startY) <
          INNER_SKY_DRAG_THRESHOLD_PX
      )
        return
      press.sweeping = true
      setHover(-1)
      const frame = frameRef.current
      const perPixel = frame.horizontalFov / frame.width
      // The sky follows the hand: drag right and what was on the left comes into view. Touch tilts
      // nothing — a vertical swipe stays the page's scroll.
      sweepInnerSkyLook(
        lookRef.current,
        dx * perPixel,
        event.pointerType === 'mouse' ? dy * perPixel : 0,
        frame.pitchLimit,
      )
    },
    [pickAt, setHover],
  )

  const onPointerUp = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const press = pressRef.current
      if (!press || press.id !== event.pointerId) return
      pressRef.current = null
      if (event.currentTarget.hasPointerCapture(event.pointerId))
        event.currentTarget.releasePointerCapture(event.pointerId)
      if (press.sweeping) return
      const index = pickAt(event.clientX - press.left, event.clientY - press.top)
      if (index >= 0) select(index)
    },
    [pickAt, select],
  )

  const onPointerCancel = useCallback(() => {
    pressRef.current = null
  }, [])

  // A sideways wheel or a two-finger swipe turns the sky; an up-down wheel stays the page's scroll.
  useEffect(() => {
    const surface = surfaceRef.current
    if (phase !== 'inside' || !surface) return
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
      event.preventDefault()
      const frame = frameRef.current
      const pixels = event.deltaMode === 1 ? event.deltaX * INNER_SKY_WHEEL_LINE_PX : event.deltaX
      sweepInnerSkyLook(
        lookRef.current,
        (-pixels * frame.horizontalFov) / frame.width,
        0,
        frame.pitchLimit,
      )
      frame.moving = true
    }
    surface.addEventListener('wheel', onWheel, { passive: false })
    return () => surface.removeEventListener('wheel', onWheel)
  }, [phase])

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const look = lookRef.current
      const frame = frameRef.current
      switch (event.key) {
        case 'ArrowLeft':
        case 'ArrowRight': {
          event.preventDefault()
          const side = event.key === 'ArrowLeft' ? 1 : -1
          if (reducedMotion) {
            const target = innerSkyLookTarget(look)
            glideTo(target.yaw + side * INNER_SKY_KEY_STEP, target.pitch)
          } else if (!event.repeat) {
            look.glide = null
            look.spin = side
          }
          return
        }
        case 'ArrowUp':
        case 'ArrowDown': {
          event.preventDefault()
          const target = innerSkyLookTarget(look)
          const tilt = event.key === 'ArrowUp' ? INNER_SKY_PITCH_STEP : -INNER_SKY_PITCH_STEP
          glideTo(
            target.yaw,
            Math.min(frame.pitchLimit, Math.max(-frame.pitchLimit, target.pitch + tilt)),
          )
          return
        }
        case 'Home':
          event.preventDefault()
          goHome()
          return
      }
    },
    [glideTo, goHome, reducedMotion],
  )

  const onKeyUp = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') lookRef.current.spin = 0
  }, [])

  const onBlur = useCallback((event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) lookRef.current.spin = 0
  }, [])

  // --- refs the frame loop writes through --------------------------------------------------------
  const registerEntrance = useCallback((element: HTMLDivElement | null) => {
    entranceRef.current = element
    chromeRef.current.entrance = element
    if (element) chromeRef.current.written.delete(element)
  }, [])
  const registerHomeMark = useCallback((element: HTMLSpanElement | null) => {
    chromeRef.current.homeMark = element
    if (element) chromeRef.current.written.delete(element)
  }, [])
  const registerWindow = useCallback(
    (piece: 0 | 1) => (element: HTMLSpanElement | null) => {
      chromeRef.current.windows[piece] = element
      if (element) chromeRef.current.written.delete(element)
    },
    [],
  )
  const registerStar = useCallback(
    (index: number) => (element: HTMLButtonElement | null) => {
      chromeRef.current.stars[index] = element
      if (element) chromeRef.current.written.delete(element)
    },
    [],
  )
  const registerDot = useCallback(
    (index: number) => (element: HTMLSpanElement | null) => {
      chromeRef.current.dots[index] = element
      if (element) chromeRef.current.written.delete(element)
    },
    [],
  )

  const hintId = useId()
  const hasGists = instances.length > 0
  const readingRow: InnerSkyShowcaseRow | undefined =
    reading !== null ? rows.get(instances[reading.index]?.memoryId ?? '') : undefined
  const shownOrder = order.filter((index) => index < instances.length)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-4">
        <Switch checked={gistsShown} onCheckedChange={onGistsChange} label={T.innerSkyGists} />
      </div>

      <div className="card-surface relative h-dvh min-h-128 overflow-hidden rounded-2xl">
        <ShowcaseCanvas
          dpr={[1, VALUES.rendering.maxPixelRatio]}
          fov={outsideFov}
          clearColor={skin.sky.night}
          cameraPosition={UNIVERSE_ARRIVAL_CAMERA_POSITION}
        >
          <SkySphere stops={skyStops} effect={skin.sky.effect} reducedMotion={reducedMotion} />
          <StarField reducedMotion={reducedMotion} />
          {/* The outside universe, hidden once the light fills the frame on the way in. */}
          <FrameVisibility getVisible={outsideShown}>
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
              web={scene.latentWeb}
              positions={positions}
              firstNodeIndex={scene.neuronCount}
              lights={webLights}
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
              firstNodeIndex={scene.neuronCount}
              channels={starChannels}
            />
            <FatLineLayer
              source={filamentSource}
              bodyId="filament"
              kind="shader"
              endpointPairs={scene.filaments.endpointPairs}
              count={scene.filaments.count}
              positions={positions}
              widths={scene.filaments.widths}
              colors={scene.filaments.colors}
            />
          </FrameVisibility>
          {/* The gist-body slot of the layer order: the inner sky's stars, then the light. */}
          <InnerSkyLayer
            positions={positions}
            memoryIndexById={scene.memoryIndexById}
            instances={instances}
            centre={UNIVERSE_CENTRE}
            progressRef={progressRef}
          />
          <GistGlowLayer instances={instances} centre={UNIVERSE_CENTRE} progressRef={progressRef} />
          {phase === 'outside' ? (
            <NavigationRig
              getPose={getPose}
              getPinnedView={getPinnedView}
              pinned
              seatOpening={!returned}
              {...UNIVERSE_CAMERA_RIG}
            />
          ) : null}
          {/* Order matters: the look steps, then the rig reads it, then the anchors project. */}
          <FrameTick onFrame={stepLook} />
          <LookAroundRig
            engaged={phase !== 'outside'}
            inside={phase === 'entering' || phase === 'inside'}
            centre={UNIVERSE_CENTRE}
            durationSeconds={INNER_SKY_CROSSING_SECONDS}
            reducedMotion={reducedMotion}
            progressRef={progressRef}
            getLook={getLook}
            insideFov={insideFov}
            onEnter={onEnter}
            onLanded={onLanded}
          />
          <ScreenAnchors count={anchorCount} getAnchor={getAnchor} onProjected={onProjected} />
          <PostFX bloom={skin.bloom} />
        </ShowcaseCanvas>

        {phase === 'outside' ? (
          <div className="pointer-events-none absolute inset-0">
            <header className="absolute left-4 top-4 flex items-center gap-2">
              <h3 className="text-base font-semibold text-text">{T.innerSky.universe}</h3>
              <Badge variant="primary">{T.innerSky.outsideBadge}</Badge>
            </header>
            {hasGists ? (
              // Anchored on the light each frame. Two ways in, one action: a press on the light itself
              // (its own hit area, hidden from assistive tech) and the labelled control under it,
              // which is the keyboard's and the screen reader's way in.
              <div
                ref={registerEntrance}
                data-offscreen=""
                className="group pointer-events-none absolute left-0 top-0 data-[offscreen]:opacity-0"
              >
                <div
                  aria-hidden="true"
                  onClick={enter}
                  className="pointer-events-auto size-28 cursor-pointer rounded-full group-data-[offscreen]:pointer-events-none"
                />
                <span
                  aria-hidden="true"
                  className="absolute left-1/2 top-full h-12 border-l border-dashed border-text-subtle/50"
                />
                <div className="pointer-events-auto absolute left-1/2 top-full mt-12 -translate-x-1/2 whitespace-nowrap group-data-[offscreen]:pointer-events-none">
                  <Button
                    variant="outlined"
                    color="neutral"
                    aria-label={T.innerSky.enterLabel}
                    trailingIcon={<ArrowIcon direction="right" />}
                    onClick={enter}
                    className="min-h-11"
                  >
                    {T.innerSky.enterText}
                  </Button>
                </div>
              </div>
            ) : null}
            <footer className="absolute inset-x-0 bottom-6 flex justify-center px-4 text-center">
              <small className="text-sm text-text-subtle">
                {hasGists ? T.innerSky.outsideHint : T.innerSky.noGistHint}
              </small>
            </footer>
          </div>
        ) : null}

        {phase === 'inside' ? (
          <>
            <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center gap-3 p-4">
              <Button
                variant="outlined"
                color="neutral"
                size="sm"
                className="pointer-events-auto"
                leadingIcon={<ArrowIcon direction="left" />}
                onClick={leave}
              >
                {T.innerSky.leave}
              </Button>
              <h3 className="text-sm font-semibold text-text">{T.innerSky.inside}</h3>
            </header>

            <div
              ref={surfaceRef}
              role="region"
              aria-label={T.innerSky.regionLabel}
              aria-describedby={hintId}
              tabIndex={0}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerCancel}
              onPointerLeave={() => setHover(-1)}
              onKeyDown={onKeyDown}
              onKeyUp={onKeyUp}
              onBlur={onBlur}
              className="absolute inset-0 touch-pan-y select-none overscroll-x-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring"
            >
              {shownOrder.map((index) => {
                const instance = instances[index] as InnerSkyInstance
                const row = rows.get(instance.memoryId)
                return (
                  <button
                    key={instance.memoryId}
                    ref={registerStar(index)}
                    type="button"
                    aria-label={T.innerSky.starLabel(row?.title ?? instance.memoryId)}
                    onFocus={() => frameStar(index)}
                    onClick={() => select(index)}
                    data-offscreen=""
                    className={cx(
                      'group pointer-events-none absolute left-0 top-0 size-12 rounded-full border border-transparent',
                      'transition-opacity duration-200 motion-reduce:transition-none',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring',
                      'data-[offscreen]:opacity-0',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="absolute left-1/2 top-full mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-full bg-overlay px-2.5 py-0.5 text-xs text-text opacity-0 transition-opacity group-focus-visible:opacity-100 group-data-[hover]:opacity-100 motion-reduce:transition-none"
                    >
                      {row?.title}
                    </span>
                  </button>
                )
              })}
              <span
                ref={registerHomeMark}
                aria-hidden="true"
                data-offscreen=""
                className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-full border border-primary/40 px-2 py-0.5 text-xs text-primary/90 data-[offscreen]:opacity-0"
              >
                {T.innerSky.homeGlyph} {T.innerSky.home}
              </span>
            </div>

            <footer className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-2 px-4 pb-5 text-center">
              <nav
                aria-label={T.innerSky.navLabel}
                className="pointer-events-auto flex w-full max-w-md items-center gap-2"
              >
                <Button
                  variant="outlined"
                  color="neutral"
                  size="sm"
                  aria-label={T.innerSky.previous}
                  onClick={() => turnQuarter('left')}
                  className="min-h-11 min-w-11 shrink-0"
                >
                  <ArrowIcon direction="left" />
                </Button>
                <HorizonStrip
                  instances={instances}
                  memories={scene.memories}
                  registerDot={registerDot}
                  registerWindow={registerWindow}
                />
                <Button
                  variant="outlined"
                  color="neutral"
                  size="sm"
                  aria-label={T.innerSky.next}
                  onClick={() => turnQuarter('right')}
                  className="min-h-11 min-w-11 shrink-0"
                >
                  <ArrowIcon direction="right" />
                </Button>
              </nav>
              {/* Always the same spot — under the strip's middle, which is where home always is. */}
              <div className="pointer-events-auto flex min-h-11 items-center">
                {away ? (
                  <Button
                    variant="outlined"
                    color="primary"
                    size="sm"
                    onClick={goHome}
                    onFocus={() => {
                      homeFocusRef.current = true
                    }}
                    onBlur={() => {
                      homeFocusRef.current = false
                    }}
                    className="min-h-11"
                  >
                    {T.innerSky.homeGlyph} {T.innerSky.home}
                  </Button>
                ) : null}
              </div>
              <small id={hintId} className="text-xs text-text-subtle">
                {T.innerSky.sweepHint} {T.innerSky.keysHint}
              </small>
            </footer>
          </>
        ) : null}

        <p className="sr-only" aria-live="polite">
          {phase === 'inside' ? announcement : ''}
        </p>
      </div>

      <p className="text-xs text-text-subtle">{T.innerSkyFaked}</p>

      <InnerSkyReading
        row={readingRow}
        step={reading?.step ?? 'quote'}
        open={readingOpen && readingRow !== undefined}
        onProceed={() => setReading((current) => current && { ...current, step: 'read' })}
        onClose={closeReading}
      />
    </div>
  )
}

/**
 * The horizon strip: the whole turn laid flat under the sky, home always in its middle and its seam
 * opposite home. A dot per star where a sweep meets it, a tick at each quarter, and the window the
 * view is looking through — so how far the view has wandered from home reads at a glance, and the way
 * back by the shorter way round is always a slide toward the middle.
 */
function HorizonStrip({
  instances,
  memories,
  registerDot,
  registerWindow,
}: {
  instances: readonly InnerSkyInstance[]
  memories: InnerSkyShowcaseScene['memories']
  registerDot: (index: number) => (element: HTMLSpanElement | null) => void
  registerWindow: (piece: 0 | 1) => (element: HTMLSpanElement | null) => void
}) {
  const tones = useMemo(() => {
    const byId = new Map(memories.map((memory) => [memory.id, memory.emotion.mood]))
    return instances.map((instance) => moodColor(byId.get(instance.memoryId) ?? 'NEUTRAL'))
  }, [instances, memories])

  return (
    <div aria-hidden="true" className="pointer-events-none relative h-9 min-w-0 flex-1">
      <span className="absolute inset-x-0 top-1/2 h-px bg-border" />
      {[0, 0.25, 0.75, 1].map((at) => (
        <span
          key={at}
          className="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-border"
          style={{ left: `${at * 100}%` }}
        />
      ))}
      {tones.map((tone, index) => (
        <span
          key={instances[index]?.memoryId}
          ref={registerDot(index)}
          className="absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ background: tone }}
        />
      ))}
      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-sm leading-none text-primary">
        {T.innerSky.homeGlyph}
      </span>
      {([0, 1] as const).map((piece) => (
        <span
          key={piece}
          ref={registerWindow(piece)}
          className="pointer-events-none absolute inset-y-0.5 rounded-md border border-text/70 bg-text/5"
          style={{ display: 'none' }}
        />
      ))}
    </div>
  )
}

function ArrowIcon({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={direction === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
    </svg>
  )
}
