import { float, normalize, sin, vec3 } from 'three/tsl'

import { gnoise } from '../../shader-art/noise.ts'
import { volumeLayers } from '../../shader-art/volume.ts'
import { skyBand, skyDir, skySpin, type SkyFrameSpin } from './sky-domain.ts'
import { emotionField } from './sky-emotion.ts'
import { skyChromaHeadroom } from './sky-finish.ts'
import { filmGrain, skySeconds, type SkyNodeArgs } from './sky-node.ts'

/** How fast Grainient's own clock runs against the sky's seconds. */
const CLOCK = 0.25

/** The turn that carries Grainient's marble past the viewer, 0.15 radians per second of its clock. */
export const GRAINIENT_SPIN: SkyFrameSpin = { axis: [0.25, 1, 0.2], rate: 0.15 * CLOCK }

function grainientFrame(time: SkyNodeArgs['time']) {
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

/** A rotating galactic arm, with a fine dust screen silhouetted against the far clouds. */
export function grainientSkyNode({ gradient, time, count, weights, headroom }: SkyNodeArgs) {
  const { direction, gasDirection, swirl } = grainientFrame(time)
  const emotion = emotionField({ gradient, count, weights, dir: direction, sharpness: 2.05 })
  // The gas is compressed across the plane of the arm. This stretches the existing depth
  // samples into fibres along the bank, with broad folds still carried by the rotating marble.
  const pole = [0.63, 0.71, 0.31] as const
  const latitude = skyBand(direction, pole)
  const gas = gasDirection.mul(6.6).add(vec3(...pole).mul(skyBand(gasDirection, pole).mul(10.2)))
  // Share the origin across all five samples. The foreground carries finer detail.
  const origin = gas.add(vec3(1.4, -0.8, 2.1)).toVar()
  const { transmission, distant, total } = volumeLayers(origin, gasDirection, 3.2, 3.4)
  const dust = transmission.oneMinus()
  const fold = latitude.add(0.18)
  const arm = float(1).sub(fold.abs().smoothstep(0.045, 0.46))
  const bank = float(1).sub(fold.add(0.19).abs().smoothstep(0.03, 0.19))

  // Irregular pockets of bright gas behind the dust. Keep their soft outskirts visible as
  // the light tapers off the arm, including when one mood supplies the whole sky.
  const facing = skyBand(gasDirection, [-0.67, 0.22, -0.71]).add(swirl.mul(0.53))
  const sunward = facing.smoothstep(0.22, 0.94)
  const ridge = float(1).sub(fold.sub(0.09).abs().smoothstep(0.022, 0.155))
  const knots = distant.mul(distant).mul(distant)
  const emission = knots
    .mul(sunward.mul(ridge).mul(14).add(0.78))
    .add(distant.mul(0.28))
    .mul(arm.add(bank.mul(0.55)))
  const diffuse = total.mul(total).mul(0.026)

  // Fine dust in front of the galaxy breaks the ridge into pockets. Widen the transition
  // at subpixel edges so the lane stays soft as the camera pans.
  const dustDepth = dust.add(fold.abs().smoothstep(0.01, 0.115).oneMinus().mul(0.13))
  const feather = dustDepth.fwidth().mul(0.5).add(0.145)
  const visibility = dustDepth.sub(0.266).div(feather).smoothstep(-1, 1).oneMinus()
  const rim = visibility.mul(float(1).sub(visibility)).mul(4)
  const backlight = rim.mul(distant).mul(sunward).mul(ridge).mul(1.3)
  const illumination = emission
    .mul(visibility)
    .add(backlight)
    .add(diffuse.mul(visibility.mul(0.65).add(0.35)))
    .add(0.005)
  // Finish the scalar lighting before sampling the palette so only one light value needs
  // to stay live across the per-emotion texture reads.
  const light = illumination.mul(filmGrain(0.09).add(1)).toVar()
  return skyChromaHeadroom(light.mul(emotion.color), headroom)
}
