// A static spatial grid limits each moving light to nearby points.
// A lighting pass resets the base, accumulates those contributions and
// writes one colour per point or ribbon. Settled frames skip the pass.

/** The lights, as parallel arrays over `count` entries. */
export interface WebLights {
  readonly originIndex?: number
  readonly count: number
  /** Coordinate-buffer node index each light sits at (stride-3 units into the live buffer). */
  readonly nodeIndices: Int32Array
  /** A z lift added to the node's live position (a gist sits above its memory). */
  readonly lifts: Float32Array
  /** Light colour, linear RGB (stride 3). */
  readonly tints: Float32Array
  /** Reach in world units: a point this far from the light takes none of it. */
  readonly radii: Float32Array
}

export const NO_WEB_LIGHTS: WebLights = {
  count: 0,
  nodeIndices: new Int32Array(0),
  lifts: new Float32Array(0),
  tints: new Float32Array(0),
  radii: new Float32Array(0),
}

/**
 * A uniform grid over static points. Points whose cells fit one bounded box sit in a contiguous
 * index. Any other input keeps the sparse map: cell key → the indices of the points in it.
 */
interface WebPointGrid {
  readonly cell: number
  readonly dense: DenseWebPointCells | null
  /** Empty beside a dense index. */
  readonly cells: ReadonlyMap<number, Int32Array>
}

/**
 * Every cell of the points' bounding box, x outermost and z innermost. Cell c holds the points
 * `order[starts[c]]` up to `order[starts[c + 1]]`, in ascending order, so the z cells a light
 * reaches in one column are a single run of `order`.
 */
interface DenseWebPointCells {
  /** The box's lowest cell on each axis. */
  readonly minX: number
  readonly minY: number
  readonly minZ: number
  /** Cells along each axis. */
  readonly nx: number
  readonly ny: number
  readonly nz: number
  readonly starts: Int32Array
  readonly order: Int32Array
}

// Pack signed cell coordinates into one exact JS integer. A hash can map
// opposite cells to the same bucket and add the same light more than once.
// Seventeen bits per axis easily cover the web's full reach.
const CELL_STRIDE = 2 ** 17
function cellKey(ix: number, iy: number, iz: number) {
  return (ix * CELL_STRIDE + iy) * CELL_STRIDE + iz
}

/** The packed key is exact and unique for cell coordinates from -CELL_REACH up to CELL_REACH. */
const CELL_REACH = CELL_STRIDE / 2
/** The most cells a dense index spans: about half a megabyte of offsets. */
const DENSE_CELL_LIMIT = 131_072
const NO_CELLS: ReadonlyMap<number, Int32Array> = new Map()

/**
 * The dense index, or null where the sparse map must stay: a cell width that is not a positive
 * finite number, a point outside the packed key's exact range (a non-finite one included), or a
 * bounding box of more cells than the limit. Refusing costs one pass and allocates nothing.
 */
function buildDenseWebPointCells(
  points: Float32Array,
  count: number,
  cell: number,
): DenseWebPointCells | null {
  if (!(cell > 0 && cell < Number.POSITIVE_INFINITY)) return null
  let minX = CELL_REACH
  let minY = CELL_REACH
  let minZ = CELL_REACH
  let maxX = -CELL_REACH
  let maxY = -CELL_REACH
  let maxZ = -CELL_REACH
  let total = 0
  for (let i = 0; i < count; i++) {
    const ix = Math.floor((points[i * 3] ?? 0) / cell)
    const iy = Math.floor((points[i * 3 + 1] ?? 0) / cell)
    const iz = Math.floor((points[i * 3 + 2] ?? 0) / cell)
    // Written so that NaN fails too.
    const packs =
      ix >= -CELL_REACH &&
      ix < CELL_REACH &&
      iy >= -CELL_REACH &&
      iy < CELL_REACH &&
      iz >= -CELL_REACH &&
      iz < CELL_REACH
    if (!packs) return null
    if (ix < minX) minX = ix
    if (ix > maxX) maxX = ix
    if (iy < minY) minY = iy
    if (iy > maxY) maxY = iy
    if (iz < minZ) minZ = iz
    if (iz > maxZ) maxZ = iz
    total = i + 1
  }
  if (total === 0)
    return {
      minX: 0,
      minY: 0,
      minZ: 0,
      nx: 0,
      ny: 0,
      nz: 0,
      starts: new Int32Array(1),
      order: new Int32Array(0),
    }
  const nx = maxX - minX + 1
  const ny = maxY - minY + 1
  const nz = maxZ - minZ + 1
  const cellCount = nx * ny * nz
  if (cellCount > DENSE_CELL_LIMIT) return null
  // A counting sort by cell: count, turn the counts into each cell's end, then place the points
  // from the last to the first so each cell's run comes out ascending and `starts` ends as starts.
  const starts = new Int32Array(cellCount + 1)
  const cellOf = new Int32Array(total)
  for (let i = 0; i < total; i++) {
    const ix = Math.floor((points[i * 3] ?? 0) / cell)
    const iy = Math.floor((points[i * 3 + 1] ?? 0) / cell)
    const iz = Math.floor((points[i * 3 + 2] ?? 0) / cell)
    const c = ((ix - minX) * ny + (iy - minY)) * nz + (iz - minZ)
    cellOf[i] = c
    starts[c] = (starts[c] ?? 0) + 1
  }
  let end = 0
  for (let c = 0; c < cellCount; c++) {
    end += starts[c] ?? 0
    starts[c] = end
  }
  starts[cellCount] = total
  const order = new Int32Array(total)
  for (let i = total - 1; i >= 0; i--) {
    const c = cellOf[i] as number
    const at = (starts[c] as number) - 1
    starts[c] = at
    order[at] = i
  }
  return { minX, minY, minZ, nx, ny, nz, starts, order }
}

/** World units, approximately a lens strand's footprint. */
const LIGHT_GRID_CELL = 12
export function buildWebPointGrid(
  points: Float32Array,
  count: number,
  cell = LIGHT_GRID_CELL,
): WebPointGrid {
  const dense = buildDenseWebPointCells(points, count, cell)
  if (dense) return { cell, dense, cells: NO_CELLS }
  const lists = new Map<number, number[]>()
  for (let i = 0; i < count; i++) {
    const key = cellKey(
      Math.floor((points[i * 3] ?? 0) / cell),
      Math.floor((points[i * 3 + 1] ?? 0) / cell),
      Math.floor((points[i * 3 + 2] ?? 0) / cell),
    )
    const list = lists.get(key)
    if (list) list.push(i)
    else lists.set(key, [i])
  }
  const cells = new Map<number, Int32Array>()
  for (const [key, list] of lists) cells.set(key, Int32Array.from(list))
  return { cell, dense: null, cells }
}

interface HeldWebPointGrid {
  readonly points: Float32Array
  readonly count: number
  readonly grid: WebPointGrid
}

// The web is generated once and never mutated, and a layer remounts over the same web each time the
// outer scene returns. Held weakly by the web's own object, so a replaced web takes its grid along.
const heldGrids = new WeakMap<object, HeldWebPointGrid>()

/**
 * The default-cell grid over `owner`'s points, built once per owner. `owner` is the immutable
 * object the points belong to; nothing writes a grid after it is built, so every mount may share it.
 */
export function webPointGridOf(owner: object, points: Float32Array, count: number): WebPointGrid {
  const held = heldGrids.get(owner)
  if (held && held.points === points && held.count === count) return held.grid
  const grid = buildWebPointGrid(points, count)
  heldGrids.set(owner, { points, count, grid })
  return grid
}

interface ShadeWebPointsInput {
  readonly grid: WebPointGrid
  /** The points the grid was built over, interleaved xyz. */
  readonly points: Float32Array
  /** Static per-point multiplier (the web's own dimming with distance), or null for 1. */
  readonly dims: Float32Array | null
  /**
   * A second per-point multiplier the host may swap at run time (a knot a neuron has woken from goes
   * out), or null for 1. Applies to the lit part too: a masked-out point takes no light.
   */
  readonly mask: Float32Array | null
  readonly count: number
  /** The unlit colour, linear RGB. */
  readonly base: readonly [number, number, number]
  /** How much of a light's tint a point takes at the light's centre. */
  readonly litGain: number
  /** A neutral lift at the light's centre, so a lit point is brighter as well as tinted. */
  readonly litLift: number
  readonly lights: WebLights
  /** The live coordinate buffer the lights sit in. */
  readonly buffer: Float32Array | null
  /** How many consecutive output slots each point writes (a ribbon's four corners share one). */
  readonly repeat: number
  /** Output, linear RGB per slot: length >= count × repeat × 3. */
  readonly out: Float32Array
}

/** One light as the inner loop reads it: its place, its reach and its colour at the centre. */
interface WebLightSource {
  x: number
  y: number
  z: number
  radius: number
  r: number
  g: number
  b: number
}

/** Add one light to the points `list[from]` up to `list[to]` that sit inside its radius. */
function lightWebPoints(
  list: Int32Array,
  from: number,
  to: number,
  source: WebLightSource,
  points: Float32Array,
  count: number,
  stride: number,
  out: Float32Array,
): void {
  const { x, y, z, radius, r, g, b } = source
  const r2 = radius * radius
  for (let n = from; n < to; n++) {
    const i = list[n] as number
    if (i >= count) continue
    const dx = (points[i * 3] ?? 0) - x
    const dy = (points[i * 3 + 1] ?? 0) - y
    const dz = (points[i * 3 + 2] ?? 0) - z
    const d2 = dx * dx + dy * dy + dz * dz
    if (d2 >= r2) continue
    const falloff = 1 - Math.sqrt(d2) / radius
    const w = falloff * falloff
    const offset = i * stride
    out[offset] = (out[offset] ?? 0) + r * w
    out[offset + 1] = (out[offset + 1] ?? 0) + g * w
    out[offset + 2] = (out[offset + 2] ?? 0) + b * w
  }
}

/**
 * Write every point's colour: the dimmed base, plus each light's tint and lift falling off as
 * (1 - d/R)² to nothing at its radius. A light whose node has no live coordinate yet is skipped
 * rather than lighting the origin.
 */
export function shadeWebPoints({
  grid,
  points,
  dims,
  mask,
  count,
  base,
  litGain,
  litLift,
  lights,
  buffer,
  repeat,
  out,
}: ShadeWebPointsInput): void {
  const stride = repeat * 3
  // Accumulate once per point in its first slot, even for a four-corner ribbon.
  for (let i = 0; i < count; i++) {
    const dim = dims?.[i] ?? 1
    const offset = i * stride
    out[offset] = base[0] * dim
    out[offset + 1] = base[1] * dim
    out[offset + 2] = base[2] * dim
  }
  const { cell, dense, cells } = grid
  const source: WebLightSource = { x: 0, y: 0, z: 0, radius: 0, r: 0, g: 0, b: 0 }
  for (let l = 0; buffer && l < lights.count; l++) {
    const node = (lights.nodeIndices[l] ?? -1) * 3
    const centre = lights.originIndex === l
    if (!centre && (node < 0 || node + 2 >= buffer.length)) continue
    const radius = lights.radii[l] ?? 0
    if (radius <= 0) continue
    const lx = centre ? 0 : (buffer[node] ?? 0)
    const ly = centre ? 0 : (buffer[node + 1] ?? 0)
    const lz = centre ? 0 : (buffer[node + 2] ?? 0) + (lights.lifts[l] ?? 0)
    if (!Number.isFinite(lx) || !Number.isFinite(ly) || !Number.isFinite(lz)) continue
    source.x = lx
    source.y = ly
    source.z = lz
    source.radius = radius
    source.r = (lights.tints[l * 3] ?? 0) * litGain + litLift
    source.g = (lights.tints[l * 3 + 1] ?? 0) * litGain + litLift
    source.b = (lights.tints[l * 3 + 2] ?? 0) * litGain + litLift
    const x0 = Math.floor((lx - radius) / cell)
    const x1 = Math.floor((lx + radius) / cell)
    const y0 = Math.floor((ly - radius) / cell)
    const y1 = Math.floor((ly + radius) / cell)
    const z0 = Math.floor((lz - radius) / cell)
    const z1 = Math.floor((lz + radius) / cell)
    if (dense) {
      // No point sits outside the box, so the light's own box is cut to it. A bound that is not
      // a number fails the comparison and lights nothing, as it does on the sparse walk.
      const { minX, minY, minZ, nx, ny, nz, starts, order } = dense
      const xa = Math.max(x0, minX)
      const xb = Math.min(x1, minX + nx - 1)
      const ya = Math.max(y0, minY)
      const yb = Math.min(y1, minY + ny - 1)
      const za = Math.max(z0, minZ) - minZ
      const zb = Math.min(z1, minZ + nz - 1) - minZ
      if (!(xa <= xb && ya <= yb && za <= zb)) continue
      for (let ix = xa; ix <= xb; ix++)
        for (let iy = ya; iy <= yb; iy++) {
          const column = ((ix - minX) * ny + (iy - minY)) * nz
          const from = starts[column + za] as number
          const to = starts[column + zb + 1] as number
          lightWebPoints(order, from, to, source, points, count, stride, out)
        }
      continue
    }
    for (let ix = x0; ix <= x1; ix++)
      for (let iy = y0; iy <= y1; iy++)
        for (let iz = z0; iz <= z1; iz++) {
          const bucket = cells.get(cellKey(ix, iy, iz))
          if (bucket) lightWebPoints(bucket, 0, bucket.length, source, points, count, stride, out)
        }
  }
  // One white source at the point sets the ceiling (VIS-54). Scale all channels
  // together to retain the mixed hue. Apply the spent mask after capping so even
  // a dense cluster cannot brighten a spent knot back to full strength.
  const peakBase = Math.max(base[0], base[1], base[2])
  for (let i = 0; i < count; i++) {
    const offset = i * stride
    const r = out[offset] ?? 0
    const g = out[offset + 1] ?? 0
    const b = out[offset + 2] ?? 0
    const peak = Math.max(r, g, b)
    const ceiling = peakBase * (dims?.[i] ?? 1) + litGain + litLift
    const scale = (mask?.[i] ?? 1) * (peak > ceiling ? ceiling / peak : 1)
    for (let s = 0; s < repeat; s++) {
      out[offset + s * 3] = r * scale
      out[offset + s * 3 + 1] = g * scale
      out[offset + s * 3 + 2] = b * scale
    }
  }
}

/** Seconds between lighting passes while something is moving — the lit region may lag this much. */
export const WEB_LIGHT_INTERVAL_S = 0.25

/**
 * The low-rate schedule around `shadeWebPoints`: the first frame always shades; after that a pass runs
 * only when the lights, the buffer or its version moved, and at most once per interval. A new mask is
 * the one change that does not wait for the interval — it marks an instant (a knot handing off to its
 * neuron) and must land on that frame. Returns whether `out` was rewritten, so the caller flags the
 * upload only then.
 */
export function createWebLightingPass(
  shade: Omit<ShadeWebPointsInput, 'lights' | 'buffer' | 'mask'>,
) {
  // Keep the shading inputs between passes. A settled frame allocates nothing.
  const input = {
    ...shade,
    lights: NO_WEB_LIGHTS,
    buffer: null as Float32Array | null,
    mask: null as Float32Array | null,
  }
  let shaded = false
  let lastVersion = Number.NaN
  let elapsed = Number.POSITIVE_INFINITY
  return (
    lights: WebLights,
    buffer: Float32Array | null,
    version: number,
    delta: number,
    mask: Float32Array | null = null,
  ) => {
    elapsed += delta
    // With no buffer only the lights can change; an unversioned buffer may have moved in place.
    const sameVersion = buffer === null || lights.count === 0 || version === lastVersion
    const sameMask = mask === input.mask
    const same =
      shaded && lights === input.lights && buffer === input.buffer && sameVersion && sameMask
    if (same) return false
    if (shaded && sameMask && elapsed < WEB_LIGHT_INTERVAL_S) return false
    input.lights = lights
    input.buffer = buffer
    input.mask = mask
    shadeWebPoints(input)
    shaded = true
    lastVersion = version
    elapsed = 0
    return true
  }
}
