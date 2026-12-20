import { starsAt, stopFlight, type SkyFlight } from '@cosimosi/universe'

const keys = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyQ',
  'KeyE',
  'ShiftLeft',
  'ShiftRight',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
])

export function attachControls(
  surface: HTMLElement,
  f: SkyFlight,
  pick: (x: number, y: number) => void,
  leave: () => void,
) {
  const pointers = new Map<number, { x: number; y: number }>()
  let distance = 0
  let moved = false
  let originX = 0,
    originY = 0
  function separation() {
    const [a, b] = pointers.values()
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  function position(event: PointerEvent) {
    const rect = surface.getBoundingClientRect()
    return [
      ((event.clientX - rect.left) * f.width) / rect.width,
      ((event.clientY - rect.top) * f.height) / rect.height,
    ] as const
  }
  function clearHover() {
    surface.removeAttribute('data-star-hover')
  }
  function down(event: PointerEvent) {
    if (event.button !== 0) return
    clearHover()
    surface.setPointerCapture(event.pointerId)
    surface.focus({ preventScroll: true })
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.size === 1) {
      moved = false
      originX = event.clientX
      originY = event.clientY
    } else {
      moved = true
      distance = separation()
    }
  }
  function move(event: PointerEvent) {
    const p = pointers.get(event.pointerId)
    if (!p) {
      if (!pointers.size && event.pointerType === 'mouse') {
        surface.toggleAttribute('data-star-hover', starsAt(f, ...position(event)) >= 0)
      }
      return
    }
    const dx = event.clientX - p.x,
      dy = event.clientY - p.y
    p.x = event.clientX
    p.y = event.clientY
    if (pointers.size > 1) {
      const next = separation()
      f.touchPinch += (next - distance) * 0.1
      distance = next
    } else {
      if (Math.hypot(p.x - originX, p.y - originY) > 4) moved = true
      if (moved) {
        f.dragX += dx * 0.004
        f.dragY += dy * 0.004
      }
    }
  }
  function up(event: PointerEvent) {
    if (!pointers.delete(event.pointerId) || moved || event.type !== 'pointerup') return
    pick(...position(event))
  }
  function wheel(event: WheelEvent) {
    event.preventDefault()
    f.wheel -= Math.max(-6, Math.min(6, event.deltaY * (event.deltaMode ? 0.9 : 0.042)))
  }
  function key(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.code === 'Escape' && event.type === 'keydown') {
      event.preventDefault()
      leave()
      return
    }
    if (f.panorama && event.type === 'keydown' && event.code === 'Enter') {
      event.preventDefault()
      if (!event.repeat) pick(f.width / 2, f.height / 2)
      return
    }
    if (!keys.has(event.code) || (f.panorama && !event.code.startsWith('Arrow'))) return
    event.preventDefault()
    if (event.type === 'keydown') f.keys.add(event.code)
    else f.keys.delete(event.code)
  }
  function reset() {
    clearHover()
    stopFlight(f)
    pointers.clear()
  }
  surface.addEventListener('pointerleave', clearHover)
  surface.addEventListener('pointerdown', down)
  surface.addEventListener('pointermove', move)
  surface.addEventListener('pointerup', up)
  surface.addEventListener('pointercancel', up)
  surface.addEventListener('lostpointercapture', up)
  if (!f.panorama) surface.addEventListener('wheel', wheel, { passive: false })
  window.addEventListener('keydown', key)
  window.addEventListener('keyup', key)
  window.addEventListener('blur', reset)
  return () => {
    reset()
    surface.removeEventListener('pointerleave', clearHover)
    surface.removeEventListener('pointerdown', down)
    surface.removeEventListener('pointermove', move)
    surface.removeEventListener('pointerup', up)
    surface.removeEventListener('pointercancel', up)
    surface.removeEventListener('lostpointercapture', up)
    surface.removeEventListener('wheel', wheel)
    window.removeEventListener('keydown', key)
    window.removeEventListener('keyup', key)
    window.removeEventListener('blur', reset)
  }
}
