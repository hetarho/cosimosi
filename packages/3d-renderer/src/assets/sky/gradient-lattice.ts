import { Fn, float, int, ivec2, ivec3, select, textureLoad, uint, vec3 } from 'three/tsl'
import {
  DataTexture,
  RedIntegerFormat,
  UnsignedIntType,
  type Node,
  type Texture,
} from 'three/webgpu'

import { gnoise } from '../../shader-art/noise.ts'
import { asVec3Node } from '../../tsl.ts'
import { hash3 } from './sky-noise.ts'

// The frequently visited cells around the origin, in 8 × 8 tiles of 96 × 104 cells.
// Each R32UI texel packs the eight four-bit MaterialX corner choices for one cell.
// Only the integer indices are cached. Fractional offsets and weights remain per fragment.
const TILES = 8
const X = 96
const Y = 104
const Z = TILES * TILES
const WIDTH = TILES * X
const HEIGHT = TILES * Y
const X0 = -44
const Y0 = -52
const Z0 = -24

// In MaterialX, 12 and 14 select y + x and y - x. Store the equivalent x + y
// and -x + y so every corner uses just the two ordinary axis tests in the shader.
const GRADIENT_INDEX = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 13, 1, 15] as const

function buildLattice() {
  const cells = new Uint32Array(WIDTH * HEIGHT)
  // Hash each lattice vertex once, including the positive boundary of the last cell.
  const stride = X + 1
  const plane = stride * (Y + 1)
  const vertices = new Uint8Array(plane * (Z + 1))
  let i = 0
  for (let z = Z0; z <= Z0 + Z; z++) {
    for (let y = Y0; y <= Y0 + Y; y++) {
      for (let x = X0; x <= X0 + X; x++) vertices[i++] = GRADIENT_INDEX[hash3(x, y, z) & 15]
    }
  }
  for (let z = 0; z < Z; z++) {
    const tile = (z % TILES) * X + Math.floor(z / TILES) * Y * WIDTH
    for (let y = 0; y < Y; y++) {
      const row = tile + y * WIDTH
      const start = z * plane + y * stride
      for (let x = 0; x < X; x++) {
        const a = start + x
        const b = a + plane
        cells[row + x] =
          vertices[a] |
          (vertices[a + 1] << 4) |
          (vertices[a + stride] << 8) |
          (vertices[a + stride + 1] << 12) |
          (vertices[b] << 16) |
          (vertices[b + 1] << 20) |
          (vertices[b + stride] << 24) |
          (vertices[b + stride + 1] << 28)
      }
    }
  }
  const texture = new DataTexture(cells, WIDTH, HEIGHT, RedIntegerFormat, UnsignedIntType)
  texture.matrixAutoUpdate = false
  texture.needsUpdate = true
  return texture
}

// Each sphere owns its ramp for life. Share one lattice across its Grainient materials
// even as the palette changes, and let empty skies and other recipes allocate nothing.
const lattices = new WeakMap<Texture, DataTexture>()
export function gradientLattice(ramp: Texture): DataTexture {
  const existing = lattices.get(ramp)
  if (existing) return existing
  const lattice = buildLattice()
  lattices.set(ramp, lattice)
  ramp.addEventListener('dispose', () => lattice.dispose())
  return lattice
}

// Evaluate the remapped MaterialX gradients and keep mx_fade and mx_trilerp term for term.
// Keep the fade and interpolation order even where mix() would be shorter.
const gradient = Fn(([h, d]: [Node<'uint'>, Node<'vec3'>]) => {
  const u = select(h.lessThan(uint(8)), d.x, d.y)
    .uniformFlow()
    .toVar()
  const v = select(h.lessThan(uint(4)), d.y, d.z)
    .uniformFlow()
    .toVar()
  const a = select(h.bitAnd(uint(1)).notEqual(uint(0)), u.negate(), u)
    .uniformFlow()
    .toVar()
  const b = select(h.bitAnd(uint(2)).notEqual(uint(0)), v.negate(), v)
    .uniformFlow()
    .toVar()
  return a.add(b)
}).setLayout({
  name: 'skyGradient',
  type: 'float',
  inputs: [
    { name: 'h', type: 'uint' },
    { name: 'd', type: 'vec3' },
  ],
})

const perlin = Fn(([bits, f]: [Node<'uint'>, Node<'vec3'>]) => {
  const fade = f
    .mul(f)
    .mul(f)
    .mul(f.mul(f.mul(6).sub(15)).add(10))
    .toVar()
  const corner = (i: number) =>
    gradient(
      bits.shiftRight(uint(4 * i)).bitAnd(uint(15)),
      f.sub(vec3(i & 1, (i >> 1) & 1, i >> 2)),
    )
  const row = (i: number) =>
    corner(i)
      .mul(float(1).sub(fade.x))
      .add(corner(i + 1).mul(fade.x))
  const plane = (i: number) =>
    float(1)
      .sub(fade.y)
      .mul(row(i))
      .add(fade.y.mul(row(i + 2)))
  return float(0.982).mul(
    float(1)
      .sub(fade.z)
      .mul(plane(0))
      .add(fade.z.mul(plane(4))),
  )
}).setLayout({
  name: 'skyPerlin',
  type: 'float',
  inputs: [
    { name: 'bits', type: 'uint' },
    { name: 'f', type: 'vec3' },
  ],
})

export type NoiseBounds = (axis: number) => readonly [number, number]

/** Select the sampler at graph construction. The entire sample domain must
 * fit, with a margin for GPU arithmetic. A larger domain or a non-finite bound
 * keeps the original MaterialX hash and never accesses a texture out of range. */
export function noiseWithin(ramp: Texture, bounds: NoiseBounds): typeof gnoise {
  const fits = (axis: number, first: number, size: number) => {
    const [lo, hi] = bounds(axis)
    return lo <= hi && lo >= first + 0.01 && hi < first + size - 0.01
  }
  if (!fits(0, X0, X) || !fits(1, Y0, Y) || !fits(2, Z0, Z)) return gnoise
  const lattice = gradientLattice(ramp)
  return (place: unknown) => {
    const p = asVec3Node(place).toVar()
    const lower = p.floor().toVar()
    const cell = ivec3(lower)
      .sub(ivec3(X0, Y0, Z0))
      .toVar()
    const tile = ivec2(cell.z.mod(int(TILES)), cell.z.div(int(TILES)))
    const uv = tile.mul(ivec2(X, Y)).add(cell.xy)
    const bits = uint(textureLoad(lattice, uv).x)
    return perlin(bits, p.sub(lower))
  }
}
