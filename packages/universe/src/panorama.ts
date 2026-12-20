import type { InnerLayout } from './inner-sky-layout.ts'
import type { SkyFlight } from './inner-sky.ts'

// Equal-area strips and the golden angle keep every direction occupied, even
// if all source episodes coincide. The small radial variation gives depth
// without changing angular spacing. Stable identity is independent of API order.
export function panoramaLayout(source: readonly string[]): InnerLayout {
  const ids = [...source].sort()
  const count = ids.length
  const positions = new Float32Array(count * 3)
  const order = ids.map((_, i) => i)
  const step = Math.PI * (3 - Math.sqrt(5))
  // Orient a sample straight ahead, including when the sky has just one star.
  const centre = Math.floor(count / 2)
  const tilt = Math.asin(count ? 1 - (2 * centre + 1) / count : 0)
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * i + 1) / count
    const ring = Math.sqrt(1 - y * y)
    const angle = (i - centre) * step
    const z = -ring * Math.cos(angle)
    const r = 34 + 5 * Math.sin(i * 73.3)
    positions[i * 3] = r * ring * Math.sin(angle)
    positions[i * 3 + 1] = r * (y * Math.cos(tilt) + z * Math.sin(tilt))
    positions[i * 3 + 2] = r * (z * Math.cos(tilt) - y * Math.sin(tilt))
  }
  return { ids, positions, order, active: new Uint8Array(count).fill(1) }
}

// Translation belongs entirely to the crossing. Inside, the eye is the centre
// of the sphere, so drifting or zooming can't collapse the rear hemisphere.
export function tickPanorama(f: SkyFlight, dt: number) {
  const into = f.phase === 'entering'
  if (into || f.phase === 'leaving') {
    const end = into ? 1 : 0
    f.progress = f.reduced
      ? end
      : Math.min(1, Math.max(0, f.progress + dt * (into ? 1 / 1.85 : -1 / 1.22)))
    if (f.progress === end) f.phase = into ? 'inside' : 'outside'
    return
  }
  if (f.phase !== 'inside') return
  const yaw = Number(f.keys.has('ArrowLeft')) - Number(f.keys.has('ArrowRight'))
  const pitch = Number(f.keys.has('ArrowUp')) - Number(f.keys.has('ArrowDown'))
  f.eye.yaw += f.dragX + yaw * dt * 1.2
  const limit = Math.PI / 2 - 0.001
  f.eye.pitch = Math.max(-limit, Math.min(limit, f.eye.pitch + f.dragY + pitch * dt))
  f.dragX = f.dragY = f.touchPinch = f.wheel = 0
}
