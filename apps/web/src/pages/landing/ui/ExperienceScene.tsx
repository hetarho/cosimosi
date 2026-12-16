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
import { choiceSlot, memorySlot, percent, type StageSize, type StagedSlot } from './sky-stage.ts'
import { STAGE_MOTION } from '../lib/step-motion.ts'
import type { ExperienceActId, ExperienceFacts } from '../model/experience.ts'
import { SharedCell, StarTarget } from './StarTarget.tsx'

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

interface StagedValues {
  readonly values: Float32Array
  readonly revision: InstanceAnimationRevisionRef
  /** Advance by `dt` seconds; a settled set writes nothing and leaves its revision still. */
  readonly step: (dt: number) => void
}

function stagedValues(from: readonly number[], to: readonly number[]): StagedValues {
  const values = Float32Array.from(from)
  const revision = { current: 0 }
  let elapsed = 0
  let settled = from.every((value, index) => value === to[index])
  return {
    values,
    revision,
    step(dt) {
      if (settled) return
      elapsed += Math.max(0, dt)
      const t = MOTION_SECONDS > 0 ? Math.min(1, elapsed / MOTION_SECONDS) : 1
      const eased = t * t * (3 - 2 * t)
      for (let index = 0; index < values.length; index++) {
        values[index] = from[index] + (to[index] - from[index]) * eased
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
    readonly origin: StagedSlot
    readonly channel: StarChannels
    readonly size: number
  }[]
  readonly cellStar: { readonly slot: StagedSlot; readonly size: number } | null
}

function experienceDrawing(
  act: ExperienceActId,
  facts: ExperienceFacts,
  size: StageSize,
  previous?: ExperienceDrawing,
  daySlot?: StagedSlot,
): ExperienceDrawing {
  const earlierCount = facts.earlierTexts.length
  const stars = facts.memories.map((memory, index) => {
    const channel = starChannels(memory, facts.universeTime)
    const slot = memorySlot(
      size,
      index,
      earlierCount,
      facts.memories.length - earlierCount,
      facts.touched,
      facts.linked?.earlierIndex,
    )
    // Use the same origin for the physical body and its light. An entry splits from the centre
    // of the illustration. An existing memory travels from its last visible position.
    const last = previous?.stars[index]
    return {
      memory,
      slot,
      origin: last?.memory.id === memory.id ? last.slot : (daySlot ?? slot),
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
          slot: midpointSlot(stars[facts.touched].slot, stars[facts.linked.earlierIndex].slot),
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
  return [act, facts.touched, ...facts.memories.map((memory) => memory.seed)].join('|')
}

/**
 * The act's drawing, and the sizes its bodies start from: the previous act's, so only what the
 * visitor's action changed moves (a new star rises from nothing, the shared neuron wakes from
 * nothing, the recalled memory grows from its faded size). The first act a visitor meets appears as
 * it is, and equal facts recomputed by a host keep the drawing they already have.
 */
function useActDrawing(
  act: ExperienceActId,
  facts: ExperienceFacts,
  size: StageSize,
  daySlot?: StagedSlot,
) {
  const signature = [drawingSignature(act, facts), size.width, size.height].join('|')
  const [held, setHeld] = useState(() => {
    const drawing = experienceDrawing(act, facts, size)
    return { signature, act, drawing, previous: drawnSizes(drawing) }
  })
  if (held.signature === signature) return held
  const drawing = experienceDrawing(
    act,
    facts,
    size,
    held.act === act ? undefined : held.drawing,
    held.act === 'choose' ? daySlot : undefined,
  )
  const next = { signature, act, drawing, previous: drawnSizes(held.drawing) }
  setHeld(next)
  return next
}

const DEFAULT_SIZE = { width: 1280, height: 720 }

// The scene box's width over its height, so the staged slots land at the same screen percentages the
// buttons and the stand-in use. Without an observer (a test DOM) the box reads as a wide screen.
function useBoxSize(box: RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState(DEFAULT_SIZE)
  useEffect(() => {
    const element = box.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect && rect.width > 0 && rect.height > 0)
        setSize({ width: rect.width, height: rect.height })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [box])
  return size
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
      stagedValues(
        drawing.stars.map((star) => previous.get(star.memory.id) ?? 0),
        drawing.stars.map((star) => star.size),
      ),
    [drawing, previous],
  )
  const channels = useMemo<InstanceChannels>(
    () =>
      starInstanceChannels({
        scales: stars.values,
        tint: Float32Array.from(drawing.stars.flatMap((star) => star.channel.color)),
        brightness: Float32Array.from(drawing.stars.map((star) => star.channel.brightness)),
        seed: Float32Array.from(drawing.stars.map((star) => star.channel.seed)),
      }),
    [drawing, stars],
  )
  const travel = useMemo(
    () =>
      stagedValues(
        drawing.stars.flatMap(({ origin }) => slotWorldPosition(origin, aspect)),
        drawing.stars.flatMap(({ slot }) => slotWorldPosition(slot, aspect)),
      ),
    [drawing, aspect],
  )
  const starPositions = useMemo(() => ({ current: travel.values }), [travel])

  const cellStar = drawing.cellStar
  const cell = useMemo(
    () =>
      cellStar === null ? null : stagedValues([previous.get(CELL_STAR_KEY) ?? 0], [cellStar.size]),
    [cellStar, previous],
  )
  const cellPositions = useMemo(
    () =>
      cellStar === null
        ? null
        : { current: Float32Array.from(slotWorldPosition(cellStar.slot, aspect)) },
    [cellStar, aspect],
  )

  return (
    <>
      <FrameTick
        onFrame={(dt) => {
          travel.step(dt)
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
          channels={{ scales: cell.values }}
          animationRevision={cell.revision}
        />
      )}
    </>
  )
}

// Distribute soft pools around the night. Radius grows with the square root of a feeling's
// share so its area follows the weight, without any stop ending at a hard boundary.
function posterSkyGradient(skyStops: readonly EmotionSlice[]): string | null {
  if (skyStops.length === 0) return null
  return skyStops
    .map(({ color, weight }, index) => {
      const angle = (index / skyStops.length) * Math.PI * 2
      const x = 50 + 38 * Math.cos(angle)
      const y = 44 + 32 * Math.sin(angle)
      const radius = 110 * Math.sqrt(weight)
      return `radial-gradient(ellipse ${radius}% ${radius * 1.4}% at ${x}% ${y}%, ${color}, transparent 100%)`
    })
    .join(', ')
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
        <div
          data-sky-wash
          className="absolute inset-0 opacity-25"
          style={{ background: gradient }}
        />
      )}
      {drawing.stars.map(({ memory, slot, channel }) => {
        const color = moodColor(memory.emotion.mood)
        return (
          <div
            key={memory.id}
            data-experience-dot={memory.id}
            className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full motion-safe:transition-opacity"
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
  readonly selectedScene: number
  readonly onSelectScene: (scene: number) => void
  /** The found earlier memory was touched at `linked`. */
  readonly onRecallLinked: () => void
}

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
  selectedScene,
  onSelectScene,
  onRecallLinked,
}: ExperienceSceneProps) {
  const box = useRef<HTMLDivElement | null>(null)
  const size = useBoxSize(box)
  const aspect = size.width / size.height
  const reducedMotion = useReducedMotion()
  const daySlot = choiceSlot(size, 0, 1)
  const { drawing, previous } = useActDrawing(act, facts, size, daySlot)
  const earlierCount = facts.earlierTexts.length
  const current = facts.touched === null ? null : drawing.stars[facts.touched]
  const found = facts.linked === null ? null : drawing.stars[facts.linked.earlierIndex]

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
      <div key={act} className="pointer-events-none absolute inset-0">
        {act === 'born'
          ? drawing.stars
              .slice(earlierCount)
              .map(({ memory, slot, origin }, scene) => (
                <StarTarget
                  key={memory.id}
                  slot={slot}
                  origin={origin}
                  name={memory.name}
                  detail={moodLabel(memory.emotion.mood)}
                  description={memory.currentText}
                  color={moodColor(memory.emotion.mood)}
                  selected={selectedScene === scene}
                  onPress={() => onSelectScene(scene)}
                />
              ))
          : null}
        {current && found && facts.linked && drawing.cellStar ? (
          <>
            <SharedCell
              slot={drawing.cellStar.slot}
              label={facts.linked.neuron.label}
              reach={found.slot.at[0] - drawing.cellStar.slot.at[0]}
            />
            <StarTarget
              slot={current.slot}
              origin={current.origin}
              name={current.memory.name}
              color={moodColor(current.memory.emotion.mood)}
            />
            <StarTarget
              slot={found.slot}
              origin={found.origin}
              recalled={act === 'recalled'}
              name={found.memory.name}
              description={facts.earlierTexts[facts.linked.earlierIndex]}
              color={moodColor(found.memory.emotion.mood)}
              onPress={act === 'linked' ? onRecallLinked : undefined}
            />
          </>
        ) : null}
      </div>
    </div>
  )
}
