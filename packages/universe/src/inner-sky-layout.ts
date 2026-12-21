import type { EpisodicMemory } from '@cosimosi/memory'
import { published } from './gist-glow.ts'

export const INNER_SKY = {
  scale: 100,
  radius: 83,
  arrival: 42,
  separation: 2.6,
  clearance: 5,
} as const
export type InnerLayout = ReturnType<typeof innerSkyLayout>
const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

// Nearest-first from a viewpoint with ties by id: the stable order next and previous walk (CONSOL-24).
export function nearestOrder(
  ids: readonly string[],
  positions: Float32Array,
  x: number,
  y: number,
  z: number,
) {
  const distance = new Float32Array(ids.length)
  for (let i = 0; i < ids.length; i++)
    distance[i] = Math.hypot(
      positions[i * 3] - x,
      positions[i * 3 + 1] - y,
      positions[i * 3 + 2] - z,
    )
  return ids.map((_, i) => i).sort((a, b) => distance[a] - distance[b] || byId(ids[a], ids[b]))
}
export interface LivePositions {
  readonly current: Float32Array | null
  readonly index: Readonly<Record<string, number>>
}

// Read the sim once at entry. Only ids and the presentation buffer survive the crossing.
export function innerSkyLayout(memories: readonly EpisodicMemory[], live: LivePositions) {
  const rows = memories.filter(published).map((memory) => {
    const slot = live.index[memory.id] * 3
    const at = (i: number) => live.current?.[slot + i] ?? 0
    const x = at(0),
      y = at(1),
      z = at(2)
    return { id: memory.id, x, y, z, r: Math.hypot(x, y, z) }
  })
  rows.sort((a, b) => a.r - b.r || byId(a.id, b.id))
  const ids = rows.map((row) => row.id)
  const positions = new Float32Array(ids.length * 3)
  const { arrival, separation } = INNER_SKY
  rows.forEach((row, i) => {
    const k = i * 3
    const radius = 9 + 54 * ((i + 0.5) / rows.length)
    const scale = radius / row.r
    // At the exact origin no direction exists. Spread only these ties over the sphere.
    const y = 1 - (2 * (i + 0.5)) / rows.length
    const ring = radius * Math.sqrt(1 - y * y)
    const valid = Number.isFinite(scale)
    positions[k] = valid ? row.x * scale : ring * Math.cos(i * 2.399963)
    positions[k + 1] = valid ? row.y * scale : radius * y
    positions[k + 2] = valid ? row.z * scale : ring * Math.sin(i * 2.399963)
    // Slide along a tangent spiral only until this hit volume is clear. Keep earlier sites fixed.
    const x0 = positions[k],
      y0 = positions[k + 1],
      z0 = positions[k + 2]
    const flat = Math.hypot(x0, z0)
    const tx = flat ? z0 / flat : 1,
      tz = flat ? -x0 / flat : 0
    const clear = () => {
      const x = positions[k],
        y = positions[k + 1],
        z = positions[k + 2]
      for (let j = 0; j < k; j += 3) {
        if (
          (x - positions[j]) ** 2 + (y - positions[j + 1]) ** 2 + (z - positions[j + 2]) ** 2 <
          separation ** 2
        )
          return false
      }
      return true
    }
    for (let n = 1; n <= 256 && !clear(); n++) {
      const angle = n * 2.399963
      const offset = separation * Math.sqrt(n) * 1.01
      const a = offset * Math.cos(angle),
        b = (offset * Math.sin(angle)) / radius
      positions[k] = x0 + tx * a - y0 * tz * b
      positions[k + 1] = y0 - flat * b
      positions[k + 2] = z0 + tz * a + y0 * tx * b
    }
  })
  // A flight that never learns its entry direction arrives on +z (beginCrossing re-orders).
  const order = nearestOrder(ids, positions, 0, 0, arrival)
  return { ids, positions, order, active: new Uint8Array(ids.length).fill(1) }
}
