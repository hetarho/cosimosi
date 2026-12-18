import { useMemo } from 'react'
import { StellarVolume, type LightCloud } from '@cosimosi/3d-renderer'
import {
  flightMemories,
  projectFlight,
  tickFlight,
  type SkyFlight,
} from '@cosimosi/universe/showcase'

type Tint = readonly [number, number, number]
const TINTS: Tint[] = [
  [1, 0.44, 0.1],
  [0.11, 0.47, 1],
  [1, 0.105, 0.38],
  [0.46, 0.19, 1],
  [0.035, 1, 0.71],
]
const blue: Tint = [0.17, 0.44, 1]
const lilac: Tint = [0.48, 0.27, 1]
const amber: Tint = [1, 0.42, 0.15]
const count = 24000
const streamLength = 2400
const clamp = (n: number) => Math.max(0, Math.min(1, n))
function cloud(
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
    revision: 0,
  }
}
function paint(set: LightCloud, i: number, colour: Tint, strength: number) {
  for (let c = 0; c < 3; c++) set.colours[3 * i + c] = colour[c] * strength
}
function volumeFor(f: SkyFlight, spectrum: boolean) {
  let seed = 311903
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const spread = () => random() + random() + random() - 1.5
  const { positions, strands, links, centres } = f.map
  const cores = cloud('core', 1, 0)
  cores.sizes[0] = 3290
  paint(cores, 0, spectrum ? [0.45, 0.68, 1] : [1, 0.55, 0.27], 1.05)
  // The distant entrance surrounds the same centre as the inside. Leave the
  // line of approach open. The winding lanes are diffuse, never pick targets.
  const disc = cloud('dust', count, 1.65)
  for (let i = 0; i < count; i++) {
    const t = random(),
      lane = i % 5
    const angle = lane * Math.PI * 0.4 + t * (spectrum ? 2.89 : 5.45) + spread() * (0.3 + t * 0.39)
    const r = 105 + Math.pow(t, 1.75) * 2920 + spread() * 80
    const x = r * Math.cos(angle),
      depth = r * Math.sin(angle)
    const tilt = spectrum ? -0.32 : 0.29
    const y =
      depth * (spectrum ? 0.51 : 0.34) +
      spread() * (45 + t * 185) +
      (spectrum ? Math.sin(angle * 3 + t * 4) * 250 * t : 0)
    disc.positions.set(
      [
        x * Math.cos(tilt) - y * Math.sin(tilt),
        x * Math.sin(tilt) + y * Math.cos(tilt),
        depth * 0.71,
      ],
      i * 3,
    )
    const tint = spectrum ? TINTS[lane] : t < 0.46 ? amber : t < 0.69 ? lilac : blue
    disc.sizes[i] = 5 + random() ** 6 * 27 + random() * 9
    paint(disc, i, tint, (0.021 + 0.28 * random() ** 5) * (1.12 - t * 0.5))
  }
  const grains = cloud('dust', strands.length / 3, 1.72, strands)
  for (let i = 0; i < grains.sizes.length; i++) {
    const tone = spectrum
      ? TINTS[Math.floor((i * centres.length) / 3 / grains.sizes.length) % 5]
      : strands[i * 3 + 1] > 2
        ? blue
        : amber
    grains.sizes[i] = 0.042 + random() ** 6 * 0.19
    paint(grains, i, tone, 0.026 + random() ** 4 * 0.33)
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
  const flecks = cloud('dust', 3900, 1.46)
  for (let i = 0; i < flecks.sizes.length; i++) {
    for (let axis = 0; axis < 3; axis++) flecks.positions[3 * i + axis] = random() * 191 - 95.5
    flecks.sizes[i] = 0.051 + random() * 0.084
    paint(flecks, i, i % 5 ? blue : amber, 0.09 + random() * 0.27)
  }
  const gas = cloud('gas', centres.length / 3, 0, centres)
  const bodies = cloud('star', positions.length / 3, 21, positions)
  const segments = new Float32Array(links.length * 3)
  for (let i = 0; i < links.length; i++) {
    const j = links[i] * 3
    for (let k = 0; k < 3; k++) segments[i * 3 + k] = positions[j + k]
  }
  const volume = {
    eye: f.eye,
    sky: new URL('./flight-sky.webp', import.meta.url).href,
    clouds: [disc, cores, stream, flecks, grains, gas, bodies],
    segments,
    lines: 0,
    time: 0,
  }
  let lastHue = -2
  function update() {
    const dist = f.eye.z
    const inside = f.phase === 'inside' ? 1 : clamp((530 - dist) / 380)
    const outside = clamp((dist - 980) / 2380)
    disc.gain = outside
    cores.gain = outside
    stream.gain = f.reduced ? 0 : Math.sin(f.progress * Math.PI) ** 2
    flecks.gain = inside
    gas.gain = inside
    grains.gain = inside * (f.selectedHue === -1 ? 1 : 0.45)
    bodies.gain = inside
    volume.lines = inside * (f.selectedHue === -1 ? 0.062 : 0.019)
    volume.time = f.time
    if (f.selectedHue !== lastHue) {
      for (let i = 0; i < gas.sizes.length; i++) {
        gas.sizes[i] = 29
        paint(
          gas,
          i,
          spectrum ? TINTS[i % 5] : i % 2 ? blue : amber,
          f.selectedHue < 0 || i % 5 === f.selectedHue ? 0.048 : 0.008,
        )
      }
      for (let i = 0; i < bodies.sizes.length; i++) {
        const hue = flightMemories[i].hue
        const lit = f.selectedHue === -1 || f.selectedHue === hue
        bodies.sizes[i] = lit ? 3.5 : 0.64
        paint(bodies, i, TINTS[hue], lit ? (f.selectedHue === -1 ? 1 : 1.5) : 0.024)
      }
      gas.revision++
      bodies.revision++
      lastHue = f.selectedHue
    }
  }
  update()
  return { volume, update }
}

export function FlightScene({
  flight,
  spectrum,
  onFrame,
}: {
  flight: SkyFlight
  spectrum: boolean
  onFrame: () => void
}) {
  const scene = useMemo(() => volumeFor(flight, spectrum), [flight, spectrum])
  return (
    <StellarVolume
      volume={scene.volume}
      advance={(dt, w, h) => {
        tickFlight(flight, dt)
        scene.update()
        if (flight.phase === 'inside') projectFlight(flight, w, h)
        onFrame()
      }}
    />
  )
}
