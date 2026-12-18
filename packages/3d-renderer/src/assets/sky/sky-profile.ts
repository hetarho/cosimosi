import { emotionRampColorOf, type GradientStop } from './emotion-gradient.ts'
import { skyTangentFrame, type SkyAnchor } from './sky-domain.ts'
import { emotionAnchors, emotionCenters, emotionSharesOf } from './sky-emotion.ts'
import { skyHeadroomOf } from './sky-finish.ts'
import type { SkyRgb } from './sky-sampling.ts'

// What a recipe's pure profile is written against: the same inputs its TSL builder gets (the emotion
// stops behind the ramp, the headroom), with the shared node arithmetic (`emotionField`, `filmGrain`,
// `skyFinish`, a pixel derivative) on plain numbers. A profile mirrors its recipe's builder term for
// term, so the two are edited together (VIS-53).

export interface SkyProfileArgs {
  readonly painting?: (u: number, v: number) => [number, number, number]
  /** The emotion stops the ramp is painted from, primary-first. */
  readonly stops: readonly GradientStop[]
  /** The recipe's ceiling (`rendering.emotion_sky_headroom.*`). */
  readonly headroom: number
}

/** The angle one screen pixel spans at the design bench, which `fwidth` and `dFdx` measure in. */
export const SKY_PROFILE_PIXEL = 0.0012

type Rgb = [number, number, number]

function linear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** The ramp as the shader reads it: an sRGB texture, decoded to linear light by the sampler. */
export function rampLinearOf(stops: readonly GradientStop[], t: number): Rgb {
  const [r, g, b] = emotionRampColorOf(stops, Math.max(0, Math.min(1, t)))
  return [linear(r), linear(g), linear(b)]
}

/** `emotionField` on plain numbers: per-feeling colours plus the partition at a direction. */
export function emotionProfile(stops: readonly GradientStop[]) {
  const count = Math.max(1, stops.length)
  const total = stops.reduce((sum, s) => sum + Math.max(s.weight, 0), 0)
  const weights = stops.map((s) => (total > 0 ? Math.max(s.weight, 0) / total : 1 / count))
  const centers = emotionCenters(weights, count)
  const colors = centers.map((t) => rampLinearOf(stops, t))
  return {
    count,
    weights,
    anchors: emotionAnchors(count),
    colorOf: (i: number): Rgb => colors[Math.max(0, Math.min(count - 1, i))],
    at(dir: SkyAnchor, sharpness = 2) {
      const { shares, presence } = emotionSharesOf(dir, weights, count, sharpness)
      const color: Rgb = [0, 0, 0]
      shares.forEach((share, i) => {
        for (let k = 0; k < 3; k++) color[k] += colors[i][k] * share
      })
      return { shares, presence, color }
    },
  }
}

/** `filmGrain` on a plain direction. */
export function filmGrainOf(dir: SkyAnchor, amp = 0.05): number {
  const v = Math.sin((dir[0] * 12.9898 + dir[1] * 78.233 + dir[2] * 45.164) * 300) * 43758.5453
  return (v - Math.floor(v) - 0.5) * amp
}

/** `skyFinish` on a plain colour at a direction. */
export function skyFinishOf(
  color: SkyRgb,
  dir: SkyAnchor,
  { contrast = 1.1, grain = 0.04, headroom = 1 } = {},
): Rgb {
  const g = filmGrainOf(dir, grain)
  const contrasted: Rgb = [0, 1, 2].map((k) => (color[k] - 0.5) * contrast + 0.5 + g) as Rgb
  const held = headroom < 1 ? skyHeadroomOf(contrasted, headroom) : contrasted
  return held.map((c) => Math.max(0, Math.min(1, c))) as Rgb
}

/** The two directions one pixel away from `dir` across the sphere — what a screen derivative
 *  differences against. */
export function pixelNeighbours(dir: SkyAnchor): [SkyAnchor, SkyAnchor] {
  const { tangent, bitangent } = skyTangentFrame(dir)
  const step = (axis: SkyAnchor): SkyAnchor => {
    const v = [0, 1, 2].map((k) => dir[k] + axis[k] * SKY_PROFILE_PIXEL)
    const n = Math.hypot(v[0], v[1], v[2])
    return [v[0] / n, v[1] / n, v[2] / n]
  }
  return [step(tangent), step(bitangent)]
}

/** `fwidth` of a scalar a profile computes from the direction. */
export function fwidthOf(dir: SkyAnchor, value: (d: SkyAnchor) => number): number {
  const here = value(dir)
  const [dx, dy] = pixelNeighbours(dir)
  return Math.abs(value(dx) - here) + Math.abs(value(dy) - here)
}

/** Multiply a colour by a scalar. */
export function scaleRgb(color: SkyRgb, s: number): Rgb {
  return [color[0] * s, color[1] * s, color[2] * s]
}
