import { atan, cos, dFdx, dFdy, exp, float, Fn, If, mix, sin, vec2 } from 'three/tsl'

import { skyBand, skyBandOf, skyDir, skyLocal2D, skyLocal2DOf } from './sky-domain.ts'
import { emotionField, emotionRadius } from './sky-emotion.ts'
import { markSize, skyChromaHeadroom, skyChromaHeadroomOf, smoothstepOf } from './sky-finish.ts'
import { filmGrain, skySeconds, valueNoise, type SkyNodeArgs } from './sky-node.ts'
import { valueNoiseOf } from './sky-noise.ts'
import { emotionProfile, filmGrainOf, pixelNeighbours, type SkyProfileArgs } from './sky-profile.ts'
import type { SkyProfile } from './sky-sampling.ts'

const EYE_OF_TERRITORY = 0.62
const EYE_MIN = 0.18
const EYE_MAX = 0.62
const CORONA_REACH = 1.25
type ScalarNode = ReturnType<typeof skySeconds>

/** Pixel integration broadens a narrow ridge while conserving its light. Once several
 * fibres fall inside one pixel it receives only the average of the angular comb. */
function comb(phase: ScalarNode, footprint: ScalarNode) {
  const variance = footprint.mul(footprint).mul(0.38).add(1)
  const crest = exp(float(1).sub(cos(phase)).mul(-4.8).div(variance)).div(variance.sqrt())
  return mix(crest, float(0.19), footprint.smoothstep(1.7, 3.3))
}

/** An occulting silhouette inside the pupil, a combed iris, and a fragmented corona.
 * All polar harmonics close across the bearing seam. The dark core hides its singularity. */
function occultation(
  q: ReturnType<typeof skyLocal2D>,
  t: ScalarNode,
  patchPixel: ScalarNode,
  i: number,
) {
  const r = q.length()
  const safeX = r.lessThan(1e-5).select(float(1), q.x)
  const angle = atan(q.y, safeX).add(i * 2.17)
  const direction = q.div(r.max(0.0001))
  const seed = vec2(i * 2.37 + 1.3, i * 5.71 - 0.7)
  const magnetic = valueNoise(
    direction
      .mul(3.4)
      .add(seed)
      .add(vec2(t.mul(0.09), 0)),
  )
  const wisps = valueNoise(direction.mul(11.2).add(seed).add(r.mul(2.1)))
  const gas = valueNoise(
    q
      .mul(7.9)
      .add(seed)
      .add(vec2(0, t.mul(0.16))),
  )
  const axis = q.x.mul(0.94).add(q.y.mul(0.342))
  const cross = q.y.mul(0.94).sub(q.x.mul(0.342))
  const pupil = vec2(axis.mul(1.21), cross.mul(0.89)).length().sub(0.29)
  const open = pupil.smoothstep(-0.004, 0.022)
  const depth = pupil.max(0)
  const activity = magnetic.mul(0.81).add(cos(angle.mul(3).add(0.85)).mul(0.19))
  const active = activity.smoothstep(0.24, 0.68)
  const reach = magnetic.mul(0.19).add(wisps.mul(0.04)).add(0.51)
  const fold = sin(
    angle
      .mul(7)
      .add(sin(angle.mul(3)).mul(0.96))
      .add(depth.mul(3.2)),
  )
  const edge = r.sub(reach).sub(fold.mul(0.047)).sub(gas.sub(0.5).mul(0.065))
  // Branching capillaries traverse the iris. Near the occulting limb their paths
  // bunch up; outward the comb separates and disintegrates into a few long threads.
  const broad = angle
    .mul(46)
    .add(sin(angle.mul(9)).mul(1.75))
    .add(fold.mul(2.4))
    .add(gas.mul(1.3))
  const lace = angle
    .mul(166)
    .add(sin(angle.mul(17)).mul(2.9))
    .add(fold.mul(3.1))
    .add(sin(broad).mul(1.35))
    .add(gas.mul(8))
  const angularPixel = patchPixel.div(r.max(0.06))
  const narrow = comb(lace, angularPixel.mul(190))
  const ridges = comb(broad, angularPixel.mul(57))
  const intermediate = angle
    .mul(79)
    .add(fold.mul(2.8))
    .add(gas.mul(5))
    .add(sin(angle.mul(13).sub(depth.mul(7))).mul(2.15))
  const secondary = comb(intermediate, angularPixel.mul(95))
  const flow = wisps.smoothstep(0.16, 0.8).mul(1.7).add(0.22)
  const innerEdge = float(1).sub(edge.smoothstep(-0.085, 0.028))
  const weave = sin(
    angle
      .mul(29)
      .add(sin(angle.mul(6)).mul(3))
      .add(gas.mul(2.4)),
  )
    .mul(0.5)
    .add(0.5)
  const lobule = cos(angle.mul(24).add(wisps.mul(6)).add(fold.mul(1.05)))
    .mul(0.5)
    .add(0.5)
  const pocketRadius = depth.sub(weave.mul(0.082).add(0.086))
  const pocketWall = pocketRadius.abs().sub(lobule.mul(0.038).add(0.005))
  const crypts = float(1)
    .sub(pocketWall.smoothstep(-0.014, 0.01))
    .mul(lobule.mul(lobule))
    .mul(magnetic.smoothstep(0.2, 0.8))
  const fibresInLight = cos(angle.sub(0.59)).mul(0.23).add(0.85)
  const collarette = depth.sub(wisps.mul(0.1).add(fold.mul(0.017)).add(0.07))
  const strand = exp(collarette.abs().mul(-106))
    .mul(gas.smoothstep(0.45, 0.76))
    .mul(0.78)
    .add(exp(pocketWall.abs().mul(-158)).mul(crypts).mul(0.48))
  const iris = narrow
    .mul(2.5)
    .add(secondary.mul(1.3))
    .add(ridges.mul(0.15))
    .add(gas.mul(0.22))
    .mul(flow)
    .mul(exp(depth.mul(-3.0)))
    .mul(float(1).sub(crypts.mul(0.78)))
    .mul(fibresInLight)
    .add(strand)
    .mul(open)
    .mul(innerEdge)
  // A stationary silhouette occults a lopsided halo. A few knots catch the more
  // direct light; the rest of the same limb is traced by light scattered inward.
  const grazing = cos(angle.sub(0.43)).mul(0.5).add(0.5)
  const rim = exp(pupil.abs().mul(-107))
    .mul(wisps.pow(3).mul(3.9).add(0.23))
    .mul(active.mul(2.4).add(grazing.mul(0.95).add(0.14)))
  const penumbra = exp(pupil.abs().mul(-20)).mul(grazing.mul(0.26).add(0.018))
  const window = activity.add(wisps.sub(0.5).mul(0.48)).smoothstep(0.25, 0.62)
  // Beyond the iris the wind leaves narrow cusps and peeling, incomplete fronts.
  // Each folds back to its local base; only an active group grows a long flame.
  const wind = angle
    .mul(19)
    .add(sin(angle.mul(5)).mul(2.5))
    .add(magnetic.mul(2.55))
    .add(fold.mul(1.22))
    .add(edge.mul(5.9))
    .add(gas.mul(2.8))
  const cusp = cos(wind).mul(0.5).add(0.5).pow(3)
  const tongue = cusp.mul(wisps.mul(0.085).add(0.026)).mul(active.mul(0.85).add(0.3))
  const frontDistance = edge.sub(tongue)
  const front = exp(frontDistance.abs().mul(-108)).mul(wisps.mul(1.5).add(0.48))
  const outer = exp(frontDistance.sub(0.021).abs().mul(-141)).mul(gas.mul(0.93))
  const veil = exp(frontDistance.abs().mul(-24)).mul(gas.mul(0.41))
  const sparks = front.add(outer).add(veil).mul(window).mul(2.5)
  const flameLength = active.mul(wisps).mul(0.18).add(0.032)
  const filament = exp(frontDistance.max(0).div(flameLength).pow(2).negate())
    .mul(frontDistance.smoothstep(-0.05, 0.001))
    .mul(window)
    .mul(cusp.mul(0.78).add(0.12))
    .mul(narrow.mul(0.62).add(secondary.mul(0.63)).add(ridges.mul(0.45)))
  return iris
    .add(rim)
    .add(penumbra)
    .add(sparks)
    .add(filament)
    .mul(r.smoothstep(0.06, 0.14))
    .mul(float(1).sub(r.smoothstep(0.97, CORONA_REACH)))
}

export function evilEyeSkyNode({ gradient, time, count, weights, headroom }: SkyNodeArgs) {
  const dir = skyDir()
  const clock = skySeconds(time, 0.3)
  const emotion = emotionField({ gradient, count, weights, dir, sharpness: 1.7 })
  return Fn(([t]: [typeof clock]) => {
    const light = emotion.color.mul(0.013).toVar()
    // Estimate a pixel on the sphere before branching into individual caps.
    const pixel = dFdx(dir).length().max(dFdy(dir).length()).toVar()
    for (const [i, anchor] of emotion.anchors.entries()) {
      const share = emotion.weights[i]
      const radius = Math.min(
        EYE_MAX,
        Math.max(EYE_MIN, emotionRadius(share) * EYE_OF_TERRITORY * markSize(share, { min: 0.5 })),
      )
      // The tangent projection also has a zero on the far side of the sphere.
      // Bound the angular cap by its dot product. Its last emission fades before the cut.
      const facing = skyBand(dir, anchor)
      const hue = emotion.colorOf(i).toVar()
      If(facing.greaterThan(Math.sqrt(1 - (CORONA_REACH * radius) ** 2)), () => {
        const q = skyLocal2D(dir, anchor, 1 / radius)
        light.addAssign(hue.mul(occultation(q, t, pixel.div(radius), i)))
      })
    }
    return skyChromaHeadroom(light.mul(filmGrain(0.02).add(1)), headroom)
  })(clock)
}

function combOf(phase: number, footprint: number): number {
  const variance = footprint * footprint * 0.38 + 1
  const crest = Math.exp(((1 - Math.cos(phase)) * -4.8) / variance) / Math.sqrt(variance)
  const m = smoothstepOf(1.7, 3.3, footprint)
  return crest * (1 - m) + 0.19 * m
}

function occultationOf(qx: number, qy: number, t: number, patchPixel: number, i: number): number {
  const r = Math.hypot(qx, qy)
  const angle = Math.atan2(qy, r < 1e-5 ? 1 : qx) + i * 2.17
  const dx = qx / Math.max(r, 0.0001)
  const dy = qy / Math.max(r, 0.0001)
  const sx = i * 2.37 + 1.3
  const sy = i * 5.71 - 0.7
  const magnetic = valueNoiseOf(dx * 3.4 + sx + t * 0.09, dy * 3.4 + sy)
  const wisps = valueNoiseOf(dx * 11.2 + sx + r * 2.1, dy * 11.2 + sy + r * 2.1)
  const gas = valueNoiseOf(qx * 7.9 + sx, qy * 7.9 + sy + t * 0.16)
  const axis = qx * 0.94 + qy * 0.342
  const cross = qy * 0.94 - qx * 0.342
  const pupil = Math.hypot(axis * 1.21, cross * 0.89) - 0.29
  const open = smoothstepOf(-0.004, 0.022, pupil)
  const depth = Math.max(pupil, 0)
  const activity = magnetic * 0.81 + Math.cos(angle * 3 + 0.85) * 0.19
  const active = smoothstepOf(0.24, 0.68, activity)
  const reach = magnetic * 0.19 + wisps * 0.04 + 0.51
  const fold = Math.sin(angle * 7 + Math.sin(angle * 3) * 0.96 + depth * 3.2)
  const edge = r - reach - fold * 0.047 - (gas - 0.5) * 0.065
  const broad = angle * 46 + Math.sin(angle * 9) * 1.75 + fold * 2.4 + gas * 1.3
  const lace =
    angle * 166 + Math.sin(angle * 17) * 2.9 + fold * 3.1 + Math.sin(broad) * 1.35 + gas * 8
  const angularPixel = patchPixel / Math.max(r, 0.06)
  const narrow = combOf(lace, angularPixel * 190)
  const ridges = combOf(broad, angularPixel * 57)
  const intermediate = angle * 79 + fold * 2.8 + gas * 5 + Math.sin(angle * 13 - depth * 7) * 2.15
  const secondary = combOf(intermediate, angularPixel * 95)
  const flow = smoothstepOf(0.16, 0.8, wisps) * 1.7 + 0.22
  const innerEdge = 1 - smoothstepOf(-0.085, 0.028, edge)
  const weave = Math.sin(angle * 29 + Math.sin(angle * 6) * 3 + gas * 2.4) * 0.5 + 0.5
  const lobule = Math.cos(angle * 24 + wisps * 6 + fold * 1.05) * 0.5 + 0.5
  const pocketRadius = depth - (weave * 0.082 + 0.086)
  const pocketWall = Math.abs(pocketRadius) - (lobule * 0.038 + 0.005)
  const crypts =
    (1 - smoothstepOf(-0.014, 0.01, pocketWall)) *
    lobule *
    lobule *
    smoothstepOf(0.2, 0.8, magnetic)
  const fibresInLight = Math.cos(angle - 0.59) * 0.23 + 0.85
  const collarette = depth - (wisps * 0.1 + fold * 0.017 + 0.07)
  const strand =
    Math.exp(Math.abs(collarette) * -106) * smoothstepOf(0.45, 0.76, gas) * 0.78 +
    Math.exp(Math.abs(pocketWall) * -158) * crypts * 0.48
  const iris =
    ((narrow * 2.5 + secondary * 1.3 + ridges * 0.15 + gas * 0.22) *
      flow *
      Math.exp(depth * -3) *
      (1 - crypts * 0.78) *
      fibresInLight +
      strand) *
    open *
    innerEdge
  const grazing = Math.cos(angle - 0.43) * 0.5 + 0.5
  const rim =
    Math.exp(Math.abs(pupil) * -107) *
    (wisps ** 3 * 3.9 + 0.23) *
    (active * 2.4 + (grazing * 0.95 + 0.14))
  const penumbra = Math.exp(Math.abs(pupil) * -20) * (grazing * 0.26 + 0.018)
  const window = smoothstepOf(0.25, 0.62, activity + (wisps - 0.5) * 0.48)
  const wind =
    angle * 19 + Math.sin(angle * 5) * 2.5 + magnetic * 2.55 + fold * 1.22 + edge * 5.9 + gas * 2.8
  const cusp = (Math.cos(wind) * 0.5 + 0.5) ** 3
  const tongue = cusp * (wisps * 0.085 + 0.026) * (active * 0.85 + 0.3)
  const frontDistance = edge - tongue
  const front = Math.exp(Math.abs(frontDistance) * -108) * (wisps * 1.5 + 0.48)
  const outer = Math.exp(Math.abs(frontDistance - 0.021) * -141) * (gas * 0.93)
  const veil = Math.exp(Math.abs(frontDistance) * -24) * (gas * 0.41)
  const sparks = (front + outer + veil) * window * 2.5
  const flameLength = active * wisps * 0.18 + 0.032
  const filament =
    Math.exp(-((Math.max(frontDistance, 0) / flameLength) ** 2)) *
    smoothstepOf(-0.05, 0.001, frontDistance) *
    window *
    (cusp * 0.78 + 0.12) *
    (narrow * 0.62 + secondary * 0.63 + ridges * 0.45)
  return (
    (iris + rim + penumbra + sparks + filament) *
    smoothstepOf(0.06, 0.14, r) *
    (1 - smoothstepOf(0.97, CORONA_REACH, r))
  )
}

/** `evilEyeSkyNode` on plain numbers, for CPU sampling (VIS-53). */
export function evilEyeSkyProfile({ stops, headroom }: SkyProfileArgs): SkyProfile {
  const emotion = emotionProfile(stops)
  return (dir, seconds) => {
    const t = seconds * 0.3
    const ambient = emotion.at(dir, 1.7).color
    const light: [number, number, number] = [
      ambient[0] * 0.013,
      ambient[1] * 0.013,
      ambient[2] * 0.013,
    ]
    const [dx, dy] = pixelNeighbours(dir)
    const pixel = Math.max(
      Math.hypot(dx[0] - dir[0], dx[1] - dir[1], dx[2] - dir[2]),
      Math.hypot(dy[0] - dir[0], dy[1] - dir[1], dy[2] - dir[2]),
    )
    emotion.anchors.forEach((anchor, i) => {
      const share = emotion.weights[i]
      const radius = Math.min(
        EYE_MAX,
        Math.max(EYE_MIN, emotionRadius(share) * EYE_OF_TERRITORY * markSize(share, { min: 0.5 })),
      )
      if (!(skyBandOf(dir, anchor) > Math.sqrt(1 - (CORONA_REACH * radius) ** 2))) return
      const [qx, qy] = skyLocal2DOf(dir, anchor, 1 / radius)
      const amount = occultationOf(qx, qy, t, pixel / radius, i)
      const hue = emotion.colorOf(i)
      for (let k = 0; k < 3; k++) light[k] += hue[k] * amount
    })
    const lift = filmGrainOf(dir, 0.02) + 1
    return skyChromaHeadroomOf([light[0] * lift, light[1] * lift, light[2] * lift], headroom)
  }
}
