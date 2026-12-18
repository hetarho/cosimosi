import { seededRandom } from './latent-field.ts'

// The two arms are opposite one another with a slight phase shift. Radius grows by the
// golden ratio every quarter turn. The inner turn leaves the self a clear passage.
const FIRST_RADIUS = 16.3
const LAST_RADIUS = 52
const GROWTH = Math.log((1 + Math.sqrt(5)) / 2) / (Math.PI / 2)
const START = (113 * Math.PI) / 180
const TILT = (68.5 * Math.PI) / 180
const ROLL = (24 * Math.PI) / 180
const DUST_COUNT = 12_000
const STAR_SEED = 39827
const DUST_SEED = 7193
const CANDIDATES = 28

type Point = [number, number, number]

/** Local coordinates follow the arm, so clouds, fine braids and haze share the same bends. */
function inArm(arm: number, radius: number, across = 0, lift = 0, along = 0): Point {
  const turn = Math.log(radius / FIRST_RADIUS) / GROWTH
  // Curl the outer reach a little further so the far clouds clear the inner arm in projection.
  const rim = Math.max(0, (radius - 32) / 32)
  const bearing = START - turn - 0.5 * rim ** 2 + arm * (Math.PI - 0.09)
  // Offset the plane itself in waves. Looking down the passage, the two streams weave
  // in and out of view at different depths. A side view still has volume.
  const warp = Math.sin(1.55 * turn + arm * 3.4) + 0.45 * Math.sin(2.87 * turn + arm * 1.3)
  const height = lift + radius * (0.14 + rim * 0.18) * warp
  const u = (radius + across) * Math.cos(bearing) + along * Math.sin(bearing)
  const v = (radius + across) * Math.sin(bearing) - along * Math.cos(bearing)
  const y = v * Math.cos(TILT) + height * Math.sin(TILT)
  const z = v * Math.sin(TILT) - height * Math.cos(TILT)
  return [u * Math.cos(ROLL) - y * Math.sin(ROLL), u * Math.sin(ROLL) + y * Math.cos(ROLL), z]
}

// Scatter through an ellipsoid elongated along the river. Of a few seeded candidates,
// keep the least crowded. A modest z discount reduces overlap from the entry direction.
function cloud(positions: Float32Array, group: number, count: number, radius: number) {
  const random = seededRandom(STAR_SEED + group)
  const first = group * count
  for (let i = first; i < first + count; i++) {
    let bestGap = -1
    for (let sample = 0; sample < CANDIDATES; sample++) {
      const angle = random() * 2 * Math.PI
      const axis = random() * 2 - 1
      const length = 7.8 * Math.cbrt(random())
      const width = length * Math.sqrt(1 - axis * axis) * 0.72
      const point = inArm(
        group % 2,
        radius,
        width * Math.cos(angle),
        width * Math.sin(angle),
        length * axis,
      )
      let gap = Infinity
      for (let j = first; j < i; j++) {
        const dx = point[0] - positions[3 * j]
        const dy = point[1] - positions[3 * j + 1]
        const dz = point[2] - positions[3 * j + 2]
        gap = Math.min(gap, dx * dx + dy * dy + 0.35 * dz * dz)
        if (gap <= bestGap) break
      }
      if (gap > bestGap) {
        bestGap = gap
        positions.set(point, 3 * i)
      }
    }
  }
}

// A Euclidean minimum spanning tree connects every member to its neighbourhood with
// count − 1 short threads. Decorative links never cross between unrelated groups.
function linkCloud(positions: Float32Array, links: Uint16Array, group: number, count: number) {
  const first = group * count
  const distance = new Float64Array(count).fill(Infinity)
  const nearest = new Uint16Array(count)
  let current = 0
  let offset = group * (count - 1) * 2
  for (let added = 1; added < count; added++) {
    distance[current] = -1
    const from = 3 * (first + current)
    let next = -1
    for (let i = 0; i < count; i++) {
      if (distance[i] < 0) continue
      const to = 3 * (first + i)
      const dx = positions[to] - positions[from]
      const dy = positions[to + 1] - positions[from + 1]
      const dz = positions[to + 2] - positions[from + 2]
      const squared = dx * dx + dy * dy + dz * dz
      if (squared < distance[i]) {
        distance[i] = squared
        nearest[i] = current
      }
      if (next < 0 || distance[i] < distance[next]) next = i
    }
    links[offset++] = first + nearest[next]
    links[offset++] = first + next
    current = next
  }
}

function dust() {
  const random = seededRandom(DUST_SEED)
  const bell = () => random() + random() + random() - 1.5
  const strands = new Float32Array(DUST_COUNT * 3)
  for (let i = 0; i < DUST_COUNT; i++) {
    // Trace each arm past the outermost cloud, with a long taper and a denser inner reach.
    const radius = 8 + 60 * random() ** 1.25
    const turn = Math.log(radius / FIRST_RADIUS) / GROWTH
    const braid = Math.floor(random() * 5)
    const phase = braid * 2.4 + turn * 3.2 + 0.42 * Math.sin(7 * turn + braid)
    const width = Math.min(1.5, radius / FIRST_RADIUS)
    const spread = width * (0.2 + 5.2 * random() ** 3)
    const drift = width * (0.7 + braid * 1.15 + 0.6 * Math.sin(4 * turn + braid))
    const across = Math.cos(phase) * drift + bell() * spread
    const lift = Math.sin(phase) * drift + bell() * spread
    strands.set(inArm(i % 2, radius, across, lift), 3 * i)
  }
  return strands
}

/**
 * One point per published gist in neighbourhood order. Only group membership and
 * its stable local index affect placement. There is no memory weight or age input.
 * All coordinates are interleaved xyz with +y up. Links address stars, never dust.
 */
export function flightLayout(groups: number, perGroup: number) {
  if (
    !Number.isSafeInteger(groups) ||
    !Number.isSafeInteger(perGroup) ||
    groups < 0 ||
    perGroup < 0 ||
    groups * perGroup > 65536
  )
    throw new RangeError('Flight layout requires whole counts and 16-bit star indices')

  const count = perGroup === 0 ? 0 : groups
  const centres = new Float32Array(count * 3)
  const positions = new Float32Array(count * perGroup * 3)
  const links = new Uint16Array(count * (perGroup - 1) * 2)
  const steps = Math.max(1, Math.ceil(count / 2) - 1)
  for (let group = 0; group < count; group++) {
    const t = Math.floor(group / 2) / steps
    const radius = FIRST_RADIUS * (LAST_RADIUS / FIRST_RADIUS) ** t
    centres.set(inArm(group % 2, radius), group * 3)
    cloud(positions, group, perGroup, radius)
    linkCloud(positions, links, group, perGroup)
  }
  return { positions, centres, links, strands: count ? dust() : new Float32Array() }
}
