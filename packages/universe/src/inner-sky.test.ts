import { it, expect } from 'vitest'
import { createEmotion } from '@cosimosi/emotion'
import type { EpisodicMemory } from '@cosimosi/memory'
import { GIST_GLOW, gistGlow } from './gist-glow.ts'
import { INNER_SKY, innerSkyLayout } from './inner-sky-layout.ts'
import {
  beginCrossing,
  cross,
  createFlight,
  INNER_SKY_CROSSING,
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

type V = readonly [number, number, number]
const unitOf = (v: readonly number[]): V => {
  const n = Math.hypot(v[0], v[1], v[2])
  return [v[0] / n, v[1] / n, v[2] / n]
}
const crossV = (a: readonly number[], b: readonly number[]): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const dotV = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
// Rotates v by the view quaternion (xyzw at offsets 3..6).
function turn(view: Float32Array, v: V): V {
  const q = [view[3], view[4], view[5]]
  const t = crossV(q, v).map((c) => 2 * c)
  const u = crossV(q, t)
  return [v[0] + view[6] * t[0] + u[0], v[1] + view[6] * t[1] + u[1], v[2] + view[6] * t[2] + u[2]]
}
const at = (f: { view: Float32Array }): V => [f.view[0], f.view[1], f.view[2]]
// An outside camera in outside units: off every axis and not aimed at the origin.
function camera(position: V, look: V, hint: V = [0.2, 0.1, 1]) {
  const forward = unitOf(look)
  const right = unitOf(crossV(forward, hint))
  return { position, forward, right, up: crossV(right, forward) }
}
const held = camera([1.7, -2.6, 2.1], [0.31, 0.62, -0.72])
function expectVec(actual: V, expected: V, digits = 5) {
  actual.forEach((c, i) => expect(c).toBeCloseTo(expected[i], digits))
}

it('starts the crossing exactly at the scaled outside camera', () => {
  const f = visit(false)
  expect(Array.from(f.view)).toEqual([0, 0, INNER_SKY.arrival * INNER_SKY.scale, 0, 0, 0, 1])
  cross(f, true)
  beginCrossing(f, held)
  for (const settle of [false, true]) {
    if (settle) tickFlight(f, 0)
    expectVec(at(f), held.position.map((c) => c * INNER_SKY.scale) as unknown as V, 2)
    expectVec(turn(f.view, [1, 0, 0]), held.right)
    expectVec(turn(f.view, [0, 1, 0]), held.up)
    expectVec(turn(f.view, [0, 0, -1]), held.forward)
  }
})

it('enters on one straight line, geometrically, turning to the centre without roll', () => {
  const f = visit(false)
  cross(f, true)
  beginCrossing(f, held)
  const line = unitOf(held.position)
  const { z: z0 } = f.entry
  let last = Math.hypot(...at(f))
  let faced = false
  while (f.phase === 'entering') {
    tickFlight(f, 0.05)
    const p = at(f)
    const d = Math.hypot(...p)
    expect(Math.hypot(...crossV(p, line))).toBeLessThan(d * 1e-5)
    expect(dotV(p, line)).toBeGreaterThan(0)
    expect(d).toBeLessThan(last)
    last = d
    const t = f.progress * f.progress * (3 - 2 * f.progress)
    expect(d / (z0 ** (1 - t) * f.arrivalZ ** t)).toBeCloseTo(1, 5)
    expect(Math.abs(dotV(turn(f.view, [1, 0, 0]), f.basis.up))).toBeLessThan(1e-5)
    if (f.progress >= INNER_SKY_CROSSING.aimBy) {
      faced = true
      expect(dotV(turn(f.view, [0, 0, -1]), line)).toBeCloseTo(-1, 6)
    }
  }
  expect(faced).toBe(true)
  expect(f.phase).toBe('inside')
})

it('arrives on that line facing the centre and leaves back to the exact entry view', () => {
  const f = visit(false)
  cross(f, true)
  beginCrossing(f, held)
  const entry = Array.from(f.view)
  while (f.phase === 'entering') tickFlight(f, 0.05)
  const line = unitOf(held.position)
  expectVec(at(f), line.map((c) => c * f.arrivalZ) as unknown as V, 4)
  expectVec(turn(f.view, [0, 0, -1]), line.map((c) => -c) as unknown as V)
  cross(f, false)
  for (let i = 0; i < 200 && f.phase !== 'outside'; i++) tickFlight(f, 0.05)
  expect(f.phase).toBe('outside')
  expect(f.eye).toEqual(f.entry)
  expect(Array.from(f.view)).toEqual(entry)

  const cut = visit(true)
  cross(cut, true)
  beginCrossing(cut, held)
  expect(cut.phase).toBe('inside')
  expect(cut.eye).toEqual({ x: 0, y: 0, z: cut.arrivalZ, yaw: 0, pitch: 0 })
  expectVec(at(cut), line.map((c) => c * cut.arrivalZ) as unknown as V, 4)
  cross(cut, false)
  expect(cut.phase).toBe('outside')
  expect(Array.from(cut.view)).toEqual(entry)
})

it('projects, picks and flies to stars through a turned basis', () => {
  const f = visit(true)
  cross(f, true)
  beginCrossing(f, held)
  flyTo(f, 1)
  tickFlight(f, 0)
  const star: V = [f.map.positions[3], f.map.positions[4], f.map.positions[5]]
  const p = at(f)
  const to: V = [star[0] - p[0], star[1] - p[1], star[2] - p[2]]
  expect(Math.hypot(...to)).toBeCloseTo(5.5, 3)
  expect(dotV(unitOf(to), turn(f.view, [0, 0, -1]))).toBeCloseTo(1, 5)
  projectFlight(f, 400, 670)
  expect(f.projected[3]).toBeCloseTo(200, 2)
  expect(f.projected[4]).toBeCloseTo(335, 2)
  expect(starsAt(f, 200, 335)).toBe(1)
})

it('keeps the arrival clear from every direction and moves stars only to separate them', () => {
  const four = ['p', 'q', 'r', 's'].map((id) => memory({ id, semanticStage: 1 }))
  const onAxis = innerSkyLayout(four, {
    current: new Float32Array([1, 0, 0, 0, -2, 0, 0, 0, 3, -4, 4, 0]),
    index: { p: 0, q: 1, r: 2, s: 3 },
  })
  expect(Array.from(onAxis.positions.subarray(6, 9))).toEqual([0, 0, 42.75])
  let seed = 7
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296) * 2 - 1
  const many = Array.from({ length: 160 }, (_, i) => memory({ id: 'm' + i, semanticStage: 1 }))
  const crowd = innerSkyLayout(many, {
    current: Float32Array.from({ length: 160 * 3 }, random),
    index: Object.fromEntries(many.map((m, i) => [m.id, i])),
  })
  for (const layout of [onAxis, crowd]) {
    const n = 400
    for (let k = 0; k < n; k++) {
      const y = 1 - (2 * (k + 0.5)) / n
      const ring = Math.sqrt(1 - y * y)
      const dir: V = [ring * Math.cos(k * 2.399963), y, ring * Math.sin(k * 2.399963)]
      const f = createFlight(layout, 55, true)
      cross(f, true)
      beginCrossing(
        f,
        camera(
          [dir[0] * 4, dir[1] * 4, dir[2] * 4],
          [-dir[0], -dir[1], -dir[2]],
          dir[1] > 0.9 ? [1, 0, 0] : [0, 1, 0],
        ),
      )
      const a = f.basis.back.map((c) => c * f.arrivalZ)
      const p = layout.positions
      for (let i = 0; i < p.length; i += 3)
        expect(Math.hypot(p[i] - a[0], p[i + 1] - a[1], p[i + 2] - a[2])).toBeGreaterThanOrEqual(
          INNER_SKY.clearance,
        )
      expect(f.arrivalZ).toBeLessThanOrEqual(INNER_SKY.radius - 4)
    }
  }
  const straight = createFlight(onAxis, 55, true)
  cross(straight, true)
  beginCrossing(straight, camera([0.01, 0.02, 4], [0, 0, -1], [0, 1, 0]))
  expect(straight.arrivalZ).toBeGreaterThanOrEqual(42.75 + INNER_SKY.clearance)
})

it('stays finite for a camera at the centre or looking along its own line', () => {
  for (const view of [
    camera([0, 0, 0], [0.3, -0.2, -1]),
    {
      position: [2, 1, -1] as V,
      right: unitOf([2, 1, -1]),
      up: unitOf([0, 1, 1]),
      forward: unitOf(crossV(unitOf([0, 1, 1]), unitOf([2, 1, -1]))),
    },
  ]) {
    const f = visit(false)
    cross(f, true)
    beginCrossing(f, view)
    expect(Array.from(f.view).every(Number.isFinite)).toBe(true)
    expectVec(turn(f.view, [0, 0, -1]), unitOf(view.forward), 4)
    expectVec(turn(f.view, [1, 0, 0]), unitOf(view.right), 4)
  }
})
