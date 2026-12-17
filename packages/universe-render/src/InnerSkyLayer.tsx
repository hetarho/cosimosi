import { useCallback, useMemo, useRef } from 'react'

import { VALUES } from '@cosimosi/config'
import {
  DEFAULT_GIST_SHAPE,
  FrameTick,
  FrameVisibility,
  GIST_INSTANCE_DIFFUSE,
  GIST_INSTANCE_TINT,
  InstancedNodeLayer,
  createGistShapeBodySource,
  type CoordinateBufferRef,
  type InstanceChannels,
} from '@cosimosi/3d-renderer'
import { innerSkyPoint, innerSkyStarGrowth, type InnerSkyInstance } from '@cosimosi/universe/scene'

export interface InnerSkyLayerProps {
  /** The live coordinate buffer: each star reads its memory's slot for its direction, per frame. */
  readonly positions: CoordinateBufferRef
  /** EpisodicMemory id → sim node slot (the node index's episodic map). */
  readonly memoryIndexById: Readonly<Record<string, number>>
  /** One per memory with a published gist (`innerSkyInstances`). */
  readonly instances: readonly InnerSkyInstance[]
  /** The gist look the universe wears ([V5], one for the whole layer) — the inner star IS the gist body. */
  readonly shape?: string
  /** The point the viewer stands at inside. */
  readonly centre: readonly [number, number, number]
  /** The crossing's travelled share, written by the camera rig: 0 outside, 1 at the centre. */
  readonly progressRef: { readonly current: number }
}

/**
 * World radius of every inner star's body (the gist body is authored at unit radius). One size for
 * all: size is strength's channel on an episodic star, and a gist adds no second weight (the
 * one-universe ideation), so here it carries nothing.
 */
const INNER_SKY_STAR_SIZE = 1.6
/**
 * Every inner star wears the first-stage gist softness. A deeper stage would read as a different
 * light, and the inner sky does not rank one gist over another by how far it has developed.
 */
const INNER_SKY_STAR_SOFTNESS = VALUES.rendering.gistStarDiffuse

// The inner sky's stars (proposed UL-25 `inner-sky`): one gist body per published gist, standing on
// its memory's own direction from the centre at one shared distance (`innerSkyPoint`). Outside they
// are all at the centre at zero size — the light there is the glow's to draw — and they part as the
// crossing carries the viewer in. One instanced draw and one material; hidden until the crossing
// starts, so an outside frame pays nothing for it. Picking is not done here: the bench's DOM hit
// targets read the same `innerSkyPoint` through `ScreenAnchors`, which is what gives every star a
// keyboard stop and a touch target of at least 44 px.
export function InnerSkyLayer({
  positions,
  memoryIndexById,
  instances,
  shape = DEFAULT_GIST_SHAPE,
  centre,
  progressRef,
}: InnerSkyLayerProps) {
  const bodySource = useMemo(() => createGistShapeBodySource(shape), [shape])
  const count = instances.length
  const slots = useMemo(
    () => instances.map((instance) => memoryIndexById[instance.memoryId]),
    [instances, memoryIndexById],
  )
  // Scales animate in place (the star grows as it parts); the revision tells the layer when.
  const scales = useMemo(() => new Float32Array(count), [count])
  const channels = useMemo<InstanceChannels>(() => {
    const tint = new Float32Array(count * 3)
    const softness = new Float32Array(count).fill(INNER_SKY_STAR_SOFTNESS)
    instances.forEach((instance, i) => {
      tint[i * 3] = instance.color[0]
      tint[i * 3 + 1] = instance.color[1]
      tint[i * 3 + 2] = instance.color[2]
    })
    return {
      scales,
      attributes: [
        { name: GIST_INSTANCE_TINT, array: tint, itemSize: 3 },
        { name: GIST_INSTANCE_DIFFUSE, array: softness, itemSize: 1 },
      ],
    }
  }, [instances, count, scales])

  const revision = useRef(0)
  const grownAt = useRef(Number.NaN)
  const onFrame = useCallback(() => {
    const size = INNER_SKY_STAR_SIZE * innerSkyStarGrowth(progressRef.current)
    if (size === grownAt.current) return
    grownAt.current = size
    scales.fill(size)
    revision.current++
  }, [progressRef, scales])

  const getInstancePosition = useCallback(
    (index: number, buffer: Float32Array, out: Float32Array) =>
      innerSkyPoint(buffer, slots[index], centre, progressRef.current, out),
    [slots, centre, progressRef],
  )
  const isShown = useCallback(() => progressRef.current > 0, [progressRef])

  return (
    <FrameVisibility getVisible={isShown}>
      <FrameTick onFrame={onFrame} />
      <InstancedNodeLayer
        source={bodySource}
        bodyId="inner-sky-star"
        kind="shader"
        count={count}
        positions={positions}
        channels={channels}
        animationRevision={revision}
        getInstancePosition={getInstancePosition}
      />
    </FrameVisibility>
  )
}
