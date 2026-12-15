import { atan, cos, exp, float, fwidth, length, sin, vec2, vec3 } from 'three/tsl'

import {
  skyBand,
  skyBandOf,
  skyCloud,
  skyDir,
  skyLocal2D,
  skyLocal2DOf,
  type SkyAnchor,
} from './sky-domain.ts'
import { emotionField } from './sky-emotion.ts'
import { skyFinish, smoothstepOf } from './sky-finish.ts'
import { skySeconds, type SkyNodeArgs } from './sky-node.ts'
import { fbm01Of } from './sky-noise.ts'
import { emotionProfile, fwidthOf, skyFinishOf, type SkyProfileArgs } from './sky-profile.ts'
import type { SkyProfile } from './sky-sampling.ts'

const SOURCE: SkyAnchor = [-0.46, 0.09, -Math.sqrt(1 - 0.46 ** 2 - 0.09 ** 2)]

/** Light from an unresolved slit splits into two unequal fans. Their rays cross real emotion
 * territories on the sphere and disperse into fine fringes along the way. */
export function prismaticBurstSkyNode({ gradient, time, count, weights, headroom }: SkyNodeArgs) {
  const dir = skyDir()
  const patch = skyLocal2D(dir, SOURCE)
  const x = patch.x.negate()
  const y = patch.y
  const radius = length(dir.sub(vec3(...SOURCE)))
  const facing = skyBand(dir, SOURCE)
  const t = skySeconds(time, 0.13)
  const emotion = emotionField({ gradient, count, weights, dir, sharpness: 2.8 })

  // Integer angular harmonics meet across the seam. The coordinate's two singular directions
  // are the luminous source and its unlit antipode. The fringes resolve away from the source.
  const bearingX = x.mul(x).add(y.mul(y)).lessThan(1e-10).select(float(1), x)
  const angle = atan(y, bearingX)
  const dustFrame = dir.add(vec3(t.mul(0.027), 0, 0))
  const dust = skyCloud(dustFrame, 4.1, 2)
  const grains = dustFrame
    .add(vec3(0.45, 1.6, 0.24).mul(y))
    .add(dust.mul(0.17))
    .add(vec3(1.7, -2.8, 0.4))
  const silt = skyCloud(grains, 13.5, 2)
  const scatter = dust.mul(0.42).add(silt.mul(0.58)).smoothstep(0.25, 0.75)
  const bend = sin(radius.mul(3.2).sub(t)).mul(0.042).add(dust.sub(0.5).mul(0.019)).mul(radius)
  const az = angle.add(bend)
  const lobe = cos(az.add(0.25)).smoothstep(0.54, 0.97)
  const fringeLight = cos(az.sub(0.52)).smoothstep(0.79, 1)
  const visible = facing.smoothstep(-0.9, 0.67)
  const range = exp(radius.mul(radius).mul(-0.72)).mul(visible)

  const phase = az.mul(17).add(sin(az.mul(3).sub(t.mul(0.25))).mul(2.5))
  const stripe = cos(phase).mul(0.5).add(0.5)
  const mainOrder = stripe.pow(9).mul(1.36).add(stripe.pow(1.5).mul(0.25))
  const groups = cos(az.mul(5).add(radius.mul(1.7)).add(1.2))
    .mul(0.5)
    .add(0.5)
  const reach = cos(az.mul(9).add(0.8)).mul(1.12).add(1.16)
  const dustWindow = scatter.smoothstep(0.14, 0.71)
  const fansInDust = exp(radius.mul(radius).mul(reach).negate()).mul(
    scatter.mul(dustWindow).mul(2.0).add(0.16),
  )
  const fan = mainOrder.mul(groups.mul(groups).mul(2.35).add(0.26)).mul(lobe).mul(fansInDust)

  // Finer orders resolve where the main rays have separated. Vary the spacing within each
  // packet and interrupt it along its length, without cutting a circular boundary in the sky.
  const beating = sin(az.mul(4).add(radius.mul(3.1)).sub(t.mul(0.17)))
  const finePhase = az.mul(69).add(beating.mul(4.1)).add(sin(phase).mul(1.4))
  const split = radius.smoothstep(0.13, 0.95).mul(0.92)
  const strongLine = cos(finePhase.sub(split)).mul(0.5).add(0.5).pow(20)
  const echoLine = cos(finePhase.add(split)).mul(0.5).add(0.5).pow(24)
  // Fade the doublet as its angular frequency approaches a pixel's footprint at the core.
  const resolved = float(1).sub(fwidth(finePhase).smoothstep(0.55, 2.4))
  const hairline = strongLine.add(echoLine.mul(0.44)).mul(resolved)
  const fine = hairline
    .mul(fringeLight.add(lobe.mul(groups).mul(0.26)))
    .mul(beating.mul(0.34).add(0.66))
    .mul(radius.smoothstep(0.035, 0.2))

  // A short folded lip breaks up the source. The narrow caustic follows the edge of the lamp,
  // leaving the inner tip luminous as the unresolved orders merge into it.
  const axis = x.mul(0.96).add(y.mul(0.28))
  const edge = y.mul(0.96).sub(x.mul(0.28)).sub(axis.mul(axis).mul(0.82))
  const slit = length(vec2(axis.mul(0.63), edge.mul(2.2)))
  const lamp = exp(slit.mul(-36)).mul(6.4)
  const caustic = exp(edge.abs().mul(-150))
    .mul(exp(axis.add(0.02).abs().mul(-18)))
    .mul(3.4)
  const nearDust = exp(radius.mul(-4.4)).mul(0.1)
  const open = radius.smoothstep(0.024, 0.12)
  const bladeWidth = radius.mul(0.009).add(0.0023)
  const bladeDist = y.sub(x.mul(0.115)).sub(x.mul(x).mul(0.025)).div(bladeWidth)
  const blade = exp(bladeDist.mul(bladeDist).negate())
    .mul(x.smoothstep(-0.008, 0.05))
    .mul(exp(radius.mul(-0.62)))
    .mul(scatter.mul(0.86).add(0.42))
  const light = fan
    .add(fine.mul(scatter.mul(0.61).add(0.66)))
    .mul(open)
    .mul(2.08)
    .add(blade.mul(1.5))
    .add(lobe.mul(scatter).mul(0.06))
    .add(lamp)
    .add(caustic)
    .add(nearDust)
    .mul(range)
    .add(float(0.022))
  return skyFinish(emotion.color.mul(light), { contrast: 1.01, grain: 0.003, headroom })
}

function burstFrameOf(dir: SkyAnchor, t: number) {
  const [px, y] = skyLocal2DOf(dir, SOURCE)
  const x = -px
  const radius = Math.hypot(dir[0] - SOURCE[0], dir[1] - SOURCE[1], dir[2] - SOURCE[2])
  const angle = Math.atan2(y, x * x + y * y < 1e-10 ? 1 : x)
  const frame: SkyAnchor = [dir[0] + t * 0.027, dir[1], dir[2]]
  const dust = fbm01Of([frame[0] * 4.1, frame[1] * 4.1, frame[2] * 4.1], { octaves: 2 })
  const grains: SkyAnchor = [
    frame[0] + 0.45 * y + dust * 0.17 + 1.7,
    frame[1] + 1.6 * y + dust * 0.17 - 2.8,
    frame[2] + 0.24 * y + dust * 0.17 + 0.4,
  ]
  const silt = fbm01Of([grains[0] * 13.5, grains[1] * 13.5, grains[2] * 13.5], { octaves: 2 })
  const scatter = smoothstepOf(0.25, 0.75, dust * 0.42 + silt * 0.58)
  const bend = (Math.sin(radius * 3.2 - t) * 0.042 + (dust - 0.5) * 0.019) * radius
  const az = angle + bend
  const phase = az * 17 + Math.sin(az * 3 - t * 0.25) * 2.5
  const beating = Math.sin(az * 4 + radius * 3.1 - t * 0.17)
  const finePhase = az * 69 + beating * 4.1 + Math.sin(phase) * 1.4
  return { x, y, radius, scatter, az, phase, beating, finePhase }
}

/** `prismaticBurstSkyNode` on plain numbers, for CPU sampling (VIS-53). */
export function prismaticBurstSkyProfile({ stops, headroom }: SkyProfileArgs): SkyProfile {
  const emotion = emotionProfile(stops)
  return (dir, seconds) => {
    const t = seconds * 0.13
    const { x, y, radius, scatter, az, phase, beating, finePhase } = burstFrameOf(dir, t)
    const facing = skyBandOf(dir, SOURCE)
    const lobe = smoothstepOf(0.54, 0.97, Math.cos(az + 0.25))
    const fringeLight = smoothstepOf(0.79, 1, Math.cos(az - 0.52))
    const range = Math.exp(radius * radius * -0.72) * smoothstepOf(-0.9, 0.67, facing)
    const stripe = Math.cos(phase) * 0.5 + 0.5
    const mainOrder = stripe ** 9 * 1.36 + stripe ** 1.5 * 0.25
    const groups = Math.cos(az * 5 + radius * 1.7 + 1.2) * 0.5 + 0.5
    const reach = Math.cos(az * 9 + 0.8) * 1.12 + 1.16
    const dustWindow = smoothstepOf(0.14, 0.71, scatter)
    const fansInDust = Math.exp(-(radius * radius * reach)) * (scatter * dustWindow * 2 + 0.16)
    const fan = mainOrder * (groups * groups * 2.35 + 0.26) * lobe * fansInDust
    const split = smoothstepOf(0.13, 0.95, radius) * 0.92
    const strongLine = (Math.cos(finePhase - split) * 0.5 + 0.5) ** 20
    const echoLine = (Math.cos(finePhase + split) * 0.5 + 0.5) ** 24
    const resolved =
      1 -
      smoothstepOf(
        0.55,
        2.4,
        fwidthOf(dir, (n) => burstFrameOf(n, t).finePhase),
      )
    const hairline = (strongLine + echoLine * 0.44) * resolved
    const fine =
      hairline *
      (fringeLight + lobe * groups * 0.26) *
      (beating * 0.34 + 0.66) *
      smoothstepOf(0.035, 0.2, radius)
    const axis = x * 0.96 + y * 0.28
    const edge = y * 0.96 - x * 0.28 - axis * axis * 0.82
    const slit = Math.hypot(axis * 0.63, edge * 2.2)
    const lamp = Math.exp(slit * -36) * 6.4
    const caustic = Math.exp(Math.abs(edge) * -150) * Math.exp(Math.abs(axis + 0.02) * -18) * 3.4
    const nearDust = Math.exp(radius * -4.4) * 0.1
    const open = smoothstepOf(0.024, 0.12, radius)
    const bladeWidth = radius * 0.009 + 0.0023
    const bladeDist = (y - x * 0.115 - x * x * 0.025) / bladeWidth
    const blade =
      Math.exp(-(bladeDist * bladeDist)) *
      smoothstepOf(-0.008, 0.05, x) *
      Math.exp(radius * -0.62) *
      (scatter * 0.86 + 0.42)
    const light =
      ((fan + fine * (scatter * 0.61 + 0.66)) * open * 2.08 +
        blade * 1.5 +
        lobe * scatter * 0.06 +
        lamp +
        caustic +
        nearDust) *
        range +
      0.022
    const color = emotion.at(dir, 2.8).color
    return skyFinishOf([color[0] * light, color[1] * light, color[2] * light], dir, {
      contrast: 1.01,
      grain: 0.003,
      headroom,
    })
  }
}
