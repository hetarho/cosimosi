import { cos, exp2, float, Fn, fwidth, If, sin, varying, vec3, vec4 } from 'three/tsl'

import { skyBand, skyBandOf, skyDir, skyTangentFrame, type SkyAnchor } from './sky-domain.ts'
import { emotionField } from './sky-emotion.ts'
import { markSize, skyChromaHeadroom, skyChromaHeadroomOf, smoothstepOf } from './sky-finish.ts'
import { filmGrain, skySeconds, type SkyNodeArgs } from './sky-node.ts'
import {
  emotionProfile,
  filmGrainOf,
  fwidthOf,
  pixelNeighbours,
  type SkyProfileArgs,
} from './sky-profile.ts'
import type { SkyProfile } from './sky-sampling.ts'

// Floating Lines — fine contours open and close around currents on the sphere.
// Each feeling owns a tilted family. Weight sets the width and number of its lines.
const STRANDS_MAX = 5
const STRANDS_MIN = 2
const STRAND_CORE = 0.016
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))
type Scalar = ReturnType<typeof skySeconds>

/** Rotate the two world-space band axes once when building the material. */
function contourAxes(anchor: SkyAnchor, index: number) {
  const { tangent, bitangent } = skyTangentFrame(anchor)
  const tilt = 1.06 + GOLDEN_ANGLE * index
  const axis = (a: number, b: number): SkyAnchor => [
    tangent[0] * a + bitangent[0] * b,
    tangent[1] * a + bitangent[1] * b,
    tangent[2] * a + bitangent[2] * b,
  ]
  const c = Math.cos(tilt)
  const s = Math.sin(tilt)
  return { anchor, across: axis(c, s), along: axis(-s, c) }
}

/** A tilted eddy turns the contours sideways, with the centre contour passing through its anchor. */
function eddyField(across: Scalar, along: Scalar, facing: Scalar, t: Scalar, index: number) {
  const hand = index % 2 === 0 ? 1 : -1
  const cx = hand * (-0.2 + Math.sin(index * 2.43) * 0.08)
  const cy = 0.28 + Math.cos(index * 1.73) * 0.13
  const u = across.sub(cx)
  const v = along.sub(cy).add(across.mul(hand * 0.36))
  const back = facing.oneMinus()
  const height = exp2(u.mul(u).mul(-11).sub(v.mul(v).mul(6.2)).sub(back.mul(back).mul(2.8)))
  const atAnchor = 2 ** (-cx * cx * 11 - cy * cy * 6.2)
  const rise = sin(t.mul(0.23).add(index * 2.17))
    .mul(0.048)
    .add(0.5)
  return { height, lift: height.sub(facing.mul(atAnchor)).mul(rise).mul(hand) }
}

export function floatingLinesSkyNode({ gradient, time, count, weights, headroom }: SkyNodeArgs) {
  const dir = skyDir()
  const clock = skySeconds(time, 0.22)
  const emotion = emotionField({ gradient, count, weights, dir })
  const families = emotion.anchors.map(contourAxes)
  return Fn(([t]: [typeof clock]) => {
    const light = vec3(0).toVar()
    const pixelAngle = fwidth(dir).length().max(0.00001).toVar()

    // Two broad waves move the whole field. Sine/cosine pairs let every family take a
    // different phase of the same current using a single vec4 across both shader stages.
    const sweep = skyBand(dir, families[0].along)
    const heading = skyBand(dir, families[0].anchor)
    const driftPhase = sweep.mul(3.4).add(heading.mul(1.4)).sub(t.mul(0.39))
    const fanPhase = sweep.mul(3).add(heading.mul(1.41)).sub(t.mul(0.29))
    const current = varying(vec4(sin(driftPhase), cos(driftPhase), cos(fanPhase), sin(fanPhase)))

    for (const [i, family] of families.entries()) {
      const share = emotion.weights[i]
      const strands = Math.max(
        STRANDS_MIN,
        Math.round(markSize(share, { min: STRANDS_MIN / STRANDS_MAX, max: 1 }) * STRANDS_MAX),
      )
      const half = (strands - 1) / 2
      const width = STRAND_CORE * markSize(share, { min: 0.55, max: 1 })
      const seed = i * 2.17
      const c = Math.cos(seed)
      const s = Math.sin(seed)
      const tide = current.x.mul(c).add(current.y.mul(s))
      const opening = current.z.mul(c).sub(current.w.mul(s)).mul(0.5).add(0.5)
      const across = skyBand(dir, family.across)
      const along = skyBand(dir, family.along)
      const facing = skyBand(dir, family.anchor)
      const eddy = eddyField(across, along, facing, t, i)
      const bend = along.mul(tide.mul(0.28).add(facing.mul(0.18)))
      const level = across.add(eddy.lift).sub(bend)
      const gap = opening.mul(opening).mul(0.102).add(eddy.height.mul(0.042)).add(0.009)

      // Compress the nib where the field flattens. Compute all screen derivatives and the
      // colour sample before the branch so neighbouring fragments agree on subpixel coverage.
      const slope = fwidth(level).div(pixelAngle).clamp(0.015, 4).toVar()
      const footprint = fwidth(level).add(fwidth(gap).mul(half)).max(0.00001).toVar()
      const hue = emotion.colorOf(i).toVar()
      const outerOffset = gap.mul((half + 0.53) * (1 + 0.115 * half))
      const support = slope.mul(width * 6).add(footprint.mul(3))
      If(facing.greaterThan(-0.51).and(level.abs().lessThan(outerOffset.add(support))), () => {
        // Neighboring curves can run together. Their nearest distance shades that shared
        // stroke once and stays continuous when the nearest line changes.
        const distance = float(4).toVar()
        for (let j = 0; j < strands; j++) {
          const lane = j - half
          const rake = lane + 0.34 * Math.sin(j * 2.38 + 0.62) - 0.19
          const offset = gap.mul(rake).mul(tide.mul(0.115 * lane).add(1))
          distance.assign(distance.min(level.sub(offset).abs()))
        }
        const lane = level.div(gap).clamp(-half - 0.53, half + 0.53)
        const strand = lane.add(half)
        const nib = cos(strand.mul(2.18)).mul(0.04).add(0.196)
        const core = slope.mul(width).mul(nib)
        const spread = footprint.mul(0.44).pow(2).add(core.mul(core)).sqrt()
        const u = distance.div(spread)
        const square = u.mul(u)
        const ink = core.div(spread).div(square.mul(square.mul(0.16).add(0.87)).add(1))
        const run = along.mul(4.2).add(facing.mul(1.6)).add(tide.mul(0.67))
        const pen = sin(run.mul(1.25).add(seed).add(lane.mul(1.12)).sub(t.mul(0.23))).smoothstep(
          -0.87,
          0.33,
        )
        const grainPhase = along.mul(119).add(facing.mul(73)).add(tide.mul(9)).add(strand.mul(2.1))
        const dry = sin(grainPhase).smoothstep(0.23, 0.93).mul(pen.oneMinus()).mul(0.69).oneMinus()
        const tail = distance.div(support).smoothstep(0.68, 1).oneMinus()
        const stroke = ink.mul(pen.mul(1.62).add(0.38)).mul(dry).mul(tail)
        const reach = facing.add(tide.mul(0.13)).smoothstep(-0.38, 0.75)
        const density = tide.mul(0.13).add(0.85)
        light.addAssign(hue.mul(stroke).mul(reach).mul(density).mul(slope.smoothstep(0.055, 0.28)))
      })
    }
    return skyChromaHeadroom(light.mul(filmGrain(0.018).add(1)), headroom)
  })(clock)
}

type Family = ReturnType<typeof contourAxes>

function linesFieldOf(dir: SkyAnchor, t: number, first: Family, family: Family, i: number) {
  const sweep = skyBandOf(dir, first.along)
  const heading = skyBandOf(dir, first.anchor)
  const driftPhase = sweep * 3.4 + heading * 1.4 - t * 0.39
  const fanPhase = sweep * 3 + heading * 1.41 - t * 0.29
  const seed = i * 2.17
  const c = Math.cos(seed)
  const s = Math.sin(seed)
  const tide = Math.sin(driftPhase) * c + Math.cos(driftPhase) * s
  const opening = (Math.cos(fanPhase) * c - Math.sin(fanPhase) * s) * 0.5 + 0.5
  const across = skyBandOf(dir, family.across)
  const along = skyBandOf(dir, family.along)
  const facing = skyBandOf(dir, family.anchor)
  const hand = i % 2 === 0 ? 1 : -1
  const cx = hand * (-0.2 + Math.sin(i * 2.43) * 0.08)
  const cy = 0.28 + Math.cos(i * 1.73) * 0.13
  const u = across - cx
  const v = along - cy + across * hand * 0.36
  const back = 1 - facing
  const height = 2 ** (u * u * -11 - v * v * 6.2 - back * back * 2.8)
  const atAnchor = 2 ** (-cx * cx * 11 - cy * cy * 6.2)
  const rise = Math.sin(t * 0.23 + i * 2.17) * 0.048 + 0.5
  const lift = (height - facing * atAnchor) * rise * hand
  const bend = along * (tide * 0.28 + facing * 0.18)
  const level = across + lift - bend
  const gap = opening * opening * 0.102 + height * 0.042 + 0.009
  return { tide, along, facing, level, gap, seed }
}

/** `floatingLinesSkyNode` on plain numbers, for CPU sampling (VIS-53). */
export function floatingLinesSkyProfile({ stops, headroom }: SkyProfileArgs): SkyProfile {
  const emotion = emotionProfile(stops)
  const families = emotion.anchors.map(contourAxes)
  return (dir, seconds) => {
    const t = seconds * 0.22
    const [dx, dy] = pixelNeighbours(dir)
    const pixelAngle = Math.max(
      Math.hypot(
        Math.abs(dx[0] - dir[0]) + Math.abs(dy[0] - dir[0]),
        Math.abs(dx[1] - dir[1]) + Math.abs(dy[1] - dir[1]),
        Math.abs(dx[2] - dir[2]) + Math.abs(dy[2] - dir[2]),
      ),
      0.00001,
    )
    const light: [number, number, number] = [0, 0, 0]
    families.forEach((family, i) => {
      const share = emotion.weights[i]
      const strands = Math.max(
        STRANDS_MIN,
        Math.round(markSize(share, { min: STRANDS_MIN / STRANDS_MAX, max: 1 }) * STRANDS_MAX),
      )
      const half = (strands - 1) / 2
      const width = STRAND_CORE * markSize(share, { min: 0.55, max: 1 })
      const field = (d: SkyAnchor) => linesFieldOf(d, t, families[0], family, i)
      const { tide, along, facing, level, gap, seed } = field(dir)
      const levelWidth = fwidthOf(dir, (d) => field(d).level)
      const slope = Math.max(0.015, Math.min(4, levelWidth / pixelAngle))
      const footprint = Math.max(levelWidth + fwidthOf(dir, (d) => field(d).gap) * half, 0.00001)
      const outerOffset = gap * (half + 0.53) * (1 + 0.115 * half)
      const support = slope * width * 6 + footprint * 3
      if (!(facing > -0.51 && Math.abs(level) < outerOffset + support)) return
      let distance = 4
      for (let j = 0; j < strands; j++) {
        const lane = j - half
        const rake = lane + 0.34 * Math.sin(j * 2.38 + 0.62) - 0.19
        const offset = gap * rake * (tide * 0.115 * lane + 1)
        distance = Math.min(distance, Math.abs(level - offset))
      }
      const lane = Math.max(-half - 0.53, Math.min(half + 0.53, level / gap))
      const strand = lane + half
      const nib = Math.cos(strand * 2.18) * 0.04 + 0.196
      const core = slope * width * nib
      const spread = Math.sqrt((footprint * 0.44) ** 2 + core * core)
      const u = distance / spread
      const square = u * u
      const ink = core / spread / (square * (square * 0.16 + 0.87) + 1)
      const run = along * 4.2 + facing * 1.6 + tide * 0.67
      const pen = smoothstepOf(-0.87, 0.33, Math.sin(run * 1.25 + seed + lane * 1.12 - t * 0.23))
      const grainPhase = along * 119 + facing * 73 + tide * 9 + strand * 2.1
      const dry = 1 - smoothstepOf(0.23, 0.93, Math.sin(grainPhase)) * (1 - pen) * 0.69
      const tail = 1 - smoothstepOf(0.68, 1, distance / support)
      const stroke = ink * (pen * 1.62 + 0.38) * dry * tail
      const reach = smoothstepOf(-0.38, 0.75, facing + tide * 0.13)
      const density = tide * 0.13 + 0.85
      const amount = stroke * reach * density * smoothstepOf(0.055, 0.28, slope)
      const hue = emotion.colorOf(i)
      for (let k = 0; k < 3; k++) light[k] += hue[k] * amount
    })
    const lift = filmGrainOf(dir, 0.018) + 1
    return skyChromaHeadroomOf([light[0] * lift, light[1] * lift, light[2] * lift], headroom)
  }
}
