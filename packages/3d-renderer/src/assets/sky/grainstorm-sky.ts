import { float, normalize, sin, smoothstep, vec3 } from 'three/tsl'

import { gnoise } from '../../shader-art/noise'
import { skyCloud, skyDir, skySpin, skySpinOf, type SkyFrameSpin } from './sky-domain.ts'
import { emotionField } from './sky-emotion.ts'
import { skyFinish, skyVoid, skyVoidOf, smoothstepOf } from './sky-finish.ts'
import { filmGrain, skySeconds, type SkyNodeArgs } from './sky-node.ts'
import { fbm01Of, gnoiseOf, type Vec3 } from './sky-noise.ts'
import { emotionProfile, filmGrainOf, skyFinishOf, type SkyProfileArgs } from './sky-profile.ts'
import type { SkyProfile } from './sky-sampling.ts'

// Grainstorm — the same marble as Grainient, printed instead of lit: the grain is the surface, not a
// whisper over it, and the colour is pushed until it survives the grain.
//
// domain   the surface direction, folded the same way Grainient folds it
// field    gnoise driving the fold, plus a second grain layer at a much coarser scale
// emotion  territories read at the warped direction, harder-edged than Grainient's
// finish   heavy grain, lifted saturation, strong contrast
//
// Grain and colour have to move together, which is the whole reason this is a recipe of its own rather
// than a parameter on Grainient. Grain is high-frequency luminance noise: laid over a soft gradient it
// eats the very thing that makes the gradient readable, and the sky turns to television static with a
// hint of hue. So the colour is deliberately harder here — territories with visible boundaries, chroma
// pushed away from the midpoint — and the grain is coarse enough to read as tooth rather than noise.
// Grainient stays the quiet one; this is the one you notice. Its depth gate is TIGHTER than
// Grainient's: heavy grain over a wide fill reads as television static, so the printed marble holds
// less of the sky and leaves more of the night for the grain to sit against.

/** Grain amplitude in the finish — an order above Grainient's whisper. */
const GRAIN = 0.16
/** A second, coarser grain layer: tooth rather than static. */
const TOOTH_SCALE = 0.055
const TOOTH_AMOUNT = 0.13
/** How far colour is pushed from its midpoint, so hue survives the grain sitting on top of it. */
const CONTRAST = 1.42
/** Territories read harder than Grainient's, so the grain has edges to sit against. */
const SHARPNESS = 2.4
/** Where the printed marble thins to nothing, and where it is fully itself. */
const PRINT_FLOOR = 0.24
const PRINT_FULL = 0.9

/** How fast Grainstorm's own clock runs against the sky's seconds. */
const CLOCK = 0.25

/** The turn that carries the printed marble, 0.15 radians per second of its clock. */
export const GRAINSTORM_SPIN: SkyFrameSpin = { axis: [0.25, 1, 0.2], rate: 0.15 * CLOCK }

export function grainstormSkyNode({ gradient, time, count, weights, headroom }: SkyNodeArgs) {
  const t = skySeconds(time, CLOCK)
  // Rotation, not translation, because this frame feeds a normalize below — skyDrift's contract:
  // a translating frame eventually normalizes every fragment to the drift axis and the print dies.
  const p = skySpin(skyDir(), skySeconds(time), GRAINSTORM_SPIN.axis, GRAINSTORM_SPIN.rate).mul(1.8)

  const swirl = gnoise(p)
  const warped = vec3(
    p.x.add(sin(p.y.mul(3).add(t)).mul(0.25)).add(swirl.mul(0.4)),
    p.y.add(sin(p.z.mul(3.5).add(t)).mul(0.3)).add(swirl.mul(0.3)),
    p.z.add(sin(p.x.mul(2.5).sub(t)).mul(0.25)),
  )

  const direction = normalize(warped)
  const emotion = emotionField({
    gradient,
    count,
    weights,
    dir: direction,
    sharpness: SHARPNESS,
  })

  // The marble's own depth, off the same folded direction — the ink only lands where the fold is thick.
  const coverage = smoothstep(float(PRINT_FLOOR), float(PRINT_FULL), skyCloud(direction, 1.15, 3))

  // The coarse layer. Sampled off the same warped frame as the colour, so the tooth belongs to the
  // marble and travels with it instead of sitting on the glass in front of it.
  const tooth = gnoise(warped.mul(TOOTH_SCALE)).mul(TOOTH_AMOUNT)
  const printed = skyVoid(emotion.color.add(tooth), coverage).add(filmGrain(GRAIN * 0.5))

  return skyFinish(printed, { contrast: CONTRAST, grain: GRAIN, headroom })
}

/** `grainstormSkyNode` on plain numbers, for CPU sampling (VIS-53). */
export function grainstormSkyProfile({ stops, headroom }: SkyProfileArgs): SkyProfile {
  const emotion = emotionProfile(stops)
  return (dir, seconds) => {
    const t = seconds * CLOCK
    const s = skySpinOf(dir, seconds, GRAINSTORM_SPIN.axis, GRAINSTORM_SPIN.rate)
    const p: Vec3 = [s[0] * 1.8, s[1] * 1.8, s[2] * 1.8]
    const swirl = gnoiseOf(p)
    const warped: Vec3 = [
      p[0] + Math.sin(p[1] * 3 + t) * 0.25 + swirl * 0.4,
      p[1] + Math.sin(p[2] * 3.5 + t) * 0.3 + swirl * 0.3,
      p[2] + Math.sin(p[0] * 2.5 - t) * 0.25,
    ]
    const n = Math.hypot(...warped) || 1
    const direction: Vec3 = [warped[0] / n, warped[1] / n, warped[2] / n]
    const color = emotion.at(direction, SHARPNESS).color
    const cloud = fbm01Of([direction[0] * 1.15, direction[1] * 1.15, direction[2] * 1.15], {
      octaves: 3,
    })
    const coverage = smoothstepOf(PRINT_FLOOR, PRINT_FULL, cloud)
    const tooth =
      gnoiseOf([warped[0] * TOOTH_SCALE, warped[1] * TOOTH_SCALE, warped[2] * TOOTH_SCALE]) *
      TOOTH_AMOUNT
    const grain = filmGrainOf(dir, GRAIN * 0.5)
    const printed = skyVoidOf([color[0] + tooth, color[1] + tooth, color[2] + tooth], coverage)
    return skyFinishOf([printed[0] + grain, printed[1] + grain, printed[2] + grain], dir, {
      contrast: CONTRAST,
      grain: GRAIN,
      headroom,
    })
  }
}
