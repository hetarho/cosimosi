// The sky's noise on plain numbers: a port of the MaterialX noise three's TSL compiles
// (`mx_perlin_noise_float`, `mx_fractal_noise_float`, `mx_worley_noise_vec2` with three's default
// metric), so a recipe's structure can be sampled in a unit test without a GPU (VIS-53). The hash is
// Jenkins' lookup3 on uint32, exactly as the shader computes it, so a CPU sample and a fragment agree
// up to float precision. Mirrors `shader-art/noise.ts` call for call: `gnoiseOf` ↔ `gnoise`,
// `fbmOf` ↔ `fbm`, `worleyOf` ↔ `worley`.

export type Vec3 = readonly [number, number, number]

function rotl32(x: number, k: number): number {
  return ((x << k) | (x >>> (32 - k))) >>> 0
}

function bjfinal(a0: number, b0: number, c0: number): number {
  let a = a0 >>> 0
  let b = b0 >>> 0
  let c = c0 >>> 0
  c = ((c ^ b) - rotl32(b, 14)) >>> 0
  a = ((a ^ c) - rotl32(c, 11)) >>> 0
  b = ((b ^ a) - rotl32(a, 25)) >>> 0
  c = ((c ^ b) - rotl32(b, 16)) >>> 0
  a = ((a ^ c) - rotl32(c, 4)) >>> 0
  b = ((b ^ a) - rotl32(a, 14)) >>> 0
  c = ((c ^ b) - rotl32(b, 24)) >>> 0
  return c
}

function bjmix(a0: number, b0: number, c0: number): [number, number, number] {
  let a = a0 >>> 0
  let b = b0 >>> 0
  let c = c0 >>> 0
  a = ((a - c) >>> 0) ^ rotl32(c, 4)
  c = (c + b) >>> 0
  b = ((b - a) >>> 0) ^ rotl32(a, 6)
  a = (a + c) >>> 0
  c = ((c - b) >>> 0) ^ rotl32(b, 8)
  b = (b + a) >>> 0
  a = ((a - c) >>> 0) ^ rotl32(c, 16)
  c = (c + b) >>> 0
  b = ((b - a) >>> 0) ^ rotl32(a, 19)
  a = (a + c) >>> 0
  c = ((c - b) >>> 0) ^ rotl32(b, 4)
  b = (b + a) >>> 0
  return [a >>> 0, b >>> 0, c >>> 0]
}

function seed(len: number): number {
  return (0xdeadbeef + (len << 2) + 13) >>> 0
}

export function hash3(x: number, y: number, z: number): number {
  const s = seed(3)
  return bjfinal(s + (x >>> 0), s + (y >>> 0), s + (z >>> 0))
}

function hash4(x: number, y: number, z: number, xx: number): number {
  const s = seed(4)
  const [a, b, c] = bjmix(s + (x >>> 0), s + (y >>> 0), s + (z >>> 0))
  return bjfinal(a + (xx >>> 0), b, c)
}

function bitsTo01(bits: number): number {
  return bits / 0xffffffff
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10)
}

export function gradient(hash: number, x: number, y: number, z: number): number {
  const h = hash & 15
  const u = h < 8 ? x : y
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z
  return (h & 1 ? -u : u) + (h & 2 ? -v : v)
}

/** `gnoise` (MaterialX Perlin, ≈ [-1, 1]) on a plain point. */
export function gnoiseOf(p: Vec3): number {
  const X = Math.floor(p[0])
  const Y = Math.floor(p[1])
  const Z = Math.floor(p[2])
  const fx = p[0] - X
  const fy = p[1] - Y
  const fz = p[2] - Z
  const u = fade(fx)
  const v = fade(fy)
  const w = fade(fz)
  const g = (dx: number, dy: number, dz: number) =>
    gradient(hash3(X + dx, Y + dy, Z + dz), fx - dx, fy - dy, fz - dz)
  const lerp = (a: number, b: number, t: number) => a * (1 - t) + b * t
  const result = lerp(
    lerp(lerp(g(0, 0, 0), g(1, 0, 0), u), lerp(g(0, 1, 0), g(1, 1, 0), u), v),
    lerp(lerp(g(0, 0, 1), g(1, 0, 1), u), lerp(g(0, 1, 1), g(1, 1, 1), u), v),
    w,
  )
  return 0.982 * result
}

/** `fbm` on a plain point. */
export function fbmOf(p: Vec3, { octaves = 3, lacunarity = 2, gain = 0.5 } = {}): number {
  let result = 0
  let amplitude = 1
  let q: Vec3 = p
  for (let i = 0; i < octaves; i++) {
    result += amplitude * gnoiseOf(q)
    amplitude *= gain
    q = [q[0] * lacunarity, q[1] * lacunarity, q[2] * lacunarity]
  }
  return result
}

/** `fbm01` on a plain point. */
export function fbm01Of(p: Vec3, opts?: { octaves?: number; lacunarity?: number; gain?: number }) {
  return fbmOf(p, opts) * 0.5 + 0.5
}

/** `ridged` on a plain point. */
export function ridgedOf(p: Vec3, opts?: { octaves?: number; lacunarity?: number; gain?: number }) {
  return 1 - Math.abs(fbmOf(p, opts))
}

/** `worley` on a plain point: the two nearest SQUARED cell distances, as three's default metric
 *  leaves them. */
export function worleyOf(p: Vec3, jitter = 1): { f1: number; f2: number } {
  const X = Math.floor(p[0])
  const Y = Math.floor(p[1])
  const Z = Math.floor(p[2])
  const local: Vec3 = [p[0] - X, p[1] - Y, p[2] - Z]
  let f1 = 1e6
  let f2 = 1e6
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        const cx = x + X
        const cy = y + Y
        const cz = z + Z
        const ox = (bitsTo01(hash4(cx, cy, cz, 0)) - 0.5) * jitter + 0.5
        const oy = (bitsTo01(hash4(cx, cy, cz, 1)) - 0.5) * jitter + 0.5
        const oz = (bitsTo01(hash4(cx, cy, cz, 2)) - 0.5) * jitter + 0.5
        const dx = x + ox - local[0]
        const dy = y + oy - local[1]
        const dz = z + oz - local[2]
        const dist = dx * dx + dy * dy + dz * dz
        if (dist < f1) {
          f2 = f1
          f1 = dist
        } else if (dist < f2) {
          f2 = dist
        }
      }
    }
  }
  return { f1, f2 }
}

function smooth(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/** `cloudVolumeDensity` (`shader-art/volume.ts`) on a plain point. */
export function cloudVolumeDensityOf(p: Vec3): number {
  const broad = fbm01Of([p[0] * 0.78, p[1] * 0.78, p[2] * 0.78], { octaves: 2 })
  const folded = fbm01Of(
    [p[0] * 2.1 + broad * 1.3, p[1] * 2.1 + broad * 0.7, p[2] * 2.1 + broad * 1.7],
    { octaves: 2 },
  )
  const billow = smooth(0.28, 0.72, broad)
  const filament = (1 - Math.abs(folded * 2 - 1)) ** 5
  return billow * 0.72 + filament * 0.28
}

/** `volumeLayers` (`shader-art/volume.ts`) on a plain ray. */
export function volumeLayersOf(origin: Vec3, direction: Vec3, extent: number, dustScale = 1) {
  const DUST_SAMPLES = 2
  const DEPTH_SAMPLES = 5
  let radiance = 0
  let transmission = 1
  let nearTransmission = transmission
  let nearRadiance = radiance
  for (let step = 0; step < DEPTH_SAMPLES; step++) {
    const along = extent * ((step + 0.5) / DEPTH_SAMPLES)
    const point: Vec3 = [
      origin[0] + direction[0] * along,
      origin[1] + direction[1] * along,
      origin[2] + direction[2] * along,
    ]
    const scale = step < DUST_SAMPLES && dustScale !== 1 ? dustScale : 1
    const place: Vec3 = [point[0] * scale, point[1] * scale, point[2] * scale]
    const density = cloudVolumeDensityOf(place)
    const facingLight = gnoiseOf([place[0] - 0.65, place[1] + 0.4, place[2] + 0.8]) * 0.5 + 0.5
    const light = Math.max(density - facingLight, 0) * 2.4 + 0.72
    const extinction = density * 0.24
    radiance += transmission * extinction * light
    transmission *= 1 - extinction
    if (step + 1 === DUST_SAMPLES) {
      nearTransmission = transmission
      nearRadiance = radiance
    }
  }
  return {
    transmission: nearTransmission,
    distant: (radiance - nearRadiance) * 2.4,
    total: radiance * 2.4,
  }
}

function fract(x: number): number {
  return x - Math.floor(x)
}

/** `hash21` (`sky-node.ts`) on a plain 2D point. */
export function hash21Of(x: number, y: number): number {
  return fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453)
}

/** `valueNoise` (`sky-node.ts`) on a plain 2D point. */
export function valueNoiseOf(x: number, y: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - fx * 2)
  const uy = fy * fy * (3 - fy * 2)
  const a = hash21Of(ix, iy)
  const b = hash21Of(ix + 1, iy)
  const c = hash21Of(ix, iy + 1)
  const d = hash21Of(ix + 1, iy + 1)
  const x1 = a + (b - a) * ux
  const x2 = c + (d - c) * ux
  return x1 + (x2 - x1) * uy
}
