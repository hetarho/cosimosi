import { describe, expect, it } from 'vitest'

import { createEmotion } from '@cosimosi/emotion'
import type { EpisodicMemory } from '@cosimosi/memory'

import {
  INNER_SKY_PITCH_CEILING,
  INNER_SKY_PITCH_FLOOR,
  INNER_SKY_QUARTER_TURN,
  INNER_SKY_RADIUS,
  INNER_SKY_SPIN_SPEED,
  createInnerSkyLook,
  enterInnerSkyLook,
  framingLook,
  gistGlowPresence,
  gistGlowTint,
  glideInnerSkyLook,
  homeYawNear,
  horizontalFovOf,
  innerSkyDirection,
  innerSkyFov,
  innerSkyInstances,
  innerSkyPitchLimit,
  innerSkyPoint,
  innerSkySpread,
  innerSkyStarGrowth,
  innerSkySweepOrder,
  isAwayFromHome,
  nearestAnchor,
  quarterTurnYaw,
  rightwardOf,
  stepInnerSkyLook,
  stripFraction,
  stripWindowSegments,
  sweepInnerSkyLook,
  wrapAngle,
} from './inner-sky.ts'

const DEG = Math.PI / 180

function memory(id: string, semanticStage: number): EpisodicMemory {
  return {
    id,
    diaryId: `${id}-diary`,
    name: id,
    emotion: createEmotion('CALM'),
    baseStrength: 0.6,
    recallCount: 0,
    createdUniverseTime: '2026-01-01',
    lastRecalledUniverseTime: null,
    seed: null,
    activations: [],
    decayStages: [],
    forgettingOffsetDays: 0,
    currentText: id,
    semanticStage,
  }
}

describe('inner sky stars', () => {
  it('shows one star per memory with a published gist and none for the rest', () => {
    const instances = innerSkyInstances([memory('a', 0), memory('b', 1), memory('c', 3)])
    expect(instances.map((instance) => instance.memoryId)).toEqual(['b', 'c'])
    expect(instances[0]?.nodeId).toBe('gist:b')
  })

  it('reads no strength: two gists of different strength wear the same colour', () => {
    const weak = { ...memory('weak', 1), baseStrength: 0.1 }
    const strong = { ...memory('strong', 4), baseStrength: 1, recallCount: 9 }
    const [a, b] = innerSkyInstances([weak, strong])
    expect(a?.color).toEqual(b?.color)
    expect(Object.keys(a ?? {}).sort()).toEqual(['color', 'memoryId', 'nodeId'])
  })

  it('tints the centre light by the mean of the gists, at one amplitude whatever the count', () => {
    expect(gistGlowTint([])).toBeNull()
    const one = gistGlowTint(innerSkyInstances([memory('a', 1)]))
    const many = gistGlowTint(innerSkyInstances(['a', 'b', 'c', 'd'].map((id) => memory(id, 1))))
    expect(Math.max(...(one ?? []))).toBeCloseTo(1)
    expect(many).toEqual(one)
  })
})

describe('inner sky direction', () => {
  const buffer = new Float32Array([
    // slot 0: a neuron; slot 1: a memory up and to the left; slot 2: a memory at the centre
    5, 5, 0, -3, 0, 4, 0, 0, 0,
  ])
  const out = new Float32Array(3)

  it('points from the centre to the memory’s live slot', () => {
    expect(innerSkyDirection(buffer, 1, [0, 0, 0], out)).toBe(true)
    expect([...out].map((v) => Number(v.toFixed(3)))).toEqual([-0.6, 0, 0.8])
  })

  it('waits for a slot the buffer does not carry yet', () => {
    expect(innerSkyDirection(buffer, 3, [0, 0, 0], out)).toBe(false)
    expect(innerSkyDirection(buffer, undefined, [0, 0, 0], out)).toBe(false)
  })

  it('stands every star at one distance, parted out from the centre as the viewer arrives', () => {
    const point = new Float32Array(3)
    expect(innerSkyPoint(buffer, 1, [0, 0, 0], 0, point)).toBe(true)
    expect([...point]).toEqual([0, 0, 0])
    innerSkyPoint(buffer, 1, [0, 0, 0], 1, point)
    expect(Math.hypot(...point)).toBeCloseTo(INNER_SKY_RADIUS)
    innerSkyPoint(buffer, 0, [0, 0, 0], 1, point)
    expect(Math.hypot(...point)).toBeCloseTo(INNER_SKY_RADIUS)
  })

  it('keeps a memory at the very centre as a reachable star on the horizon', () => {
    expect(innerSkyDirection(buffer, 2, [0, 0, 0], out)).toBe(true)
    expect([...out]).toEqual([1, 0, 0])
  })
})

describe('headings', () => {
  it('folds angles into (−π, π]', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI)
    expect(wrapAngle(-Math.PI)).toBeCloseTo(Math.PI)
    expect(wrapAngle(-0.5)).toBeCloseTo(-0.5)
  })

  it('calls a lower yaw the right-hand side (+z up)', () => {
    expect(rightwardOf(-30 * DEG, 0)).toBeCloseTo(30 * DEG)
    expect(rightwardOf(30 * DEG, 0)).toBeCloseTo(-30 * DEG)
  })

  it('returns home by the shorter way round', () => {
    // 350° to the left of home is 10° to its right: the way back is 10°, not 350°.
    const yaw = 350 * DEG
    expect(homeYawNear(yaw, 0) - yaw).toBeCloseTo(10 * DEG)
    expect(homeYawNear(-190 * DEG, 0)).toBeCloseTo(-360 * DEG)
    expect(Math.abs(homeYawNear(5, 1) - 5)).toBeLessThanOrEqual(Math.PI)
  })

  it('turns a quarter to the named side', () => {
    expect(quarterTurnYaw(0, 'right')).toBeCloseTo(-INNER_SKY_QUARTER_TURN)
    expect(quarterTurnYaw(0, 'left')).toBeCloseTo(INNER_SKY_QUARTER_TURN)
  })

  it('sees the view as away once it leaves the home heading or tilts', () => {
    expect(isAwayFromHome(2 * Math.PI, 0, 0)).toBe(false)
    expect(isAwayFromHome(5 * DEG, 0, 0)).toBe(true)
    expect(isAwayFromHome(0, 5 * DEG, 0)).toBe(true)
  })

  it('meets the stars nearest-home first, then rightward all the way round', () => {
    const home = 0
    // azimuths: 40° left, 5° left (nearest), 90° right, 170° right
    const order = innerSkySweepOrder([40 * DEG, 5 * DEG, -90 * DEG, -170 * DEG], home)
    expect(order).toEqual([1, 2, 3, 0])
    expect(innerSkySweepOrder([], home)).toEqual([])
  })
})

describe('horizon strip', () => {
  it('puts home in the middle, right of home to the right, and the seam opposite home', () => {
    expect(stripFraction(0, 0)).toBeCloseTo(0.5)
    expect(stripFraction(-90 * DEG, 0)).toBeCloseTo(0.75)
    expect(stripFraction(90 * DEG, 0)).toBeCloseTo(0.25)
    expect(stripFraction(Math.PI, 0)).toBeCloseTo(1)
  })

  it('slides the window straight back to the middle on the way home', () => {
    // Away to the right by 120°: the shorter way home is a turn left; on the strip the window
    // moves from 0.833 to 0.5 without crossing the seam.
    const away = -120 * DEG
    const back = homeYawNear(away, 0)
    const from = stripFraction(away, 0)
    const to = stripFraction(back, 0)
    expect(from).toBeCloseTo(0.5 + 120 / 360)
    expect(to).toBeCloseTo(0.5)
  })

  it('splits a window across the seam into a piece at each end', () => {
    const out = new Float32Array(4)
    expect(stripWindowSegments(0, 0, 90 * DEG, out)).toBe(1)
    expect([...out].map((v) => Number(v.toFixed(3)))).toEqual([0.375, 0.625, 0, 0])
    expect(stripWindowSegments(Math.PI, 0, 90 * DEG, out)).toBe(2)
    expect([...out].map((v) => Number(v.toFixed(3)))).toEqual([0.875, 1, 0, 0.125])
  })
})

describe('inside view', () => {
  it('widens a tall screen until it sees a sweepable slice of sky, within the cap', () => {
    expect(innerSkyFov(1.6, 55)).toBe(55)
    const phone = innerSkyFov(0.5, 55)
    expect(phone).toBeGreaterThan(55)
    expect(phone).toBeLessThanOrEqual(80)
    expect(horizontalFovOf(phone, 0.5)).toBeGreaterThan(horizontalFovOf(55, 0.5))
  })

  it('keeps the pitch small and grows it only as far as the most raised star needs', () => {
    expect(innerSkyPitchLimit(10 * DEG, 55 * DEG)).toBe(INNER_SKY_PITCH_FLOOR)
    const raised = innerSkyPitchLimit(50 * DEG, 55 * DEG)
    expect(raised).toBeGreaterThan(INNER_SKY_PITCH_FLOOR)
    // Tilted to the limit, the raised star sits inside the frame.
    expect(50 * DEG - raised).toBeLessThan((55 * DEG) / 2)
    expect(innerSkyPitchLimit(89 * DEG, 30 * DEG)).toBe(INNER_SKY_PITCH_CEILING)
  })

  it('turns only as far as it takes to bring a star into the safe part of the view', () => {
    const look = { yaw: 0, pitch: 0 }
    expect(framingLook(look, 10 * DEG, 0, 30 * DEG, 20 * DEG, 0.3)).toEqual(look)
    const right = framingLook(look, -80 * DEG, 0, 30 * DEG, 20 * DEG, 0.3)
    expect(right.yaw).toBeCloseTo(-50 * DEG)
    const up = framingLook(look, 0, 45 * DEG, 30 * DEG, 20 * DEG, 0.3)
    expect(up.pitch).toBeCloseTo(0.3)
  })

  it('gives a press to the nearest star in reach, so crowded hit areas split between them', () => {
    // anchors: (100,100) in view, (130,100) in view, (110,100) out of view
    const screen = new Float32Array([100, 100, 1, 130, 100, 1, 110, 100, 0])
    expect(nearestAnchor(screen, 0, 3, 112, 100, 30)).toBe(0)
    expect(nearestAnchor(screen, 0, 3, 118, 100, 30)).toBe(1)
    expect(nearestAnchor(screen, 0, 3, 200, 100, 30)).toBe(-1)
    expect(nearestAnchor(screen, 1, 2, 112, 100, 30)).toBe(0)
  })
})

describe('crossing', () => {
  it('keeps the stars together until the light fills the frame, then parts them fully', () => {
    expect(innerSkySpread(0)).toBe(0)
    expect(innerSkySpread(0.5)).toBe(0)
    expect(innerSkySpread(1)).toBe(1)
    expect(innerSkyStarGrowth(0)).toBe(0)
    expect(innerSkyStarGrowth(1)).toBe(1)
  })

  it('shows the light outside and gives it up by the time the viewer stands at the centre', () => {
    expect(gistGlowPresence(0)).toBe(1)
    expect(gistGlowPresence(0.5)).toBe(1)
    expect(gistGlowPresence(1)).toBe(0)
  })
})

describe('the look', () => {
  it('enters facing home and sweeps under the hand, clamping only the pitch', () => {
    const look = createInnerSkyLook()
    enterInnerSkyLook(look, 1.2)
    expect(look).toMatchObject({ yaw: 1.2, pitch: 0, home: 1.2 })
    sweepInnerSkyLook(look, 7, 1, 0.2)
    expect(look.yaw).toBeCloseTo(8.2)
    expect(look.pitch).toBe(0.2)
  })

  it('glides home in one eased turn by the shorter way, and lands exactly', () => {
    const look = createInnerSkyLook()
    enterInnerSkyLook(look, 0)
    look.yaw = 350 * DEG
    glideInnerSkyLook(look, homeYawNear(look.yaw, look.home), 0, 0.2, false)
    let frames = 0
    let previous = look.yaw
    while (stepInnerSkyLook(look, 1 / 60, 0.2) && frames < 200) {
      expect(look.yaw).toBeGreaterThanOrEqual(previous - 1e-9)
      previous = look.yaw
      frames++
    }
    expect(look.yaw).toBeCloseTo(2 * Math.PI)
    expect(isAwayFromHome(look.yaw, look.pitch, look.home)).toBe(false)
    expect(frames).toBeGreaterThan(5)
  })

  it('cuts straight to the target under reduced motion', () => {
    const look = createInnerSkyLook()
    glideInnerSkyLook(look, 2, 0.1, 0.2, true)
    expect(look).toMatchObject({ yaw: 2, pitch: 0.1, glide: null })
  })

  it('spins at a steady rate while an arrow key is held, and stops when released', () => {
    const look = createInnerSkyLook()
    look.spin = -1
    for (let frame = 0; frame < 30; frame++) stepInnerSkyLook(look, 1 / 60, 0.2)
    expect(look.yaw).toBeCloseTo(-0.5 * INNER_SKY_SPIN_SPEED)
    look.spin = 0
    expect(stepInnerSkyLook(look, 0.5, 0.2)).toBe(false)
  })
})
