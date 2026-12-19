import { asin, atan, sin, texture, vec2, vec3 } from 'three/tsl'
import { skyDir } from './sky-domain.ts'
import { skyHeadroom, skyHeadroomOf } from './sky-finish.ts'
import { skySeconds, type SkyNodeArgs } from './sky-node.ts'
import type { SkyProfileArgs } from './sky-profile.ts'
import type { SkyProfile } from './sky-sampling.ts'

const DRIFT = 0.00048
const TAU = Math.PI * 2

// Same equirectangular orientation as the inward-facing sphere of the selected study.
export function galaxySkyNode({ painting, time, headroom = 1 }: SkyNodeArgs) {
  if (!painting) return vec3(0.002, 0.003, 0.008)
  const d = skyDir()
  const u = atan(d.z, d.x.negate()).div(TAU).add(skySeconds(time, DRIFT)).fract()
  const v = asin(d.y.clamp(-1, 1)).div(Math.PI).add(0.5)
  const colour = texture(painting, vec2(u, v)).rgb
  // Two intersecting cloud fronts in direction space. Evaluating on the sphere
  // keeps the moving filaments continuous across the panorama seam and poles.
  const t = skySeconds(time)
  const curl = sin(d.x.mul(12).add(d.y.mul(7)).add(d.z.mul(9)).add(t.mul(0.24)))
  const wave = sin(d.y.mul(18).sub(d.z.mul(7)).add(curl.mul(1.6)).sub(t.mul(0.34)))
  const veil = sin(d.x.mul(9).sub(d.y.mul(14)).add(d.z.mul(5)).add(wave).add(t.mul(0.21)))
  const blue = wave.mul(0.5).add(0.5).pow(3).mul(veil.mul(0.5).add(0.5))
  const gold = veil.mul(-0.5).add(0.5).pow(3).mul(curl.mul(0.5).add(0.5))
  // Pull the warm and cool light out of the same painted detail. Suppressing
  // red/blue overlap keeps the shadows deep instead of washing the stars in pink.
  const dust = colour.r.mul(0.26).add(colour.g.mul(0.59)).add(colour.b.mul(0.15))
  const warm = colour.r.sub(colour.b).max(0)
  const cool = colour.b.sub(colour.r).max(0)
  const night = vec3(0.34, 0.53, 0.76)
    .mul(dust)
    .add(vec3(1.08, 0.56, 0.06).mul(warm))
    .add(vec3(0.04, 0.18, 0.55).mul(cool))
  // Fine ridges follow the folds of the broad cloud fronts, continuous across
  // the azimuth seam. The same single texture sample supplies their relief.
  const fold = sin(
    d.z.mul(39).add(d.y.mul(51)).add(wave.mul(3.4)).add(veil.mul(2.1)).add(t.mul(0.13)),
  )
  const ridge = fold.mul(fold).mul(-15).exp2()
  const gain = blue.add(gold).mul(0.3).add(0.68).add(ridge.mul(0.22))
  const clouds = vec3(0.001, 0.009, 0.034)
    .mul(blue)
    .add(vec3(0.039, 0.019, 0.003).mul(gold))
  return skyHeadroom(night.mul(gain).add(clouds), headroom)
}

export function galaxySkyProfile({ headroom, painting }: SkyProfileArgs): SkyProfile {
  return ([x, y, z], time) => {
    const u = Math.atan2(z, -x) / TAU + time * DRIFT
    const v = Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI + 0.5
    if (!painting) return [0.002, 0.003, 0.008]
    const curl = Math.sin(x * 12 + y * 7 + z * 9 + time * 0.24)
    const wave = Math.sin(y * 18 - z * 7 + curl * 1.6 - time * 0.34)
    const veil = Math.sin(x * 9 - y * 14 + z * 5 + wave + time * 0.21)
    const blue = (wave * 0.5 + 0.5) ** 3 * (veil * 0.5 + 0.5)
    const gold = (0.5 - veil * 0.5) ** 3 * (curl * 0.5 + 0.5)
    const fold = Math.sin(z * 39 + y * 51 + wave * 3.4 + veil * 2.1 + time * 0.13)
    const gain = (blue + gold) * 0.3 + 0.68 + 2 ** (-15 * fold * fold) * 0.22
    const [r, g, b] = painting(u - Math.floor(u), v)
    const dust = r * 0.26 + g * 0.59 + b * 0.15
    const warm = Math.max(r - b, 0)
    const cool = Math.max(b - r, 0)
    return skyHeadroomOf(
      [
        (dust * 0.34 + warm * 1.08 + cool * 0.04) * gain + blue * 0.001 + gold * 0.039,
        (dust * 0.53 + warm * 0.56 + cool * 0.18) * gain + blue * 0.009 + gold * 0.019,
        (dust * 0.76 + warm * 0.06 + cool * 0.55) * gain + blue * 0.034 + gold * 0.003,
      ],
      headroom,
    )
  }
}
