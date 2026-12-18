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

/** A uniform grid over static points: cell key → the indices of the points in it. */
interface WebPointGrid {
  readonly cell: number
  readonly cells: ReadonlyMap<number, Int32Array>
}

// Pack signed cell coordinates into one exact JS integer. A hash can map
// opposite cells to the same bucket and add the same light more than once.
// Seventeen bits per axis easily cover the web's full reach.
const CELL_STRIDE = 2 ** 17
function cellKey(ix: number, iy: number, iz: number) {
  return (ix * CELL_STRIDE + iy) * CELL_STRIDE + iz
}

/** World units, approximately a lens strand's footprint. */
const LIGHT_GRID_CELL = 12
export function buildWebPointGrid(
  points: Float32Array,
  count: number,
  cell = LIGHT_GRID_CELL,
): WebPointGrid {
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
  return { cell, cells }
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
  const { cell, cells } = grid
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
    const tr = (lights.tints[l * 3] ?? 0) * litGain
    const tg = (lights.tints[l * 3 + 1] ?? 0) * litGain
    const tb = (lights.tints[l * 3 + 2] ?? 0) * litGain
    const r2 = radius * radius
    const x0 = Math.floor((lx - radius) / cell)
    const x1 = Math.floor((lx + radius) / cell)
    const y0 = Math.floor((ly - radius) / cell)
    const y1 = Math.floor((ly + radius) / cell)
    const z0 = Math.floor((lz - radius) / cell)
    const z1 = Math.floor((lz + radius) / cell)
    for (let ix = x0; ix <= x1; ix++)
      for (let iy = y0; iy <= y1; iy++)
        for (let iz = z0; iz <= z1; iz++) {
          const bucket = cells.get(cellKey(ix, iy, iz))
          if (!bucket) continue
          for (let n = 0; n < bucket.length; n++) {
            const i = bucket[n] as number
            if (i >= count) continue
            const dx = (points[i * 3] ?? 0) - lx
            const dy = (points[i * 3 + 1] ?? 0) - ly
            const dz = (points[i * 3 + 2] ?? 0) - lz
            const d2 = dx * dx + dy * dy + dz * dz
            if (d2 >= r2) continue
            const falloff = 1 - Math.sqrt(d2) / radius
            const w = falloff * falloff
            const offset = i * stride
            out[offset] = (out[offset] ?? 0) + (tr + litLift) * w
            out[offset + 1] = (out[offset + 1] ?? 0) + (tg + litLift) * w
            out[offset + 2] = (out[offset + 2] ?? 0) + (tb + litLift) * w
          }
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
