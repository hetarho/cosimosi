import { expect, it, vi } from 'vitest'
import { uniform } from 'three/tsl'
import * as THREE from 'three/webgpu'

import { createSkyMaterial } from '../../layers/SkySphere.tsx'
import { gnoise } from '../../shader-art/noise.ts'
import { buildEmotionGradientTexture } from './emotion-gradient.ts'
import { gradientLattice, noiseWithin } from './gradient-lattice.ts'
import { gradient as originalGradient, hash3 } from './sky-noise.ts'

it('packs the eight original MaterialX choices at every cell, including negative coordinates and the high boundary', () => {
  const ramp = buildEmotionGradientTexture()
  const lattice = gradientLattice(ramp)
  const { data, width, height } = lattice.image
  expect([width, height]).toEqual([768, 832])
  if (!(data instanceof Uint32Array)) throw new Error('expected unsigned 32-bit indices')
  expect(data.byteLength).toBe(2_555_904)
  expect(lattice.format).toBe(THREE.RedIntegerFormat)
  expect(lattice.type).toBe(THREE.UnsignedIntType)
  expect(lattice.generateMipmaps).toBe(false)
  expect(lattice.flipY).toBe(false)
  expect(data[0]).toBe(0xd93b8835)
  expect(data[data.length - 1]).toBe(0x98801831)

  // Invert the shader's tile address, then compare every nibble with the CPU
  // profile's independent per-corner hash. No filtering or wrapping at tile seams.
  const encoded = Array<number>(16).fill(-1)
  for (let texel = 0; texel < data.length; texel++) {
    const u = texel % width
    const v = Math.floor(texel / width)
    const x = (u % 96) - 44
    const y = (v % 104) - 52
    const z = Math.floor(u / 96) + Math.floor(v / 104) * 8 - 24
    const bits = data[texel]
    for (let i = 0; i < 8; i++) {
      const h = hash3(x + (i & 1), y + ((i >> 1) & 1), z + (i >> 2)) & 15
      const index = (bits >>> (4 * i)) & 15
      if (encoded[h] === -1) encoded[h] = index
      if (index !== encoded[h]) {
        throw new Error(`wrong gradient at (${x},${y},${z}), corner ${i}`)
      }
    }
  }
  // Both gradients are linear in the offset. Equality on the three basis
  // vectors proves the same two signed components for every possible offset.
  for (const [h, index] of encoded.entries()) {
    expect(index).toBeGreaterThanOrEqual(0)
    for (const [x, y, z] of [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ]) {
      const u = index < 8 ? x : y
      const v = index < 4 ? y : z
      const decoded = (index & 1 ? -u : u) + (index & 2 ? -v : v)
      expect(decoded).toBe(originalGradient(h, x, y, z))
    }
  }
  ramp.dispose()
})

it('keeps the original hash for the whole sample if any axis reaches outside the cache', () => {
  const ramp = buildEmotionGradientTexture()
  const cells = [
    [-44, 52],
    [-52, 52],
    [-24, 40],
  ]
  for (const [axis, [lo, hi]] of cells.entries()) {
    const choose = (a: number, b: number) =>
      noiseWithin(ramp, (i) => (i === axis ? [a, b] : [-1, 1]))
    expect(choose(lo + 0.5, hi - 0.5)).not.toBe(gnoise)
    expect(choose(lo - 1, hi - 0.5)).toBe(gnoise)
    expect(choose(lo + 0.5, hi)).toBe(gnoise)
    expect(choose(0, Infinity)).toBe(gnoise)
    expect(choose(NaN, 0)).toBe(gnoise)
    expect(choose(0, -1)).toBe(gnoise)
  }
  ramp.dispose()
})

it('covers the swirl and exactly the complete bounded octaves at every ray depth', () => {
  const ramp = buildEmotionGradientTexture()
  const pole = [0.63, 0.71, 0.31]
  const offset = [1.4, -0.8, 2.1]
  const light = [-0.65, 0.4, 0.8]
  const warp = [1.3, 0.7, 1.7]
  expect(noiseWithin(ramp, () => [-1.8, 1.8])).not.toBe(gnoise)
  for (let step = 0; step < 5; step++) {
    const dust = step < 2
    const scale = dust ? 3.4 : 1
    const radial = 6.6 + 3.2 * ((step + 0.5) / 5)
    // Expand the squared row norm independently for each depth. The shader
    // planner can use one envelope for both near samples and one for all three far.
    const lift = 2 * radial * 10.2 + 10.2 ** 2 * Math.hypot(...pole) ** 2
    const ranges = pole.map((component, axis) => {
      const radius = Math.sqrt(radial ** 2 + lift * component ** 2)
      return [(offset[axis] - radius) * scale, (offset[axis] + radius) * scale]
    })
    expect(noiseWithin(ramp, (i) => [ranges[i][0] + light[i], ranges[i][1] + light[i]])).not.toBe(
      gnoise,
    )
    for (const octave of [1, 2]) {
      const broad = noiseWithin(ramp, (i) => [
        ranges[i][0] * 0.78 * octave,
        ranges[i][1] * 0.78 * octave,
      ])
      const folded = noiseWithin(ramp, (i) => [
        (ranges[i][0] * 2.1 - warp[i]) * octave,
        (ranges[i][1] * 2.1 + 2 * warp[i]) * octave,
      ])
      expect(broad === gnoise).toBe(dust && octave === 2)
      expect(folded === gnoise).toBe(dust || octave === 2)
    }
  }
  ramp.dispose()
})

it.each([true, false])(
  'builds the cached and original hash paths offline (forceWebGL %s)',
  (forceWebGL) => {
    const gradient = buildEmotionGradientTexture()
    const material = createSkyMaterial({
      gradient,
      time: uniform(0),
      count: 1,
      weights: [1],
      effect: 'grainient',
      opacity: 0.74,
      headroom: 0.72,
    })
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(), material)
    const renderer = new THREE.WebGPURenderer({
      forceWebGL,
      canvas: { width: 80, height: 60, style: {} } as HTMLCanvasElement,
    })
    // The node builder queries optional texture filtering. No device or loop is started.
    vi.spyOn(renderer, 'hasFeature').mockReturnValue(false)
    const Builder = forceWebGL ? THREE.GLSLNodeBuilder : THREE.WGSLNodeBuilder
    const builder = new Builder(mesh, renderer) as THREE.NodeBuilder & {
      scene: THREE.Scene
      camera: THREE.Camera
      build(): void
      fragmentShader: string
    }
    builder.scene = new THREE.Scene().add(mesh)
    builder.camera = new THREE.PerspectiveCamera()
    builder.build()
    const shader = builder.fragmentShader
    expect(shader).toContain(forceWebGL ? 'uniform usampler2D' : 'texture_2d<u32>')
    expect(shader.match(forceWebGL ? /texelFetch\(/g : /textureLoad\(/g)).toHaveLength(17)
    // The remaining nine calls are five single high octaves and two two-octave
    // foreground folds. Only count call sites within main, excluding definitions.
    const main = shader.slice(shader.indexOf(forceWebGL ? 'void main' : '@fragment'))
    expect(main.match(/mx_perlin_noise_float_1\(/g)).toHaveLength(5)
    expect(main.match(/mx_fractal_noise_float\(.*?, 2, 2\.0, 0\.5 \)/g)).toHaveLength(2)
    mesh.geometry.dispose()
    material.dispose()
    gradient.dispose()
  },
)
