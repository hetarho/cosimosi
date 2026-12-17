import { VALUES } from '@cosimosi/config'
import { SEMANTIC_MAX_STAGE } from '@cosimosi/memory-logic'

import { gistStageOffset } from './gist-star-channels.ts'
import { seededRandom, type LatentField } from './latent-field.ts'

// The web is static background geometry (VIS-7). Each knot joins nearby knots along curved
// strands of dust. The strands get sparser between the two layers and beyond the lens.
// A shared seed fixes the lens knots before platform detail affects the outer reach. Live
// memory colours are applied at draw time, so a palette change leaves this geometry intact.

/** The per-platform detail budget: how finely a strand is strung and how far the web runs. */
export interface LatentWebDetail {
  /** World units between successive dust motes on a strand near the origin. */
  readonly moteSpacing: number
  /** Dust motes in one knot (plus its one glow). */
  readonly knotMotes: number
  /** Hairline segments a strand's curve is drawn with. */
  readonly strandSegments: number
  /** How far from the origin the web runs (x,y semi-axis of its oblate reach). */
  readonly reach: number
}

const { rendering } = VALUES

export const LATENT_WEB_DETAIL = {
  web: {
    moteSpacing: rendering.latentWebMoteSpacing,
    knotMotes: rendering.latentWebKnotMotes,
    strandSegments: rendering.latentWebStrandSegments,
    reach: rendering.latentWebReach,
  },
  mobile: {
    moteSpacing: rendering.latentWebMoteSpacingMobile,
    knotMotes: rendering.latentWebKnotMotesMobile,
    strandSegments: rendering.latentWebStrandSegmentsMobile,
    reach: rendering.latentWebReachMobile,
  },
} as const satisfies Record<string, LatentWebDetail>

export interface LatentWebParams {
  /** Reuse force_sim.seed so web and mobile generate the identical, reproducible web. */
  readonly seed: number
  /** Hippocampus z-band from force_sim. */
  readonly zMin: number
  readonly zMax: number
  /** World radius of the lens's x,y disc. */
  readonly lensRadius: number
  /** The z-band the risen gists occupy: the lens band lifted by the stage offsets' range. */
  readonly sheetZMin: number
  readonly sheetZMax: number
  /** World z the outer reach is centred on; the universe's is the origin. A bench may sink it. */
  readonly reachCenterZ?: number
  readonly detail: LatentWebDetail
}

export interface LatentWebMotes {
  /** Interleaved xyz (stride 3), length count*3. */
  readonly positions: Float32Array
  /** World radius per mote. */
  readonly sizes: Float32Array
  /** 0 = a hard dust grain, 1 = a knot's soft glow. */
  readonly softness: Float32Array
  /** Per-mote 0..1 seed the twinkle is drawn from (golden-ratio spread, identical on every platform). */
  readonly seeds: Float32Array
  /** Static dimming with distance from the origin, 0..1. */
  readonly dims: Float32Array
  readonly count: number
}

export interface LatentWebHairline {
  /** Per segment: ax ay az bx by bz (stride 6). */
  readonly segments: Float32Array
  /** Segment midpoints, interleaved xyz (stride 3) — what the lighting pass measures against. */
  readonly midpoints: Float32Array
  /** Static dimming per segment, 0..1. */
  readonly dims: Float32Array
  /**
   * Where each segment runs along its strand, 0 at one knot to 1 at the other (stride 2: at a, at
   * b). The ribbon fades toward 0 and 1, so a strand ends inside its knots rather than on a square.
   */
  readonly spans: Float32Array
  readonly count: number
}

export interface LatentWeb {
  /** Every hub, interleaved xyz; the lens hubs come first. */
  readonly hubs: Float32Array
  readonly hubCount: number
  /**
   * The hubs inside the lens, as the field the awaken draws from: a new neuron wakes one of these
   * knots and the flare lands on it (VIS-34). A copy of the prefix of `hubs`.
   */
  readonly knots: LatentField
  /** Strand endpoints as hub indices, [a0, b0, a1, b1, …]. */
  readonly strands: Uint32Array
  readonly strandCount: number
  readonly motes: LatentWebMotes
  readonly hairline: LatentWebHairline
  /**
   * Where the knots' motes sit in `motes`: the strands' dust comes first, then every hub in order as
   * `knotMoteStride` motes — its dust ball, then its one glow last. Knot h's glow is mote
   * `knotMoteFirst + h × knotMoteStride + knotMoteStride − 1`.
   */
  readonly knotMoteFirst: number
  readonly knotMoteStride: number
}

/** Hub spacing inside the lens, world units. */
export const LENS_HUB_SPACING = 13
/** Hub spacing in the sheet at gist height. */
export const SHEET_HUB_SPACING = 15
/**
 * Hub spacing in the bridge — the column between the lens and the sheet that neither oblate fills.
 * Sparser than either store, so the gap reads as a weave between a lit floor and a lit ceiling rather
 * than as a third store; without it the two tapering oblates leave a ring-shaped void between them.
 */
export const BRIDGE_HUB_SPACING = 17
/** Hub spacing outside: base plus gain × distance from the origin. */
export const OUTER_HUB_SPACING_BASE = 23
export const OUTER_HUB_SPACING_GAIN = 0.13
/** The outer reach is an oblate volume: its z semi-axis is this share of its x,y reach. */
const REACH_Z_SCALE = 0.6
/** The sheet's disc is wider than the lens so a gist near the rim still sits inside it. */
const SHEET_RADIUS_SCALE = 1.1
/** How far a strand's control point bows off its chord, as a share of the chord length. */
const STRAND_CURVE = 0.14
/** Lateral spread of a strand's dust around its curve, world units (tight: it reads as a fibre). */
const STRAND_SPREAD = 0.45
/** Dust size law: a steep power law from this floor; the rare large grain caps here. */
const MOTE_SIZE_MIN = 0.1
const MOTE_SIZE_MAX = 0.6
const MOTE_SIZE_STEEPNESS = 2.4
/** A knot's dust ball radius and the radius of its soft glow at lens spacing; both grow with spacing. */
const KNOT_RADIUS = 1.4
const KNOT_GLOW_SIZE = 3
/** Distance from the origin at which the web has dimmed to half. */
export const LATENT_WEB_FADE_RADIUS = 150
/** The web rolls off to nothing over the last share of its reach, so it has no edge to find. */
export const LATENT_WEB_EDGE_START = 0.72
/**
 * What is left of a knot once a neuron woke from it: its glow is spent (0) and its dust ball thins to
 * this share, so the junction stays a junction and never reads as a second cell-star (VIS-31).
 */
export const LATENT_WEB_SPENT_KNOT_DUST = 0.3
/** Strands further out are strung more sparsely: spacing grows by this share of the fade distance. */
const STRAND_SPARSITY_GAIN = 1.5
/** The most dust one strand carries, so a long outer strand stays a thread rather than a cloud. */
const STRAND_MOTE_CAP = 48
/** Nearest neighbours considered as strand candidates; the Gabriel test is exact within them. */
const NEIGHBOUR_CANDIDATES = 10
/** Consecutive rejected darts before a region is called full. */
const REJECTIONS_TO_FILL = 600
/** Spatial hash cell for the dart throwing; neighbourhood radius rounds up in these. */
const HASH_CELL = 24
const GOLDEN = 0.618033988749895

const EMPTY_FIELD: LatentField = { positions: new Float32Array(0), count: 0 }

/**
 * The universe's own web: seeded from `force_sim.seed`, the lens the force layout fills, and the
 * sheet every gist can rise into — the lens band lifted by the lowest and the highest stage offset.
 */
export function universeLatentWebParams(detail: LatentWebDetail): LatentWebParams {
  const { forceSim } = VALUES
  return {
    seed: forceSim.seed,
    zMin: forceSim.hippocampusZMin,
    zMax: forceSim.hippocampusZMax,
    lensRadius: rendering.latentFieldRadius,
    sheetZMin: forceSim.hippocampusZMin + gistStageOffset(1),
    sheetZMax: forceSim.hippocampusZMax + gistStageOffset(SEMANTIC_MAX_STAGE),
    detail,
  }
}

/**
 * Assign the geometry once at mount. The frame loop reads these buffers without resampling.
 */
export function generateLatentWeb(params: LatentWebParams): LatentWeb {
  const random = seededRandom(params.seed)
  const hubs = sampleHubs(params, random)
  const strands = gabrielStrands(hubs.positions, hubs.count)
  const motes = stringMotes(hubs.positions, strands, params, random)
  const hairline = traceHairline(hubs.positions, strands, params)
  const knots: LatentField =
    hubs.lensCount > 0
      ? { positions: hubs.positions.slice(0, hubs.lensCount * 3), count: hubs.lensCount }
      : EMPTY_FIELD
  const knotMoteStride = params.detail.knotMotes + 1
  return {
    hubs: hubs.positions,
    hubCount: hubs.count,
    knots,
    strands: strands.pairs,
    strandCount: strands.count,
    motes,
    hairline,
    knotMoteFirst: motes.count - hubs.count * knotMoteStride,
    knotMoteStride,
  }
}

/**
 * The per-mote multiplier the spent knots leave on the dust: 1 everywhere, except that a knot a neuron
 * has woken from (its index in `knots`, as the awaken consumed it) has no glow and a thinned ball.
 * Written into `out` (length ≥ motes.count) so a caller can reuse one array; returns it.
 */
export function latentWebSpentMask(
  web: LatentWeb,
  consumed: ReadonlySet<number>,
  out: Float32Array = new Float32Array(web.motes.count),
): Float32Array {
  out.fill(1, 0, web.motes.count)
  const { knotMoteFirst, knotMoteStride } = web
  for (const knot of consumed) {
    if (!Number.isInteger(knot) || knot < 0 || knot >= web.knots.count) continue
    const first = knotMoteFirst + knot * knotMoteStride
    const glow = first + knotMoteStride - 1
    if (glow >= web.motes.count) continue
    for (let m = first; m < glow; m++) out[m] = LATENT_WEB_SPENT_KNOT_DUST
    out[glow] = 0
  }
  return out
}

/** Hub spacing grows beyond the lens, sheet and bridge. */
export function hubSpacingAt(x: number, y: number, z: number, params: LatentWebParams): number {
  if (insideLens(x, y, z, params)) return LENS_HUB_SPACING
  if (insideSheet(x, y, z, params)) return SHEET_HUB_SPACING
  if (insideBridge(x, y, z, params)) return BRIDGE_HUB_SPACING
  return OUTER_HUB_SPACING_BASE + OUTER_HUB_SPACING_GAIN * Math.hypot(x, y, z)
}

/**
 * The static dimming of the web with distance from the origin: half at the fade radius, and — given
 * the web's reach — rolled off to nothing over its last share, so the tissue thins into the dark
 * instead of stopping at a rim.
 */
export function latentWebDim(
  x: number,
  y: number,
  z: number,
  reach: number = Number.POSITIVE_INFINITY,
  reachCenterZ = 0,
): number {
  const d2 = x * x + y * y + z * z
  const fade = 1 / (1 + d2 / (LATENT_WEB_FADE_RADIUS * LATENT_WEB_FADE_RADIUS))
  if (!Number.isFinite(reach)) return fade
  const edge = Math.hypot(Math.hypot(x, y), (z - reachCenterZ) / REACH_Z_SCALE) / reach
  const t = Math.min(1, Math.max(0, (edge - LATENT_WEB_EDGE_START) / (1 - LATENT_WEB_EDGE_START)))
  return fade * (1 - t * t * (3 - 2 * t))
}

// The lens is an oblate ellipsoid: the disc of `lensRadius` whose z
// allowance tapers to nothing at the rim.
function insideLens(x: number, y: number, z: number, { zMin, zMax, lensRadius }: LatentWebParams) {
  return insideOblate(x, y, z, lensRadius, (zMin + zMax) / 2, (zMax - zMin) / 2)
}

function insideSheet(
  x: number,
  y: number,
  z: number,
  { sheetZMin, sheetZMax, lensRadius }: LatentWebParams,
) {
  return insideOblate(
    x,
    y,
    z,
    lensRadius * SHEET_RADIUS_SCALE,
    (sheetZMin + sheetZMax) / 2,
    (sheetZMax - sheetZMin) / 2,
  )
}

// The bridge: the sheet's column from the lens's midplane up to the sheet's, less the two oblates. A
// bench whose sheet is not above its lens has none.
function insideBridge(x: number, y: number, z: number, params: LatentWebParams) {
  const { zMin, zMax, sheetZMin, sheetZMax, lensRadius } = params
  const lensMid = (zMin + zMax) / 2
  const sheetMid = (sheetZMin + sheetZMax) / 2
  if (sheetMid <= lensMid || z < lensMid || z > sheetMid) return false
  const radius = lensRadius * SHEET_RADIUS_SCALE
  if (x * x + y * y > radius * radius) return false
  return !insideLens(x, y, z, params) && !insideSheet(x, y, z, params)
}

function insideOblate(
  x: number,
  y: number,
  z: number,
  radius: number,
  midZ: number,
  halfSpan: number,
) {
  if (radius <= 0 || halfSpan <= 0) return false
  const r = (x * x + y * y) / (radius * radius)
  const h = ((z - midZ) * (z - midZ)) / (halfSpan * halfSpan)
  return r + h <= 1
}

function insideReach(x: number, y: number, z: number, reach: number, centerZ: number) {
  return insideOblate(x, y, z, reach, centerZ, reach * REACH_Z_SCALE)
}

interface Hubs {
  readonly positions: Float32Array
  readonly count: number
  /** How many of the leading hubs sit inside the lens. */
  readonly lensCount: number
}

// Variable-spacing dart throwing over a spatial hash: a dart lands if no accepted hub sits nearer than
// the mean of the two spacings. Regions are filled in order — lens, sheet, bridge, outer — so the lens
// hubs are the head of the array and the awaken pool is a prefix rather than a lookup.
function sampleHubs(params: LatentWebParams, random: () => number): Hubs {
  const { zMin, zMax, lensRadius, sheetZMin, sheetZMax, detail } = params
  const reachCenterZ = params.reachCenterZ ?? 0
  const hubs: number[] = []
  const spacings: number[] = []
  const cells = new Map<number, number[]>()

  const tryPlace = (x: number, y: number, z: number): boolean => {
    const spacing = hubSpacingAt(x, y, z, params)
    const reachCells = Math.ceil(spacing / HASH_CELL)
    const cx = Math.floor(x / HASH_CELL)
    const cy = Math.floor(y / HASH_CELL)
    const cz = Math.floor(z / HASH_CELL)
    for (let ix = cx - reachCells; ix <= cx + reachCells; ix++)
      for (let iy = cy - reachCells; iy <= cy + reachCells; iy++)
        for (let iz = cz - reachCells; iz <= cz + reachCells; iz++) {
          const bucket = cells.get(hashCell(ix, iy, iz))
          if (!bucket) continue
          for (const other of bucket) {
            const dx = x - (hubs[other * 3] as number)
            const dy = y - (hubs[other * 3 + 1] as number)
            const dz = z - (hubs[other * 3 + 2] as number)
            const limit = (spacing + (spacings[other] as number)) / 2
            if (dx * dx + dy * dy + dz * dz < limit * limit) return false
          }
        }
    const index = spacings.length
    hubs.push(x, y, z)
    spacings.push(spacing)
    const key = hashCell(cx, cy, cz)
    const bucket = cells.get(key)
    if (bucket) bucket.push(index)
    else cells.set(key, [index])
    return true
  }

  const fill = (dart: () => readonly [number, number, number] | null) => {
    let rejected = 0
    while (rejected < REJECTIONS_TO_FILL) {
      const candidate = dart()
      if (candidate && tryPlace(candidate[0], candidate[1], candidate[2])) rejected = 0
      else rejected++
    }
  }

  // Both layers use an area-uniform disc with the z allowance tapering at the rim.
  const fillLayer = (radius: number, mid: number, half: number) =>
    fill(() => {
      const angle = random() * Math.PI * 2
      const rNorm = Math.sqrt(random())
      const zHalf = half * Math.sqrt(Math.max(0, 1 - rNorm * rNorm))
      return [
        Math.cos(angle) * rNorm * radius,
        Math.sin(angle) * rNorm * radius,
        mid + (random() * 2 - 1) * zHalf,
      ]
    })

  const lensMid = (zMin + zMax) / 2
  fillLayer(lensRadius, lensMid, (zMax - zMin) / 2)
  const lensCount = spacings.length

  const sheetMid = (sheetZMin + sheetZMax) / 2
  const sheetRadius = lensRadius * SHEET_RADIUS_SCALE
  fillLayer(sheetRadius, sheetMid, (sheetZMax - sheetZMin) / 2)

  // Bridge: the column between the two, at its own sparser spacing.
  if (sheetMid > lensMid) {
    fill(() => {
      const angle = random() * Math.PI * 2
      const rNorm = Math.sqrt(random())
      const x = Math.cos(angle) * rNorm * sheetRadius
      const y = Math.sin(angle) * rNorm * sheetRadius
      const z = lensMid + random() * (sheetMid - lensMid)
      return insideBridge(x, y, z, params) ? [x, y, z] : null
    })
  }

  // Outer: the oblate reach, with darts thrown more often where the spacing asks for more hubs —
  // radius drawn from a table of the wanted density (shell area over spacing³) so the far shells,
  // which want few hubs, do not burn the dart budget before the near ones are full.
  const radiusTable = outerRadiusTable(detail.reach)
  fill(() => {
    const d = sampleTable(radiusTable, random())
    // Uniform direction, then squashed into the oblate reach.
    const u = random() * 2 - 1
    const angle = random() * Math.PI * 2
    const s = Math.sqrt(1 - u * u)
    const x = d * s * Math.cos(angle)
    const y = d * s * Math.sin(angle)
    const z = reachCenterZ + d * u * REACH_Z_SCALE
    if (insideLens(x, y, z, params) || insideSheet(x, y, z, params)) return null
    if (insideBridge(x, y, z, params)) return null
    if (!insideReach(x, y, z, detail.reach, reachCenterZ)) return null
    return [x, y, z]
  })

  return { positions: Float32Array.from(hubs), count: spacings.length, lensCount }
}

function hashCell(ix: number, iy: number, iz: number) {
  // Three large primes folded into one integer key; collisions only cost a wasted distance check.
  return (ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791)
}

/** Cumulative weight over radius shells, weight = shell area / spacing³. */
function outerRadiusTable(reach: number): { radii: Float32Array; cumulative: Float32Array } {
  const steps = 64
  const radii = new Float32Array(steps + 1)
  const cumulative = new Float32Array(steps + 1)
  let total = 0
  for (let i = 0; i <= steps; i++) {
    const d = (reach * i) / steps
    radii[i] = d
    const spacing = OUTER_HUB_SPACING_BASE + OUTER_HUB_SPACING_GAIN * d
    total += (d * d) / (spacing * spacing * spacing)
    cumulative[i] = total
  }
  for (let i = 0; i <= steps; i++) cumulative[i] = (cumulative[i] as number) / total
  return { radii, cumulative }
}

function sampleTable(table: { radii: Float32Array; cumulative: Float32Array }, u: number) {
  const { radii, cumulative } = table
  let lo = 0
  let hi = cumulative.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if ((cumulative[mid] as number) < u) lo = mid + 1
    else hi = mid
  }
  const upper = radii[lo] as number
  if (lo === 0) return upper * u
  const lower = radii[lo - 1] as number
  const c0 = cumulative[lo - 1] as number
  const c1 = cumulative[lo] as number
  const t = c1 > c0 ? (u - c0) / (c1 - c0) : 0
  return lower + (upper - lower) * t
}

interface Strands {
  readonly pairs: Uint32Array
  readonly count: number
}

// The Gabriel graph over the hubs, restricted to each hub's nearest candidates. The restriction keeps
// the test exact: any hub inside the diametral sphere of (i, j) is nearer to i than j is, so when j is
// among i's nearest the intruder is too — and the few true Gabriel edges beyond the candidate ring
// would only have been the longest ones.
function gabrielStrands(hubs: Float32Array, count: number): Strands {
  const k = Math.min(NEIGHBOUR_CANDIDATES, Math.max(0, count - 1))
  const nearest = new Int32Array(count * Math.max(1, k)).fill(-1)
  const nearestDistance = new Float32Array(count * Math.max(1, k)).fill(Number.POSITIVE_INFINITY)
  for (let i = 0; i < count; i++) {
    const base = i * k
    const xi = hubs[i * 3] as number
    const yi = hubs[i * 3 + 1] as number
    const zi = hubs[i * 3 + 2] as number
    for (let j = 0; j < count; j++) {
      if (j === i) continue
      const dx = (hubs[j * 3] as number) - xi
      const dy = (hubs[j * 3 + 1] as number) - yi
      const dz = (hubs[j * 3 + 2] as number) - zi
      const d2 = dx * dx + dy * dy + dz * dz
      if (d2 >= (nearestDistance[base + k - 1] as number)) continue
      // Insertion into the sorted ring.
      let slot = k - 1
      while (slot > 0 && (nearestDistance[base + slot - 1] as number) > d2) {
        nearestDistance[base + slot] = nearestDistance[base + slot - 1] as number
        nearest[base + slot] = nearest[base + slot - 1] as number
        slot--
      }
      nearestDistance[base + slot] = d2
      nearest[base + slot] = j
    }
  }

  const pairs: number[] = []
  const seen = new Set<number>()
  for (let i = 0; i < count; i++) {
    const base = i * k
    for (let n = 0; n < k; n++) {
      const j = nearest[base + n] as number
      if (j < 0) break
      const key = i < j ? i * count + j : j * count + i
      if (seen.has(key)) continue
      seen.add(key)
      const d2 = nearestDistance[base + n] as number
      const mx = ((hubs[i * 3] as number) + (hubs[j * 3] as number)) / 2
      const my = ((hubs[i * 3 + 1] as number) + (hubs[j * 3 + 1] as number)) / 2
      const mz = ((hubs[i * 3 + 2] as number) + (hubs[j * 3 + 2] as number)) / 2
      const r2 = d2 / 4
      let empty = true
      for (let m = 0; m < n && empty; m++) {
        const other = nearest[base + m] as number
        const dx = (hubs[other * 3] as number) - mx
        const dy = (hubs[other * 3 + 1] as number) - my
        const dz = (hubs[other * 3 + 2] as number) - mz
        if (dx * dx + dy * dy + dz * dz < r2) empty = false
      }
      if (empty) pairs.push(i, j)
    }
  }
  return { pairs: Uint32Array.from(pairs), count: pairs.length / 2 }
}

/** A strand's curve: the chord bowed by a seeded control point perpendicular to it. */
interface StrandCurve {
  readonly ax: number
  readonly ay: number
  readonly az: number
  readonly cx: number
  readonly cy: number
  readonly cz: number
  readonly bx: number
  readonly by: number
  readonly bz: number
  /** Unit vectors across the chord, for the dust's lateral spread. */
  readonly ux: number
  readonly uy: number
  readonly uz: number
  readonly vx: number
  readonly vy: number
  readonly vz: number
  readonly length: number
}

// The bow of strand s is drawn from its own hash of the endpoint indices, not from the shared stream,
// so the same strand bows the same way whatever order the strands were found in.
function strandCurve(hubs: Float32Array, a: number, b: number): StrandCurve {
  const ax = hubs[a * 3] as number
  const ay = hubs[a * 3 + 1] as number
  const az = hubs[a * 3 + 2] as number
  const bx = hubs[b * 3] as number
  const by = hubs[b * 3 + 1] as number
  const bz = hubs[b * 3 + 2] as number
  const dx = bx - ax
  const dy = by - ay
  const dz = bz - az
  const length = Math.hypot(dx, dy, dz)
  const inv = length > 0 ? 1 / length : 0
  const tx = dx * inv
  const ty = dy * inv
  const tz = dz * inv
  // A seeded direction off the chord, then the two orthonormal across-vectors.
  const h1 = hash(a * 7919 + b * 104729 + 1)
  const h2 = hash(a * 7919 + b * 104729 + 2)
  const h3 = hash(a * 7919 + b * 104729 + 3)
  let ux = h1 * 2 - 1
  let uy = h2 * 2 - 1
  let uz = h3 * 2 - 1
  const along = ux * tx + uy * ty + uz * tz
  ux -= along * tx
  uy -= along * ty
  uz -= along * tz
  let un = Math.hypot(ux, uy, uz)
  if (un < 1e-6) {
    // The seed landed on the chord: fall back to any perpendicular.
    ux = -ty
    uy = tx
    uz = 0
    un = Math.hypot(ux, uy, uz)
    if (un < 1e-6) {
      ux = 0
      uy = -tz
      uz = ty
      un = Math.hypot(ux, uy, uz)
    }
  }
  ux /= un
  uy /= un
  uz /= un
  const vx = ty * uz - tz * uy
  const vy = tz * ux - tx * uz
  const vz = tx * uy - ty * ux
  const bow = length * STRAND_CURVE * (0.4 + 0.6 * hash(a * 7919 + b * 104729 + 4))
  return {
    ax,
    ay,
    az,
    cx: (ax + bx) / 2 + ux * bow,
    cy: (ay + by) / 2 + uy * bow,
    cz: (az + bz) / 2 + uz * bow,
    bx,
    by,
    bz,
    ux,
    uy,
    uz,
    vx,
    vy,
    vz,
    length,
  }
}

function hash(n: number): number {
  const s = Math.sin(n * 12.9898) * 43758.5453
  return s - Math.floor(s)
}

function bezier(curve: StrandCurve, t: number, out: Float32Array, offset: number) {
  const s = 1 - t
  const w0 = s * s
  const w1 = 2 * s * t
  const w2 = t * t
  out[offset] = w0 * curve.ax + w1 * curve.cx + w2 * curve.bx
  out[offset + 1] = w0 * curve.ay + w1 * curve.cy + w2 * curve.by
  out[offset + 2] = w0 * curve.az + w1 * curve.cz + w2 * curve.bz
}

/** The dust size law: most grains at the floor, a steep tail to the cap. */
function moteSize(u: number): number {
  return Math.min(MOTE_SIZE_MAX, MOTE_SIZE_MIN * Math.pow(1 - 0.985 * u, -1 / MOTE_SIZE_STEEPNESS))
}

/** A roughly bell-shaped draw in [-1.5, 1.5]: three uniforms, centred. */
function bell(random: () => number): number {
  return random() + random() + random() - 1.5
}

function stringMotes(
  hubs: Float32Array,
  strands: Strands,
  params: LatentWebParams,
  random: () => number,
): LatentWebMotes {
  const { detail } = params
  const positions: number[] = []
  const sizes: number[] = []
  const softness: number[] = []
  const dims: number[] = []
  const point = new Float32Array(3)

  const push = (x: number, y: number, z: number, size: number, soft: number) => {
    positions.push(x, y, z)
    sizes.push(size)
    softness.push(soft)
    dims.push(latentWebDim(x, y, z, detail.reach, params.reachCenterZ ?? 0))
  }

  // Dust along every strand: stratified along the curve with jitter, a tight bell across it.
  for (let s = 0; s < strands.count; s++) {
    const curve = strandCurve(
      hubs,
      strands.pairs[s * 2] as number,
      strands.pairs[s * 2 + 1] as number,
    )
    const midDistance = Math.hypot(
      (curve.ax + curve.bx) / 2,
      (curve.ay + curve.by) / 2,
      (curve.az + curve.bz) / 2,
    )
    const spacing =
      detail.moteSpacing * (1 + (STRAND_SPARSITY_GAIN * midDistance) / LATENT_WEB_FADE_RADIUS)
    const count = Math.max(2, Math.min(STRAND_MOTE_CAP, Math.round(curve.length / spacing)))
    for (let m = 0; m < count; m++) {
      const t = (m + 0.2 + 0.6 * random()) / count
      bezier(curve, t, point, 0)
      const across = bell(random) * STRAND_SPREAD
      const up = bell(random) * STRAND_SPREAD
      push(
        (point[0] as number) + curve.ux * across + curve.vx * up,
        (point[1] as number) + curve.uy * across + curve.vy * up,
        (point[2] as number) + curve.uz * across + curve.vz * up,
        moteSize(random()),
        0,
      )
    }
  }

  // Every knot: a small ball of dust around one soft glow, both growing with the local spacing so a
  // far knot stays a knot at the size its strands are drawn.
  for (let h = 0; h < hubs.length / 3; h++) {
    const x = hubs[h * 3] as number
    const y = hubs[h * 3 + 1] as number
    const z = hubs[h * 3 + 2] as number
    const grow = Math.min(2.2, Math.sqrt(hubSpacingAt(x, y, z, params) / LENS_HUB_SPACING))
    for (let m = 0; m < detail.knotMotes; m++) {
      const radius = KNOT_RADIUS * grow * Math.cbrt(random())
      const u = random() * 2 - 1
      const angle = random() * Math.PI * 2
      const ring = Math.sqrt(1 - u * u)
      push(
        x + radius * ring * Math.cos(angle),
        y + radius * ring * Math.sin(angle),
        z + radius * u,
        moteSize(random()) * 1.3,
        0,
      )
    }
    push(x, y, z, KNOT_GLOW_SIZE * grow, 1)
  }

  const count = sizes.length
  const seeds = new Float32Array(count)
  for (let i = 0; i < count; i++) seeds[i] = (i * GOLDEN) % 1
  return {
    positions: Float32Array.from(positions),
    sizes: Float32Array.from(sizes),
    softness: Float32Array.from(softness),
    seeds,
    dims: Float32Array.from(dims),
    count,
  }
}

function traceHairline(
  hubs: Float32Array,
  strands: Strands,
  params: LatentWebParams,
): LatentWebHairline {
  const per = Math.max(1, Math.trunc(params.detail.strandSegments))
  const count = strands.count * per
  const segments = new Float32Array(count * 6)
  const midpoints = new Float32Array(count * 3)
  const dims = new Float32Array(count)
  const spans = new Float32Array(count * 2)
  const point = new Float32Array(3)
  let segment = 0
  for (let s = 0; s < strands.count; s++) {
    const curve = strandCurve(
      hubs,
      strands.pairs[s * 2] as number,
      strands.pairs[s * 2 + 1] as number,
    )
    bezier(curve, 0, point, 0)
    let px = point[0] as number
    let py = point[1] as number
    let pz = point[2] as number
    for (let k = 1; k <= per; k++) {
      bezier(curve, k / per, point, 0)
      const qx = point[0] as number
      const qy = point[1] as number
      const qz = point[2] as number
      segments.set([px, py, pz, qx, qy, qz], segment * 6)
      const mx = (px + qx) / 2
      const my = (py + qy) / 2
      const mz = (pz + qz) / 2
      midpoints.set([mx, my, mz], segment * 3)
      dims[segment] = latentWebDim(mx, my, mz, params.detail.reach, params.reachCenterZ ?? 0)
      spans[segment * 2] = (k - 1) / per
      spans[segment * 2 + 1] = k / per
      segment++
      px = qx
      py = qy
      pz = qz
    }
  }
  return { segments, midpoints, dims, spans, count }
}
