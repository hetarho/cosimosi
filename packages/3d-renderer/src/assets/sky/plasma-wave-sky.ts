import {
  atan,
  cos,
  cross,
  dFdx,
  dFdy,
  dot,
  exp,
  float,
  Fn,
  If,
  positionLocal,
  sin,
  varying,
  vec3,
  vec4,
} from 'three/tsl'

import { skyDir, skyTangentFrame } from './sky-domain.ts'
import { emotionField } from './sky-emotion.ts'
import { markSize, skyChromaHeadroom } from './sky-finish.ts'
import { sampleRamp, skySeconds, type SkyNodeArgs } from './sky-node.ts'

const CORE_TIGHT_MAX = 58
const CORE_TIGHT_MIN = 30
const THIRD_BEND = 0.143
const SECOND_BEND = 0.086
const FIFTH_BEND = 0.037
const MAX_BEND = THIRD_BEND + SECOND_BEND + FIFTH_BEND
const OUTER_RADIUS = 4.9

type Scalar = ReturnType<typeof skySeconds>

/** Integrate a narrow conducting strand over a pixel, even where it turns edge-on. */
function strand(distance: Scalar, pixel: Scalar, sharpness: number) {
  const variance = pixel
    .mul(pixel)
    .mul(sharpness * 0.25)
    .add(1)
  return exp(distance.mul(distance).mul(-sharpness).div(variance)).div(variance.sqrt())
}

/** The pinch runs around the closed angular coordinate. A few packets constrict into
 * a hot conducting core, then expel asymmetric streamers into the cooler sheath. */
function discharge(az: Scalar, x: Scalar, t: Scalar, i: number, footprint: Scalar) {
  const phase = az
    .mul(3)
    .sub(t.mul(0.4))
    .add(i * 0.83)
    .add(sin(az.mul(2).add(t.mul(0.19))).mul(0.28))
  const chargePhase = cos(phase)
  const surge = chargePhase.smoothstep(0.16, 0.985)
  const knot = chargePhase.mul(0.5).add(0.5).pow(120)
  const tail = cos(phase.sub(0.39)).smoothstep(0.64, 0.97)
  const kick = sin(phase).max(0).mul(tail)
  const packet = az
    .mul(13)
    .sub(t.mul(0.68))
    .add(sin(az.mul(5).add(i)).mul(1.75))
  const pinch = cos(packet.add(0.51)).mul(0.5).add(0.5).pow(7).mul(surge)
  const twist = packet.add(sin(phase.mul(3)).mul(0.75))
  const ripple = sin(twist)
  const fine = sin(az.mul(43).add(t.mul(0.7)).add(ripple.mul(1.8)))
  const d = x.sub(ripple.mul(0.29).add(fine.mul(0.18)).mul(surge.mul(1.1).add(0.065)))
  const constriction = knot.mul(1.4).add(1)
  const core = strand(d.mul(constriction), footprint.mul(constriction), 78).mul(
    surge.mul(1.2).add(pinch.mul(4.4)).add(knot.mul(13)).add(0.66),
  )
  const gas = exp(d.mul(d).mul(-3.6)).mul(surge.mul(0.27).add(pinch.mul(0.79)).add(0.085))

  const span = surge
    .mul(1.55)
    .add(0.045)
    .mul(float(1).sub(pinch.mul(0.78)))
  const branchA = d.sub(ripple.mul(0.82).add(0.51).mul(span))
  const branchB = d.add(sin(twist.add(0.84)).mul(span).mul(0.69))
  const front = cos(twist).mul(0.5).add(0.5)
  const filaments = strand(branchA, footprint, 75)
    .mul(front.mul(1.45).add(0.51))
    .add(strand(branchB, footprint, 100).mul(float(1).sub(front).mul(0.88).add(0.15)))
    .mul(surge)
  const wall = d.sub(sin(phase.add(0.72)).mul(surge.mul(0.55).add(0.69)))
  const sheath = exp(wall.mul(wall).mul(-18))
    .mul(surge.mul(0.28).add(0.05))
    .add(exp(x.mul(x).mul(-0.82)).mul(surge.mul(0.09).add(0.039)))
  const flare = exp(d.mul(d).mul(-4.3))
    .mul(knot.mul(2.9))
    .add(exp(d.mul(d).mul(-0.65)).mul(knot.mul(0.25)))
  const jet = d.sub(kick.mul(4.9).mul(fine.mul(0.22).add(ripple.mul(0.24)).add(1)))
  const backJet = d.add(kick.mul(2.15).mul(fine.mul(0.14).add(1)))
  const jets = strand(jet, footprint, 69)
    .mul(2.85)
    .add(strand(backJet, footprint, 83).mul(0.86))
    .mul(tail)
    .mul(sin(phase).smoothstep(0.015, 0.22))
  return core
    .add(gas)
    .add(filaments)
    .add(sheath)
    .add(flare)
    .add(jets)
    .mul(float(1).sub(x.abs().smoothstep(4, OUTER_RADIUS)))
}

/** Each feeling owns one tumbling closed discharge. Its charge travels along that ring. */
export function plasmaWaveSkyNode({ gradient, time, count, weights, headroom }: SkyNodeArgs) {
  if (count === 0) return sampleRamp(gradient, 0.5)
  const dir = skyDir()
  const clock = skySeconds(time)
  const emotion = emotionField({ gradient, count, weights, dir, sharpness: 1.5 })
  // The territory wash changes slowly. Its fourth component brings the same host clock to every branch.
  const ambientAndTime = varying(vec4(emotion.color, clock))
  const sharedTime = ambientAndTime.w
  const frames = emotion.anchors.map((anchor, i) => {
    const frame = skyTangentFrame(anchor)
    const seed = vec3(...anchor)
    const spin = sharedTime.mul(0.066 + i * 0.003).add(0.52 + i * 2.41)
    const tilt = sin(sharedTime.mul(0.09).add(i * 0.91))
      .mul(0.1)
      .add(0.98)
    const tiltSin = sin(tilt)
    const tiltCos = cos(tilt)
    const radial = vec3(...frame.tangent)
      .mul(cos(spin))
      .add(vec3(...frame.bitangent).mul(sin(spin)))
    const axis = seed.mul(tiltCos).add(radial.mul(tiltSin))
    const tangent = radial.mul(tiltCos).sub(seed.mul(tiltSin))
    const binormal = cross(seed, radial)
    const thirdPhase = sharedTime.mul(0.23).add(i * 1.42)
    const secondPhase = sharedTime.mul(-0.17).add(i * 0.53)
    const fifthPhase = sharedTime.mul(0.13).add(i * 1.74)
    // The anchor has bearing π in this frame. Cancel its bends here so the opening keeps its own current.
    const target = tiltCos
      .add(sin(sharedTime.mul(0.3).add(i * 1.26)).mul(0.051))
      .sub(sin(thirdPhase).mul(THIRD_BEND))
      .add(sin(secondPhase).mul(SECOND_BEND))
      .sub(sin(fifthPhase).mul(FIFTH_BEND))
      .clamp(0.15, 0.78)
    // Project the unnormalised position first. Linear interpolation preserves these three dot products.
    return {
      projection: varying(
        vec4(
          dot(positionLocal, tangent),
          dot(positionLocal, binormal),
          dot(positionLocal, axis),
          target,
        ),
      ),
      thirdPhase,
      secondPhase,
      fifthPhase,
    }
  })
  const ambient = ambientAndTime.xyz
  return Fn(([t]: [typeof clock]) => {
    const light = ambient.mul(0.009).toVar()
    // Orthogonal frames preserve length, including its pixel footprint. Carry it only once.
    const inFirstFrame = frames[0].projection.xyz
    const invRadius = float(1).div(inFirstFrame.length()).toVar()
    const direction = inFirstFrame.mul(invRadius)
    const pixel = dFdx(direction).length().max(dFdy(direction).length()).toVar()
    for (let i = 0; i < frames.length; i++) {
      const { projection, thirdPhase, secondPhase, fifthPhase } = frames[i]
      const target = projection.w
      const axisHeight = projection.z.mul(invRadius)
      const latitude = axisHeight.sub(target)
      const tight =
        CORE_TIGHT_MAX -
        (CORE_TIGHT_MAX - CORE_TIGHT_MIN) * markSize(emotion.weights[i], { min: 0 })
      const hue = emotion.colorOf(i).toVar()
      // Both bounds sit beyond the smooth end of the sheath. The inner discharge is rarely evaluated in empty space.
      If(latitude.abs().lessThan(MAX_BEND + OUTER_RADIUS / tight), () => {
        const tx = projection.x
        const ty = projection.y
        const az = atan(ty, tx.abs().add(ty.abs()).lessThan(0.00001).select(float(1), tx))
        const bend = sin(az.mul(3).add(thirdPhase))
          .mul(THIRD_BEND)
          .add(sin(az.mul(2).add(secondPhase)).mul(SECOND_BEND))
          .add(sin(az.mul(5).add(fifthPhase)).mul(FIFTH_BEND))
        const bendFade = float(1).sub(axisHeight.abs().smoothstep(0.82, 0.97))
        const x = latitude.add(bend.mul(bendFade)).mul(tight)
        If(x.abs().lessThan(OUTER_RADIUS), () => {
          const emission = discharge(az, x, t, i, pixel.mul(tight))
          light.addAssign(hue.mul(emission))
        })
      })
    }
    return skyChromaHeadroom(light, headroom)
  })(sharedTime)
}
