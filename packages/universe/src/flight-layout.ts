import { seededRandom } from './latent-field.ts'

// The colour study uses twelve fictional neighbourhoods. Each row sets a centre, the
// neighbour its dust drifts towards, and a bend at the halfway point of that journey.
// The first two frame the flight in along −Z. Two nearer clouds pass behind the viewer,
// with a much deeper third layer visible through the gap. Nothing here encodes strength,
// recency, price or a second mass for the memory.
const ISLANDS = [
  [8, 2, 14, 8, 7, 0, 4],
  [-13, 8, 9, 0, -2, -8, -4],
  [29, -10, 32, 0, 0, -1, 10],
  [-6, -3, -47, 4, 4, -5, 4],
  [-17, -14, -4, 1, -8, 2, -3],
  [-38, -9, 19, 4, -1, -6, -4],
  [38, 12, -4, 10, -1, -4, -8],
  [-40, 14, -13, 1, 4, 6, -4],
  [9, -27, -7, 4, 0, 6, -6],
  [-12, 20, 38, 1, 8, 2, 2],
  [13, 23, -21, 3, 8, -7, -2],
  [7, -18, 38, 2, 3, 7, -2],
] as const

const SEED = 739_391
const CLOUD_RADIUS = 8.5
const MIN_GAP = 2.6
const MAX_STARS = 64
const MAX_ATTEMPTS = 128
const DUST = {
  perGroup: 1_000,
  filaments: 5,
  endGather: 0.09,
  curl: 0.65,
  twist: 11,
  spread: 8,
  coreWidth: 0.75,
  fanWidth: 1.5,
  grain: 0.16,
  haze: 6,
} as const
const TAU = 2 * Math.PI

function distanceSquared(points: Float32Array, i: number, j: number) {
  const dx = points[3 * i] - points[3 * j]
  const dy = points[3 * i + 1] - points[3 * j + 1]
  const dz = points[3 * i + 2] - points[3 * j + 2]
  return dx * dx + dy * dy + dz * dz
}

// A square-root radius puts more stars towards the core than a uniform ball would.
// Sample a uniform direction on the sphere, rejecting neighbours too close to fly between.
function scatterCloud(positions: Float32Array, group: number, count: number) {
  const [x, y, z] = ISLANDS[group]
  const random = seededRandom(SEED + group)
  const start = group * count
  for (let i = start; i < start + count; i++) {
    for (let attempt = 0; ; attempt++) {
      if (attempt === MAX_ATTEMPTS) throw new RangeError('Too many stars for this cloud')
      const radius = CLOUD_RADIUS * Math.sqrt(random())
      const tilt = 2 * random() - 1
      const planar = radius * Math.sqrt(1 - tilt * tilt)
      const angle = TAU * random()
      positions[3 * i] = x + planar * Math.cos(angle)
      positions[3 * i + 1] = y + planar * Math.sin(angle)
      positions[3 * i + 2] = z + radius * tilt
      let j = start
      while (j < i && distanceSquared(positions, i, j) >= MIN_GAP * MIN_GAP) j++
      if (j === i) break
    }
  }
}

// Prim's tree connects a neighbourhood with exactly n−1 short segments. No link
// crosses between groups, even when two groups overlap in the current projection.
function linkCloud(positions: Float32Array, links: Uint16Array, group: number, count: number) {
  const start = group * count
  const cost = new Float64Array(count).fill(Infinity)
  const parent = new Uint16Array(count)
  let node = 0
  for (let edge = 0; edge < count - 1; edge++) {
    cost[node] = 0
    let next = node
    for (let i = 0; i < count; i++) {
      if (cost[i] === 0) continue
      const d = distanceSquared(positions, start + node, start + i)
      if (d < cost[i]) {
        cost[i] = d
        parent[i] = node
      }
      if (next === node || cost[i] < cost[next]) next = i
    }
    const offset = (group * (count - 1) + edge) * 2
    links[offset] = start + parent[next]
    links[offset + 1] = start + next
    node = next
  }
}

// Only the dust crosses the void. Braid a few fine threads around each bowed path,
// curling them apart mid-flight. A dense seam and a much thinner spray share the
// same curve. Dust has its own seed so changing its budget never moves a star.
function scatterDust(strands: Float32Array, group: number, groups: number) {
  const [x, y, z, neighbour, bx, by, bz] = ISLANDS[group]
  const [endX, endY, endZ] = ISLANDS[neighbour % groups]
  const random = seededRandom(SEED * 2 + group)
  for (let i = 0; i < DUST.perGroup; i++) {
    const u = random()
    const t = u - DUST.endGather * Math.sin(TAU * u)
    const bend = 4 * t * (1 - t)
    const phase = group + (TAU * (i % DUST.filaments)) / DUST.filaments
    const angle = phase + TAU * t + DUST.curl * Math.sin(phase + DUST.twist * t)
    const width = DUST.coreWidth + bend * (DUST.fanWidth + Math.sin(phase - DUST.spread * t))
    const spray = DUST.grain + DUST.haze * random() ** 3
    const j = 3 * (group * DUST.perGroup + i)
    strands[j] =
      x + (endX - x) * t + bx * bend + width * Math.cos(angle) + spray * (2 * random() - 1)
    strands[j + 1] =
      y + (endY - y) * t + by * bend + width * Math.sin(angle) + spray * (2 * random() - 1)
    strands[j + 2] =
      z + (endZ - z) * t + bz * bend + width * Math.cos(angle + phase) + spray * (2 * random() - 1)
  }
}

/** Contiguous XYZ triples in group order. Links are pairs of star indices. */
export function flightLayout(groups: number, perGroup: number) {
  if (
    !Number.isInteger(groups) ||
    groups < 0 ||
    groups > ISLANDS.length ||
    !Number.isInteger(perGroup) ||
    perGroup < 0 ||
    perGroup > MAX_STARS
  ) {
    throw new RangeError('Requested group size exceeds the flight study bounds')
  }
  const positions = new Float32Array(groups * perGroup * 3)
  const centres = new Float32Array(groups * 3)
  const strands = new Float32Array(groups * DUST.perGroup * 3)
  const links = new Uint16Array(groups * Math.max(0, perGroup - 1) * 2)
  for (let group = 0; group < groups; group++) {
    centres.set(ISLANDS[group].slice(0, 3), 3 * group)
    scatterCloud(positions, group, perGroup)
    linkCloud(positions, links, group, perGroup)
    scatterDust(strands, group, groups)
  }
  return { positions, centres, strands, links }
}
