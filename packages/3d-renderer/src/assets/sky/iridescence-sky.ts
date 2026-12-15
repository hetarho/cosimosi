import { cos, exp, float, fwidth, sin, varying, vec3 } from 'three/tsl'

import { fbm, gnoise } from '../../shader-art/noise'
import { skyBand, skyBandOf, skyDir, skyDrift, type SkyAnchor } from './sky-domain.ts'
import { emotionField } from './sky-emotion.ts'
import { skyChromaHeadroom, skyChromaHeadroomOf, smoothstepOf } from './sky-finish.ts'
import { filmGrain, floatAcc, skySeconds, type SkyNodeArgs } from './sky-node.ts'
import { fbmOf, gnoiseOf, type Vec3 } from './sky-noise.ts'
import { emotionProfile, filmGrainOf, fwidthOf, type SkyProfileArgs } from './sky-profile.ts'
import type { SkyProfile } from './sky-sampling.ts'

// Iridescence — an oil-slick sheen rolling across the sky.
//
// domain   the surface direction, and only the direction
// field    a feedback integrator whose two terms fold into one another; the fold is what makes the
//          sheen roll rather than merely shift
// emotion  the territory blend, so the sheen rolls THROUGH the feelings present
// finish   chromatic headroom and fine grain
//
// NO CHART. The integrator wants two coordinates, and the tempting way to get them is to project the
// sphere onto a plane. That is precisely what cannot be done here: a chart has to gather the sphere
// somewhere, and the gather is visible as a pinch — a sheet of paper drawn to a corner — with the
// integrator's frequency diverging into it. Compressing the chart into a disk softens the gather
// without removing it. So the two coordinates are two ORTHOGONAL scalar fields sampled on the direction
// itself: fbm on the sphere has nothing to gather, and the fold is the effect, so the look is intact.

const SPEED = 0.6
const TAPS = 8
const FIELD_SCALE = 1.35

/** The two signed film coordinates retain three octaves at gains 2, 1 and ½. Only the
 * widest swell uses the mesh; both finer octaves and the folds they drive stay per pixel. */
function filmCoordinate(position: ReturnType<typeof skyDrift>) {
  return varying(gnoise(position))
    .mul(2)
    .add(fbm(position.mul(2), { octaves: 2 }))
}

export function iridescenceSkyNode({ gradient, time, count, weights, headroom }: SkyNodeArgs) {
  const dir = skyDir()
  const t = skySeconds(time, SPEED)

  // Two independent fields on the sphere stand in for the chart's two axes. Centred on zero so the
  // integrator swings both ways, exactly as it did over a signed plane.
  const drifted = skyDrift(dir.mul(FIELD_SCALE), t.mul(0.05), [0, 0, 1])
  const px = filmCoordinate(drifted)
  const py = filmCoordinate(drifted.add(vec3(11.3, 4.7, 2.1)))

  // The feedback loop, unrolled: each pass bends the next through the last.
  let a = floatAcc()
  let d = t.mul(-0.5)
  for (let i = 0; i < TAPS; i++) {
    a = a.add(cos(float(i).sub(d).sub(a.mul(px))))
    d = d.add(sin(py.mul(i).add(a)))
  }
  d = d.add(t.mul(0.5))

  // One rolling sheet, with the feedback folds riding on its slower thickness field. Where
  // the film thins, an inner bright contour and a weaker outer fringe border the bare pools.
  const fold = sin(a.mul(0.8).add(d.mul(0.65)))
  const tilt = skyBand(dir, [0.4, 0.59, 0.13])
  const depth = px.mul(0.43).add(py.mul(0.22)).add(tilt.mul(0.37)).add(fold.mul(0.09))
  const film = depth.smoothstep(-0.035, 0.26)
  const sheen = cos(px.mul(d).add(py.mul(a).mul(0.65)))
    .mul(0.5)
    .add(0.5)
  const shoulderOffset = depth.sub(0.18)
  const shoulder = exp(shoulderOffset.mul(shoulderOffset).mul(-26))
  const grazing = cos(py.mul(2.5).add(tilt.mul(3.4)).add(fold.mul(0.33)))
    .mul(0.5)
    .add(0.5)
  const reflection = cos(depth.mul(13).add(py.mul(1.6)).add(fold.mul(0.16)))
    .mul(0.5)
    .add(0.5)
  const body = film.mul(shoulder.mul(sheen.mul(0.58).add(0.2)).add(reflection.mul(0.19)).add(0.043))
  // A grazing edge resolves into a thin pair. The second order opens widest on the exposed
  // face and falls away elsewhere; subpixel folds share their energy over the pixel footprint.
  const footprint = fwidth(depth).mul(0.5)
  const gap = grazing.mul(0.077).add(0.049)
  const w = footprint.add(0.027)
  const rim = exp(depth.sub(0.034).abs().div(w).negate()).mul(float(0.027).div(w))
  const echoWidth = footprint.add(0.014)
  const fringe = exp(depth.add(gap).abs().div(echoWidth).negate()).mul(float(0.014).div(echoWidth))
  const edge = rim
    .mul(grazing.mul(grazing).mul(6.2).add(1.38))
    .add(fringe.mul(grazing.mul(2.3).add(0.54)))
  const light = body.add(edge).add(0.009)
  const emotion = emotionField({ gradient, count, weights, dir, sharpness: 2.45 })
  return skyChromaHeadroom(emotion.color.mul(light.mul(filmGrain(0.035).add(1))), headroom)
}

function filmCoordinateOf(p: Vec3): number {
  return gnoiseOf(p) * 2 + fbmOf([p[0] * 2, p[1] * 2, p[2] * 2], { octaves: 2 })
}

function filmOf(dir: SkyAnchor, t: number) {
  const drifted: Vec3 = [
    dir[0] * FIELD_SCALE,
    dir[1] * FIELD_SCALE,
    dir[2] * FIELD_SCALE + t * 0.05,
  ]
  const px = filmCoordinateOf(drifted)
  const py = filmCoordinateOf([drifted[0] + 11.3, drifted[1] + 4.7, drifted[2] + 2.1])
  let a = 0
  let d = t * -0.5
  for (let i = 0; i < TAPS; i++) {
    a += Math.cos(i - d - a * px)
    d += Math.sin(py * i + a)
  }
  d += t * 0.5
  const fold = Math.sin(a * 0.8 + d * 0.65)
  const tilt = skyBandOf(dir, [0.4, 0.59, 0.13])
  const depth = px * 0.43 + py * 0.22 + tilt * 0.37 + fold * 0.09
  return { px, py, a, d, fold, tilt, depth }
}

/** `iridescenceSkyNode` on plain numbers, for CPU sampling (VIS-53). */
export function iridescenceSkyProfile({ stops, headroom }: SkyProfileArgs): SkyProfile {
  const emotion = emotionProfile(stops)
  return (dir, seconds) => {
    const t = seconds * SPEED
    const { px, py, a, d, fold, tilt, depth } = filmOf(dir, t)
    const film = smoothstepOf(-0.035, 0.26, depth)
    const sheen = Math.cos(px * d + py * a * 0.65) * 0.5 + 0.5
    const shoulder = Math.exp((depth - 0.18) ** 2 * -26)
    const grazing = Math.cos(py * 2.5 + tilt * 3.4 + fold * 0.33) * 0.5 + 0.5
    const reflection = Math.cos(depth * 13 + py * 1.6 + fold * 0.16) * 0.5 + 0.5
    const body = film * (shoulder * (sheen * 0.58 + 0.2) + reflection * 0.19 + 0.043)
    const footprint = fwidthOf(dir, (n) => filmOf(n, t).depth) * 0.5
    const gap = grazing * 0.077 + 0.049
    const w = footprint + 0.027
    const rim = Math.exp(-Math.abs(depth - 0.034) / w) * (0.027 / w)
    const echoWidth = footprint + 0.014
    const fringe = Math.exp(-Math.abs(depth + gap) / echoWidth) * (0.014 / echoWidth)
    const edge = rim * (grazing * grazing * 6.2 + 1.38) + fringe * (grazing * 2.3 + 0.54)
    const light = (body + edge + 0.009) * (filmGrainOf(dir, 0.035) + 1)
    const color = emotion.at(dir, 2.45).color
    return skyChromaHeadroomOf([color[0] * light, color[1] * light, color[2] * light], headroom)
  }
}
