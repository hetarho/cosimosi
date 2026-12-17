import { useCallback, useMemo } from 'react'

import {
  CORE_GLOW_INSTANCE_TINT,
  CameraPoseRig,
  FrameTick,
  INNER_STAR_INSTANCE_TINT,
  InstancedNodeLayer,
  createCoreGlowBodySource,
  createInnerStarBodySource,
  type CameraPoseFrame,
  type CoordinateBufferRef,
  type InstanceAnimationRevisionRef,
  type InstanceChannels,
} from '@cosimosi/3d-renderer'
import { hexToLinearRgb } from '@cosimosi/color'
import { moodColor } from '@cosimosi/emotion'
import type { EpisodicMemory } from '@cosimosi/memory'
import {
  CORE_GLOW_RADIUS,
  INNER_STAR_DISTANCE,
  INNER_STAR_SIZE,
  coreGlowFade,
  innerStarDirection,
  innerStarFade,
  innerStarSpread,
  stepInnerSkyNavigator,
  type InnerSkyNavigator,
  type InnerSkyPhase,
} from '@cosimosi/universe/scene'

// The inner sky's scene half (one-universe prototype): the core glow where every published gist
// overlaps, one inner star per published gist around a viewer standing in it, and the rig that
// carries the camera through. They take the gist bodies' place in the layer order (VIS-29): after
// the episodic bodies and filaments, before the post pass.
//
// Everything about where the camera is and how far through the light it has come lives in one
// navigator (`@cosimosi/universe/scene`); these layers only read it per frame. The stars' positions
// are derived each frame from the live coordinate buffer and never kept (VIS-17).

export interface InnerSkyLayersProps {
  /** The live coordinate buffer; each inner star points at its memory's slot in it. */
  readonly positions: CoordinateBufferRef
  /** The memories whose current gist is published — one inner star each, and the glow if any. */
  readonly memories: readonly EpisodicMemory[]
  /** EpisodicMemory id → node slot in `positions`. */
  readonly memoryIndexById: Readonly<Record<string, number>>
  readonly navigator: InnerSkyNavigator
  /** Fired from the frame loop when a crossing lands (inside, or back outside) — rarely, never per frame. */
  readonly onPhase?: (phase: InnerSkyPhase) => void
  readonly paletteVersion?: number
}

/** The glow sits on the universe centre itself — the self (INV-7) — not on any memory's slot. */
const CENTRE_BUFFER: CoordinateBufferRef = { current: new Float32Array(3), version: 0 }

function linearTints(memories: readonly EpisodicMemory[]): Float32Array {
  const tints = new Float32Array(memories.length * 3)
  memories.forEach((memory, i) => {
    const [r, g, b] = hexToLinearRgb(moodColor(memory.emotion.mood))
    tints[i * 3] = r
    tints[i * 3 + 1] = g
    tints[i * 3 + 2] = b
  })
  return tints
}

function useCrossingRevision(navigator: InnerSkyNavigator): InstanceAnimationRevisionRef {
  return useMemo(
    () => ({
      get current() {
        return navigator.revision
      },
    }),
    [navigator],
  )
}

const settled = () => false

export function InnerSkyLayers({
  positions,
  memories,
  memoryIndexById,
  navigator,
  onPhase,
  paletteVersion = 0,
}: InnerSkyLayersProps) {
  const drivePose = useCallback(
    (delta: number, frame: CameraPoseFrame) => {
      const before = navigator.phase
      const driven = stepInnerSkyNavigator(navigator, delta, frame, frame.aspect)
      if (navigator.phase !== before) onPhase?.(navigator.phase)
      return driven
    },
    [navigator, onPhase],
  )

  return (
    <>
      {memories.length > 0 ? (
        <CoreGlowLayer memories={memories} navigator={navigator} paletteVersion={paletteVersion} />
      ) : null}
      <InnerStarLayer
        positions={positions}
        memories={memories}
        memoryIndexById={memoryIndexById}
        navigator={navigator}
        paletteVersion={paletteVersion}
      />
      <CameraPoseRig drivePose={drivePose} />
    </>
  )
}

/**
 * One light at the centre for every published gist together. Its brightness does not grow with the
 * number of gists — one gist or sixteen, it is one entrance — and only its haze takes their mixed
 * tint.
 */
function CoreGlowLayer({
  memories,
  navigator,
  paletteVersion,
}: {
  memories: readonly EpisodicMemory[]
  navigator: InnerSkyNavigator
  paletteVersion: number
}) {
  const source = useMemo(() => createCoreGlowBodySource(), [])
  const channels = useMemo<InstanceChannels>(() => {
    void paletteVersion
    const tints = linearTints(memories)
    const mean = new Float32Array(3)
    for (let i = 0; i < memories.length; i++) {
      mean[0] += (tints[i * 3] ?? 0) / memories.length
      mean[1] += (tints[i * 3 + 1] ?? 0) / memories.length
      mean[2] += (tints[i * 3 + 2] ?? 0) / memories.length
    }
    return { attributes: [{ name: CORE_GLOW_INSTANCE_TINT, array: mean, itemSize: 3 }] }
  }, [memories, paletteVersion])
  const revision = useCrossingRevision(navigator)
  const getInstancePosition = useCallback(
    (_index: number, _buffer: Float32Array, out: Float32Array) => {
      if (coreGlowFade(navigator.eased) <= 0) return false
      out[0] = 0
      out[1] = 0
      out[2] = 0
      return true
    },
    [navigator],
  )
  const onFrame = useCallback(
    () => source.setFade(coreGlowFade(navigator.eased)),
    [source, navigator],
  )

  return (
    <>
      <FrameTick onFrame={onFrame} />
      <InstancedNodeLayer
        source={source}
        bodyId="core-glow"
        kind="shader"
        count={1}
        positions={CENTRE_BUFFER}
        scale={CORE_GLOW_RADIUS}
        channels={channels}
        getInstancePosition={getInstancePosition}
        isPositionAnimating={settled}
        animationRevision={revision}
      />
    </>
  )
}

/**
 * One inner star per published gist, all on one shell around the centre: the same distance, the same
 * size and the same light, so none reads as mattering more (a gist adds no second weight). Each sits
 * along the direction from the centre to its memory's live position; while crossing they spread out
 * from the centre as the light lets go.
 */
function InnerStarLayer({
  positions,
  memories,
  memoryIndexById,
  navigator,
  paletteVersion,
}: {
  positions: CoordinateBufferRef
  memories: readonly EpisodicMemory[]
  memoryIndexById: Readonly<Record<string, number>>
  navigator: InnerSkyNavigator
  paletteVersion: number
}) {
  const source = useMemo(() => createInnerStarBodySource(), [])
  const slots = useMemo(
    () => memories.map((memory) => memoryIndexById[memory.id]),
    [memories, memoryIndexById],
  )
  const channels = useMemo<InstanceChannels>(() => {
    void paletteVersion
    return {
      attributes: [{ name: INNER_STAR_INSTANCE_TINT, array: linearTints(memories), itemSize: 3 }],
    }
  }, [memories, paletteVersion])
  const revision = useCrossingRevision(navigator)
  const direction = useMemo(() => new Float32Array(3), [])
  const getInstancePosition = useCallback(
    (index: number, buffer: Float32Array, out: Float32Array) => {
      if (innerStarFade(navigator.eased) <= 0) return false
      const slot = slots[index]
      if (slot === undefined || !innerStarDirection(buffer, slot, direction)) return false
      const distance = INNER_STAR_DISTANCE * innerStarSpread(navigator.eased)
      out[0] = (direction[0] ?? 0) * distance
      out[1] = (direction[1] ?? 0) * distance
      out[2] = (direction[2] ?? 0) * distance
      return true
    },
    [navigator, slots, direction],
  )
  const onFrame = useCallback(
    () => source.setFade(innerStarFade(navigator.eased)),
    [source, navigator],
  )

  return (
    <>
      <FrameTick onFrame={onFrame} />
      <InstancedNodeLayer
        source={source}
        bodyId="inner-star"
        kind="shader"
        count={memories.length}
        positions={positions}
        scale={INNER_STAR_SIZE}
        channels={channels}
        getInstancePosition={getInstancePosition}
        isPositionAnimating={settled}
        animationRevision={revision}
      />
    </>
  )
}
