import { cos, exp, float, Fn, fwidth, If, sin, vec2, vec3 } from 'three/tsl'

import { skyDir, skyTangentFrame, type SkyAnchor } from './sky-domain.ts'
import { emotionField } from './sky-emotion.ts'
import { markSize, skyChromaHeadroom, skyChromaHeadroomOf, smoothstepOf } from './sky-finish.ts'
import { filmGrain, skySeconds, type SkyNodeArgs } from './sky-node.ts'
import { emotionProfile, filmGrainOf, pixelNeighbours, type SkyProfileArgs } from './sky-profile.ts'
import type { SkyProfile } from './sky-sampling.ts'

const SPEED = 0.6

/** A river of falling light on each feeling's meridian. The pulse has a compact bright head
 * and a long wake only above it. Its phase is continuous across both ends of the period. */
export function lightfallSkyNode({ gradient, time, count, weights, headroom }: SkyNodeArgs) {
  const dir = skyDir()
  const clock = skySeconds(time, SPEED)
  const emotion = emotionField({ gradient, count, weights, dir })
  const azimuth = dir.xz.div(dir.xz.length().max(0.12))
  const polarFade = float(1).sub(dir.y.abs().smoothstep(0.74, 0.98))
  return Fn(([t]: [typeof clock]) => {
    const light = vec3(0).toVar()
    const angularFootprint = fwidth(azimuth).length().toVar()

    for (const [i, anchor] of emotion.anchors.entries()) {
      const tangent = skyTangentFrame(anchor).tangent
      const meridian = Math.atan2(tangent[2], tangent[0])
      const forward = azimuth.dot(vec2(Math.cos(meridian), Math.sin(meridian)))
      const across = azimuth.dot(vec2(-Math.sin(meridian), Math.cos(meridian)))
      const share = emotion.weights[i]
      const width = markSize(share, { min: 0.1, max: 0.73 })
      const strands = 20 + 42 * share
      const river = across.mul(2).div(forward.add(1).max(0.32)).div(width)
      const hue = emotion.colorOf(i).toVar()
      // The wings have faded to black before this boundary. Skip a distant shaft's detailed
      // interference and droplets while retaining its own width and colour where it is visible.
      If(forward.greaterThan(-0.22).and(river.abs().lessThan(3.9)), () => {
        const bend = sin(dir.y.mul(3.2).add(i * 2.19))
          .mul(0.145 / (1 + share))
          .add(sin(dir.y.mul(8.3).add(i * 1.73)).mul(0.018))
        const x = river.add(bend)
        const envelope = exp(x.mul(x).mul(-0.71))
          .mul(forward.smoothstep(-0.22, 0.54))
          .mul(float(1).sub(river.abs().smoothstep(3.2, 3.9)))
        const track = x
          .mul(strands)
          .add(sin(x.mul(4.7).add(i * 1.61)).mul(1.85))
          .add(dir.y.mul(0.85))
        const crossSection = float(1).sub(cos(track))
        const stream = exp(crossSection.mul(-3.4))
        const widthOnScreen = angularFootprint
          .mul((2 * 0.32 * strands) / width)
          .div(forward.add(1).max(0.32))
          .mul(sin(track).abs())
          .add(0.061)
        const thread = exp(crossSection.sub(0.16).abs().div(widthOnScreen).negate()).mul(
          float(0.061).div(widthOnScreen),
        )

        // Flatten the phase across a bright filament. Its leading drop stays compact while the
        // neighbouring filaments, and the two fringes around its wake, fall independently.
        const lane = track.sub(sin(track)).div(strands)
        const seed = sin(lane.mul(7.35).add(i * 1.73))
        const phase = dir.y
          .mul(seed.mul(0.9).add(6.4))
          .add(t.mul(0.64 + (i % 3) * 0.07))
          .add(i * 2.21)
          .add(seed.mul(1.8))
          .add(lane.mul(1.21))
        const distance = float(1).sub(cos(phase))
        const bead = exp(distance.mul(-128))
        const spark = exp(distance.mul(-470)).mul(exp(crossSection.mul(-15)))
        const accent = cos(lane.mul(12.7).add(i * 2.1))
          .mul(0.5)
          .add(0.5)
          .smoothstep(0.24, 0.87)
        const wake = exp(distance.mul(seed.mul(1.45).add(2.25)).negate()).mul(
          sin(phase).smoothstep(-0.1, 0.42),
        )
        const breakUp = cos(phase.mul(4).add(lane.mul(8.7)))
          .mul(0.23)
          .add(0.77)
        const fringes = thread.mul(wake.mul(4.3)).add(stream.mul(wake).mul(0.86))
        const drops = bead
          .mul(stream)
          .mul(accent.mul(7).add(2.1))
          .add(spark.mul(accent.mul(17).add(2.3)))
        const fibres = drops.add(fringes.mul(breakUp).mul(accent.mul(0.65).add(0.62)))
        // Diffuse light shared by the group lifts the spaces immediately around its densest rain.
        const hazePhase = dir.y
          .mul(3.8)
          .add(t.mul(0.39))
          .add(i * 2.48)
        const mist = exp(float(1).sub(cos(hazePhase)).mul(-1.9))
          .mul(0.13)
          .add(bead.mul(stream).mul(0.22))
          .add(0.008)
        light.addAssign(hue.mul(fibres.add(mist).mul(envelope)))
      })
    }
    return skyChromaHeadroom(light.mul(polarFade).mul(filmGrain(0.025).add(1)), headroom)
  })(clock)
}

/** `lightfallSkyNode` on plain numbers, for CPU sampling (VIS-53). */
export function lightfallSkyProfile({ stops, headroom }: SkyProfileArgs): SkyProfile {
  const emotion = emotionProfile(stops)
  const azimuthOf = (d: SkyAnchor): [number, number] => {
    const len = Math.max(Math.hypot(d[0], d[2]), 0.12)
    return [d[0] / len, d[2] / len]
  }
  return (dir, seconds) => {
    const t = seconds * SPEED
    const azimuth = azimuthOf(dir)
    const polarFade = 1 - smoothstepOf(0.74, 0.98, Math.abs(dir[1]))
    const [nx, ny] = pixelNeighbours(dir).map(azimuthOf)
    const footprint = Math.hypot(
      Math.abs(nx[0] - azimuth[0]) + Math.abs(ny[0] - azimuth[0]),
      Math.abs(nx[1] - azimuth[1]) + Math.abs(ny[1] - azimuth[1]),
    )
    const light: [number, number, number] = [0, 0, 0]
    emotion.anchors.forEach((anchor, i) => {
      const tangent = skyTangentFrame(anchor).tangent
      const meridian = Math.atan2(tangent[2], tangent[0])
      const forward = azimuth[0] * Math.cos(meridian) + azimuth[1] * Math.sin(meridian)
      const across = -azimuth[0] * Math.sin(meridian) + azimuth[1] * Math.cos(meridian)
      const share = emotion.weights[i]
      const width = markSize(share, { min: 0.1, max: 0.73 })
      const strands = 20 + 42 * share
      const river = (across * 2) / Math.max(forward + 1, 0.32) / width
      if (!(forward > -0.22 && Math.abs(river) < 3.9)) return
      const bend =
        Math.sin(dir[1] * 3.2 + i * 2.19) * (0.145 / (1 + share)) +
        Math.sin(dir[1] * 8.3 + i * 1.73) * 0.018
      const x = river + bend
      const envelope =
        Math.exp(x * x * -0.71) *
        smoothstepOf(-0.22, 0.54, forward) *
        (1 - smoothstepOf(3.2, 3.9, Math.abs(river)))
      const track = x * strands + Math.sin(x * 4.7 + i * 1.61) * 1.85 + dir[1] * 0.85
      const crossSection = 1 - Math.cos(track)
      const stream = Math.exp(crossSection * -3.4)
      const widthOnScreen =
        ((footprint * ((2 * 0.32 * strands) / width)) / Math.max(forward + 1, 0.32)) *
          Math.abs(Math.sin(track)) +
        0.061
      const thread =
        Math.exp(-Math.abs(crossSection - 0.16) / widthOnScreen) * (0.061 / widthOnScreen)
      const lane = (track - Math.sin(track)) / strands
      const seed = Math.sin(lane * 7.35 + i * 1.73)
      const phase =
        dir[1] * (seed * 0.9 + 6.4) +
        t * (0.64 + (i % 3) * 0.07) +
        i * 2.21 +
        seed * 1.8 +
        lane * 1.21
      const distance = 1 - Math.cos(phase)
      const bead = Math.exp(distance * -128)
      const spark = Math.exp(distance * -470) * Math.exp(crossSection * -15)
      const accent = smoothstepOf(0.24, 0.87, Math.cos(lane * 12.7 + i * 2.1) * 0.5 + 0.5)
      const wake =
        Math.exp(-(distance * (seed * 1.45 + 2.25))) * smoothstepOf(-0.1, 0.42, Math.sin(phase))
      const breakUp = Math.cos(phase * 4 + lane * 8.7) * 0.23 + 0.77
      const fringes = thread * (wake * 4.3) + stream * wake * 0.86
      const drops = bead * stream * (accent * 7 + 2.1) + spark * (accent * 17 + 2.3)
      const fibres = drops + fringes * breakUp * (accent * 0.65 + 0.62)
      const hazePhase = dir[1] * 3.8 + t * 0.39 + i * 2.48
      const mist = Math.exp((1 - Math.cos(hazePhase)) * -1.9) * 0.13 + bead * stream * 0.22 + 0.008
      const hue = emotion.colorOf(i)
      for (let k = 0; k < 3; k++) light[k] += hue[k] * (fibres + mist) * envelope
    })
    const lift = polarFade * (filmGrainOf(dir, 0.025) + 1)
    return skyChromaHeadroomOf([light[0] * lift, light[1] * lift, light[2] * lift], headroom)
  }
}
