import { useCallback, useMemo } from 'react'
import {
  PoseCamera,
  StellarVolume,
  UNIVERSE_CANVAS_FAR,
  type CameraAxes,
  type LightCloud,
} from '@cosimosi/3d-renderer'
import {
  GIST_GLOW,
  INNER_SKY,
  INNER_SKY_CROSSING,
  beginCrossing,
  gistGlow,
  projectFlight,
  tickFlight,
  type SkyFlight,
} from '@cosimosi/universe'
import type { GistStarInstance } from '@cosimosi/universe/scene'
import { GistStarLayer } from './GistStarLayer.tsx'

type Tint = readonly [number, number, number]
const blue: Tint = [0.17, 0.44, 1]
const lilac: Tint = [0.48, 0.27, 1]
const amber: Tint = [1, 0.42, 0.15]
const clamp = (n: number) => Math.max(0, Math.min(1, n))
const smooth = (p: number) => p * p * (3 - 2 * p)
const { scale: SCALE, arrival: ARRIVAL } = INNER_SKY
const INNER_FAR = 20000
export function cloud(
  kind: LightCloud['kind'],
  count: number,
  floor: number,
  positions = new Float32Array(count * 3),
): LightCloud {
  return {
    kind,
    positions,
    sizes: new Float32Array(count),
    colours: new Float32Array(count * 3),
    floor,
    gain: 1,
  }
}
export function paint(set: LightCloud, i: number, colour: Tint, strength: number) {
  for (let c = 0; c < 3; c++) set.colours[3 * i + c] = colour[c] * strength
}
function volumeFor(f: SkyFlight, compact: boolean) {
  const streamLength = compact ? 640 : 2400
  let seed = 311903
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const spread = () => random() + random() + random() - 1.5
  const stream = cloud('dust', streamLength, 1.9)
  for (let i = 0; i < streamLength; i++) {
    const depth = 100 ** random() * 43
    const theta = random() * Math.PI * 2,
      radius = (0.08 + random() * 1.4) * depth
    stream.positions.set([Math.cos(theta) * radius, Math.sin(theta) * radius, depth], 3 * i)
    stream.sizes[i] = depth * (0.0015 + random() ** 4 * 0.008)
    paint(stream, i, i % 3 === 0 ? lilac : blue, 0.14 + 0.63 * random())
  }
  // The stream is authored along the approach (local +z) and turned into the flight basis. A
  // crossing that begins after this scene was built replaces the basis, so `update` re-orients.
  const authored = stream.positions.slice()
  let oriented: SkyFlight['basis'] | null = null
  function orient() {
    oriented = f.basis
    const { right, up, back } = f.basis
    for (let i = 0; i < authored.length; i += 3) {
      const x = authored[i],
        y = authored[i + 1],
        z = authored[i + 2]
      for (let c = 0; c < 3; c++) stream.positions[i + c] = right[c] * x + up[c] * y + back[c] * z
    }
    stream.moved = true
  }
  orient()
  const flecks = cloud('dust', compact ? 1200 : 3900, 1.46)
  for (let i = 0; i < flecks.sizes.length; i++) {
    for (let axis = 0; axis < 3; axis++) flecks.positions[3 * i + axis] = random() * 191 - 95.5
    flecks.sizes[i] = 0.051 + random() * 0.084
    paint(flecks, i, i % 5 ? blue : amber, 0.09 + random() * 0.27)
  }
  const gas = cloud('gas', compact ? 18 : 36, 0)
  for (let i = 0; i < gas.sizes.length; i++) {
    const a = random() * Math.PI * 2
    const r = 38 + random() * 50
    gas.positions.set([Math.cos(a) * r, spread() * 40, Math.sin(a) * r], i * 3)
    gas.sizes[i] = 26 + random() * 37
    paint(gas, i, i % 3 === 0 ? amber : i % 3 === 1 ? lilac : blue, 0.065)
  }
  return {
    populations: [stream, flecks, gas],
    update() {
      if (oriented !== f.basis) orient()
      const distance = Math.hypot(f.eye.x, f.eye.y, f.eye.z)
      const inside = clamp((530 - distance) / 380)
      stream.gain = f.reduced ? 0 : Math.sin(f.progress * Math.PI) ** 2
      flecks.gain = gas.gain = inside
    },
  }
}

// How much brighter than at rest the glow is when the eye reaches the handoff (CONSOL-22), and how
// many handoff distances out its swell begins. The swap to the inner sky hides inside that light.
export const INNER_SKY_SWELL = 5
export const INNER_SKY_SWELL_LEAD = 4

// The glow's gain at an eye distance (inner units) on either side of the swap. Both sides give the
// same value at the handoff, so the outside light and the inner core read as one light there.
export function crossingSwell(distance: number, side: 'outside' | 'inside') {
  const { handoff } = INNER_SKY_CROSSING
  if (side === 'outside') {
    const lead = INNER_SKY_SWELL_LEAD * handoff
    return 1 + (INNER_SKY_SWELL - 1) * smooth(clamp((lead - distance) / (lead - handoff)))
  }
  return INNER_SKY_SWELL * smooth(clamp((distance - ARRIVAL) / (handoff - ARRIVAL)))
}

// The camera position for a flight view: on the far part the eye flies through the outside
// universe, one outside unit per `INNER_SKY.scale` inner units; on the near part it is in the inner
// sky. Orientation is the same on both, and a uniform scale about the origin keeps the perspective,
// so the origin is framed identically on either side of the swap.
export function crossingCameraPose(view: Float32Array, near: boolean, out: Float32Array) {
  const k = near ? 1 : 1 / SCALE
  for (let i = 0; i < 3; i++) out[i] = view[i] * k
  for (let i = 3; i < 7; i++) out[i] = view[i]
  return out
}

// Holds the R3F camera to the flight's view from the held outside pose and gives that pose back
// when the flight ends (CONSOL-22). Mounted for the whole flight, across the swap.
export function CrossingCamera({
  flight,
  near,
  onFrame,
}: {
  flight: SkyFlight
  near: boolean
  onFrame: () => void
}) {
  const pose = useMemo(() => {
    void flight
    return new Float32Array(7)
  }, [flight])
  const begin = useCallback((camera: CameraAxes) => beginCrossing(flight, camera), [flight])
  return (
    <PoseCamera
      pose={pose}
      minFar={near ? INNER_FAR : UNIVERSE_CANVAS_FAR}
      onBegin={begin}
      onFrame={(dt, w, h) => {
        tickFlight(flight, dt)
        projectFlight(flight, w, h)
        crossingCameraPose(flight.view, near, pose)
        onFrame()
      }}
    />
  )
}

// The inner sky's own layers. The universe scene mounts `CrossingCamera` beside it for the whole
// flight; a host that mounts the inner sky from the press instead (no far part) passes `onFrame`,
// and the scene then holds the camera itself on the near rule.
export function InnerSkyScene({
  flight,
  glow,
  shape,
  instances,
  compact = false,
  onFrame,
}: {
  flight: SkyFlight
  glow: ReturnType<typeof gistGlow>
  shape?: string
  instances: readonly GistStarInstance[]
  compact?: boolean
  onFrame?: () => void
}) {
  const volume = useMemo(() => volumeFor(flight, compact), [flight, compact])
  // The outside glow at inner scale: the same light the eye dived into, met at the handoff.
  const core = useMemo(() => {
    if (!glow) return null
    const light = cloud('core', 1, 70)
    light.sizes[0] = GIST_GLOW.diameter * 5 * SCALE
    paint(light, 0, glow.color, glow.bloom)
    return [light]
  }, [glow])
  return (
    <>
      {onFrame && <CrossingCamera flight={flight} near onFrame={onFrame} />}
      {core && (
        <StellarVolume
          populations={core}
          advance={() => {
            const { x, y, z } = flight.eye
            const distance = Math.hypot(x, y, z)
            // With no far part the core also stands in for the outside glow beyond the handoff.
            const side = onFrame && distance > INNER_SKY_CROSSING.handoff ? 'outside' : 'inside'
            core[0].gain = crossingSwell(distance, side)
            return flight.time
          }}
        />
      )}
      <StellarVolume
        populations={volume.populations}
        advance={() => {
          volume.update()
          return flight.time
        }}
      />
      <GistStarLayer layout={flight.map} instances={instances} shape={shape} />
    </>
  )
}
