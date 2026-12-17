import { describe, expect, it, vi } from 'vitest'

import { moodColor } from '@cosimosi/emotion'

import { hueFamilyOf, type HueFamilyKey } from './hue-family.ts'
import {
  GATHER_SLOT_SPACING_PX,
  INNER_SKY_PITCH_LIMIT,
  INNER_SKY_RADIUS,
  INNER_SKY_RECEDE_RADIUS,
  arrowKeyTurn,
  bearingFromHeading,
  coreGlowIntensity,
  createInnerSkyRuntime,
  crossingCameraPose,
  dragTurn,
  enterInnerSky,
  gatherArcSlots,
  gatherHueFamily,
  headingForward,
  headingToward,
  innerSkyCameraPose,
  innerSkyReadingOrder,
  innerSkyStars,
  leaveInnerSky,
  outerUniverseVisible,
  screenOffsetDirection,
  setInnerSkyStars,
  stepInnerSky,
  turnInnerSky,
  viewLeftBearing,
  type InnerSkyCameraPose,
  type InnerSkyViewport,
} from './inner-sky.ts'
import { INNER_SKY_SHOWCASE_MEMORY_IDS, innerSkyShowcaseUniverse } from './inner-sky-showcase.ts'

// The inner sky's maths, held to the brief it prototypes: one star per published gist, its direction
// the centre-to-memory ray, one distance and size for all, an arch that keeps hit areas apart, and a
// crossing that lands exactly back on the outside pose.

const VIEWPORT: InnerSkyViewport = {
  widthPx: 1000,
  heightPx: 800,
  fovYRadians: (55 * Math.PI) / 180,
}
const PHONE: InnerSkyViewport = { widthPx: 360, heightPx: 760, fovYRadians: (55 * Math.PI) / 180 }

/** The wireframe's colour groups, by memory key. */
const WIREFRAME_FAMILIES: Readonly<Record<string, HueFamilyKey>> = {
  walk: 'gold',
  lastclass: 'gold',
  saturday: 'gold',
  window: 'gold',
  train: 'sky',
  sea: 'sky',
  pool: 'sky',
  concert: 'pink',
  dinner: 'pink',
  alley: 'pink',
  bookshop: 'violet',
  letter: 'violet',
  firstnight: 'violet',
  moving: 'violet',
  busstop: 'mint',
  hike: 'mint',
}

/** Slot i for memory i: a layout with every memory somewhere off the centre. */
function fixtureLayout(count: number): {
  buffer: Float32Array
  index: Record<string, number>
} {
  const buffer = new Float32Array(count * 3)
  const index: Record<string, number> = {}
  INNER_SKY_SHOWCASE_MEMORY_IDS.slice(0, count).forEach((id, i) => {
    const angle = (i / count) * Math.PI * 2
    buffer[i * 3] = Math.cos(angle) * (20 + i)
    buffer[i * 3 + 1] = Math.sin(angle) * (20 + i)
    buffer[i * 3 + 2] = ((i % 5) - 2) * 3
    index[id] = i
  })
  return { buffer, index }
}

function pose(position: number[], forward: number[], up: number[]): InnerSkyCameraPose {
  return {
    position: Float32Array.from(position),
    forward: Float32Array.from(forward),
    up: Float32Array.from(up),
  }
}

function emptyPose(): InnerSkyCameraPose {
  return pose([0, 0, 0], [0, 0, 0], [0, 0, 0])
}

describe('hue families', () => {
  it("reads each fixture memory's worn star colour into the wireframe's group", () => {
    const { memories } = innerSkyShowcaseUniverse()
    for (const memory of memories) {
      expect(hueFamilyOf(moodColor(memory.emotion.mood)), memory.id).toBe(
        WIREFRAME_FAMILIES[memory.name],
      )
    }
  })

  it('leaves a colour with no hue out of every family', () => {
    expect(hueFamilyOf(moodColor('NEUTRAL'))).toBeNull()
  })
})

describe('inner sky stars', () => {
  it('gives each memory with a published gist exactly one star, and none without', () => {
    const { index } = fixtureLayout(16)
    const published = innerSkyShowcaseUniverse(true).memories
    expect(innerSkyStars(published, index).map((star) => star.memoryId)).toEqual(
      INNER_SKY_SHOWCASE_MEMORY_IDS,
    )
    expect(innerSkyStars(innerSkyShowcaseUniverse(false).memories, index)).toEqual([])
  })

  it('leaves out a memory the layout has no slot for', () => {
    const { index } = fixtureLayout(15)
    expect(innerSkyStars(innerSkyShowcaseUniverse().memories, index)).toHaveLength(15)
  })
})

describe('heading', () => {
  it('round-trips a direction through its heading', () => {
    const heading = headingToward(1, 1, 0.5)
    const forward = [0, 0, 0]
    headingForward(heading, forward)
    const length = Math.hypot(1, 1, 0.5)
    expect(forward[0]).toBeCloseTo(1 / length)
    expect(forward[1]).toBeCloseTo(1 / length)
    expect(forward[2]).toBeCloseTo(0.5 / length)
  })

  it('never looks past the pitch limit', () => {
    expect(headingToward(0, 0, 1).pitch).toBe(INNER_SKY_PITCH_LIMIT)
    expect(dragTurn({ yaw: 0, pitch: 0 }, 0, 10_000, 800, 1).pitch).toBe(INNER_SKY_PITCH_LIMIT)
  })

  it('turns the sky under the finger: right turns left, down looks up', () => {
    const turned = dragTurn({ yaw: 0, pitch: 0 }, 80, 40, 800, 1)
    expect(turned.yaw).toBeCloseTo(0.1)
    expect(turned.pitch).toBeCloseTo(0.05)
  })

  it('maps the arrow keys to turns, and nothing else', () => {
    expect(arrowKeyTurn('ArrowLeft')![0]).toBeGreaterThan(0)
    expect(arrowKeyTurn('ArrowRight')![0]).toBeLessThan(0)
    expect(arrowKeyTurn('ArrowUp')![1]).toBeGreaterThan(0)
    expect(arrowKeyTurn('ArrowDown')![1]).toBeLessThan(0)
    expect(arrowKeyTurn('Enter')).toBeNull()
  })

  it('reads a screen offset to the right as a bearing to the right', () => {
    const heading = { yaw: 0.4, pitch: 0.2 }
    const centre = [0, 0, 0]
    screenOffsetDirection(heading, 0, 0, VIEWPORT, centre)
    const forward = [0, 0, 0]
    headingForward(heading, forward)
    centre.forEach((value, i) => expect(value).toBeCloseTo(forward[i]!))

    const right = [0, 0, 0]
    screenOffsetDirection(heading, 200, 0, VIEWPORT, right)
    expect(bearingFromHeading(heading, right[0]!, right[1]!, right[2]!)).toBeGreaterThan(0)
  })
})

describe('the arch', () => {
  it('keeps neighbouring places at least a hit area and a title apart', () => {
    for (const viewport of [VIEWPORT, PHONE]) {
      for (const count of [2, 4, 9, 24]) {
        const slots = gatherArcSlots(count, viewport)
        for (let a = 0; a < count; a++) {
          for (let b = a + 1; b < count; b++) {
            const gap = Math.hypot(
              slots[a * 2]! - slots[b * 2]!,
              slots[a * 2 + 1]! - slots[b * 2 + 1]!,
            )
            expect(gap).toBeGreaterThanOrEqual(GATHER_SLOT_SPACING_PX - 1e-3)
          }
        }
      }
    }
  })

  it('leaves the middle of the view open and is symmetric', () => {
    const slots = gatherArcSlots(4, VIEWPORT)
    for (let k = 0; k < 4; k++) {
      expect(Math.hypot(slots[k * 2]!, slots[k * 2 + 1]!)).toBeGreaterThan(200)
    }
    expect(slots[0]).toBeCloseTo(-slots[6]!)
    expect(slots[1]).toBeCloseTo(slots[7]!)
  })
})

describe('inner sky runtime', () => {
  function seated(count = 16) {
    const { buffer, index } = fixtureLayout(count)
    const runtime = createInnerSkyRuntime()
    setInnerSkyStars(runtime, innerSkyStars(innerSkyShowcaseUniverse().memories, index))
    return { runtime, buffer }
  }

  it('overlaps every gist at the centre from outside', () => {
    const { runtime, buffer } = seated()
    stepInnerSky(runtime, buffer, 1 / 60, false)
    for (const value of runtime.output.current) expect(value).toBeCloseTo(0)
  })

  it('places each star inward along its own direction, all at one distance', () => {
    const { runtime, buffer } = seated()
    enterInnerSky(runtime)
    stepInnerSky(runtime, buffer, 0, true)
    const out = runtime.output.current
    for (let i = 0; i < runtime.count; i++) {
      const length = Math.hypot(buffer[i * 3]!, buffer[i * 3 + 1]!, buffer[i * 3 + 2]!)
      expect(Math.hypot(out[i * 3]!, out[i * 3 + 1]!, out[i * 3 + 2]!)).toBeCloseTo(
        INNER_SKY_RADIUS,
      )
      for (let axis = 0; axis < 3; axis++) {
        expect(out[i * 3 + axis]).toBeCloseTo((buffer[i * 3 + axis]! / length) * INNER_SKY_RADIUS)
      }
    }
  })

  it('changes no star when the view turns', () => {
    const { runtime, buffer } = seated()
    enterInnerSky(runtime)
    stepInnerSky(runtime, buffer, 0, true)
    const before = Float32Array.from(runtime.output.current)
    turnInnerSky(runtime, 1.2, 0.4)
    stepInnerSky(runtime, buffer, 0, true)
    expect(Array.from(runtime.output.current)).toEqual(Array.from(before))
  })

  it('gathers one colour onto the arch ahead and steps the rest back in place', () => {
    const { runtime, buffer } = seated()
    enterInnerSky(runtime)
    stepInnerSky(runtime, buffer, 0, true)
    const stars = innerSkyStars(innerSkyShowcaseUniverse().memories, fixtureLayout(16).index)
    const members = stars.map((star) => star.family === 'gold')
    gatherHueFamily(runtime, members, VIEWPORT)
    stepInnerSky(runtime, buffer, 0, true)

    const out = runtime.output.current
    const halfFovX = Math.atan(Math.tan(VIEWPORT.fovYRadians / 2) * 1.25)
    const bearings: number[] = []
    for (let i = 0; i < runtime.count; i++) {
      const x = out[i * 3]!
      const y = out[i * 3 + 1]!
      const z = out[i * 3 + 2]!
      if (members[i]) {
        expect(Math.hypot(x, y, z)).toBeCloseTo(INNER_SKY_RADIUS)
        const bearing = bearingFromHeading(runtime.headingTarget, x, y, z)
        expect(Math.abs(bearing)).toBeLessThan(halfFovX)
        bearings.push(bearing)
      } else {
        // Same direction as before, one step back.
        const length = Math.hypot(buffer[i * 3]!, buffer[i * 3 + 1]!, buffer[i * 3 + 2]!)
        expect(Math.hypot(x, y, z)).toBeCloseTo(INNER_SKY_RECEDE_RADIUS)
        expect(x / INNER_SKY_RECEDE_RADIUS).toBeCloseTo(buffer[i * 3]! / length)
      }
    }
    expect(bearings).toHaveLength(4)

    leaveInnerSky(runtime)
    expect(Array.from(runtime.gatherTarget)).toEqual(new Array(runtime.count).fill(0))
  })

  it('walks the keyboard left to right, starting at the left edge of the view', () => {
    const { runtime, buffer } = seated()
    enterInnerSky(runtime)
    stepInnerSky(runtime, buffer, 0, true)
    const start = viewLeftBearing(VIEWPORT)
    const bearingOf = (i: number) =>
      bearingFromHeading(
        runtime.headingTarget,
        runtime.baseDirections[i * 3]!,
        runtime.baseDirections[i * 3 + 1]!,
        runtime.baseDirections[i * 3 + 2]!,
      )
    const order = innerSkyReadingOrder(runtime, start)
    expect([...order].sort((a, b) => a - b)).toEqual([...Array(runtime.count).keys()])
    const swept = order.map(
      (i) => (((bearingOf(i) - start) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2),
    )
    expect(swept).toEqual([...swept].sort((a, b) => a - b))
    expect(bearingOf(order[0]!)).toBeGreaterThanOrEqual(start)
  })

  it('glides rather than jumps without reduced motion', () => {
    const { runtime, buffer } = seated()
    enterInnerSky(runtime)
    stepInnerSky(runtime, buffer, 0.6, false)
    expect(runtime.depth).toBeCloseTo(0.5)
    stepInnerSky(runtime, buffer, 0.6, false)
    expect(runtime.depth).toBe(1)
  })

  it('reports a landed crossing once, each way', () => {
    const { runtime, buffer } = seated()
    const crossed = vi.fn()
    runtime.onCrossed = crossed
    enterInnerSky(runtime)
    stepInnerSky(runtime, buffer, 2, false)
    stepInnerSky(runtime, buffer, 2, false)
    leaveInnerSky(runtime)
    stepInnerSky(runtime, buffer, 0, true)
    expect(crossed.mock.calls).toEqual([[1], [0]])
  })

  it('marks a star whose memory has no coordinate instead of drawing it at the centre', () => {
    const { runtime } = seated()
    enterInnerSky(runtime)
    stepInnerSky(runtime, new Float32Array(3 * 4), 0, true)
    expect(runtime.valid[0]).toBe(0)
    expect(Number.isNaN(runtime.output.current[0]!)).toBe(true)
  })
})

describe('the crossing', () => {
  const start = pose(
    [0, -80, 42],
    [0, 80 / Math.hypot(80, 42), -42 / Math.hypot(80, 42)],
    [0, 0.46, 0.88],
  )

  it('is exactly the outside pose at depth 0, so leaving lands where it entered', () => {
    const out = emptyPose()
    crossingCameraPose(start, [1, 0, 0], 0, out)
    expect(Array.from(out.position)).toEqual(Array.from(start.position))
    expect(Array.from(out.forward)).toEqual(Array.from(start.forward))
    const upLength = Math.hypot(0, 0.46, 0.88)
    expect(out.up[2]).toBeCloseTo(0.88 / upLength)
  })

  it('stands at the centre at depth 1, level, facing the inside heading', () => {
    const runtime = createInnerSkyRuntime()
    enterInnerSky(runtime)
    runtime.depth = 1
    const out = emptyPose()
    innerSkyCameraPose(runtime, start, out)
    for (const value of out.position) expect(value).toBeCloseTo(0)
    expect(out.forward[2]).toBeCloseTo(0)
    expect(out.forward[1]).toBeCloseTo(1)
    expect(out.up[2]).toBeCloseTo(1)
  })

  it('shows the glow outside, swells it on the way in and hides the universe once inside', () => {
    expect(coreGlowIntensity(0)).toBe(1)
    expect(coreGlowIntensity(0.8)).toBeGreaterThan(1)
    expect(coreGlowIntensity(1)).toBe(0)
    expect(outerUniverseVisible(0.5)).toBe(true)
    expect(outerUniverseVisible(1)).toBe(false)
  })
})
