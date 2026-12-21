import { useLayoutEffect, useMemo, useRef } from 'react'
import { StellarVolume, type CoordinateBufferRef } from '@cosimosi/3d-renderer'
import type { EpisodicMemory } from '@cosimosi/memory'
import { GIST_GLOW, gistGlow, type SkyFlight } from '@cosimosi/universe'
import { cloud, crossingSwell, paint } from './InnerSkyScene.tsx'

export function risenIds(seen: Map<string, number>, memories: readonly EpisodicMemory[]) {
  const risen: string[] = []
  const live = new Set<string>()
  for (const memory of memories) {
    const stage = memory.semanticStage
    if (!Number.isFinite(stage)) continue
    live.add(memory.id)
    const last = seen.get(memory.id)
    if (last !== undefined && stage >= 1 && stage > last) risen.push(memory.id)
    seen.set(memory.id, Math.max(stage, last ?? 0))
  }
  for (const id of seen.keys()) if (!live.has(id)) seen.delete(id)
  return risen
}
export function GistGlowLayer({
  memories,
  positions,
  memoryIndexById,
  paletteVersion,
  reducedMotion,
  onEnterInnerSky,
  flight,
}: {
  memories: readonly EpisodicMemory[]
  positions: CoordinateBufferRef
  memoryIndexById: Readonly<Record<string, number>>
  paletteVersion: number
  reducedMotion: boolean
  onEnterInnerSky?: () => void
  /** The crossing in progress: on its far part the core swells toward the handoff (CONSOL-22). */
  flight?: SkyFlight | null
}) {
  const seen = useRef(new Map<string, number>())
  const time = useRef(0)
  const glow = useMemo(() => {
    void paletteVersion
    return gistGlow(memories)
  }, [memories, paletteVersion])
  const light = useMemo(() => {
    if (!glow) return null
    const core = cloud('core', 1, 70)
    core.sizes[0] = GIST_GLOW.diameter * 5
    paint(core, 0, glow.color, glow.bloom)
    const gas = cloud('gas', 1, 55)
    gas.sizes[0] = GIST_GLOW.diameter * 3
    paint(gas, 0, glow.color, 0.23)
    const motes = cloud('star', glow.count, 9)
    motes.dynamic = true
    motes.gain = 0
    return {
      populations: [core, gas, motes],
      core,
      motes,
      origins: new Float32Array(motes.positions.length),
      elapsed: 0,
    }
  }, [glow])
  useLayoutEffect(() => {
    const rises = risenIds(seen.current, memories)
    const buffer = positions.current
    if (!light || !glow || !buffer || reducedMotion) return
    let count = 0
    for (const id of rises) {
      const slot = memoryIndexById[id] * 3
      if (!Number.isFinite(slot) || slot < 0 || slot + 2 >= buffer.length) continue
      light.origins.set(buffer.subarray(slot, slot + 3), count * 3)
      light.motes.sizes[count] = 4.2
      paint(light.motes, count, glow.color, 1.6)
      count++
    }
    if (count) light.motes.gain = 1
  }, [glow, light, memories, memoryIndexById, positions, reducedMotion])
  if (!light) return null
  return (
    <StellarVolume
      populations={light.populations}
      hitRadius={GIST_GLOW.diameter / 2}
      onEnter={onEnterInnerSky}
      advance={(dt) => {
        if (!reducedMotion) time.current += dt
        const eye = flight?.eye
        light.core.gain = eye ? crossingSwell(Math.hypot(eye.x, eye.y, eye.z), 'outside') : 1
        const { motes, origins } = light
        if (motes.gain) {
          light.elapsed += dt
          const t = reducedMotion ? 1 : Math.min(light.elapsed / 1.4, 1)
          const remaining = 1 - t * t * (3 - 2 * t)
          for (let i = 0; i < origins.length; i++) motes.positions[i] = origins[i] * remaining
          motes.gain = Math.min(1, remaining * 7)
        }
        return time.current
      }}
    />
  )
}
