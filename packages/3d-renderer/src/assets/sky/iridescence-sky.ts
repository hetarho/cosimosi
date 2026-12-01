import { cos, exp, float, fwidth, sin, varying, vec3 } from 'three/tsl'

import { fbm, gnoise } from '../../shader-art/noise'
import { skyBand, skyDir, skyDrift } from './sky-domain.ts'
import { emotionField } from './sky-emotion.ts'
import { skyChromaHeadroom } from './sky-finish.ts'
import { filmGrain, floatAcc, sampleRamp, skySeconds, type SkyNodeArgs } from './sky-node.ts'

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
  if (count === 0) return sampleRamp(gradient, 0.5)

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
