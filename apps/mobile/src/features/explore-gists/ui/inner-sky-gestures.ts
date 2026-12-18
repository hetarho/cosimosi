import type { SkyFlight } from '@cosimosi/universe'
type Point = { locationX: number; locationY: number }
export function innerSkyGestures(flight: SkyFlight, pick: (x: number, y: number) => void) {
  let x = 0,
    y = 0,
    gap = 0,
    travel = 0
  let active = false
  function distance(touches: readonly Point[]) {
    return Math.hypot(
      touches[1].locationX - touches[0].locationX,
      touches[1].locationY - touches[0].locationY,
    )
  }
  return {
    start(touches: readonly Point[]) {
      if (touches.length === 0) return
      active = true
      x = touches[0].locationX
      y = touches[0].locationY
      gap = touches.length >= 2 ? distance(touches) : 0
      travel = gap ? Infinity : 0
    },
    move(touches: readonly Point[]) {
      if (!active || touches.length === 0) return
      if (touches.length >= 2) {
        const next = distance(touches)
        if (gap) flight.touchPinch += (next - gap) * 0.12
        gap = next
        travel = Infinity
      } else if (!gap) {
        const dx = touches[0].locationX - x,
          dy = touches[0].locationY - y
        travel += Math.hypot(dx, dy)
        if (travel > 4) {
          flight.dragX += dx * 0.005
          flight.dragY += dy * 0.005
        }
      } else gap = 0
      x = touches[0].locationX
      y = touches[0].locationY
    },
    release() {
      if (active && travel <= 4) pick(x, y)
      active = false
    },
    cancel() {
      active = false
    },
  }
}
