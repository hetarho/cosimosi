import { UNIVERSE_CAMERA_RIG } from '@cosimosi/universe/scene'
import { expect, it } from 'vitest'
import { separateCentroids, spacedBridge } from './space-stars.ts'

it('keeps 384 coincident stars apart in the opening view, preserving depths and neurons', () => {
  const points = new Float32Array(385 * 3)
  points.set([12, -6, 9])
  separateCentroids(points, 1)
  expect([...points.slice(0, 3)]).toEqual([12, -6, 9])
  const sin = Math.sin(UNIVERSE_CAMERA_RIG.pinnedOpeningElevation)
  const cos = Math.cos(UNIVERSE_CAMERA_RIG.pinnedOpeningElevation)
  const vertical = (i: number) => points[i + 1] * sin + points[i + 2] * cos
  let least = Infinity
  for (let i = 3; i < points.length; i += 3) {
    expect(points[i + 1] * cos - points[i + 2] * sin).toBeCloseTo(0, 4)
    expect(Math.hypot(points[i], vertical(i))).toBeGreaterThanOrEqual(9)
    for (let j = 3; j < i; j += 3)
      least = Math.min(least, Math.hypot(points[i] - points[j], vertical(i) - vertical(j)))
  }
  expect(least).toBeGreaterThan(6.39)
})
it('never writes to the live layout, moves isolated stars or drifts on settled frames', () => {
  const raw = new Float32Array([0, 0, 0, 30, 6, 3, 30, 6, 3, -29, 5, 2])
  const source = { coordinates: { current: raw, version: 1 }, start() {}, pump() {}, dispose() {} }
  const view = spacedBridge(source)
  view.start({
    neurons: [{ id: 'n', connectivity: 1 }],
    synapses: [],
    episodicMemories: [],
    activations: [],
  })
  expect(raw[6]).toBe(30)
  const next = view.coordinates.current!
  expect(next[6]).not.toBe(30)
  expect(next.slice(9)).toEqual(raw.slice(9))
  const first = next.slice()
  view.pump(1)
  expect(view.coordinates.version).toBe(1)
  source.coordinates.version++
  view.pump(1)
  expect(view.coordinates.current).toEqual(first)
})
