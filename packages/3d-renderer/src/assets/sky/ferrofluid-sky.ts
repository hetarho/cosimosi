import { cos, dot, exp, float, fract, fwidth, normalize, reflect, sin, vec3 } from 'three/tsl'

import { fbm01 } from '../../shader-art/noise'
import { skyBandOf, skyDir, skyDrift, type SkyAnchor } from './sky-domain.ts'
import { emotionField } from './sky-emotion.ts'
import { skyChromaHeadroom, skyChromaHeadroomOf, smoothstepOf } from './sky-finish.ts'
import { filmGrain, skySeconds, type SkyNodeArgs } from './sky-node.ts'
import { fbm01Of, type Vec3 } from './sky-noise.ts'
import { emotionProfile, filmGrainOf, fwidthOf, type SkyProfileArgs } from './sky-profile.ts'
import type { SkyProfile } from './sky-sampling.ts'

type SkyScalar = ReturnType<typeof skySeconds>

function gaussian(distance: SkyScalar, falloff: number) {
  return exp(distance.mul(distance).mul(-falloff))
}

/** The visible height solves side² + (axial − lean × z)² + bevel = (1 − z)².
 * Use the equivalent root with a positive denominator to avoid cancellation as the peak stands up.
 * Reject the cone beyond its tip. A pixel-wide edge smooths its grazing silhouette. */
function magneticPeak(side: SkyScalar, axial: SkyScalar, strain: SkyScalar) {
  const lean = strain.mul(1.76).add(0.46)
  const a = lean.mul(lean).sub(1)
  const b = float(1).sub(lean.mul(axial))
  const center = side.mul(side).add(axial.mul(axial))
  const c = center.add(float(1).sub(strain).mul(0.052)).sub(0.994)
  const discriminant = b.mul(b).sub(a.mul(c))
  const root = discriminant.max(0).sqrt()
  const depth = b
    .greaterThan(0)
    .select(c.negate().div(b.add(root).max(0.001)), root.sub(b).div(a.max(0.001)))
  const edgeWidth = fwidth(discriminant).mul(1.4).max(0.032)
  const body = depth
    .smoothstep(-0.025, 0.08)
    .mul(discriminant.smoothstep(0.001, edgeWidth))
    .mul(float(1).sub(depth.smoothstep(0.965, 1)))
  const z = depth.clamp(0, 1)
  const foot = float(1).sub(z)
  const flank = axial.sub(lean.mul(z))
  const normal = normalize(
    vec3(side, flank, root.mul(foot.mul(0.74).add(0.37)).add(foot.mul(foot).mul(0.37)).add(0.012)),
  )
  return { depth: z, discriminant, normal, coverage: body, radiusSquared: center }
}

/** A magnetic raft buckles into rows of liquid peaks. Each peak has a conical
 * tip, a rounded foot and a narrow meniscus where it meets the dark pool. */
export function ferrofluidSkyNode({ gradient, time, count, weights, headroom }: SkyNodeArgs) {
  const dir = skyDir()
  const drift = skyDrift(dir.mul(1.9), skySeconds(time, 0.045), [0, 0, 1])
  const curl = fbm01(drift, { octaves: 3, gain: 0.28 })
  const pressure = fbm01(drift.mul(0.8).add(vec3(5.2, 1.3, 0)), { octaves: 3, gain: 0.3 })
  const pool = fbm01(drift.mul(0.62).add(vec3(-1.5, 4.6, 1.9)), { octaves: 2 })

  // Two pressure waves, bent by independent three-dimensional fields, set the row and peak spacing.
  const u = dot(dir, vec3(0.89, 0.39, -0.22))
    .mul(3.36)
    .add(curl.mul(1.15))
  const v = dot(dir, vec3(-0.35, 0.76, 0.55))
    .mul(4.05)
    .add(pressure.mul(1.18))
    .add(sin(u.mul(Math.PI)).mul(0.28))
    .add(sin(dot(dir, vec3(0.34, -0.58, 0.73)).mul(3.3)).mul(0.37))
  const across = fract(u.add(0.5)).mul(2).sub(1)
  const along = fract(v.add(0.5)).mul(2).sub(1)
  const density = pool.smoothstep(0.27, 0.7)
  const neighbour = cos(u.mul(Math.PI)).mul(cos(v.mul(Math.PI)))
  const strain = pressure
    .sub(0.45)
    .mul(1.42)
    .add(pool.sub(0.47))
    .add(sin(u.mul(2.4)).mul(0.12))
    .add(neighbour.mul(0.13))
    .smoothstep(-0.16, 0.26)
  const width = pressure
    .mul(0.19)
    .add(density.mul(0.31))
    .add(strain.mul(0.13))
    .add(neighbour.mul(0.1))
    .add(0.41)
  const x = across.div(width)
  const y = along.add(strain.mul(0.17).add(0.15)).div(width)
  const twist = curl
    .sub(0.47)
    .mul(1.9)
    .add(sin(dot(dir, vec3(-0.43, 0.67, 0.59)).mul(3.8)).mul(0.42))
    .add(sin(v.mul(Math.PI)).mul(0.22))
  const side = x.mul(cos(twist)).sub(y.mul(sin(twist)))
  const aspect = float(1).sub(strain).mul(0.33).add(0.46)
  const axial = x
    .mul(sin(twist))
    .add(y.mul(cos(twist)))
    .div(aspect)

  // Fold each periodic patch into its neighbours only after the peak has faded away.
  const patch = float(1).sub(across.abs().max(along.abs()).smoothstep(0.91, 0.995))
  const peak = magneticPeak(side, axial, strain)
  const { depth: z, normal, discriminant } = peak
  const body = peak.coverage.mul(patch)
  // Curved flanks reflect a broad strip and a narrow one. High-strain tips catch
  // a concentrated glint, while the foot carries a fainter second meniscus.
  const ray = reflect(vec3(0.13, -0.18, -0.975), normal)
  const edge = dot(ray, vec3(0.33, 0.88, 0.34)).sub(pressure.mul(0.36).add(0.19))
  const litSide = ray.x.mul(0.53).add(0.65).clamp(0.08, 1)
  const reflected = gaussian(edge, 16).mul(0.76).add(gaussian(edge, 670).mul(4.2)).mul(litSide)
  const grazing = exp(discriminant.max(0).mul(-14))
    .mul(ray.y.mul(0.75).add(0.5).clamp(0.05, 1))
    .mul(strain)
    .mul(2.2)
  const strip = dot(ray, vec3(-0.76, 0.23, 0.61)).sub(0.32)
  const secondLight = gaussian(strip, 100).mul(0.6).add(gaussian(strip, 500).mul(strain).mul(1.25))
  const glintOnShoulder = dot(normal, vec3(-0.56, -0.42, 0.714))
    .clamp(0, 1)
    .pow(54)
    .mul(strain.mul(3.3).add(0.4))
  const wash = normal.y.mul(-0.11).add(0.135).mul(z.mul(0.7).add(0.3))
  const wet = peak.radiusSquared.max(0.001).sqrt().sub(0.99)
  const lip = wet.add(0.055).add(pressure.sub(0.5).mul(0.06))
  const meniscus = exp(wet.abs().mul(-38))
    .add(gaussian(lip, 2400).mul(0.48))
    .mul(x.mul(-0.66).add(y.mul(0.38)).add(0.31).clamp(0, 1))
    .mul(exp(z.mul(-9)))
    .mul(pressure.mul(1.2).add(0.25))

  // Some neighbouring feet share a pool; others withdraw completely into night.
  const bank = across.add(sin(v.mul(Math.PI * 2).add(pressure)).mul(0.17))
  const bankWidth = density.mul(0.23).add(0.29)
  const slope = bank.div(bankWidth)
  const envelope = pool
    .add(pressure.sub(0.5).mul(0.5))
    .add(sin(v.mul(2.4)).mul(0.12))
    .smoothstep(0.34, 0.61)
  const shoulder = gaussian(slope, 0.95).mul(0.38)
  const vein = slope.add(0.55)
  // The finite-width bank vanishes at the wrap between adjacent rows.
  const continuousBank = float(1).sub(across.abs().smoothstep(0.86, 1))
  const bankLight = gaussian(vein, 12)
    .mul(0.53)
    .add(gaussian(vein, 180).mul(0.82))
    .add(shoulder)
    .mul(envelope)
    .mul(continuousBank)
  // The fluid pinches into a few smaller beads at the neck of a gathering row.
  const beadRadius = strain.mul(0.13).add(0.1)
  const bx = across.add(0.2).add(pressure.sub(0.5).mul(0.4)).div(beadRadius)
  const by = along.add(0.71).sub(curl.sub(0.5).mul(0.3)).div(beadRadius.mul(0.76))
  const beadDisk = bx.mul(bx).add(by.mul(by))
  const bead = float(1)
    .sub(beadDisk.smoothstep(0.63, 1.0))
    .mul(envelope)
    .mul(strain.smoothstep(0.25, 0.68))
  const glint = bx
    .add(0.38)
    .mul(bx.add(0.38))
    .add(by.add(0.34).mul(by.add(0.34)))
  const beadLight = exp(glint.mul(-11)).mul(2.85).add(by.mul(-0.14).add(0.22))
  const light = reflected
    .add(secondLight)
    .add(glintOnShoulder)
    .add(wash)
    .add(grazing)
    .mul(body)
    .add(meniscus.mul(patch))
    .add(bankLight.mul(float(1).sub(body.mul(0.94))))
    .add(bead.mul(beadLight).mul(patch))
    .add(0.007)
  const emotion = emotionField({ gradient, count, weights, dir, sharpness: 1.6 })
  return skyChromaHeadroom(emotion.color.mul(light).mul(filmGrain(0.018).add(1)), headroom)
}

const fractOf = (x: number) => x - Math.floor(x)
const gaussianOf = (distance: number, falloff: number) => Math.exp(distance * distance * -falloff)

function raftOf(dir: SkyAnchor, seconds: number) {
  const k = seconds * 0.045
  const drift: Vec3 = [dir[0] * 1.9, dir[1] * 1.9, dir[2] * 1.9 + k]
  const curl = fbm01Of(drift, { octaves: 3, gain: 0.28 })
  const pressure = fbm01Of([drift[0] * 0.8 + 5.2, drift[1] * 0.8 + 1.3, drift[2] * 0.8], {
    octaves: 3,
    gain: 0.3,
  })
  const pool = fbm01Of([drift[0] * 0.62 - 1.5, drift[1] * 0.62 + 4.6, drift[2] * 0.62 + 1.9], {
    octaves: 2,
  })
  const u = skyBandOf(dir, [0.89, 0.39, -0.22]) * 3.36 + curl * 1.15
  const v =
    skyBandOf(dir, [-0.35, 0.76, 0.55]) * 4.05 +
    pressure * 1.18 +
    Math.sin(u * Math.PI) * 0.28 +
    Math.sin(skyBandOf(dir, [0.34, -0.58, 0.73]) * 3.3) * 0.37
  const across = fractOf(u + 0.5) * 2 - 1
  const along = fractOf(v + 0.5) * 2 - 1
  const density = smoothstepOf(0.27, 0.7, pool)
  const neighbour = Math.cos(u * Math.PI) * Math.cos(v * Math.PI)
  const strain = smoothstepOf(
    -0.16,
    0.26,
    (pressure - 0.45) * 1.42 + (pool - 0.47) + Math.sin(u * 2.4) * 0.12 + neighbour * 0.13,
  )
  const width = pressure * 0.19 + density * 0.31 + strain * 0.13 + neighbour * 0.1 + 0.41
  const x = across / width
  const y = (along + (strain * 0.17 + 0.15)) / width
  const twist =
    (curl - 0.47) * 1.9 +
    Math.sin(skyBandOf(dir, [-0.43, 0.67, 0.59]) * 3.8) * 0.42 +
    Math.sin(v * Math.PI) * 0.22
  const side = x * Math.cos(twist) - y * Math.sin(twist)
  const aspect = (1 - strain) * 0.33 + 0.46
  const axial = (x * Math.sin(twist) + y * Math.cos(twist)) / aspect
  const lean = strain * 1.76 + 0.46
  const a = lean * lean - 1
  const b = 1 - lean * axial
  const center = side * side + axial * axial
  const c = center + (1 - strain) * 0.052 - 0.994
  const discriminant = b * b - a * c
  return {
    ...{ curl, pressure, pool, v, across, along, density, strain, x, y, side },
    ...{ lean, a, b, c, center, axial, discriminant },
  }
}

/** `ferrofluidSkyNode` on plain numbers, for CPU sampling (VIS-53). */
export function ferrofluidSkyProfile({ stops, headroom }: SkyProfileArgs): SkyProfile {
  const emotion = emotionProfile(stops)
  return (dir, seconds) => {
    const raft = raftOf(dir, seconds)
    const { curl, pressure, pool, v, across, along, density, strain, x, y, side } = raft
    const { lean, a, b, c, center, axial, discriminant } = raft
    const patch = 1 - smoothstepOf(0.91, 0.995, Math.max(Math.abs(across), Math.abs(along)))
    const root = Math.sqrt(Math.max(discriminant, 0))
    const depth = b > 0 ? -c / Math.max(b + root, 0.001) : (root - b) / Math.max(a, 0.001)
    const edgeWidth = Math.max(fwidthOf(dir, (n) => raftOf(n, seconds).discriminant) * 1.4, 0.032)
    const coverage =
      smoothstepOf(-0.025, 0.08, depth) *
      smoothstepOf(0.001, edgeWidth, discriminant) *
      (1 - smoothstepOf(0.965, 1, depth))
    const z = Math.max(0, Math.min(1, depth))
    const foot = 1 - z
    const flank = axial - lean * z
    const nz = root * (foot * 0.74 + 0.37) + foot * foot * 0.37 + 0.012
    const nl = Math.hypot(side, flank, nz) || 1
    const normal: Vec3 = [side / nl, flank / nl, nz / nl]
    const body = coverage * patch
    const incident: Vec3 = [0.13, -0.18, -0.975]
    const ni = skyBandOf(normal, incident)
    const ray: Vec3 = [
      incident[0] - 2 * ni * normal[0],
      incident[1] - 2 * ni * normal[1],
      incident[2] - 2 * ni * normal[2],
    ]
    const edge = skyBandOf(ray, [0.33, 0.88, 0.34]) - (pressure * 0.36 + 0.19)
    const litSide = Math.max(0.08, Math.min(1, ray[0] * 0.53 + 0.65))
    const reflected = (gaussianOf(edge, 16) * 0.76 + gaussianOf(edge, 670) * 4.2) * litSide
    const grazing =
      Math.exp(Math.max(discriminant, 0) * -14) *
      Math.max(0.05, Math.min(1, ray[1] * 0.75 + 0.5)) *
      strain *
      2.2
    const strip = skyBandOf(ray, [-0.76, 0.23, 0.61]) - 0.32
    const secondLight = gaussianOf(strip, 100) * 0.6 + gaussianOf(strip, 500) * strain * 1.25
    const glintOnShoulder =
      Math.max(0, Math.min(1, skyBandOf(normal, [-0.56, -0.42, 0.714]))) ** 54 *
      (strain * 3.3 + 0.4)
    const wash = (normal[1] * -0.11 + 0.135) * (z * 0.7 + 0.3)
    const wet = Math.sqrt(Math.max(center, 0.001)) - 0.99
    const lip = wet + 0.055 + (pressure - 0.5) * 0.06
    const meniscus =
      (Math.exp(Math.abs(wet) * -38) + gaussianOf(lip, 2400) * 0.48) *
      Math.max(0, Math.min(1, x * -0.66 + y * 0.38 + 0.31)) *
      Math.exp(z * -9) *
      (pressure * 1.2 + 0.25)
    const bank = across + Math.sin(v * Math.PI * 2 + pressure) * 0.17
    const slope = bank / (density * 0.23 + 0.29)
    const envelope = smoothstepOf(
      0.34,
      0.61,
      pool + (pressure - 0.5) * 0.5 + Math.sin(v * 2.4) * 0.12,
    )
    const shoulder = gaussianOf(slope, 0.95) * 0.38
    const vein = slope + 0.55
    const continuousBank = 1 - smoothstepOf(0.86, 1, Math.abs(across))
    const bankLight =
      (gaussianOf(vein, 12) * 0.53 + gaussianOf(vein, 180) * 0.82 + shoulder) *
      envelope *
      continuousBank
    const beadRadius = strain * 0.13 + 0.1
    const bx = (across + 0.2 + (pressure - 0.5) * 0.4) / beadRadius
    const by = (along + 0.71 - (curl - 0.5) * 0.3) / (beadRadius * 0.76)
    const bead =
      (1 - smoothstepOf(0.63, 1, bx * bx + by * by)) * envelope * smoothstepOf(0.25, 0.68, strain)
    const glint = (bx + 0.38) ** 2 + (by + 0.34) ** 2
    const beadLight = Math.exp(glint * -11) * 2.85 + (by * -0.14 + 0.22)
    const light =
      (reflected + secondLight + glintOnShoulder + wash + grazing) * body +
      meniscus * patch +
      bankLight * (1 - body * 0.94) +
      bead * beadLight * patch +
      0.007
    const color = emotion.at(dir, 1.6).color
    const lift = light * (filmGrainOf(dir, 0.018) + 1)
    return skyChromaHeadroomOf([color[0] * lift, color[1] * lift, color[2] * lift], headroom)
  }
}
