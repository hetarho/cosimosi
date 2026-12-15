import { atan, cos, exp, float, sin, varying, vec3 } from 'three/tsl'

import { gnoise } from '../../shader-art/noise.ts'
import { skyBand, skyBandOf, skyDir, skyTangentFrame, type SkyAnchor } from './sky-domain.ts'
import { emotionField } from './sky-emotion.ts'
import { skyChromaHeadroom, skyChromaHeadroomOf, smoothstepOf } from './sky-finish.ts'
import { filmGrain, skySeconds, type SkyNodeArgs } from './sky-node.ts'
import { gnoiseOf } from './sky-noise.ts'
import { emotionProfile, filmGrainOf, type SkyProfileArgs } from './sky-profile.ts'
import type { SkyProfile } from './sky-sampling.ts'

const NEAR_POLE: SkyAnchor = [0.22, 0.97, 0.1]
const FAR_POLE: SkyAnchor = [-0.22, 0.96, 0.18]

/** One luminous hem with a fast cutoff below and pleats whose light thins as they rise. The
 * slow fold and its fine striations share a frame on the sphere, so a fold carries its rays. */
function curtain(
  dir: ReturnType<typeof skyDir>,
  t: ReturnType<typeof skySeconds>,
  pole: SkyAnchor,
  level: number,
  folds: number,
  stripes: number,
) {
  const basis = skyTangentFrame(pole)
  const along = skyBand(dir, basis.tangent)
  const depth = skyBand(dir, basis.bitangent)
  const latitude = skyBand(dir, pole)
  // Only the broad wind is interpolated on the sky sphere. The narrow pleats and hem are
  // resolved per fragment so the silhouette stays silky at any orbit.
  const noise = varying(gnoise(dir.mul(1.7).add(vec3(0, 0, t))))
  // The one angle runs around the curtain's pole. Its harmonics all repeat after one turn;
  // the curtains fade away before that angle becomes singular at either pole.
  const bearing = along.mul(along).add(depth.mul(depth)).lessThan(1e-10).select(float(1), along)
  const arc = atan(depth, bearing)
  const sweep = arc.mul(2).add(t.mul(0.2))
  const pleatPhase = arc.mul(folds).add(sin(sweep).mul(2)).add(noise.mul(1.4))
  const pleat = cos(pleatPhase).mul(0.5).add(0.5)
  const hemLevel = sin(sweep)
    .mul(0.105)
    .add(sin(pleatPhase).mul(0.073))
    .add(sin(pleatPhase.mul(2).add(0.7)).mul(0.025))
    .add(noise.mul(0.082))
  const height = latitude.sub(level).sub(hemLevel)

  const rake = sin(pleatPhase).mul(7).add(9)
  const rayPhase = arc
    .mul(stripes)
    .add(sin(arc.mul(5).add(t.mul(0.21))).mul(13))
    .add(sin(pleatPhase.mul(2)).mul(3.3))
    .add(height.mul(rake))
    .add(noise.mul(1.2))
  const yarn = cos(rayPhase).mul(0.5).add(0.5)
  const fine = cos(
    arc
      .mul(stripes * 2 + 7)
      .add(pleatPhase)
      .add(height.mul(16)),
  )
    .mul(0.5)
    .add(0.5)
  const threads = yarn.pow(2).mul(0.52).add(fine.mul(0.17)).add(0.31)
  const reach = pleat.mul(0.23).add(noise.mul(0.038)).add(0.12).mul(threads.mul(0.74).add(0.52))
  const veil = exp(height.max(0).div(reach).pow(1.22).mul(-1.42)).mul(
    height.smoothstep(-0.014, 0.035),
  )

  const hemWidth = pleat.mul(0.021).add(0.016)
  const hem = exp(height.div(hemWidth).abs().mul(-1.12))
  const opening = cos(arc.mul(3).add(noise.mul(2.5)).sub(t.mul(0.15)))
    .mul(0.5)
    .add(0.5)
    .smoothstep(0.08, 0.75)
  const polarFade = float(1).sub(latitude.abs().smoothstep(0.68, 0.97))
  const facing = pleat.mul(pleat).mul(2.35).add(1.15)
  const silk = hem.mul(facing).mul(yarn.mul(0.22).add(0.88))
  return silk.add(veil.mul(threads).mul(2.2)).mul(opening.mul(0.93).add(0.07)).mul(polarFade)
}

export function softAuroraSkyNode({ gradient, time, count, weights, headroom }: SkyNodeArgs) {
  const dir = skyDir()
  const t = skySeconds(time, 0.24)
  const emotion = emotionField({ gradient, count, weights, dir, sharpness: 1.7 })
  const front = curtain(dir, t, NEAR_POLE, -0.19, 7, 105)
  const far = curtain(dir, t.add(1.7), FAR_POLE, 0.12, 5, 148)
  const light = front.add(far.mul(0.61)).add(0.012).mul(filmGrain(0.04).add(1))
  return skyChromaHeadroom(emotion.color.mul(light), headroom)
}

function curtainOf(
  dir: SkyAnchor,
  t: number,
  pole: SkyAnchor,
  level: number,
  folds: number,
  stripes: number,
): number {
  const basis = skyTangentFrame(pole)
  const along = skyBandOf(dir, basis.tangent)
  const depth = skyBandOf(dir, basis.bitangent)
  const latitude = skyBandOf(dir, pole)
  const noise = gnoiseOf([dir[0] * 1.7, dir[1] * 1.7, dir[2] * 1.7 + t])
  const arc = Math.atan2(depth, along * along + depth * depth < 1e-10 ? 1 : along)
  const sweep = arc * 2 + t * 0.2
  const pleatPhase = arc * folds + Math.sin(sweep) * 2 + noise * 1.4
  const pleat = Math.cos(pleatPhase) * 0.5 + 0.5
  const hemLevel =
    Math.sin(sweep) * 0.105 +
    Math.sin(pleatPhase) * 0.073 +
    Math.sin(pleatPhase * 2 + 0.7) * 0.025 +
    noise * 0.082
  const height = latitude - level - hemLevel
  const rake = Math.sin(pleatPhase) * 7 + 9
  const rayPhase =
    arc * stripes +
    Math.sin(arc * 5 + t * 0.21) * 13 +
    Math.sin(pleatPhase * 2) * 3.3 +
    height * rake +
    noise * 1.2
  const yarn = Math.cos(rayPhase) * 0.5 + 0.5
  const fine = Math.cos(arc * (stripes * 2 + 7) + pleatPhase + height * 16) * 0.5 + 0.5
  const threads = yarn ** 2 * 0.52 + fine * 0.17 + 0.31
  const reach = (pleat * 0.23 + noise * 0.038 + 0.12) * (threads * 0.74 + 0.52)
  const veil =
    Math.exp((Math.max(height, 0) / reach) ** 1.22 * -1.42) * smoothstepOf(-0.014, 0.035, height)
  const hemWidth = pleat * 0.021 + 0.016
  const hem = Math.exp(Math.abs(height / hemWidth) * -1.12)
  const opening = smoothstepOf(0.08, 0.75, Math.cos(arc * 3 + noise * 2.5 - t * 0.15) * 0.5 + 0.5)
  const polarFade = 1 - smoothstepOf(0.68, 0.97, Math.abs(latitude))
  const facing = pleat * pleat * 2.35 + 1.15
  const silk = hem * facing * (yarn * 0.22 + 0.88)
  return (silk + veil * threads * 2.2) * (opening * 0.93 + 0.07) * polarFade
}

/** `softAuroraSkyNode` on plain numbers, for CPU sampling (VIS-53). */
export function softAuroraSkyProfile({ stops, headroom }: SkyProfileArgs): SkyProfile {
  const emotion = emotionProfile(stops)
  return (dir, seconds) => {
    const t = seconds * 0.24
    const front = curtainOf(dir, t, NEAR_POLE, -0.19, 7, 105)
    const far = curtainOf(dir, t + 1.7, FAR_POLE, 0.12, 5, 148)
    const light = (front + far * 0.61 + 0.012) * (filmGrainOf(dir, 0.04) + 1)
    const color = emotion.at(dir, 1.7).color
    return skyChromaHeadroomOf([color[0] * light, color[1] * light, color[2] * light], headroom)
  }
}
