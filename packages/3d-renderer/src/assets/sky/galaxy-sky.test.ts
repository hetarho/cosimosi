import sharp from 'sharp'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { SKY_SPHERE_RADIUS } from '../../backdrop-scale.ts'
import { GALAXY_SKY_TURN, galaxySkyDirection, galaxySkyProfile } from './galaxy-sky.ts'
import type { SkyAnchor } from './sky-domain.ts'
import { SKY_EFFECTS } from './sky-effects.ts'
import type { SkyProfile } from './sky-sampling.ts'

// The frame the universe opens on, read through the galaxy's pure profile at sky time 0 (the sky
// clock starts when the scene mounts). The turn is pinned by what it does to that frame: the nebula
// band moves into its lower half and the centre stays darker than the band (VIS-55, VIS-53).

type Vec = [number, number, number]

// Decode the actual artwork for the scalar profile, as `sky-effects.test.ts` does.
const { data, info } = await sharp(fileURLToPath(new URL('./flight-sky.webp', import.meta.url)))
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true })
function painting(u: number, v: number): [number, number, number] {
  const i =
    (Math.min(info.height - 1, Math.floor((1 - v) * info.height)) * info.width +
      Math.floor(u * info.width)) *
    3
  function channel(offset: number) {
    const c = data[i + offset] / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return [channel(0), channel(1), channel(2)]
}

const DEG = Math.PI / 180
const galaxy = SKY_EFFECTS.find((e) => e.key === 'galaxy')!
const turned = galaxySkyProfile({ painting, stops: [], headroom: galaxy.headroom })
/** The same profile read without the turn: undo it before the profile applies it again. */
function unturn([x, y, z]: SkyAnchor): Vec {
  const [a, b, c] = GALAXY_SKY_TURN
  return [
    a[0] * x + b[0] * y + c[0] * z,
    a[1] * x + b[1] * y + c[1] * z,
    a[2] * x + b[2] * y + c[2] * z,
  ]
}
const unturned: SkyProfile = (dir, time) => turned(unturn(dir), time)

// Fixture literals for the opening poses, since this package cannot import `@cosimosi/universe`:
// the pinned opening sits ~90 units out at `pinnedOpeningElevation` (12°) on the −y side and the
// free opening at `UNIVERSE_ARRIVAL_CAMERA_POSITION` (`packages/universe/src/camera-rig.ts`), both
// looking at the origin with world +z up, through the skin's 55° vertical field of view
// (`assets/skins/presets.ts`).
const PINNED_DISTANCE = 90
const PINNED_ELEVATION = 12 * DEG
const FREE_OPENING: Vec = [0, -80, 42]
const FOV = 55 * DEG
const PINNED_VIEW: Vec = [0, Math.cos(PINNED_ELEVATION), -Math.sin(PINNED_ELEVATION)]

function pinnedEye(azimuth: number): Vec {
  const flat = PINNED_DISTANCE * Math.cos(PINNED_ELEVATION)
  return [
    flat * Math.sin(azimuth),
    -flat * Math.cos(azimuth),
    PINNED_DISTANCE * Math.sin(PINNED_ELEVATION),
  ]
}

const ASPECTS = { '16:9': [160, 90], '9:19.5': [72, 156] } as const
type Aspect = keyof typeof ASPECTS
/** Half-angle of the central cone: a 20° cone around the view axis. */
const CONE = 10 * DEG

function norm(v: Vec): Vec {
  const n = Math.hypot(v[0], v[1], v[2])
  return [v[0] / n, v[1] / n, v[2] / n]
}
function cross(a: SkyAnchor, b: SkyAnchor): Vec {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
function dot(a: SkyAnchor, b: SkyAnchor) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

/** Where a view ray from `eye` meets the outside sky sphere (centred on the origin, unturned mesh). */
function skyHit(eye: Vec, ray: Vec): Vec {
  const b = dot(eye, ray)
  const t = -b + Math.sqrt(b * b - dot(eye, eye) + SKY_SPHERE_RADIUS ** 2)
  return norm([eye[0] + ray[0] * t, eye[1] + ray[1] * t, eye[2] + ray[2] * t])
}

interface Frame {
  readonly whole: number
  readonly lower: number
  readonly cone: number
}

/** Mean Rec. 709 luminance of a perspective frame looking at the origin from `eye`. */
function frame(profile: SkyProfile, eye: Vec, aspect: Aspect, time = 0): Frame {
  const [w, h] = ASPECTS[aspect]
  const forward = norm([-eye[0], -eye[1], -eye[2]])
  const right = norm(cross(forward, [0, 0, 1]))
  const up = cross(right, forward)
  const tanY = Math.tan(FOV / 2)
  const tanX = (tanY * w) / h
  let whole = 0
  let lower = 0
  let cone = 0
  let coneCount = 0
  for (let j = 0; j < h; j++) {
    const sy = (1 - (2 * (j + 0.5)) / h) * tanY
    for (let i = 0; i < w; i++) {
      const sx = ((2 * (i + 0.5)) / w - 1) * tanX
      const ray = norm([0, 1, 2].map((k) => forward[k] + right[k] * sx + up[k] * sy) as Vec)
      const [r, g, b] = profile(skyHit(eye, ray), time)
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
      whole += y
      if (j >= h / 2) lower += y
      if (dot(ray, forward) >= Math.cos(CONE)) {
        cone += y
        coneCount++
      }
    }
  }
  return { whole: whole / (w * h), lower: lower / ((w * h) / 2), cone: cone / coneCount }
}

function latitude(dir: SkyAnchor) {
  return Math.asin(Math.max(-1, Math.min(1, dir[1]))) / DEG
}

const OPENINGS = { pinned: pinnedEye(0), free: FREE_OPENING } as const

describe('galaxy sky turn', () => {
  it('is a proper rotation', () => {
    const m = GALAXY_SKY_TURN
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++)
        expect(Math.abs(dot(m[i], m[j]) - (i === j ? 1 : 0))).toBeLessThan(1e-12)
    }
    const det = dot(m[0], cross(m[1], m[2]))
    expect(Math.abs(det - 1)).toBeLessThan(1e-12)
  })

  it('lowers the latitude the pinned opening reads', () => {
    expect(latitude(PINNED_VIEW)).toBeCloseTo(78, 9)
    const lat = latitude(galaxySkyDirection(PINNED_VIEW))
    expect(lat).toBeGreaterThanOrEqual(28)
    expect(lat).toBeLessThanOrEqual(38)
  })
})

// Before and after values of every frame below are recorded in the T446 result.
describe('galaxy opening frames', () => {
  for (const [name, eye] of Object.entries(OPENINGS)) {
    for (const aspect of Object.keys(ASPECTS) as Aspect[]) {
      it(`${name} opening at ${aspect} looks onto the band`, () => {
        const before = frame(unturned, eye, aspect)
        const after = frame(turned, eye, aspect)
        if (name === 'pinned') {
          expect(after.lower).toBeGreaterThanOrEqual(3 * before.lower)
          expect(after.cone).toBeLessThanOrEqual(0.6 * after.lower)
        } else {
          expect(after.lower).toBeGreaterThanOrEqual(2 * before.lower)
        }
      })
    }
  }

  it('reads the pinned opening as the painting drifts', () => {
    // A quarter and a half revolution of `DRIFT` (0.00048 turns per second): recorded, not pinned,
    // since the sky clock starts at 0 when the scene mounts.
    for (const turns of [0.25, 0.5]) {
      const drifted = frame(turned, OPENINGS.pinned, '16:9', turns / 0.00048)
      expect(drifted.whole).toBeGreaterThan(0)
      expect(drifted.whole).toBeLessThan(galaxy.headroom)
    }
  })

  it('keeps dark frames in one pinned turn', () => {
    const means = Array.from(
      { length: 12 },
      (_, k) => frame(turned, pinnedEye(k * 30 * DEG), '16:9').whole,
    )
    const brightest = Math.max(...means)
    expect(means.filter((m) => m < 0.6 * brightest).length).toBeGreaterThanOrEqual(3)
  })
})
