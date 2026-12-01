import { float, normalize, sin, vec3 } from 'three/tsl'

import { gnoise } from '../../shader-art/noise.ts'
import { volumeScattering } from '../../shader-art/volume.ts'
import { skyBand, skyDir, skySpin, type SkyFrameSpin } from './sky-domain.ts'
import { emotionField } from './sky-emotion.ts'
import { skyChromaHeadroom } from './sky-finish.ts'
import { filmGrain, sampleRamp, skySeconds, type SkyNodeArgs } from './sky-node.ts'

/** How fast Grainient's own clock runs against the sky's seconds. */
const CLOCK = 0.25

/** The turn that carries Grainient's marble past the viewer, 0.15 radians per second of its clock. */
export const GRAINIENT_SPIN: SkyFrameSpin = { axis: [0.25, 1, 0.2], rate: 0.15 * CLOCK }

function grainientFrame(time: unknown) {
  const t = skySeconds(time, CLOCK)
  // The frame moves by ROTATION, because it feeds a normalize below: a translating frame accumulates
  // until every fragment normalizes to the drift axis and the marble dies to one value (skyDrift's
  // contract). The spin carries the marble past the viewer forever; the sines and the swirl churn it.
  const p = skySpin(skyDir(), skySeconds(time), GRAINIENT_SPIN.axis, GRAINIENT_SPIN.rate).mul(1.8)

  // The signature organic turn: one noise sample bends the sample frame, three sines fold it.
  const swirl = gnoise(p)
  const warped = vec3(
    p.x.add(sin(p.y.mul(3).add(t)).mul(0.25)).add(swirl.mul(0.4)),
    p.y.add(sin(p.z.mul(3.5).add(t)).mul(0.3)).add(swirl.mul(0.3)),
    p.z.add(sin(p.x.mul(2.5).sub(t)).mul(0.25)),
  )
  return { direction: normalize(warped), gasDirection: normalize(p.mul(1.5).add(warped)), swirl }
}

/** A folded arm seen through foreground dust. The same five depth samples shape both the
 * emitting gas and the edge of the absorbing lane, so the two meet along a broken shoreline. */
export function grainientSkyNode({ gradient, time, count, weights, headroom }: SkyNodeArgs) {
  if (count === 0) return sampleRamp(gradient, 0.5)

  const { direction, gasDirection, swirl } = grainientFrame(time)
  const emotion = emotionField({ gradient, count, weights, dir: direction, sharpness: 2.05 })
  // The gas is compressed across the plane of the arm. This stretches the existing depth
  // samples into fibres along the bank, with broad folds still carried by the rotating marble.
  const pole = [0.63, 0.71, 0.31] as const
  const latitude = skyBand(direction, pole)
  const gas = gasDirection.mul(8.6).add(vec3(...pole).mul(skyBand(gasDirection, pole).mul(12)))
  const volume = volumeScattering(gas.add(vec3(1.4, -0.8, 2.1)), gasDirection, 3.2)
  const density = volume.smoothstep(0.44, 1.8)

  const fold = latitude.add(0.18).add(volume.sub(1).mul(0.12))
  const arm = float(1).sub(fold.abs().smoothstep(0.07, 0.57))
  const lane = fold.abs().smoothstep(0.021, 0.12)
  const brightEdge = float(1).sub(fold.sub(0.1).abs().smoothstep(0.015, 0.15))
  const farBank = float(1).sub(fold.add(0.2).abs().smoothstep(0.025, 0.22))

  // Only some banks face the light. Knots swell on the bright side, while the outer skirts fall
  // away gradually enough to leave open sky between the wisps, even under a single emotion.
  const facing = skyBand(gasDirection, [-0.67, 0.22, -0.71]).add(swirl.mul(0.53))
  const knots = facing.smoothstep(0.22, 0.94).mul(density.smoothstep(0.4, 0.9))
  const banks = arm.mul(0.68).add(farBank.mul(0.7))
  const front = brightEdge.mul(knots.mul(5.3).add(0.52))
  const wisps = density.pow(2.3)
  const scatter = wisps.mul(1.45).add(density.mul(0.18))
  const starlight = banks.mul(scatter).add(front.mul(wisps.mul(1.8)))
  const illumination = starlight
    .mul(lane)
    .add(arm.mul(density).mul(0.023))
    .add(wisps.mul(0.095))
    .add(0.005)
  return skyChromaHeadroom(emotion.color.mul(illumination.mul(filmGrain(0.09).add(1))), headroom)
}
