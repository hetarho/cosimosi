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
  const clouds = vec3(0.002, 0.009, 0.033)
    .mul(blue)
    .add(vec3(0.026, 0.009, 0.002).mul(gold))
  return skyHeadroom(colour.mul(blue.add(gold).mul(0.38).add(0.95)).add(clouds), headroom)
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
    const gain = (blue + gold) * 0.38 + 0.95
    const [r, g, b] = painting(u - Math.floor(u), v)
    return skyHeadroomOf(
      [
        r * gain + blue * 0.002 + gold * 0.026,
        g * gain + (blue + gold) * 0.009,
        b * gain + blue * 0.033 + gold * 0.002,
      ],
      headroom,
    )
  }
}
