import { cos, dot, exp, float, fract, fwidth, normalize, reflect, sin, vec3 } from 'three/tsl'

import { fbm01 } from '../../shader-art/noise'
import { skyDir, skyDrift } from './sky-domain.ts'
import { emotionField } from './sky-emotion.ts'
import { skyChromaHeadroom } from './sky-finish.ts'
import { filmGrain, sampleRamp, skySeconds, type SkyNodeArgs } from './sky-node.ts'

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
  if (count === 0) return sampleRamp(gradient, 0.5)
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
