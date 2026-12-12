import { expect, it, vi } from 'vitest'

// Evaluate a ray along x through a uniform medium. At a fixed density the attenuation is a
// geometric series with a closed-form answer, independent of the shader's integration loop.
function scalar(value: number) {
  const x = Number(value)
  return {
    valueOf: () => x,
    add: (y: number) => scalar(x + Number(y)),
    sub: (y: number) => scalar(x - y),
    mul: (y: number) => scalar(x * y),
    abs: () => scalar(Math.abs(x)),
    max: (y: number) => scalar(Math.max(x, y)),
    pow: (y: number) => scalar(x ** y),
    smoothstep: (low: number, high: number) => {
      const t = Math.max(0, Math.min(1, (x - low) / (high - low)))
      return scalar(t * t * (3 - 2 * t))
    },
  }
}

const samples: number[] = []
vi.mock('three/tsl', () => ({ float: scalar, vec3: scalar }))
vi.mock('./noise.ts', () => ({
  fbm01: () => scalar(0.5),
  gnoise: (place: number) => {
    samples.push(Number(place))
    return scalar(0)
  },
}))

const { volumeLayers, volumeScattering } = await import('./volume.ts')

// At the midpoint both billow and filament are known, as is the directional light.
const density = 0.5 * 0.72 + 0.28
const transmission = 1 - density * 0.24
const source = (0.72 + (density - 0.5) * 2.4) * 2.4

it('attenuates the distant light through the first two samples, refining only those two', () => {
  samples.length = 0
  const layers = volumeLayers(0, 1, 5, 4)
  expect(samples).toEqual([2, 6, 2.5, 3.5, 4.5].map((x) => x - 0.65))
  expect(Number(layers.transmission)).toBeCloseTo(transmission ** 2, 10)
  expect(Number(layers.distant)).toBeCloseTo(
    source * transmission ** 2 * (1 - transmission ** 3),
    10,
  )
  expect(Number(layers.total)).toBeCloseTo(source * (1 - transmission ** 5), 10)
})

it('keeps the local gas on one continuous ray and returns its full scattering', () => {
  samples.length = 0
  const light = volumeScattering(0, 1, 5)
  expect(samples).toEqual([0.5, 1.5, 2.5, 3.5, 4.5].map((x) => x - 0.65))
  expect(Number(light)).toBeCloseTo(source * (1 - transmission ** 5), 10)
})
