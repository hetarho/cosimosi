import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'

import { VALUES } from '@cosimosi/config'
import {
  DEFAULT_STAR_SHAPE,
  FrameTick,
  InstancedNodeLayer,
  UNIVERSE_SKINS,
  createCellStarBodySource,
  createStarShapeBodySource,
  resolveActiveSkin,
  starInstanceChannels,
  type CoordinateBufferRef,
  type InstanceAnimationRevisionRef,
  type InstanceChannels,
} from '@cosimosi/3d-renderer'
import { moodColor, type EmotionSlice } from '@cosimosi/emotion'
import {
  UNIVERSE_ARRIVAL_CAMERA_POSITION,
  cellStarChannels,
  starChannels,
  type StarChannels,
} from '@cosimosi/universe/scene'
import { tokens, useReducedMotion } from '@cosimosi/ui'

import type { EpisodicMemory } from '@cosimosi/memory'

import { moodLabel } from '../../../shared/i18n/index.ts'
import { EmptySky } from '../../../widgets/empty-sky/index.ts'
import { STAGE_MOTION } from '../lib/step-motion.ts'
import type { ExperienceActId, ExperienceFacts } from '../model/experience.ts'

// A staged slot: where a body stands on the visitor's screen, as percentages of the scene box (left,
// top), and how far in front of the camera it stands. The world position is derived from these and
// the box's live aspect, so the drawn body, its poster dot and its button share one place at any size,
// and every slot stays inside the frame down to a phone-width stage. A handful of memories has no
// force simulation to emerge positions from, so they are staged; the content authors none (INV-5).
interface StagedSlot {
  readonly at: readonly [left: number, top: number]
  readonly depth: number
}

// The earlier memories stand farther back, round the edge of the upper sky; the picked day's new
// memories rise nearer, in the middle. Every pair sits at least 15% apart across or 18% apart down,
// which keeps 44 px buttons from overlapping on a 360 px wide stage (UI-9). The stars keep to the
// upper part of the sky, leaving the lower part to the act's words (MKT-21).
const EARLIER_SLOTS: readonly StagedSlot[] = [
  { at: [14, 20], depth: 62 },
  { at: [86, 18], depth: 60 },
  { at: [24, 50], depth: 58 },
  { at: [76, 52], depth: 64 },
  { at: [50, 12], depth: 66 },
]
const NEW_SLOTS: readonly StagedSlot[] = [
  { at: [34, 30], depth: 46 },
  { at: [66, 30], depth: 44 },
  { at: [50, 44], depth: 48 },
]

function slotOf(index: number, earlierCount: number): StagedSlot {
  return index < earlierCount
    ? EARLIER_SLOTS[index % EARLIER_SLOTS.length]
    : NEW_SLOTS[(index - earlierCount) % NEW_SLOTS.length]
}

// The shared neuron's cell-star stands between the two stars that hang from it: a render-side
// midpoint, never an authored coordinate (INV-5).
function midpointSlot(a: StagedSlot, b: StagedSlot): StagedSlot {
  return {
    at: [(a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2],
    depth: (a.depth + b.depth) / 2,
  }
}

// The channel projection sizes stars for a whole navigable universe; a framed group shot needs a
// multiplier to read at this distance. The cell-star wears the same one, so the two keep their ratio.
const STAR_GROUP_SCALE = 1.6

// The sky's own camera (`EmptySky`): it enters at the arrival position and looks at the origin with
// +y up, and its vertical field of view is the active skin's.
const CAMERA_FOV = UNIVERSE_SKINS[resolveActiveSkin(VALUES.rendering.activeSkin)].camera.fov

type Vec3 = readonly [number, number, number]

const CAMERA_BASIS = (() => {
  const [cx, cy, cz] = UNIVERSE_ARRIVAL_CAMERA_POSITION
  const length = Math.hypot(cx, cy, cz)
  // Backward (the camera's +z), right (up × backward) and the camera's own up (backward × right).
  const back: Vec3 = [cx / length, cy / length, cz / length]
  const rightRaw: Vec3 = [back[2], 0, -back[0]]
  const rightLength = Math.hypot(...rightRaw) || 1
  const right: Vec3 = [rightRaw[0] / rightLength, 0, rightRaw[2] / rightLength]
  const up: Vec3 = [
    back[1] * right[2] - back[2] * right[1],
    back[2] * right[0] - back[0] * right[2],
    back[0] * right[1] - back[1] * right[0],
  ]
  return { back, right, up }
})()

function slotWorldPosition(slot: StagedSlot, aspect: number): Vec3 {
  const halfHeight = Math.tan((CAMERA_FOV * Math.PI) / 360) * slot.depth
  const across = (slot.at[0] / 50 - 1) * halfHeight * aspect
  const down = (1 - slot.at[1] / 50) * halfHeight
  const { back, right, up } = CAMERA_BASIS
  return [0, 1, 2].map(
    (axis) =>
      UNIVERSE_ARRIVAL_CAMERA_POSITION[axis] -
      back[axis] * slot.depth +
      right[axis] * across +
      up[axis] * down,
  ) as unknown as Vec3
}

// The rise, the wake and the brighten take the stage swap's duration from the design tokens; they
// run once from the previous act's sizes to this act's and then rest.
const MOTION_SECONDS =
  (STAGE_MOTION.transition as { readonly duration?: number }).duration ??
  Number.parseFloat(tokens.duration.base) / 1000

interface StagedScales {
  readonly scales: Float32Array
  readonly revision: InstanceAnimationRevisionRef
  /** Advance by `dt` seconds; a settled set writes nothing and leaves its revision still. */
  readonly step: (dt: number) => void
}

function stagedScales(from: readonly number[], to: readonly number[]): StagedScales {
  const scales = Float32Array.from(from)
  const revision = { current: 0 }
  let elapsed = 0
  let settled = from.every((value, index) => value === to[index])
  return {
    scales,
    revision,
    step(dt) {
      if (settled) return
      elapsed += Math.max(0, dt)
      const t = MOTION_SECONDS > 0 ? Math.min(1, elapsed / MOTION_SECONDS) : 1
      const eased = t * t * (3 - 2 * t)
      for (let index = 0; index < scales.length; index++) {
        scales[index] = from[index] + (to[index] - from[index]) * eased
      }
      revision.current++
      settled = t >= 1
    },
  }
}

const CELL_STAR_KEY = 'cell-star'

/** What the canvas and the stand-in draw for one act, derived from the facts alone. */
interface ExperienceDrawing {
  readonly stars: readonly {
    readonly memory: EpisodicMemory
    readonly slot: StagedSlot
    readonly channel: StarChannels
    readonly size: number
  }[]
  readonly cellStar: { readonly slot: StagedSlot; readonly size: number } | null
}

function experienceDrawing(act: ExperienceActId, facts: ExperienceFacts): ExperienceDrawing {
  const earlierCount = facts.earlierTexts.length
  const stars = facts.memories.map((memory, index) => {
    const channel = starChannels(memory, facts.universeTime)
    return {
      memory,
      slot: slotOf(index, earlierCount),
      channel,
      size: channel.size * STAR_GROUP_SCALE,
    }
  })
  // The shared neuron wakes when the touched memory finds its earlier one, and stays lit through
  // the recall. It is the only thing joining the two: no line is drawn between stars (VIS-6).
  const wakes = act === 'linked' || act === 'recalled'
  const cellStar =
    wakes && facts.linked !== null && facts.touched !== null
      ? {
          slot: midpointSlot(
            slotOf(facts.touched, earlierCount),
            slotOf(facts.linked.earlierIndex, earlierCount),
          ),
          size: cellStarChannels().size * STAR_GROUP_SCALE,
        }
      : null
  return { stars, cellStar }
}

function drawnSizes(drawing: ExperienceDrawing): ReadonlyMap<string, number> {
  const sizes = new Map(drawing.stars.map((star) => [star.memory.id, star.size]))
  if (drawing.cellStar !== null) sizes.set(CELL_STAR_KEY, drawing.cellStar.size)
  return sizes
}

// One act is one picture: the act, who is on the sky and what has been recalled. A host that
// recomputes equal facts every render does not replay the motion.
function drawingSignature(act: ExperienceActId, facts: ExperienceFacts): string {
  return [act, facts.touched, ...facts.memories.map((memory) => memory.id)].join('|')
}

/**
 * The act's drawing, and the sizes its bodies start from: the previous act's, so only what the
 * visitor's action changed moves (a new star rises from nothing, the shared neuron wakes from
 * nothing, the recalled memory grows from its faded size). The first act a visitor meets appears as
 * it is, and equal facts recomputed by a host keep the drawing they already have.
 */
function useActDrawing(act: ExperienceActId, facts: ExperienceFacts) {
  const signature = drawingSignature(act, facts)
  const [held, setHeld] = useState(() => {
    const drawing = experienceDrawing(act, facts)
    return { signature, drawing, previous: drawnSizes(drawing) }
  })
  if (held.signature !== signature) {
    const drawing = experienceDrawing(act, facts)
    setHeld({ signature, drawing, previous: drawnSizes(held.drawing) })
  }
  return held.signature === signature
    ? held
    : { drawing: experienceDrawing(act, facts), previous: drawnSizes(held.drawing) }
}

const DEFAULT_ASPECT = 16 / 9

// The scene box's width over its height, so the staged slots land at the same screen percentages the
// buttons and the stand-in use. Without an observer (a test DOM) the box reads as a wide screen.
function useBoxAspect(box: RefObject<HTMLDivElement | null>) {
  const [aspect, setAspect] = useState(DEFAULT_ASPECT)
  useEffect(() => {
    const element = box.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect && rect.width > 0 && rect.height > 0) setAspect(rect.width / rect.height)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [box])
  return aspect
}

function positionsOf(slots: readonly StagedSlot[], aspect: number): CoordinateBufferRef {
  return { current: Float32Array.from(slots.flatMap((slot) => slotWorldPosition(slot, aspect))) }
}

// The staged stars and the shared cell-star as scene layers inside the sky's canvas. Every visual
// fact of a star (size, brightness, colour, form) is `starChannels` over the facts' memories; nothing
// here has a formula of its own. Mounted only with the canvas, so never under reduced motion.
function ExperienceLayers({
  drawing,
  previous,
  aspect,
}: {
  readonly drawing: ExperienceDrawing
  readonly previous: ReadonlyMap<string, number>
  readonly aspect: number
}) {
  const starSource = useMemo(
    () => createStarShapeBodySource(DEFAULT_STAR_SHAPE, { animate: true }),
    [],
  )
  const cellSource = useMemo(() => createCellStarBodySource(), [])

  const stars = useMemo(
    () =>
      stagedScales(
        drawing.stars.map((star) => previous.get(star.memory.id) ?? 0),
        drawing.stars.map((star) => star.size),
      ),
    [drawing, previous],
  )
  const channels = useMemo<InstanceChannels>(
    () =>
      starInstanceChannels({
        scales: stars.scales,
        tint: Float32Array.from(drawing.stars.flatMap((star) => star.channel.color)),
        brightness: Float32Array.from(drawing.stars.map((star) => star.channel.brightness)),
        seed: Float32Array.from(drawing.stars.map((star) => star.channel.seed)),
      }),
    [drawing, stars],
  )
  const starPositions = useMemo(
    () =>
      positionsOf(
        drawing.stars.map((star) => star.slot),
        aspect,
      ),
    [drawing, aspect],
  )

  const cellStar = drawing.cellStar
  const cell = useMemo(
    () =>
      cellStar === null ? null : stagedScales([previous.get(CELL_STAR_KEY) ?? 0], [cellStar.size]),
    [cellStar, previous],
  )
  const cellPositions = useMemo(
    () => (cellStar === null ? null : positionsOf([cellStar.slot], aspect)),
    [cellStar, aspect],
  )

  return (
    <>
      <FrameTick
        onFrame={(dt) => {
          stars.step(dt)
          cell?.step(dt)
        }}
      />
      {/* Keyed by count: the acts grow the cast, and remounting on that change is simpler and
          safer than trusting an instanced buffer to resize in place. */}
      <InstancedNodeLayer
        key={drawing.stars.length}
        source={starSource}
        bodyId={DEFAULT_STAR_SHAPE}
        kind="shader"
        count={drawing.stars.length}
        positions={starPositions}
        channels={channels}
        animationRevision={stars.revision}
      />
      {cell === null || cellPositions === null ? null : (
        <InstancedNodeLayer
          source={cellSource}
          bodyId={CELL_STAR_KEY}
          kind="primitive"
          count={1}
          positions={cellPositions}
          channels={{ scales: cell.scales }}
          animationRevision={cell.revision}
        />
      )}
    </>
  )
}

const percent = (slot: StagedSlot) => ({ left: `${slot.at[0]}%`, top: `${slot.at[1]}%` })

// The slices as hard CSS gradient bands, each holding its normalized share of the width: the same
// weights the sky's ramp reads, so the recall's widening is a visible fact on the stand-in too.
function posterSkyGradient(skyStops: readonly EmotionSlice[]): string | null {
  if (skyStops.length === 0) return null
  const bands: string[] = []
  let at = 0
  for (const stop of skyStops) {
    const from = at
    at += stop.weight * 100
    bands.push(`${stop.color} ${from.toFixed(2)}% ${at.toFixed(2)}%`)
  }
  return `linear-gradient(105deg, ${bands.join(', ')})`
}

// The stand-in before WebGPU, under reduced motion and after a failure: one mood-coloured dot per
// star at its slot with the brightness the body would draw, the shared neuron as a pale point, and
// the sky's slices as a faint gradient. Its transitions are the stage's token pace and, under reduced
// motion, absent: every state appears at once.
function ExperiencePoster({
  drawing,
  skyStops,
  reducedMotion,
}: {
  readonly drawing: ExperienceDrawing
  readonly skyStops: readonly EmotionSlice[]
  readonly reducedMotion: boolean
}) {
  const gradient = posterSkyGradient(skyStops)
  const transition = reducedMotion
    ? {}
    : {
        transitionDuration: tokens.duration.slow,
        transitionTimingFunction: tokens.ease.standard,
      }
  return (
    <div className="absolute inset-0">
      {gradient === null ? null : (
        <div className="absolute inset-0 opacity-35" style={{ background: gradient }} />
      )}
      {drawing.stars.map(({ memory, slot, channel }) => {
        const color = moodColor(memory.emotion.mood)
        return (
          <div
            key={memory.id}
            data-experience-dot={memory.id}
            className="absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full blur-xs transition-opacity"
            style={{
              ...percent(slot),
              backgroundColor: color,
              opacity: channel.brightness,
              boxShadow: `0 0 24px 8px ${color}`,
              ...transition,
            }}
          />
        )
      })}
      {drawing.cellStar === null ? null : (
        <div
          data-experience-dot={CELL_STAR_KEY}
          className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-text"
          style={percent(drawing.cellStar.slot)}
        />
      )}
    </div>
  )
}

export interface ExperienceSceneProps {
  readonly act: ExperienceActId
  readonly facts: ExperienceFacts
  /** A new star was touched at `born`; the index is the scene's within the picked day. */
  readonly onTouchScene: (scene: number) => void
  /** The found earlier memory was touched at `linked`. */
  readonly onRecallLinked: () => void
}

const STAR_BUTTON_CLASS =
  'pointer-events-auto absolute size-11 -translate-x-1/2 -translate-y-1/2 rounded-full ' +
  // UI-66 exception: the star itself is the drawing; only the keyboard focus ring is CSS (UI-9).
  'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus-ring'

/**
 * The experience's night: the empty sky widget with the act's memories drawn into its own canvas
 * (MKT-20), the shared neuron as the one cell-star both linked stars hang from, and the sky's slices
 * from the facts. Over it, every star the visitor can touch is a real button at its slot, so touch,
 * keyboard and assistive technology all reach what the eye sees; the canvas itself is decorative,
 * takes no pointer and is hidden from assistive technology.
 */
export function ExperienceScene({
  act,
  facts,
  onTouchScene,
  onRecallLinked,
}: ExperienceSceneProps) {
  const box = useRef<HTMLDivElement | null>(null)
  const aspect = useBoxAspect(box)
  const reducedMotion = useReducedMotion()
  const { drawing, previous } = useActDrawing(act, facts)
  const earlierCount = facts.earlierTexts.length

  return (
    <div ref={box} className="relative size-full">
      <div aria-hidden className="absolute inset-0">
        <EmptySky
          skyStops={facts.skyStops}
          skyFacing={facts.skyFacing}
          posterChildren={
            <ExperiencePoster
              drawing={drawing}
              skyStops={facts.skyStops}
              reducedMotion={reducedMotion}
            />
          }
        >
          <ExperienceLayers drawing={drawing} previous={previous} aspect={aspect} />
        </EmptySky>
      </div>
      <div className="pointer-events-none absolute inset-0">
        {act === 'born'
          ? drawing.stars
              .slice(earlierCount)
              .map(({ memory, slot }, scene) => (
                <button
                  key={memory.id}
                  type="button"
                  className={STAR_BUTTON_CLASS}
                  style={percent(slot)}
                  aria-label={[memory.name, moodLabel(memory.emotion.mood)].join(', ')}
                  onClick={() => onTouchScene(scene)}
                />
              ))
          : null}
        {act === 'linked' && facts.linked !== null ? (
          <button
            type="button"
            className={STAR_BUTTON_CLASS}
            style={percent(slotOf(facts.linked.earlierIndex, earlierCount))}
            aria-label={facts.earlierTexts[facts.linked.earlierIndex]}
            onClick={onRecallLinked}
          />
        ) : null}
      </div>
    </div>
  )
}
