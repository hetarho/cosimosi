import { expect, it } from 'vitest'
import { createFlight, cross, projectFlight, starsAt, tickFlight } from './inner-sky.ts'
import { panoramaLayout } from './panorama.ts'

it.each([48, 384])('covers 360 degrees with distinct selectable directions (%i)', (count) => {
  const ids = Array.from({ length: count }, (_, i) => 'memory-' + i)
  const layout = panoramaLayout(ids)
  expect(panoramaLayout([...ids].reverse())).toEqual(layout)
  const f = createFlight(layout, 55, true, true)
  cross(f, true)
  const octants = Array(8).fill(0)
  const p = layout.positions
  for (let i = 0; i < count; i++) {
    const [x, y, z] = p.slice(3 * i, 3 * i + 3)
    octants[Number(x > 0) + 2 * Number(y > 0) + 4 * Number(z > 0)]++
    f.eye.yaw = Math.atan2(-x, -z)
    f.eye.pitch = Math.atan2(y, Math.hypot(x, z))
    projectFlight(f, 390, 800)
    expect(starsAt(f, 195, 400)).toBe(i)
    for (let j = 0; j < count; j++) {
      if (i === j || f.projected[j * 3 + 2] <= 0) continue
      expect(Math.hypot(f.projected[3 * j] - 195, f.projected[3 * j + 1] - 400)).toBeGreaterThan(46)
    }
  }
  expect(Math.min(...octants)).toBeGreaterThanOrEqual(Math.floor(count / 8) - 2)
})
it('only turns in response to input and reverses a partially completed crossing', () => {
  const f = createFlight(panoramaLayout(['one']), 55, false, true)
  cross(f, true)
  for (let i = 0; i < 12; i++) tickFlight(f, 0.05)
  const before = f.progress
  cross(f, false)
  tickFlight(f, 0.05)
  expect(f.progress).toBeLessThan(before)
  cross(f, true)
  for (let i = 0; i < 48; i++) tickFlight(f, 0.05)
  expect(f.phase).toBe('inside')
  expect(f.eye).toEqual({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 })
  f.wheel = 14
  f.keys.add('KeyW')
  f.dragX = 1.2
  tickFlight(f, 0.05)
  expect(f.eye).toEqual({ x: 0, y: 0, z: 0, yaw: 1.2, pitch: 0 })
})
