import { float, normalize, sin, vec3 } from 'three/tsl'
import type { Node, Texture } from 'three/webgpu'

import { gnoise } from '../../shader-art/noise.ts'
import { CLOUD_COORDINATES, volumeLayers } from '../../shader-art/volume.ts'
import { noiseWithin, type NoiseBounds } from './gradient-lattice.ts'
import {
  skyBand,
  skyBandOf,
  skyDir,
  skySpin,
  skySpinOf,
  type SkyAnchor,
  type SkyFrameSpin,
} from './sky-domain.ts'
import { emotionField } from './sky-emotion.ts'
import { skyChromaHeadroom, skyChromaHeadroomOf, smoothstepOf } from './sky-finish.ts'
import { filmGrain, skySeconds, type SkyNodeArgs } from './sky-node.ts'
import { gnoiseOf, volumeLayersOf, type Vec3 } from './sky-noise.ts'
import { emotionProfile, filmGrainOf, fwidthOf, type SkyProfileArgs } from './sky-profile.ts'
import type { SkyProfile } from './sky-sampling.ts'

/** How fast Grainient's own clock runs against the sky's seconds. */
const CLOCK = 0.25

/** The turn that carries Grainient's marble past the viewer, 0.15 radians per second of its clock. */
export const GRAINIENT_SPIN: SkyFrameSpin = { axis: [0.25, 1, 0.2], rate: 0.15 * CLOCK }

const SWIRL_RADIUS = 1.8
const POLE: SkyAnchor = [0.63, 0.71, 0.31]
const RADIAL = 6.6
const COMPRESSION = 10.2
const OFFSET: SkyAnchor = [1.4, -0.8, 2.1]
const EXTENT = 3.2
const DUST_SCALE = 3.4

// A normalized gas direction d contributes ((RADIAL + along) I + COMPRESSION ppᵀ) d.
// The 2-norm of each row bounds that coordinate for every direction and time.
// Both coefficients are positive, so the last sample in each group bounds the rest.
function cloudNoise(ramp: Texture, end: number, scale: number) {
  const { depthSamples, broadScale, foldedScale, fold, light } = CLOUD_COORDINATES
  const radial = RADIAL + EXTENT * ((end - 0.5) / depthSamples)
  const reach = POLE.map((component, axis) =>
    Math.hypot(...POLE.map((p, j) => (j === axis ? radial : 0) + COMPRESSION * component * p)),
  )
  const lo = (i: number) => (OFFSET[i] - reach[i]) * scale
  const hi = (i: number) => (OFFSET[i] + reach[i]) * scale
  const octaves = (bounds: NoiseBounds) => {
    const first = noiseWithin(ramp, bounds)
    // Keep the stock two-octave fBm if the first octave already exceeds the table.
    if (first === gnoise) return undefined
    const second = noiseWithin(ramp, (i) => {
      const [a, b] = bounds(i)
      return [2 * a, 2 * b]
    })
    return (point: Node<'vec3'>) =>
      first(point)
        .add(second(point.mul(2)).mul(0.5))
        .mul(0.5)
        .add(0.5)
  }
  return {
    broad: octaves((i) => [lo(i) * broadScale, hi(i) * broadScale]),
    // Every gradient adds two signed fractions. A convex blend times 0.982
    // stays within ±2, so the remapped two-octave warp stays within [-1, 2].
    folded: octaves((i) => [lo(i) * foldedScale - fold[i], hi(i) * foldedScale + 2 * fold[i]]),
    light: noiseWithin(ramp, (i) => [lo(i) + light[i], hi(i) + light[i]]),
  }
}

function grainientFrame(time: SkyNodeArgs['time'], noise: typeof gnoise) {
  const t = skySeconds(time, CLOCK)
  // The frame moves by ROTATION, because it feeds a normalize below: a translating frame accumulates
  // until every fragment normalizes to the drift axis and the marble dies to one value (skyDrift's
  // contract). The spin carries the marble past the viewer forever; the sines and the swirl churn it.
  const p = skySpin(skyDir(), skySeconds(time), GRAINIENT_SPIN.axis, GRAINIENT_SPIN.rate).mul(
    SWIRL_RADIUS,
  )

  // The signature organic turn: one noise sample bends the sample frame, three sines fold it.
  const swirl = noise(p)
  const warped = vec3(
    p.x.add(sin(p.y.mul(3).add(t)).mul(0.25)).add(swirl.mul(0.4)),
    p.y.add(sin(p.z.mul(3.5).add(t)).mul(0.3)).add(swirl.mul(0.3)),
    p.z.add(sin(p.x.mul(2.5).sub(t)).mul(0.25)),
  )
  return { direction: normalize(warped), gasDirection: normalize(p.mul(1.5).add(warped)), swirl }
}

/** A rotating galactic arm, with a fine dust screen silhouetted against the far clouds. */
export function grainientSkyNode({ gradient, time, count, weights, headroom }: SkyNodeArgs) {
  const noise = noiseWithin(gradient, () => [-SWIRL_RADIUS, SWIRL_RADIUS])
  const { direction, gasDirection, swirl } = grainientFrame(time, noise)
  const emotion = emotionField({ gradient, count, weights, dir: direction, sharpness: 2.05 })
  // The gas is compressed across the plane of the arm. This stretches the existing depth
  // samples into fibres along the bank, with broad folds still carried by the rotating marble.
  const latitude = skyBand(direction, POLE)
  const gas = gasDirection
    .mul(RADIAL)
    .add(vec3(...POLE).mul(skyBand(gasDirection, POLE).mul(COMPRESSION)))
  // Share the origin across all five samples. The foreground carries finer detail.
  const origin = gas.add(vec3(...OFFSET)).toVar()
  const { transmission, distant, total } = volumeLayers(origin, gasDirection, EXTENT, DUST_SCALE, {
    dust: cloudNoise(gradient, CLOUD_COORDINATES.dustSamples, DUST_SCALE),
    distant: cloudNoise(gradient, CLOUD_COORDINATES.depthSamples, 1),
  })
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

function unit3(v: Vec3): Vec3 {
  const n = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / n, v[1] / n, v[2] / n]
}

function grainientFrameOf(dir: SkyAnchor, seconds: number) {
  const t = seconds * CLOCK
  const s = skySpinOf(dir, seconds, GRAINIENT_SPIN.axis, GRAINIENT_SPIN.rate)
  const p: Vec3 = [s[0] * SWIRL_RADIUS, s[1] * SWIRL_RADIUS, s[2] * SWIRL_RADIUS]
  const swirl = gnoiseOf(p)
  const warped: Vec3 = [
    p[0] + Math.sin(p[1] * 3 + t) * 0.25 + swirl * 0.4,
    p[1] + Math.sin(p[2] * 3.5 + t) * 0.3 + swirl * 0.3,
    p[2] + Math.sin(p[0] * 2.5 - t) * 0.25,
  ]
  return {
    direction: unit3(warped),
    gasDirection: unit3([p[0] * 1.5 + warped[0], p[1] * 1.5 + warped[1], p[2] * 1.5 + warped[2]]),
    swirl,
  }
}

function grainientGasOf(dir: SkyAnchor, seconds: number) {
  const { direction, gasDirection, swirl } = grainientFrameOf(dir, seconds)
  const latitude = skyBandOf(direction, POLE)
  const lift = skyBandOf(gasDirection, POLE) * COMPRESSION
  const origin: Vec3 = [
    gasDirection[0] * RADIAL + POLE[0] * lift + OFFSET[0],
    gasDirection[1] * RADIAL + POLE[1] * lift + OFFSET[1],
    gasDirection[2] * RADIAL + POLE[2] * lift + OFFSET[2],
  ]
  const layers = volumeLayersOf(origin, gasDirection, EXTENT, DUST_SCALE)
  const fold = latitude + 0.18
  const dustDepth = 1 - layers.transmission + (1 - smoothstepOf(0.01, 0.115, Math.abs(fold))) * 0.13
  return { direction, gasDirection, swirl, fold, dustDepth, ...layers }
}

/** `grainientSkyNode` on plain numbers, for CPU sampling (VIS-53). */
export function grainientSkyProfile({ stops, headroom }: SkyProfileArgs): SkyProfile {
  const emotion = emotionProfile(stops)
  return (dir, seconds) => {
    const gas = grainientGasOf(dir, seconds)
    const { direction, gasDirection, swirl, fold, dustDepth, distant, total } = gas
    const arm = 1 - smoothstepOf(0.045, 0.46, Math.abs(fold))
    const bank = 1 - smoothstepOf(0.03, 0.19, Math.abs(fold + 0.19))
    const facing = skyBandOf(gasDirection, [-0.67, 0.22, -0.71]) + swirl * 0.53
    const sunward = smoothstepOf(0.22, 0.94, facing)
    const ridge = 1 - smoothstepOf(0.022, 0.155, Math.abs(fold - 0.09))
    const knots = distant * distant * distant
    const emission = (knots * (sunward * ridge * 14 + 0.78) + distant * 0.28) * (arm + bank * 0.55)
    const diffuse = total * total * 0.026
    const feather = fwidthOf(dir, (n) => grainientGasOf(n, seconds).dustDepth) * 0.5 + 0.145
    const visibility = 1 - smoothstepOf(-1, 1, (dustDepth - 0.266) / feather)
    const rim = visibility * (1 - visibility) * 4
    const backlight = rim * distant * sunward * ridge * 1.3
    const illumination =
      emission * visibility + backlight + diffuse * (visibility * 0.65 + 0.35) + 0.005
    const light = illumination * (filmGrainOf(dir, 0.09) + 1)
    const color = emotion.at(direction, 2.05).color
    return skyChromaHeadroomOf([color[0] * light, color[1] * light, color[2] * light], headroom)
  }
}
