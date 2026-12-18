import { expect, it, describe } from 'vitest'
import {
  createFlight,
  cross,
  tickFlight,
  flyTo,
  starsAt,
  projectFlight,
  stopFlight,
  RADIUS,
  ARRIVAL,
  SCALE,
} from './flight.ts'
import { flightGroups, flightMemories } from './flight-memories.ts'

function inside() {
  const f = createFlight()
  f.reduced = true
  cross(f, true)
  return f
}
describe('inner sky flight', () => {
  it('changes scale by 100 through continuous travel and returns to the original camera', () => {
    const f = createFlight()
    const start = { ...f.eye }
    cross(f, true)
    for (let k = 0; k < 190; k++) {
      const last = f.eye.z
      tickFlight(f, 1 / 60)
      expect(f.eye.z).toBeLessThanOrEqual(last)
    }
    expect(f.phase).toBe('inside')
    expect(start.z / f.eye.z).toBe(SCALE)
    expect(f.eye.z).toBe(ARRIVAL)
    f.keys.add('KeyA')
    tickFlight(f, 0.05)
    cross(f, false)
    for (let k = 0; k < 180; k++) tickFlight(f, 1 / 60)
    expect(f.phase).toBe('outside')
    expect(f.eye).toEqual(start)
  })
  it('all 384 stars can be visited, projected to the centre and selected on a phone', () => {
    const f = inside()
    for (let i = 0; i < flightMemories.length; i++) {
      flyTo(f, i)
      projectFlight(f, 360, 736)
      expect(f.focus).toBe(i)
      expect(f.projected[i * 3]).toBeCloseTo(180, 1)
      expect(f.projected[i * 3 + 1]).toBeCloseTo(368, 1)
      expect(starsAt(f, 180, 368).map((row) => row.id)).toContain(i)
      expect(Math.hypot(f.eye.x, f.eye.y, f.eye.z)).toBeLessThan(RADIUS)
    }
  })
  it('reaches each group within the flight sphere without moving the memories', () => {
    const f = inside(),
      original = f.map.positions.slice()
    for (const id of flightGroups.keys()) {
      flyTo(f, id, true)
      projectFlight(f, 1280, 740)
      expect(f.previews[id * 3]).toBeCloseTo(640, 1)
      expect(f.previews[id * 3 + 1]).toBeCloseTo(370, 1)
      expect(Math.hypot(f.eye.x, f.eye.y, f.eye.z)).toBeLessThan(RADIUS)
    }
    expect(f.map.positions).toEqual(original)
  })
  it('moves in local space in both directions and slides along the boundary', () => {
    const f = inside(),
      p = f.eye
    p.yaw = Math.PI * 0.5
    f.keys.add('KeyW')
    for (let k = 0; k < 300; k++) tickFlight(f, 1 / 30)
    expect(p.x).toBeLessThan(-65)
    expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(RADIUS, 4)
    stopFlight(f)
    f.keys.add('KeyS')
    tickFlight(f, 0.04)
    expect(Math.hypot(p.x, p.y, p.z)).toBeLessThan(RADIUS)
    stopFlight(f)
    f.keys.add('KeyE')
    tickFlight(f, 0.04)
    expect(p.y).toBeGreaterThan(0)
  })
  it('keeps the view fixed during reading and ignores nonmatching hues when picking', () => {
    const f = inside()
    flyTo(f, 0)
    projectFlight(f, 880, 640)
    f.selectedHue = 2
    expect(starsAt(f, 440, 320).map((h) => h.id)).not.toContain(0)
    f.paused = true
    const pose = { ...f.eye }
    f.wheel = 6
    f.dragY = 0.5
    tickFlight(f, 0.05)
    expect(f.eye).toEqual(pose)
  })
})
