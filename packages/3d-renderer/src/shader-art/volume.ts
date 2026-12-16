import { float, vec3 } from 'three/tsl'
import type { Node } from 'three/webgpu'

import { asFloatNode, asVec3Node } from '../tsl.ts'
import { fbm01, gnoise } from './noise.ts'

// The same coordinates also bound the domain of a specialized noise sampler.
export const CLOUD_COORDINATES = {
  broadScale: 0.78,
  foldedScale: 2.1,
  fold: [1.3, 0.7, 1.7],
  light: [-0.65, 0.4, 0.8],
  dustSamples: 2,
  depthSamples: 5,
} as const

type DensitySample = (place: Node<'vec3'>) => Node<'float'>

interface VolumeNoise {
  readonly broad?: DensitySample
  readonly folded?: DensitySample
  readonly light: DensitySample
}

const twoOctaves: DensitySample = (p) => fbm01(p, { octaves: 2 })

/** A continuous gas density in world space: broad billows with finer, folded filaments. */
export function cloudVolumeDensity(place: unknown, noise?: VolumeNoise) {
  const p = asVec3Node(place)
  const { broadScale, foldedScale, fold } = CLOUD_COORDINATES
  const broad = (noise?.broad ?? twoOctaves)(p.mul(broadScale))
  const folded = (noise?.folded ?? twoOctaves)(
    p.mul(foldedScale).add(vec3(broad.mul(fold[0]), broad.mul(fold[1]), broad.mul(fold[2]))),
  )
  const billow = broad.smoothstep(float(0.28), float(0.72))
  const filament = float(1).sub(folded.mul(2).sub(1).abs()).pow(5)
  return billow.mul(0.72).add(filament.mul(0.28))
}

/** March five samples front to back. The first two can carry finer dust than the distant
 * clouds. Record the split on the same ray so the background already accounts for extinction. */
export function volumeLayers(
  origin: unknown,
  direction: unknown,
  extent: unknown,
  dustScale = 1,
  samples?: { dust: VolumeNoise; distant: VolumeNoise },
) {
  const { dustSamples, depthSamples } = CLOUD_COORDINATES
  const start = asVec3Node(origin)
  const ray = asVec3Node(direction)
  const span = asFloatNode(extent)
  let radiance = asFloatNode(0).add(0)
  let transmission = asFloatNode(1).add(0)
  let nearTransmission = transmission
  let nearRadiance = radiance
  for (let step = 0; step < depthSamples; step++) {
    const point = start.add(ray.mul(span.mul((step + 0.5) / depthSamples)))
    const place = step < dustSamples && dustScale !== 1 ? point.mul(dustScale) : point
    const noise = step < dustSamples ? samples?.dust : samples?.distant
    const density = cloudVolumeDensity(place, noise)
    const facingLight = (noise?.light ?? gnoise)(place.add(vec3(...CLOUD_COORDINATES.light)))
      .mul(0.5)
      .add(0.5)
    const light = density.sub(facingLight).max(0).mul(2.4).add(0.72)
    const extinction = density.mul(0.24)
    radiance = radiance.add(transmission.mul(extinction).mul(light))
    transmission = transmission.mul(float(1).sub(extinction))
    if (step + 1 === dustSamples) {
      nearTransmission = transmission
      nearRadiance = radiance
    }
  }
  return {
    transmission: nearTransmission,
    distant: radiance.sub(nearRadiance).mul(2.4),
    total: radiance.mul(2.4),
  }
}

/** The local nebula lights one continuous volume at a single scale. */
export function volumeScattering(origin: unknown, direction: unknown, extent: unknown) {
  return volumeLayers(origin, direction, extent).total
}
