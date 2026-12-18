import { describe, expect, it } from 'vitest'
import { flightLayout } from './flight-layout.ts'

const GROUPS = 12
const STARS = 32
const layout = flightLayout(GROUPS, STARS)
const { positions, centres, links, strands } = layout

function point(data: Float32Array, i: number) {
  return data.subarray(3 * i, 3 * i + 3)
}

function distance(a: Float32Array, b: Float32Array) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

describe('flight through the colour study', () => {
  it('recreates the same field, with separate buffers on each visit', () => {
    const next = flightLayout(GROUPS, STARS)
    expect(next.positions.buffer).not.toBe(positions.buffer)
    for (const key of ['positions', 'centres', 'links', 'strands'] as const) {
      expect(next[key].every((v, i) => v === layout[key][i])).toBe(true)
    }
    expect(flightLayout(0, STARS).positions).toHaveLength(0)
    expect(flightLayout(1, 1).links).toHaveLength(0)
  })

  it('keeps every star near its own centre with space between even the closest pair', () => {
    expect(centres).toHaveLength(3 * GROUPS)
    expect(positions).toHaveLength(3 * GROUPS * STARS)
    let closest = Infinity
    for (let i = 0; i < GROUPS * STARS; i++) {
      const star = point(positions, i)
      const centre = point(centres, Math.floor(i / STARS))
      expect(distance(star, centre)).toBeLessThan(9)
      expect(Math.hypot(...star)).toBeLessThan(60)
      for (let j = 0; j < i; j++) closest = Math.min(closest, distance(star, point(positions, j)))
    }
    expect(closest).toBeGreaterThan(2.5)
  })

  it('leaves a clear approach, with clouds ahead and behind at the end of the crossing', () => {
    const cameraZ = 42
    const halfView = Math.tan((31 * Math.PI) / 180)
    let foreground = 0
    let deep = 0
    let visible = 0
    for (let i = 0; i < GROUPS * STARS; i++) {
      const [x, y, z] = point(positions, i)
      const depth = cameraZ - z
      expect(Math.hypot(x, y, Math.max(0, depth))).toBeGreaterThan(10)
      if (depth < 0) foreground++
      if (depth > 80) deep++
      const halfHeight = depth * halfView
      if (Math.abs(x) < halfHeight * 0.45 && Math.abs(y) < halfHeight) visible++
    }
    expect(foreground).toBeGreaterThan(0)
    expect(deep).toBeGreaterThan(0)
    expect(visible).toBeGreaterThan(75)
  })

  it('connects a group with short branches and no cross-group edges', () => {
    expect(links).toHaveLength(GROUPS * (STARS - 1) * 2)
    for (let group = 0; group < GROUPS; group++) {
      const reached = new Set([group * STARS])
      for (let edge = 0; edge < STARS - 1; edge++) {
        const i = 2 * (group * (STARS - 1) + edge)
        const a = links[i]
        const b = links[i + 1]
        expect(reached.has(a)).toBe(true)
        expect(Math.floor(b / STARS)).toBe(group)
        expect(distance(point(positions, a), point(positions, b))).toBeLessThan(6)
        reached.add(b)
      }
      expect(reached.size).toBe(STARS)
    }
  })

  it('bounds all the dust inside the flyable volume independently of the star count', () => {
    expect(strands).toHaveLength(3 * 12_000)
    const lighter = flightLayout(GROUPS, 8)
    expect(lighter.strands.every((v, i) => v === strands[i])).toBe(true)
    let radius = 0
    for (let i = 0; i < strands.length / 3; i++)
      radius = Math.max(radius, Math.hypot(...point(strands, i)))
    expect(radius).toBeLessThan(60)
  })
})
