import { it, expect } from 'vitest'
import { createEmotion } from '@cosimosi/emotion'
import type { EpisodicMemory } from '@cosimosi/memory'
import { GIST_GLOW, gistGlow } from './gist-glow.ts'
import { INNER_SKY, innerSkyLayout } from './inner-sky-layout.ts'
import {
  cross,
  createFlight,
  flyTo,
  projectFlight,
  starsAt,
  nextStar,
  reconcileFlight,
  tickFlight,
} from './inner-sky.ts'

function memory(overrides: Partial<EpisodicMemory> = {}): EpisodicMemory {
  return {
    id: 'memory-1',
    diaryId: 'd',
    name: 'a memory',
    emotion: createEmotion('JOY'),
    baseStrength: 0.5,
    recallCount: 0,
    createdUniverseTime: '2026-01-01',
    lastRecalledUniverseTime: null,
    seed: 42n,
    activations: [],
    decayStages: [],
    forgettingOffsetDays: 0,
    currentText: 'a memory',
    semanticStage: 0,
    ...overrides,
  }
}

const memories = [
  memory({ id: 'b', semanticStage: 2 }),
  memory({ id: 'a', semanticStage: 1, emotion: createEmotion('SAD') }),
  memory(),
]
const coords = { current: new Float32Array([0, 1, 0, 0, 3, 0]), index: { a: 0, b: 1 } }
const visit = (reduced = true) => createFlight(innerSkyLayout(memories, coords), 55, reduced)
it('blends only published moods and caps the central light', () => {
  expect(gistGlow([memory()])).toBeNull()
  const a = gistGlow([memories[0]])!,
    b = gistGlow([memories[1]])!
  const blend = gistGlow(memories)!
  expect(blend.count).toBe(2)
  expect(blend.color).toEqual(a.color.map((c, i) => (c + b.color[i]) / 2))
  expect(gistGlow(Array(500).fill(memories[0]))?.bloom).toBe(GIST_GLOW.maxBloom)
})
it('ranks live radii without using the stage and snapshots directions once', () => {
  const f = visit()
  expect(f.map.ids).toEqual(['a', 'b'])
  expect(f.map.positions).toEqual(innerSkyLayout([...memories].reverse(), coords).positions)
  expect(f.map.positions[0]).toBe(0)
  expect(f.map.positions[1]).toBeLessThan(f.map.positions[4])
  expect(f.map.positions[2]).toBe(0)
})
it('separates hundreds of collinear positions deterministically within the boundary', () => {
  const m = Array.from({ length: 420 }, (_, i) => memory({ id: String(i), semanticStage: 1 }))
  const layout = innerSkyLayout(m, {
    current: new Float32Array(420 * 3).fill(1),
    index: Object.fromEntries(m.map((v, i) => [v.id, i])),
  })
  const p = layout.positions
  let gap = Infinity
  for (let i = 0; i < p.length; i += 3) {
    expect(Math.hypot(p[i], p[i + 1], p[i + 2])).toBeLessThan(INNER_SKY.radius)
    for (let j = 0; j < i; j += 3)
      gap = Math.min(gap, Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1], p[i + 2] - p[j + 2]))
  }
  expect(gap).toBeGreaterThan(INNER_SKY.separation - 0.001)
})
it('crosses in both directions at fixed FOV and returns over a factor of 100', () => {
  const f = visit(false)
  cross(f, true)
  for (let i = 0; i < 28; i++) tickFlight(f, 0.05)
  expect(f.eye.z).toBeCloseTo(INNER_SKY.arrival * 10)
  for (let i = 0; i < 30; i++) tickFlight(f, 0.05)
  expect(f.phase).toBe('inside')
  cross(f, false)
  for (let i = 0; i < 55; i++) tickFlight(f, 0.05)
  expect(f.phase).toBe('outside')
  expect(f.eye.z).toBe(4200)
})
it('moves on all axes and clamps travel and pitch', () => {
  const f = visit()
  cross(f, true)
  f.keys.add('KeyW')
  f.keys.add('KeyD')
  f.keys.add('KeyQ')
  tickFlight(f, 0.05)
  expect(f.eye.x).toBeGreaterThan(0)
  expect(f.eye.y).toBeLessThan(0)
  expect(f.eye.z).toBeLessThan(42)
  f.keys.clear()
  f.touchPinch = -3
  f.wheel = -2
  const z = f.eye.z
  tickFlight(f, 0.05)
  expect(f.eye.z).toBeCloseTo(z + 5)
  f.dragY = 12
  f.dragX = 1
  f.keys.add('KeyW')
  for (let i = 0; i < 200; i++) tickFlight(f, 0.05)
  expect(f.eye.pitch).toBeLessThan(Math.PI / 2)
  expect(f.eye.yaw).toBe(1)
  expect(Math.hypot(f.eye.x, f.eye.y, f.eye.z)).toBeCloseTo(INNER_SKY.radius)
})
it('cycles in arrival order, projects to the pick point and releases vanished stars', () => {
  const f = visit()
  cross(f, true)
  expect(f.phase).toBe('inside')
  expect(nextStar(f, 1)).toBe(0)
  expect(nextStar(f, -1)).toBe(1)
  flyTo(f, 0)
  projectFlight(f, 400, 670)
  expect(starsAt(f, 200, 335)).toBe(0)
  expect(reconcileFlight(f, new Set(['b']))).toBe('stay')
  expect(f.focus).toBe(-1)
  expect(nextStar(f, 1)).toBe(1)
  expect(reconcileFlight(f, new Set())).toBe('leave')
  cross(f, false)
  expect(f.phase).toBe('outside')
})

it('reverses the crossing from the current depth without jumping to arrival', () => {
  const f = visit(false)
  cross(f, true)
  for (let i = 0; i < 20; i++) tickFlight(f, 0.05)
  const z = f.eye.z
  cross(f, false)
  tickFlight(f, 0.05)
  expect(f.eye.z).toBeGreaterThan(z)
})
