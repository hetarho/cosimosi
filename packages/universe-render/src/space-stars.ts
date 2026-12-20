import {
  UNIVERSE_ARRIVAL_CAMERA_POSITION,
  UNIVERSE_CAMERA_RIG,
  type UniverseSimBridge,
} from '@cosimosi/universe/scene'

const distance = Math.hypot(...UNIVERSE_ARRIVAL_CAMERA_POSITION)
const sin = Math.sin(UNIVERSE_CAMERA_RIG.pinnedOpeningElevation)
const cos = Math.cos(UNIVERSE_CAMERA_RIG.pinnedOpeningElevation)

// Work in the opening camera's image plane. Two memories at distinct depths
// can land on exactly the same pixel, especially in the low, pinned view.
// Offsets follow the camera's right and up vectors and preserve each depth.
// Neither graph coordinates nor the simulation's carry buffer are modified.
export function separateCentroids(points: Float32Array, first: number) {
  const gap = 6.4
  const cells = new Map<number, number[]>()
  const key = (x: number, y: number) => 65536 * y + x
  const clear = (x: number, y: number) => {
    if (x * x + y * y < 9 * 9) return false
    const a = Math.floor(x / gap),
      b = Math.floor(y / gap)
    for (let u = a - 1; u <= a + 1; u++)
      for (let v = b - 1; v <= b + 1; v++) {
        const bucket = cells.get(key(u, v))
        if (!bucket) continue
        for (let i = 0; i < bucket.length; i += 2)
          if ((bucket[i] - x) ** 2 + (bucket[i + 1] - y) ** 2 < gap ** 2) return false
      }
    return true
  }
  for (let i = first * 3; i < points.length; i += 3) {
    const depth = distance + cos * points[i + 1] - sin * points[i + 2]
    if (!(depth > 0)) continue
    const scale = distance / depth
    const cx = points[i] * scale
    const cy = (sin * points[i + 1] + cos * points[i + 2]) * scale
    let x = cx,
      y = cy
    for (let n = 1; !clear(x, y); n++) {
      const angle = (n + i) * 2.399963229728653
      const radius = gap * Math.sqrt(n) * 1.04
      x = cx + radius * Math.cos(angle)
      y = cy + radius * Math.sin(angle)
    }
    points[i] += (x - cx) / scale
    points[i + 1] += ((y - cy) * sin) / scale
    points[i + 2] += ((y - cy) * cos) / scale
    const k = key(Math.floor(x / gap), Math.floor(y / gap))
    const bucket = cells.get(k)
    if (bucket) bucket.push(x, y)
    else cells.set(k, [x, y])
  }
}

export function spacedBridge(source: UniverseSimBridge): UniverseSimBridge {
  const coordinates: UniverseSimBridge['coordinates'] = { current: null, version: 0 }
  let seen = -1
  let first = 0
  function present() {
    const { current, version } = source.coordinates
    if (seen === version) return
    seen = version
    if (current) {
      if (coordinates.current?.length !== current.length)
        coordinates.current = new Float32Array(current.length)
      coordinates.current.set(current)
      separateCentroids(coordinates.current, first)
    } else coordinates.current = null
    coordinates.version++
  }
  return {
    coordinates,
    start(graph) {
      first = graph.neurons.length
      source.start(graph)
      present()
    },
    pump(dt) {
      source.pump(dt)
      present()
    },
    dispose() {
      source.dispose()
      coordinates.current = null
      seen = -1
    },
  }
}
