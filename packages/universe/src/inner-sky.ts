import { tickPanorama } from './panorama.ts'
import { INNER_SKY, type InnerLayout } from './inner-sky-layout.ts'
const { scale: SCALE, radius: RADIUS, arrival: ARRIVAL } = INNER_SKY
const LIMIT = Math.PI / 2 - 0.008
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const smooth = (p: number) => p * p * (3 - 2 * p)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

type Pose = { x: number; y: number; z: number; yaw: number; pitch: number }
type FlightLeg = { start: Pose; end: Pose; elapsed: number; seconds: number }
export type SkyFlight = ReturnType<typeof createFlight>
export type FlightPhase = 'outside' | 'entering' | 'inside' | 'leaving'
const arrival = (): Pose => ({ x: 0, y: 0, z: ARRIVAL, yaw: 0, pitch: 0 })
export function createFlight(map: InnerLayout, fov: number, reduced = false, panorama = false) {
  return {
    map,
    panorama,
    eye: { ...arrival(), z: panorama ? 0 : ARRIVAL * SCALE },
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
    reduced,
    touchPinch: 0,
    focal: 0.5 / Math.tan((fov * Math.PI) / 360),
    focus: -1,
    projected: new Float32Array(map.positions.length),
    width: 0,
    height: 0,
  }
}
export function stopFlight(f: SkyFlight) {
  f.keys.clear()
  f.touchPinch = f.thrust = f.strafe = f.lift = f.wheel = f.speed = f.dragX = f.dragY = 0
}
function poseAt(out: Pose, p: Pose, q: Pose, t: number): void {
  const turn = q.yaw - p.yaw
  out.x = lerp(p.x, q.x, t)
  out.y = lerp(p.y, q.y, t)
  out.z = lerp(p.z, q.z, t)
  out.yaw = p.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * t
  out.pitch = lerp(p.pitch, q.pitch, t)
}
function aim(f: SkyFlight, end: Pose, duration: number) {
  stopFlight(f)
  f.leg = { start: { ...f.eye }, end, elapsed: 0, seconds: duration }
  if (f.reduced) {
    Object.assign(f.eye, end)
    f.leg = null
  }
}
export function flyTo(f: SkyFlight, id: number) {
  if (f.phase !== 'inside') return
  if (id === -1) {
    f.focus = -1
    aim(f, arrival(), 1.15)
    return
  }
  if (!f.map.active[id]) return
  const points = f.map.positions
  const x = points[id * 3],
    y = points[id * 3 + 1],
    z = points[id * 3 + 2]
  const dx = x - f.eye.x,
    dy = y - f.eye.y,
    dz = z - f.eye.z
  const distance = Math.hypot(dx, dy, dz)
  const yaw = distance < 0.001 ? 0 : Math.atan2(-dx, -dz)
  const pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -LIMIT, LIMIT)
  const stop = 5.5
  f.focus = id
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
  f.leg = null
  f.phase = into ? 'entering' : 'leaving'
  if (!f.panorama && !into && f.progress === 1) aim(f, arrival(), 0.72)
  if (f.reduced) tickFlight(f, 0)
}
const key = (f: SkyFlight, k: string) => Number(f.keys.has(k))
export function tickFlight(f: SkyFlight, delta: number) {
  if (f.paused) return
  const dt = clamp(delta, 0, 0.06)
  if (!f.reduced) f.time += dt
  if (f.panorama) return tickPanorama(f, dt)
  const p = f.eye
  if (
    f.phase === 'inside' &&
    f.leg &&
    (f.keys.size || f.dragX || f.dragY || f.wheel || f.touchPinch || f.thrust || f.strafe || f.lift)
  )
    f.leg = null
  if (f.leg) {
    const leg = f.leg
    leg.elapsed += dt
    const u = f.reduced ? 1 : Math.min(1, leg.elapsed / leg.seconds)
    poseAt(p, leg.start, leg.end, smooth(u))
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
    p.x = p.y = p.pitch = 0
    p.z = ARRIVAL * SCALE ** (1 - t)
    p.yaw = f.reduced ? 0 : 0.026 * Math.sin(t * 2 * Math.PI)
    if (into && t === 1) f.phase = 'inside'
    if (!into && t === 0) f.phase = 'outside'
    return
  }
  f.wheel += f.touchPinch
  f.touchPinch = 0
  const horiz = key(f, 'ArrowLeft') - key(f, 'ArrowRight')
  const vert = key(f, 'ArrowUp') - key(f, 'ArrowDown')
  const forward = clamp(f.thrust + key(f, 'KeyW') - key(f, 'KeyS'), -1, 1)
  const right = clamp(f.strafe + key(f, 'KeyD') - key(f, 'KeyA'), -1, 1)
  const up = clamp(f.lift + key(f, 'KeyE') - key(f, 'KeyQ'), -1, 1)
  if (horiz || vert || f.dragX || f.dragY || forward || right || up || f.wheel) f.focus = -1
  p.yaw += horiz * dt * 1.2 + f.dragX
  p.pitch = clamp(p.pitch + vert * dt + f.dragY, -LIMIT, LIMIT)
  f.dragX = f.dragY = 0
  const travel =
    (dt * (key(f, 'ShiftLeft') || key(f, 'ShiftRight') ? 30 : 13)) /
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
  const points = f.map.positions,
    out = f.projected
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i] - p.x,
      y = points[i + 1] - p.y,
      z = points[i + 2] - p.z
    const back = s * x + c * z
    const depth = sp * y - cp * back
    const k = (height * f.focal) / Math.max(0.01, depth)
    out[i] = width * 0.5 + (c * x - s * z) * k
    out[i + 1] = height * 0.5 - (cp * y + sp * back) * k
    out[i + 2] = depth
  }
}
export function starsAt(f: SkyFlight, x: number, y: number, radius = 23) {
  const p = f.projected
  let nearest = -1,
    best = radius * radius
  for (let k = 0; k < p.length; k += 3) {
    if (!f.map.active[k / 3] || p[k + 2] < 0.3) continue
    const d = (p[k] - x) ** 2 + (p[k + 1] - y) ** 2
    if (d < best || (d === best && (nearest < 0 || p[k + 2] < p[nearest * 3 + 2]))) {
      nearest = k / 3
      best = d
    }
  }
  return nearest
}
export function nextStar(f: SkyFlight, dir: 1 | -1) {
  const { order, active } = f.map
  const start = f.focus === -1 ? (dir === 1 ? -1 : 0) : order.indexOf(f.focus)
  for (let i = 1; i <= order.length; i++) {
    const id = order[(start + dir * i + order.length) % order.length]
    if (active[id]) {
      flyTo(f, id)
      return id
    }
  }
  return -1
}
export function reconcileFlight(f: SkyFlight, liveIds: ReadonlySet<string>) {
  let count = 0
  f.map.ids.forEach((id, i) => {
    f.map.active[i] = Number(liveIds.has(id))
    count += f.map.active[i]
  })
  if (f.focus !== -1 && !f.map.active[f.focus]) {
    f.focus = -1
    f.leg = null
  }
  return count ? 'stay' : 'leave'
}
