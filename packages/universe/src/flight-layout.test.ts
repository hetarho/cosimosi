import { describe, expect, it } from 'vitest'

import { flightLayout } from './flight-layout.ts'

const GROUPS = 12
const PER_GROUP = 32
const STARS = GROUPS * PER_GROUP
const { positions, centres, links, strands } = flightLayout(GROUPS, PER_GROUP)

function distance(a: Float32Array, i: number, b: Float32Array, j: number) {
  return Math.hypot(a[3 * i] - b[3 * j], a[3 * i + 1] - b[3 * j + 1], a[3 * i + 2] - b[3 * j + 2])
}

describe('the inner spiral', () => {
  it('gives each gist a stable point independent of the tracer dust', () => {
    expect(positions).toHaveLength(STARS * 3)
    expect(centres).toHaveLength(GROUPS * 3)
    expect(strands).toHaveLength(12_000 * 3)
    const again = flightLayout(GROUPS, PER_GROUP)
    expect(again.positions).toEqual(positions)
    expect(again.links).toEqual(links)
    expect(again.strands).toEqual(strands)
  })

  it('leaves a clear core and space to fly around every neighbourhood', () => {
    const origin = new Float32Array(3)
    let gap = Infinity
    for (let i = 0; i < STARS; i++) {
      expect(distance(positions, i, centres, Math.floor(i / PER_GROUP))).toBeLessThan(8)
      const radius = distance(positions, i, origin, 0)
      expect(radius).toBeGreaterThan(10)
      expect(radius).toBeLessThan(60)
      for (let j = 0; j < i; j++) gap = Math.min(gap, distance(positions, i, positions, j))
    }
    expect(gap).toBeGreaterThan(2)
    let reach = 0
    for (let i = 0; i < strands.length / 3; i++)
      reach = Math.max(reach, distance(strands, i, origin, 0))
    expect(reach).toBeLessThan(83)
  })

  it('frames the two first clouds on opposite sides at different depths', () => {
    const firstX = centres[0] / (42 - centres[2])
    const oppositeX = centres[3] / (42 - centres[5])
    expect(firstX).toBeGreaterThan(-0.32)
    expect(firstX).toBeLessThan(-0.2)
    expect(oppositeX).toBeGreaterThan(0.1)
    expect(centres[2] - centres[5]).toBeGreaterThan(25)
    const depths = centres.filter((_, i) => i % 3 === 2)
    expect(Math.max(...depths) - Math.min(...depths)).toBeGreaterThan(75)
  })

  it('reaches every member through only short links inside its own group', () => {
    expect(links).toHaveLength(2 * (STARS - GROUPS))
    const connected = new Set(Array.from({ length: GROUPS }, (_, g) => g * PER_GROUP))
    for (let edge = 0; edge < links.length; edge += 2) {
      const a = links[edge]
      const b = links[edge + 1]
      expect(Math.floor(a / PER_GROUP)).toBe(Math.floor(b / PER_GROUP))
      expect(distance(positions, a, positions, b)).toBeLessThan(5)
      expect(connected.has(a)).toBe(true)
      expect(connected.has(b)).toBe(false)
      connected.add(b)
    }
    expect(connected.size).toBe(STARS)
  })

  it('has no phantom stars or filaments when the bench is empty or a gist stands alone', () => {
    expect(flightLayout(0, PER_GROUP).positions).toHaveLength(0)
    expect(flightLayout(GROUPS, 0).strands).toHaveLength(0)
    expect(flightLayout(1, 1).links).toHaveLength(0)
    expect(() => flightLayout(512, 129)).toThrow(RangeError)
  })
})
