import { useCallback, useMemo } from 'react'

import { VALUES } from '@cosimosi/config'
import {
  DEFAULT_GIST_SHAPE,
  FrameTick,
  GIST_INSTANCE_DIFFUSE,
  GIST_INSTANCE_TINT,
  GlowSprite,
  InstancedNodeLayer,
  RingLines,
  createGistShapeBodySource,
  type CoordinateBufferRef,
  type CrossingState,
  type InstanceChannels,
} from '@cosimosi/3d-renderer'
import {
  INNER_STAR_SIZE,
  PASSAGE_RING_RADIUS,
  passageEndDepth,
  passageRingDepths,
  writeInnerSkyFrame,
  type InnerSkyFrame,
  type PassageFit,
  type PassageRings,
} from '@cosimosi/universe/scene'

// The one-universe bench's two new bodies (UL-25 rows proposed with the bench: `gist-glow` and
// `inner-sky`), composed from generic renderer layers.
//
// The gist glow is where every published gist overlaps, seen from outside: one light at the centre,
// the same whatever the count, so it says "there is something to enter" and nothing about how much.
//
// The inner sky is the passage seen from inside it: equal rings down −z, one `inner-star` per gist on
// the ring it was dealt to (`assignPassageRings`), and the light the passage ends in. Every inner star
// wears the plain gist body at ONE size and ONE softness — only its emotion tint differs — so nothing
// about where or how it is drawn says one gist matters more (INV-18, no second weight).

/** Warm white-gold of the light, linear RGB — the wireframe's kernel, not any emotion's colour. */
const GIST_GLOW_CORE: readonly [number, number, number] = [1, 0.92, 0.8]
const GIST_GLOW_HALO: readonly [number, number, number] = [1, 0.62, 0.48]
const GIST_GLOW_EDGE: readonly [number, number, number] = [0.42, 0.3, 0.95]
/** World half-size of the glow at the centre. */
export const GIST_GLOW_RADIUS = 7
/**
 * The core is the one light in this bench that crosses the bloom threshold (0.4), on purpose: it is
 * the single entrance and has to read as a light you can press. Its core falls under the threshold
 * within about a fifth of the sprite, so the bloom stays local and the web around it stays legible.
 */
const GIST_GLOW_CORE_GAIN = 1.5
/** The halo stays under the threshold at its peak (VIS-35). */
const GIST_GLOW_HALO_GAIN = 0.3
/** The light the passage ends in: under the threshold everywhere, a destination, not a body. */
const PASSAGE_END_GLOW_RADIUS_SCALE = 1.8
const PASSAGE_END_CORE_GAIN = 0.34
const PASSAGE_END_HALO_GAIN = 0.16
/** The passage rings: the wireframe's pale sky blue at its stroke opacity, linear RGB, added. */
const PASSAGE_RING_COLOR: readonly [number, number, number] = [0.08, 0.21, 0.3]
const PASSAGE_AXIS: readonly [number, number, number] = [0, 0, 1]
const ORIGIN: readonly [number, number, number] = [0, 0, 0]

export interface GistGlowProps {
  readonly visible: boolean
}

/** The one light at the universe centre where every published gist overlaps. */
export function GistGlow({ visible }: GistGlowProps) {
  return (
    <GlowSprite
      position={ORIGIN}
      radius={GIST_GLOW_RADIUS}
      core={GIST_GLOW_CORE}
      halo={GIST_GLOW_HALO}
      edge={GIST_GLOW_EDGE}
      coreGain={GIST_GLOW_CORE_GAIN}
      haloGain={GIST_GLOW_HALO_GAIN}
      visible={visible}
    />
  )
}

export interface InnerSkyLayerProps {
  /** The live sim buffer each gist's bearing is read from. */
  readonly positions: CoordinateBufferRef
  /** Node index of each gist's memory, in gist order. */
  readonly slots: readonly (number | undefined)[]
  /** Each gist's emotion colour, linear RGB (stride 3). */
  readonly tints: Float32Array
  /** The rings the gists were dealt to on entry; null before the first crossing. */
  readonly rings: PassageRings | null
  readonly fit: PassageFit
  /** The ring the viewer stands at: a crossing gathers the stars to its centre. */
  readonly step: number
  /** The frame this layer rewrites — the host projects its hit areas from the same buffer. */
  readonly frame: InnerSkyFrame
  /** The crossing's separation of the overlapped stars, written by the rig. */
  readonly crossingRef: { readonly current: CrossingState }
  /** The gist-shape registry key; the plain body when omitted. */
  readonly shape?: string
}

export function InnerSkyLayer({
  positions,
  slots,
  tints,
  rings,
  fit,
  step,
  frame,
  crossingRef,
  shape = DEFAULT_GIST_SHAPE,
}: InnerSkyLayerProps) {
  const count = rings ? Math.min(slots.length, frame.angles.length) : 0
  const ringCount = rings?.ringCount ?? 0

  // Rewritten only when the live layout, the fit or the separation moved (`writeInnerSkyFrame`).
  const onFrame = useCallback(() => {
    if (!rings) return
    writeInnerSkyFrame(frame, {
      buffer: positions.current,
      bufferVersion: positions.version,
      slots,
      rings,
      fit,
      spread: crossingRef.current.spread,
      gatherStep: step,
    })
  }, [crossingRef, fit, frame, positions, rings, slots, step])

  const source = useMemo(() => createGistShapeBodySource(shape), [shape])
  const channels = useMemo<InstanceChannels>(() => {
    const scales = new Float32Array(count).fill(INNER_STAR_SIZE)
    const softness = new Float32Array(count).fill(VALUES.rendering.gistStarDiffuse)
    return {
      scales,
      attributes: [
        { name: GIST_INSTANCE_TINT, array: tints.subarray(0, count * 3), itemSize: 3 },
        { name: GIST_INSTANCE_DIFFUSE, array: softness, itemSize: 1 },
      ],
    }
  }, [count, tints])

  const ringCenters = useMemo(() => {
    const depths = passageRingDepths(ringCount, fit)
    const centers = new Float32Array(depths.length * 3)
    depths.forEach((depth, i) => {
      centers[i * 3 + 2] = -depth
    })
    return centers
  }, [ringCount, fit])
  const end = useMemo<readonly [number, number, number]>(
    () => [0, 0, -passageEndDepth(ringCount, fit)],
    [ringCount, fit],
  )

  return (
    <>
      <FrameTick onFrame={onFrame} />
      <RingLines
        centers={ringCenters}
        radius={PASSAGE_RING_RADIUS}
        normal={PASSAGE_AXIS}
        color={PASSAGE_RING_COLOR}
      />
      <GlowSprite
        position={end}
        radius={PASSAGE_RING_RADIUS * PASSAGE_END_GLOW_RADIUS_SCALE}
        core={GIST_GLOW_CORE}
        halo={GIST_GLOW_HALO}
        edge={GIST_GLOW_EDGE}
        coreGain={PASSAGE_END_CORE_GAIN}
        haloGain={PASSAGE_END_HALO_GAIN}
        visible={ringCount > 0}
      />
      <InstancedNodeLayer
        source={source}
        bodyId={`inner-${shape}`}
        kind="shader"
        count={count}
        positions={frame}
        channels={channels}
      />
    </>
  )
}
