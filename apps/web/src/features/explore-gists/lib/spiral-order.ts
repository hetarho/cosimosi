import type { InnerLayout } from '@cosimosi/universe'

// Follow one winding arm to the centre, then the opposite arm back out.
// This path only orders visits in the arrival view. The stars keep their 3D sites.
const steps = 128
const spiral = Array.from({ length: 2 * steps + 1 }, (_, i) => {
  const radius = (i - steps) / steps
  const angle = Math.abs(radius) * Math.PI * 2
  return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) }
})

export function spiralOrder({ positions, ids }: Pick<InnerLayout, 'positions' | 'ids'>) {
  let extent = 0
  for (let i = 0; i < positions.length; i += 3)
    extent = Math.max(extent, Math.hypot(positions[i], positions[i + 1]))
  // Project each site to its closest step once per visit. Depth breaks ties.
  const sites = ids.map((_, index) => {
    const k = 3 * index
    let best = Infinity
    let step = 0
    for (let j = 0; j < spiral.length; j++) {
      const dx = positions[k] - extent * spiral[j].x
      const dy = positions[k + 1] - extent * spiral[j].y
      const d = dx * dx + dy * dy
      if (d < best) {
        best = d
        step = j
      }
    }
    return { index, step, z: positions[k + 2] }
  })
  sites.sort((a, b) => a.step - b.step || b.z - a.z || a.index - b.index)
  return sites.map(({ index }) => index)
}
