import { flightLayout } from './flight-layout.ts'
import { flightGroups, flightMemories } from './flight-memories.ts'

// Distances are in the inner coordinate system. One outside unit spans 100 inside.
// The eye and its perceived size move together. Field of view stays constant.
export const SCALE = 100
export const RADIUS = 83
export const ARRIVAL = 42
const HALF_FOV = (31 * Math.PI) / 180
const FOCAL = 0.5 / Math.tan(HALF_FOV)
const LIMIT = Math.PI / 2 - 0.008
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const smooth = (p: number) => p * p * (3 - 2 * p)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export type Pose = { x: number; y: number; z: number; yaw: number; pitch: number }
type FlightLeg = { start: Pose; end: Pose; elapsed: number; seconds: number }
export type SkyFlight = ReturnType<typeof createFlight>
export type FlightPhase = 'outside' | 'entering' | 'inside' | 'leaving'
const arrival = (): Pose => ({ x: 0, y: 0, z: ARRIVAL, yaw: 0, pitch: 0 })
export function createFlight() {
  const map = flightLayout(flightGroups.length, flightMemories.length / flightGroups.length)
  return {
    map,
    eye: { ...arrival(), z: ARRIVAL * SCALE },
    phase: 'outside' as FlightPhase,
    progress: 0,
    leg: null as FlightLeg | null,
    keys: new Set<string>(),
    thrust: 0,
    strafe: 0,
    lift: 0,
    speed: 0,
    wheel: 0,
    dragX: 0,
    dragY: 0,
    time: 0,
    paused: false,
    reduced: false,
    setPaused(on: boolean) {
      this.paused = on
    },
    setReduced(on: boolean) {
      this.reduced = on
    },
    filterHue(hue: number) {
      this.selectedHue = hue
    },
    selectedHue: -1,
    focus: -1,
    group: 0,
    projected: new Float32Array(flightMemories.length * 3),
    previews: new Float32Array(flightGroups.length * 3),
    width: 0,
    height: 0,
  }
}
export function stopFlight(f: SkyFlight) {
  f.keys.clear()
  f.thrust = f.strafe = f.lift = f.wheel = f.speed = f.dragX = f.dragY = 0
}
function poseAt(p: Pose, q: Pose, t: number): Pose {
  const turn = q.yaw - p.yaw
  return {
    x: lerp(p.x, q.x, t),
    y: lerp(p.y, q.y, t),
    z: lerp(p.z, q.z, t),
    yaw: p.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * t,
    pitch: lerp(p.pitch, q.pitch, t),
  }
}
function aim(f: SkyFlight, end: Pose, duration: number) {
  stopFlight(f)
  f.leg = { start: { ...f.eye }, end, elapsed: 0, seconds: duration }
  if (f.reduced) {
    Object.assign(f.eye, end)
    f.leg = null
  }
}
export function flyTo(f: SkyFlight, id: number, group = false) {
  if (f.phase !== 'inside') return
  if (id === -1) {
    f.focus = -1
    aim(f, arrival(), 1.15)
    return
  }
  const points = group ? f.map.centres : f.map.positions
  const x = points[id * 3],
    y = points[id * 3 + 1],
    z = points[id * 3 + 2]
  const dx = x - f.eye.x,
    dy = y - f.eye.y,
    dz = z - f.eye.z
  const distance = Math.hypot(dx, dy, dz)
  const yaw = distance < 0.001 ? 0 : Math.atan2(-dx, -dz)
  const pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -LIMIT, LIMIT)
  const stop = group ? Math.min(22, Math.max(13, (13 * f.height) / Math.max(1, f.width))) : 3.9
  f.focus = group ? -1 : id
  f.group = group ? id : flightMemories[id].group
  aim(
    f,
    {
      x: x + Math.sin(yaw) * Math.cos(pitch) * stop,
      y: y - Math.sin(pitch) * stop,
      z: z + Math.cos(yaw) * Math.cos(pitch) * stop,
      yaw,
      pitch,
    },
    Math.min(2.5, 0.68 + distance / 46),
  )
}
export function cross(f: SkyFlight, into: boolean) {
  stopFlight(f)
  f.focus = -1
  f.selectedHue = -1
  f.leg = null
  f.phase = into ? 'entering' : 'leaving'
  if (!into) aim(f, arrival(), 0.72)
  if (f.reduced) tickFlight(f, 0)
}
export function tickFlight(f: SkyFlight, delta: number) {
  if (f.paused) return
  const dt = clamp(delta, 0, 0.06)
  if (!f.reduced) f.time += dt
  const p = f.eye
  if (f.leg) {
    const leg = f.leg
    leg.elapsed += dt
    const u = f.reduced ? 1 : Math.min(1, leg.elapsed / leg.seconds)
    Object.assign(p, poseAt(leg.start, leg.end, smooth(u)))
    if (u >= 1) f.leg = null
    return
  }
  if (f.phase !== 'inside') {
    if (f.phase === 'outside') return
    const into = f.phase === 'entering'
    f.progress = f.reduced
      ? into
        ? 1
        : 0
      : clamp(f.progress + ((into ? 1 : -1) * dt) / (into ? 2.8 : 1.7), 0, 1)
    const t = smooth(f.progress)
    Object.assign(p, arrival(), {
      z: ARRIVAL * SCALE ** (1 - t),
      yaw: f.reduced ? 0 : 0.026 * Math.sin(t * 2 * Math.PI),
    })
    if (t === 1) f.phase = 'inside'
    if (t === 0) f.phase = 'outside'
    return
  }
  const key = (k: string) => Number(f.keys.has(k))
  const horiz = key('ArrowLeft') - key('ArrowRight')
  const vert = key('ArrowUp') - key('ArrowDown')
  const forward = clamp(f.thrust + key('KeyW') - key('KeyS'), -1, 1)
  const right = clamp(f.strafe + key('KeyD') - key('KeyA'), -1, 1)
  const up = clamp(f.lift + key('KeyE') - key('KeyQ'), -1, 1)
  if (horiz || vert || f.dragX || f.dragY || forward || right || up || f.wheel) f.focus = -1
  p.yaw += horiz * dt * 1.2 + f.dragX
  p.pitch = clamp(p.pitch + vert * dt + f.dragY, -LIMIT, LIMIT)
  f.dragX = f.dragY = 0
  const travel =
    (dt * (key('ShiftLeft') || key('ShiftRight') ? 30 : 13)) /
    Math.max(1, Math.hypot(forward, right, up))
  const glide = f.reduced ? 1 : 1 - Math.exp(-dt * 10)
  f.speed = lerp(f.speed, dt ? (forward * travel) / dt : 0, glide)
  if (Math.abs(f.speed) < 0.001) f.speed = 0
  const walk = f.speed * dt + glide * f.wheel
  f.wheel *= 1 - glide
  if (Math.abs(f.wheel) < 0.001) f.wheel = 0
  const s = Math.sin(p.yaw),
    c = Math.cos(p.yaw),
    sp = Math.sin(p.pitch),
    cp = Math.cos(p.pitch)
  p.x += c * right * travel - s * cp * walk
  p.z -= s * right * travel + c * cp * walk
  p.y += up * travel + sp * walk
  const d = Math.hypot(p.x, p.y, p.z)
  if (d > RADIUS) {
    const scale = RADIUS / d
    p.x *= scale
    p.y *= scale
    p.z *= scale
  }
}

// YXZ camera basis shared by the GPU and the accessible hit-test surface.
export function projectFlight(f: SkyFlight, width: number, height: number) {
  f.width = width
  f.height = height
  const p = f.eye,
    s = Math.sin(p.yaw),
    c = Math.cos(p.yaw),
    sp = Math.sin(p.pitch),
    cp = Math.cos(p.pitch)
  function project(points: Float32Array, out: Float32Array) {
    for (let i = 0; i < points.length; i += 3) {
      const x = points[i] - p.x,
        y = points[i + 1] - p.y,
        z = points[i + 2] - p.z
      const back = s * x + c * z
      const depth = sp * y - cp * back
      const k = (height * FOCAL) / Math.max(0.01, depth)
      out[i] = width * 0.5 + (c * x - s * z) * k
      out[i + 1] = height * 0.5 - (cp * y + sp * back) * k
      out[i + 2] = depth
    }
  }
  project(f.map.centres, f.previews)
  project(f.map.positions, f.projected)
}
export function starsAt(f: SkyFlight, x: number, y: number, radius = 23) {
  const hits: { id: number; distance: number }[] = []
  for (let i = 0; i < flightMemories.length; i++) {
    if (f.selectedHue >= 0 && flightMemories[i].hue !== f.selectedHue) continue
    const p = f.projected,
      k = i * 3
    if (p[k + 2] < 0.3) continue
    const distance = Math.hypot(p[k] - x, p[k + 1] - y)
    if (distance <= radius) hits.push({ id: i, distance })
  }
  return hits.sort(
    (a, b) => a.distance - b.distance || f.projected[a.id * 3 + 2] - f.projected[b.id * 3 + 2],
  )
}
