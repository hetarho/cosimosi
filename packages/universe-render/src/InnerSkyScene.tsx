import { useMemo } from 'react'
import { StellarVolume, type LightCloud } from '@cosimosi/3d-renderer'
import { projectFlight, tickFlight, type SkyFlight } from '@cosimosi/universe'
import type { GistStarInstance } from '@cosimosi/universe/scene'
import { GistStarLayer } from './GistStarLayer.tsx'

type Tint = readonly [number, number, number]
const blue: Tint = [0.17, 0.44, 1]
const lilac: Tint = [0.48, 0.27, 1]
const amber: Tint = [1, 0.42, 0.15]
const clamp = (n: number) => Math.max(0, Math.min(1, n))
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
  const count = compact ? 6000 : 24000
  const streamLength = compact ? 640 : 2400
  let seed = 311903
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const spread = () => random() + random() + random() - 1.5
  const cores = cloud('core', 1, 0)
  cores.sizes[0] = 3290
  paint(cores, 0, [1, 0.55, 0.27], 1.05)
  // The distant entrance surrounds the same centre as the inside. Leave the
  // line of approach open. The winding lanes are diffuse, never pick targets.
  const disc = cloud('dust', count, 1.65)
  for (let i = 0; i < count; i++) {
    const t = random(),
      lane = i % 5
    const angle = lane * Math.PI * 0.4 + t * 5.45 + spread() * (0.3 + t * 0.39)
    const r = 105 + Math.pow(t, 1.75) * 2920 + spread() * 80
    const x = r * Math.cos(angle),
      depth = r * Math.sin(angle)
    const tilt = 0.29
    const y = depth * 0.34 + spread() * (45 + t * 185)
    disc.positions.set(
      [
        x * Math.cos(tilt) - y * Math.sin(tilt),
        x * Math.sin(tilt) + y * Math.cos(tilt),
        depth * 0.71,
      ],
      i * 3,
    )
    const tint = t < 0.46 ? amber : t < 0.69 ? lilac : blue
    disc.sizes[i] = 5 + random() ** 6 * 27 + random() * 9
    paint(disc, i, tint, (0.021 + 0.28 * random() ** 5) * (1.12 - t * 0.5))
  }
  const stream = cloud('dust', streamLength, 1.9)
  for (let i = 0; i < streamLength; i++) {
    const depth = 100 ** random() * 43
    const theta = random() * Math.PI * 2,
      radius = (0.08 + random() * 1.4) * depth
    stream.positions.set([Math.cos(theta) * radius, Math.sin(theta) * radius, depth], 3 * i)
    stream.sizes[i] = depth * (0.0015 + random() ** 4 * 0.008)
    paint(stream, i, i % 3 === 0 ? lilac : blue, 0.14 + 0.63 * random())
  }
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
    populations: [disc, cores, stream, flecks, gas],
    update() {
      const inside = clamp((530 - f.eye.z) / 380)
      const outside = clamp((f.eye.z - 980) / 2380)
      disc.gain = outside
      cores.gain = outside
      stream.gain = f.reduced ? 0 : Math.sin(f.progress * Math.PI) ** 2
      flecks.gain = gas.gain = inside
    },
  }
}

export function InnerSkyScene({
  flight,
  shape,
  instances,
  compact = false,
  onFrame,
}: {
  flight: SkyFlight
  shape?: string
  instances: readonly GistStarInstance[]
  compact?: boolean
  onFrame: () => void
}) {
  const volume = useMemo(() => volumeFor(flight, compact), [flight, compact])
  return (
    <>
      <StellarVolume
        flight={flight}
        populations={volume.populations}
        advance={(dt, w, h) => {
          tickFlight(flight, dt)
          projectFlight(flight, w, h)
          volume.update()
          onFrame()
          return flight.time
        }}
      />
      <GistStarLayer layout={flight.map} instances={instances} shape={shape} />
    </>
  )
}
