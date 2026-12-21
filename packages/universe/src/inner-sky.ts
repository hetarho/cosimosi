import { INNER_SKY, nearestOrder, type InnerLayout } from './inner-sky-layout.ts'
const { scale: SCALE, radius: RADIUS, arrival: ARRIVAL, clearance: CLEARANCE } = INNER_SKY
const LIMIT = Math.PI / 2 - 0.008
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const smooth = (p: number) => p * p * (3 - 2 * p)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

// `handoff` (inner units) is the eye distance at which the outside scene gives way (CONSOL-22).
export const INNER_SKY_CROSSING = {
  enterSeconds: 2.8,
  leaveSeconds: 1.7,
  aimBy: 0.6,
  handoff: 600,
} as const

// How moving inside feels (CONSOL-24): inner units, seconds and radians. `accel`, `coast`,
// `turnEase` and `wheelEase` are exponential rates per second; `settle` is a small constant
// deceleration (units/s²) added while coasting, so a glide ends in finite time instead of
// approaching rest forever. The float bound `floatMaxAngle` keeps a star under the pointer.
export const INNER_SKY_FEEL = {
  speed: 13,
  fastSpeed: 30,
  accel: 2.4,
  coast: 1.4,
  settle: 0.3,
  turnRate: 1.2,
  turnEase: 5,
  wheelEase: 4,
  floatAfter: 0.4,
  floatAmplitude: 0.5,
  floatMaxAngle: 0.006,
  floatPeriods: [7.3, 9.7],
} as const
const FLOAT_IN_SECONDS = 1.2
const FLOAT_OUT_SECONDS = 0.3
const REST = 0.001

type Vec3 = [number, number, number]
// The outside camera in outside world units: plain numbers, so this package stays free of three.
export interface OutsideView {
  readonly position: readonly [number, number, number]
  readonly right: readonly [number, number, number]
  readonly up: readonly [number, number, number]
  readonly forward: readonly [number, number, number]
}
type Pose = { x: number; y: number; z: number; yaw: number; pitch: number }
type FlightLeg = { start: Pose; end: Pose; elapsed: number; seconds: number }
// The eye pose is read in this fixed orthonormal frame (world vectors), captured at entry. Local
// +z points from the centre to the outside camera, so the approach runs down local -z.
type Basis = { right: Vec3; up: Vec3; back: Vec3; turn: [number, number, number, number] }
export type SkyFlight = ReturnType<typeof createFlight>
export type FlightPhase = 'outside' | 'entering' | 'inside' | 'leaving'
const arrival = (f: SkyFlight): Pose => ({ x: 0, y: 0, z: f.arrivalZ, yaw: 0, pitch: 0 })
export function createFlight(map: InnerLayout, fov: number, reduced = false) {
  return {
    map,
    eye: { x: 0, y: 0, z: ARRIVAL * SCALE, yaw: 0, pitch: 0 } as Pose,
    entry: { x: 0, y: 0, z: ARRIVAL * SCALE, yaw: 0, pitch: 0 } as Pose,
    basis: { right: [1, 0, 0], up: [0, 1, 0], back: [0, 0, 1], turn: [0, 0, 0, 1] } as Basis,
    arrivalZ: ARRIVAL as number,
    begun: false,
    // World view for the renderer: eye position (inner units) then quaternion xyzw (VIS-17).
    view: Float32Array.of(0, 0, ARRIVAL * SCALE, 0, 0, 0, 1),
    phase: 'outside' as FlightPhase,
    progress: 0,
    leg: null as FlightLeg | null,
    keys: new Set<string>(),
    thrust: 0,
    strafe: 0,
    lift: 0,
    // Velocity in the eye's own axes: `vx` right (level), `vy` the flight's up, `vz` forward.
    vx: 0,
    vy: 0,
    vz: 0,
    yawRate: 0,
    pitchRate: 0,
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
    // Smallest positive depth among active stars, measured by the last projectFlight.
    nearest: Infinity,
    // Rest float: seconds spent still, its 0..1 weight, and the view-only offset in the local frame.
    still: 0,
    floatWeight: 0,
    driftX: 0,
    driftY: 0,
    driftZ: 0,
  }
}
const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const crossOf = (a: readonly number[], b: readonly number[]): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const scaled = (a: readonly number[], k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
const unit = (a: readonly number[]) => scaled(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1))
function turnOf(r: Vec3, u: Vec3, b: Vec3): Basis['turn'] {
  const trace = r[0] + u[1] + b[2]
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1)
    return [(u[2] - b[1]) * s, (b[0] - r[2]) * s, (r[1] - u[0]) * s, 0.25 / s]
  }
  if (r[0] > u[1] && r[0] > b[2]) {
    const s = 2 * Math.sqrt(1 + r[0] - u[1] - b[2])
    return [0.25 * s, (u[0] + r[1]) / s, (b[0] + r[2]) / s, (u[2] - b[1]) / s]
  }
  if (u[1] > b[2]) {
    const s = 2 * Math.sqrt(1 + u[1] - r[0] - b[2])
    return [(u[0] + r[1]) / s, 0.25 * s, (b[1] + u[2]) / s, (b[0] - r[2]) / s]
  }
  const s = 2 * Math.sqrt(1 + b[2] - r[0] - u[1])
  return [(b[0] + r[2]) / s, (b[1] + u[2]) / s, 0.25 * s, (r[1] - u[0]) / s]
}
function writeView(f: SkyFlight) {
  const { eye, view } = f
  const { right: r, up: u, back: b, turn: q } = f.basis
  const x = eye.x + f.driftX,
    y = eye.y + f.driftY,
    z = eye.z + f.driftZ
  for (let i = 0; i < 3; i++) view[i] = r[i] * x + u[i] * y + b[i] * z
  // YXZ eye turn (yaw about local +y, then pitch about local +x, no roll), composed after the basis.
  const sy = Math.sin(eye.yaw / 2),
    cy = Math.cos(eye.yaw / 2),
    sx = Math.sin(eye.pitch / 2),
    cx = Math.cos(eye.pitch / 2)
  const lx = cy * sx,
    ly = sy * cx,
    lz = -sy * sx,
    lw = cy * cx
  view[3] = q[3] * lx + q[0] * lw + q[1] * lz - q[2] * ly
  view[4] = q[3] * ly - q[0] * lz + q[1] * lw + q[2] * lx
  view[5] = q[3] * lz + q[0] * ly - q[1] * lx + q[2] * lw
  view[6] = q[3] * lw - q[0] * lx - q[1] * ly - q[2] * lz
}
// One straight line from the entry to the arrival on local +z: the distance falls geometrically
// and the heading turns toward the centre within the approach, finishing by `aimBy`.
function placeCrossing(f: SkyFlight) {
  const { entry, eye } = f
  const t = smooth(f.progress)
  const hold = 1 - smooth(Math.min(1, f.progress / INNER_SKY_CROSSING.aimBy))
  eye.x = eye.y = 0
  eye.z = entry.z ** (1 - t) * f.arrivalZ ** t
  // `+ 0` keeps a finished turn at +0, never -0.
  eye.yaw = entry.yaw * hold + 0
  eye.pitch = entry.pitch * hold + 0
}
function crowded(f: SkyFlight, back: Vec3, z: number) {
  const points = f.map.positions
  for (let i = 0; i < f.map.ids.length; i++) {
    if (!f.map.active[i]) continue
    const dx = points[i * 3] - back[0] * z,
      dy = points[i * 3 + 1] - back[1] * z,
      dz = points[i * 3 + 2] - back[2] * z
    if (dx * dx + dy * dy + dz * dz < CLEARANCE * CLEARANCE) return true
  }
  return false
}
// Captures the outside camera so the crossing starts exactly where it is (CONSOL-22).
export function beginCrossing(f: SkyFlight, camera: OutsideView) {
  const forward = unit(camera.forward)
  const right = unit(camera.right)
  const lift = unit(camera.up)
  const distance = Math.hypot(...camera.position)
  const back = distance > 0 ? scaled(camera.position, 1 / distance) : scaled(forward, -1)
  let up = crossOf(back, right)
  if (Math.hypot(...up) < 1e-4)
    up = scaled(back, -dot(lift, back)).map((v, i) => v + lift[i]) as Vec3
  up = unit(up)
  if (dot(up, lift) < 0) up = scaled(up, -1)
  const side = crossOf(up, back)
  f.basis = { right: side, up, back, turn: turnOf(side, up, back) }
  let z = ARRIVAL
  while (z < RADIUS - 4 && crowded(f, back, z)) z += 1
  f.arrivalZ = z
  const fx = dot(forward, side),
    fy = dot(forward, up),
    fz = dot(forward, back)
  f.entry = {
    x: 0,
    y: 0,
    z: Math.max(z, distance * SCALE),
    yaw: Math.atan2(-fx, -fz),
    pitch: clamp(Math.asin(clamp(fy, -1, 1)), -LIMIT, LIMIT),
  }
  const { ids, positions } = f.map
  f.map.order = nearestOrder(ids, positions, back[0] * z, back[1] * z, back[2] * z)
  // A crossing in progress takes its pose on this line; on the first call, the reduced-motion
  // cut that cross() already made lands on this arrival.
  if (f.phase !== 'inside' || !f.begun) placeCrossing(f)
  f.begun = true
  writeView(f)
}
export function stopFlight(f: SkyFlight) {
  f.keys.clear()
  f.touchPinch = f.thrust = f.strafe = f.lift = f.wheel = f.dragX = f.dragY = 0
  f.vx = f.vy = f.vz = f.yawRate = f.pitchRate = 0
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
    aim(f, arrival(f), 1.15)
    return
  }
  if (!f.map.active[id]) return
  const points = f.map.positions
  const { right: r, up: u, back: b } = f.basis
  const at = [points[id * 3], points[id * 3 + 1], points[id * 3 + 2]]
  const x = dot(at, r),
    y = dot(at, u),
    z = dot(at, b)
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
  if (!into && f.progress === 1) aim(f, arrival(f), 0.72)
  if (f.reduced) tickFlight(f, 0)
}
const key = (f: SkyFlight, k: string) => Number(f.keys.has(k))
export function tickFlight(f: SkyFlight, delta: number) {
  if (f.paused) return
  const dt = clamp(delta, 0, 0.06)
  const input = hasInput(f)
  step(f, dt)
  float(f, dt, input)
  writeView(f)
}
const hasInput = (f: SkyFlight) =>
  f.keys.size > 0 ||
  f.dragX !== 0 ||
  f.dragY !== 0 ||
  f.wheel !== 0 ||
  f.touchPinch !== 0 ||
  f.thrust !== 0 ||
  f.strafe !== 0 ||
  f.lift !== 0
// One axis eased toward its target: `accel` while it has input, else `coast`.
function ease(v: number, target: number, driven: boolean, dt: number, reduced: boolean) {
  if (reduced) return target
  const { accel, coast } = INNER_SKY_FEEL
  return v + (target - v) * (1 - Math.exp(-dt * (driven ? accel : coast)))
}
function turnEase(v: number, target: number, dt: number, reduced: boolean) {
  if (reduced) return target
  const next = v + (target - v) * (1 - Math.exp(-dt * INNER_SKY_FEEL.turnEase))
  return Math.abs(next) < REST ? 0 : next
}
// The view drifts at rest along the eye's right and up, never moving `eye` itself, so legs, the
// close-return pose and leaving stay exact; reduced motion and any input or leg take it away.
function float(f: SkyFlight, dt: number, input: boolean) {
  const calm =
    f.phase === 'inside' &&
    !f.reduced &&
    !f.leg &&
    !input &&
    !f.vx &&
    !f.vy &&
    !f.vz &&
    !f.yawRate &&
    !f.pitchRate &&
    !f.wheel
  f.still = calm ? f.still + dt : 0
  const { floatAfter, floatAmplitude, floatMaxAngle, floatPeriods } = INNER_SKY_FEEL
  f.floatWeight =
    calm && f.still >= floatAfter
      ? Math.min(1, f.floatWeight + dt / FLOAT_IN_SECONDS)
      : f.reduced
        ? 0
        : Math.max(0, f.floatWeight - dt / FLOAT_OUT_SECONDS)
  if (f.floatWeight === 0) {
    f.driftX = f.driftY = f.driftZ = 0
    return
  }
  const a = Math.sin((2 * Math.PI * f.time) / floatPeriods[0]),
    b = Math.sin((2 * Math.PI * f.time) / floatPeriods[1] + 1.3)
  // The offset's length stays within the amplitude, so the nearest star moves at most
  // `floatMaxAngle` of the view height.
  const k =
    (smooth(f.floatWeight) * Math.min(floatAmplitude, floatMaxAngle * f.nearest)) /
    Math.max(1, Math.hypot(a, b))
  const p = f.eye,
    s = Math.sin(p.yaw),
    c = Math.cos(p.yaw),
    sp = Math.sin(p.pitch),
    cp = Math.cos(p.pitch)
  // eye right (c, 0, -s) and the view's up (s·sp, cp, c·sp), both orthogonal to the view direction
  f.driftX = k * (a * c + b * s * sp)
  f.driftY = k * b * cp
  f.driftZ = k * (-a * s + b * c * sp)
}
function step(f: SkyFlight, dt: number) {
  if (!f.reduced) f.time += dt
  const p = f.eye
  if (f.phase === 'inside' && f.leg && hasInput(f)) f.leg = null
  if (f.leg) {
    const leg = f.leg
    leg.elapsed += dt
    const u = f.reduced ? 1 : Math.min(1, leg.elapsed / leg.seconds)
    poseAt(p, leg.start, leg.end, smooth(u))
    // A finished leg lands exactly on its end pose, free of interpolation rounding.
    if (u >= 1) {
      Object.assign(p, leg.end)
      f.leg = null
    }
    return
  }
  if (f.phase !== 'inside') {
    if (f.phase === 'outside') return
    const into = f.phase === 'entering'
    const { enterSeconds, leaveSeconds } = INNER_SKY_CROSSING
    f.progress = f.reduced
      ? into
        ? 1
        : 0
      : clamp(f.progress + ((into ? 1 : -1) * dt) / (into ? enterSeconds : leaveSeconds), 0, 1)
    placeCrossing(f)
    if (into && f.progress === 1) f.phase = 'inside'
    if (!into && f.progress === 0) f.phase = 'outside'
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
  const { turnRate, speed, fastSpeed, wheelEase } = INNER_SKY_FEEL
  // A drag stays under the pointer, so it turns directly; the arrows ease in and out.
  f.yawRate = turnEase(f.yawRate, horiz * turnRate, dt, f.reduced)
  f.pitchRate = turnEase(f.pitchRate, vert * turnRate, dt, f.reduced)
  p.yaw += f.yawRate * dt + f.dragX
  const pitch = p.pitch + f.pitchRate * dt + f.dragY
  p.pitch = clamp(pitch, -LIMIT, LIMIT)
  if (pitch !== p.pitch && Math.sign(f.pitchRate) === Math.sign(pitch)) f.pitchRate = 0
  f.dragX = f.dragY = 0
  const top =
    (key(f, 'ShiftLeft') || key(f, 'ShiftRight') ? fastSpeed : speed) /
    Math.max(1, Math.hypot(forward, right, up))
  f.vx = ease(f.vx, right * top, right !== 0, dt, f.reduced)
  f.vy = ease(f.vy, up * top, up !== 0, dt, f.reduced)
  f.vz = ease(f.vz, forward * top, forward !== 0, dt, f.reduced)
  // `settle` shortens the coasting axes together, so a glide keeps its direction and one held
  // tangent to the boundary never turns inward.
  const cx = right ? 0 : f.vx,
    cy = up ? 0 : f.vy,
    cz = forward ? 0 : f.vz
  const coasting = Math.hypot(cx, cy, cz)
  if (coasting > 0) {
    const left = coasting - INNER_SKY_FEEL.settle * dt
    const keep = left < REST ? 0 : left / coasting
    if (!right) f.vx *= keep
    if (!up) f.vy *= keep
    if (!forward) f.vz *= keep
  }
  const drain = f.reduced ? 1 : 1 - Math.exp(-dt * wheelEase)
  const walk = f.vz * dt + drain * f.wheel
  f.wheel *= 1 - drain
  if (Math.abs(f.wheel) < REST) f.wheel = 0
  const s = Math.sin(p.yaw),
    c = Math.cos(p.yaw),
    sp = Math.sin(p.pitch),
    cp = Math.cos(p.pitch)
  // forward follows pitch, strafe stays level, lift follows the flight's up
  p.x += c * f.vx * dt - s * cp * walk
  p.z -= s * f.vx * dt + c * cp * walk
  p.y += f.vy * dt + sp * walk
  const d = Math.hypot(p.x, p.y, p.z)
  if (d > RADIUS) {
    const scale = RADIUS / d
    p.x *= scale
    p.y *= scale
    p.z *= scale
    // The boundary holds without a bounce: remove the outward part of the velocity. g holds the
    // outward normal's component along each eye axis, so v·g is the outward speed.
    const nx = p.x / RADIUS,
      ny = p.y / RADIUS,
      nz = p.z / RADIUS
    const gx = c * nx - s * nz,
      gy = ny,
      gz = -s * cp * nx + sp * ny - c * cp * nz
    const out = f.vx * gx + f.vy * gy + f.vz * gz
    if (out > 0) {
      const k = out / (gx * gx + gy * gy + gz * gz)
      f.vx -= k * gx
      f.vy -= k * gy
      f.vz -= k * gz
    }
    if (f.wheel * gz > 0) f.wheel = 0
  }
}

// Stars are read in the flight basis, then through the YXZ eye turn that `view` hands the GPU,
// so the accessible hit-test surface matches the picture.
export function projectFlight(f: SkyFlight, width: number, height: number) {
  f.width = width
  f.height = height
  const { right: r, up: u, back: b } = f.basis
  const p = f.eye,
    s = Math.sin(p.yaw),
    c = Math.cos(p.yaw),
    sp = Math.sin(p.pitch),
    cp = Math.cos(p.pitch)
  const ex = p.x + f.driftX,
    ey = p.y + f.driftY,
    ez = p.z + f.driftZ
  const points = f.map.positions,
    out = f.projected,
    active = f.map.active
  let nearest = Infinity
  for (let i = 0; i < points.length; i += 3) {
    const wx = points[i],
      wy = points[i + 1],
      wz = points[i + 2]
    const x = wx * r[0] + wy * r[1] + wz * r[2] - ex,
      y = wx * u[0] + wy * u[1] + wz * u[2] - ey,
      z = wx * b[0] + wy * b[1] + wz * b[2] - ez
    const back = s * x + c * z
    const depth = sp * y - cp * back
    const k = (height * f.focal) / Math.max(0.01, depth)
    out[i] = width * 0.5 + (c * x - s * z) * k
    out[i + 1] = height * 0.5 - (cp * y + sp * back) * k
    out[i + 2] = depth
    if (active[i / 3] && depth > 0 && depth < nearest) nearest = depth
  }
  f.nearest = nearest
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
