import { asin, atan, dot, sin, texture, vec2, vec3 } from 'three/tsl'
import { skyDir, type SkyAnchor } from './sky-domain.ts'
import { skyHeadroom, skyHeadroomOf } from './sky-finish.ts'
import { skySeconds, type SkyNodeArgs } from './sky-node.ts'
import type { SkyProfileArgs } from './sky-profile.ts'
import type { SkyProfile } from './sky-sampling.ts'

const DRIFT = 0.00048
const TAU = Math.PI * 2

/** How far the painting's pole is tipped away from the opening view. */
const TILT = (46 * Math.PI) / 180
/** How far the painting is then spun about its own pole, so the band's bright side faces the opening. */
const SPIN = (190 * Math.PI) / 180

/**
 * The constant rotation the painting lookup and the cloud fronts read the sky direction through
 * (`d' = M d`, rows below): a tip about the world x axis, `(x, y·cos A + z·sin A, −y·sin A + z·cos A)`
 * with A = 46°, then a spin of B = 190° about the painting's pole, `(x·cos B + z·sin B, y,
 * −x·sin B + z·cos B)`. The tip lowers the painting latitude the pinned opening looks along
 * (`(0, cos 12°, −sin 12°)` reads 78° unturned, 32° turned) and the spin picks the longitude, so the
 * opening frame holds the nebula band in its lower part with its centre darker than the band (VIS-55).
 * Both angles were chosen by sampling the opening frames in `galaxy-sky.test.ts`.
 */
export const GALAXY_SKY_TURN: readonly [SkyAnchor, SkyAnchor, SkyAnchor] = [
  [Math.cos(SPIN), -Math.sin(SPIN) * Math.sin(TILT), Math.sin(SPIN) * Math.cos(TILT)],
  [0, Math.cos(TILT), Math.sin(TILT)],
  [-Math.sin(SPIN), -Math.cos(SPIN) * Math.sin(TILT), Math.cos(SPIN) * Math.cos(TILT)],
]

/** The sky direction the galaxy reads its painting and clouds at, on plain numbers. */
export function galaxySkyDirection([x, y, z]: SkyAnchor): [number, number, number] {
  const [a, b, c] = GALAXY_SKY_TURN
  return [
    a[0] * x + a[1] * y + a[2] * z,
    b[0] * x + b[1] * y + b[2] * z,
    c[0] * x + c[1] * y + c[2] * z,
  ]
}

function turnedSkyDir() {
  const d = skyDir()
  const [a, b, c] = GALAXY_SKY_TURN
  return vec3(dot(d, vec3(...a)), dot(d, vec3(...b)), dot(d, vec3(...c)))
}

// The selected study's equirectangular mapping, read at the turned direction.
export function galaxySkyNode({ painting, time, headroom = 1 }: SkyNodeArgs) {
  if (!painting) return vec3(0.002, 0.003, 0.008)
  const d = turnedSkyDir()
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
  return (dir, time) => {
    const [x, y, z] = galaxySkyDirection(dir)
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
