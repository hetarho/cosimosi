import { useCallback, useLayoutEffect, useMemo, useRef } from 'react'

import {
  FrameTick,
  InstancedNodeLayer,
  createPrimitiveBodySource,
  withAwakenFlareLight,
  type CoordinateBufferRef,
} from '@cosimosi/3d-renderer'
import { VALUES } from '@cosimosi/config'

import type { AwakenAnchor, LatentField } from '@cosimosi/universe/scene'

import {
  advanceAwakenFlares,
  createAwakenFlarePool,
  freeAwakenSlot,
  igniteAwakenFlare,
  moveAwakenFlares,
} from './awaken-flare-pool.ts'
import { createAwakenPending } from './awaken-pending.ts'

// A fixed pool of concurrent flares (one launch rarely births more than a few new neurons); each
// hands a latent seed to its live cell-star as the light fades. The pool ceiling is the one tunable
// here (a resource cap, so it lives in config); the motion itself is code [E7a], in the pool module.
const AWAKEN_BODY_ID = 'awaken-pulse'
const AWAKEN_CAPACITY = VALUES.rendering.awakenCapacity
const AWAKEN_PULSE_COLOR = '#fff1d6'

export interface AwakenNeuronProps {
  /** The latent field the flare picks its seed from (from entities/latent-star). */
  readonly field: LatentField
  /** Genuinely-created neuron ids (LaunchStars `new_neuron_ids`) — deduped-onto ids never appear. */
  readonly newNeuronIds: readonly string[]
  /** Widget-supplied: positions of recently-active neurons, minus the just-born ones. */
  readonly resolveAnchors: (excludeIds: ReadonlySet<string>) => readonly AwakenAnchor[]
  readonly positions?: CoordinateBufferRef
  readonly neuronIndexById?: Readonly<Record<string, number>>
  readonly reducedMotion?: boolean
}

// features/awaken-neuron ui: the activation choreography. On each genuinely-new neuron it picks a
// distinct gray latent star (near a recently-active neuron, else random — the [E7a] entry
// choreography), marks it consumed, and carries the light toward its live neuron. Per-frame work
// stays in refs and arrays. Only launches and slot releases can start a batch. The destination
// follows the force sim, never a stored coordinate [I5][A6].
export function AwakenNeuron({
  field,
  newNeuronIds,
  resolveAnchors,
  positions: livePositions,
  neuronIndexById,
  reducedMotion = false,
}: AwakenNeuronProps) {
  const bodySource = useMemo(
    () =>
      withAwakenFlareLight(
        createPrimitiveBodySource({ [AWAKEN_BODY_ID]: { color: AWAKEN_PULSE_COLOR, radius: 1 } }),
      ),
    [],
  )
  const pending = useMemo(() => createAwakenPending(), [])

  const pool = useMemo(() => createAwakenFlarePool(AWAKEN_CAPACITY), [])
  const channels = useMemo(() => ({ scales: pool.scales }), [pool])
  // Keep the slot buffer across launches. Publishing null while idle hides the whole mesh
  // and invalidates its matrix cache, so the next flare starts from its own seed.
  const positions = useMemo(() => {
    const buffer = new Float32Array(AWAKEN_CAPACITY * 3)
    return {
      buffer,
      version: 0,
      get current() {
        return pool.activeCount === 0 ? null : buffer
      },
    }
  }, [pool])
  // Bumped only by a frame that actually moved a scale, so an idle pool leaves the layer's matrices
  // exactly as composed instead of re-uploading its full capacity in zeroes.
  const animationRevision = useRef(0)
  const origins = useMemo(() => new Float32Array(AWAKEN_CAPACITY * 3), [])
  const destinations = useMemo(() => new Int32Array(AWAKEN_CAPACITY).fill(-1), [])

  const stopFlares = useCallback(() => {
    if (pool.activeCount === 0) return
    pool.active.fill(false)
    pool.activeCount = 0
    pool.scales.fill(0)
    animationRevision.current++
  }, [pool])

  useLayoutEffect(() => pending.watchReset(stopFlares), [pending, stopFlares])

  // Only an announcement adds work. A new anchor resolver or index after a reset must
  // not resurrect the ids still held by a previous render.
  useLayoutEffect(() => {
    pending.enqueue(newNeuronIds)
  }, [pending, newNeuronIds])

  const fill = useCallback(() => {
    // Reduced motion consumes the marks immediately without reserving any visual slots.
    const available = reducedMotion ? Infinity : pool.active.length - pool.activeCount
    const next = pending.take(available, field, resolveAnchors)
    if (!next || reducedMotion) return
    const { batch, picks } = next
    const { buffer } = positions
    for (const [pickIndex, index] of picks.entries()) {
      const slot = freeAwakenSlot(pool)
      igniteAwakenFlare(pool, slot)
      buffer[slot * 3] = field.positions[index * 3] ?? 0
      buffer[slot * 3 + 1] = field.positions[index * 3 + 1] ?? 0
      buffer[slot * 3 + 2] = field.positions[index * 3 + 2] ?? 0
      origins.set(buffer.subarray(slot * 3, slot * 3 + 3), slot * 3)
      destinations[slot] = neuronIndexById?.[batch[pickIndex]!] ?? -1
    }
    positions.version++
  }, [
    pending,
    field,
    resolveAnchors,
    pool,
    positions,
    destinations,
    neuronIndexById,
    origins,
    reducedMotion,
  ])

  useLayoutEffect(() => pending.requestFill(fill), [pending, fill, newNeuronIds])

  const onFrame = useCallback(
    (dt: number) => {
      if (reducedMotion) return stopFlares()
      const before = pool.activeCount
      if (advanceAwakenFlares(pool, dt)) {
        const buffer = positions.current
        if (buffer && livePositions?.current) {
          moveAwakenFlares(pool, origins, destinations, livePositions.current, buffer)
          positions.version++
        }
        animationRevision.current++
        if (pool.activeCount < before) pending.requestFill(fill)
      }
    },
    [
      pool,
      livePositions,
      origins,
      destinations,
      positions,
      reducedMotion,
      stopFlares,
      pending,
      fill,
    ],
  )

  return (
    // FrameTick must precede InstancedNodeLayer: same-priority useFrame callbacks run in mount
    // order, so the flare sizes are written before the layer reads them into instance matrices.
    <>
      <FrameTick onFrame={onFrame} />
      <InstancedNodeLayer
        source={bodySource}
        bodyId={AWAKEN_BODY_ID}
        kind="primitive"
        count={AWAKEN_CAPACITY}
        positions={positions}
        channels={channels}
        animationRevision={animationRevision}
      />
    </>
  )
}
