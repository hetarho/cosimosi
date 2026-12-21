import { stopFlight, type SkyFlight } from '@cosimosi/universe'
import { SURFACE_PANEL_ATTR } from '@cosimosi/ui'

const HOVER_ATTR = 'data-star-hover'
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

// CONSOL-26: flight input yields to focus. A text field, a dialog or sheet (both carry the surface
// panel attribute), a menu or a listbox keeps its keys and its Escape.
const HOLDERS = `[${SURFACE_PANEL_ATTR}], [role="menu"], [role="listbox"]`
function holdsFocus(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  if (target.matches('input, textarea, select')) return true
  if (target instanceof HTMLElement && target.isContentEditable) return true
  if (target.closest('[contenteditable]:not([contenteditable="false"])')) return true
  return target.closest(HOLDERS) !== null
}

export function attachControls(
  surface: HTMLElement,
  f: SkyFlight,
  pick: (x: number, y: number) => void,
  leave: () => void,
  hover: (x: number, y: number) => number = () => -1,
) {
  const pointers = new Map<number, { x: number; y: number }>()
  let distance = 0
  let moved = false
  let originX = 0,
    originY = 0
  // Surface pixels to the flight's projection pixels, the space `pick` and `hover` test in.
  function at(event: PointerEvent): [number, number] {
    const rect = surface.getBoundingClientRect()
    return [
      ((event.clientX - rect.left) * f.width) / (rect.width || 1),
      ((event.clientY - rect.top) * f.height) / (rect.height || 1),
    ]
  }
  // The pointer cursor over a star rides on a data attribute (inner-sky.css).
  function mark(star: number) {
    if (star >= 0) surface.setAttribute(HOVER_ATTR, '')
    else surface.removeAttribute(HOVER_ATTR)
  }
  function separation() {
    const [a, b] = pointers.values()
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  function down(event: PointerEvent) {
    if (event.button !== 0) return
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
      if (!pointers.size && !event.buttons) mark(hover(...at(event)))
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
    pick(...at(event))
  }
  function out() {
    if (!pointers.size) mark(hover(-Infinity, -Infinity))
  }
  function wheel(event: WheelEvent) {
    event.preventDefault()
    f.wheel -= Math.max(-6, Math.min(6, event.deltaY * (event.deltaMode ? 0.9 : 0.042)))
  }
  function key(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (holdsFocus(event.target)) return
    if (event.code === 'Escape' && event.type === 'keydown') {
      event.preventDefault()
      leave()
      return
    }
    if (!keys.has(event.code)) return
    event.preventDefault()
    if (event.type === 'keydown') f.keys.add(event.code)
    else f.keys.delete(event.code)
  }
  function reset() {
    stopFlight(f)
    pointers.clear()
  }
  function focusin(event: FocusEvent) {
    if (holdsFocus(event.target)) stopFlight(f)
  }
  surface.addEventListener('pointerdown', down)
  surface.addEventListener('pointermove', move)
  surface.addEventListener('pointerup', up)
  surface.addEventListener('pointerleave', out)
  surface.addEventListener('pointercancel', up)
  surface.addEventListener('lostpointercapture', up)
  surface.addEventListener('wheel', wheel, { passive: false })
  window.addEventListener('keydown', key)
  window.addEventListener('keyup', key)
  window.addEventListener('blur', reset)
  document.addEventListener('focusin', focusin)
  return () => {
    reset()
    surface.removeEventListener('pointerdown', down)
    surface.removeEventListener('pointermove', move)
    surface.removeEventListener('pointerup', up)
    surface.removeEventListener('pointerleave', out)
    mark(-1)
    surface.removeEventListener('pointercancel', up)
    surface.removeEventListener('lostpointercapture', up)
    surface.removeEventListener('wheel', wheel)
    window.removeEventListener('keydown', key)
    window.removeEventListener('keyup', key)
    window.removeEventListener('blur', reset)
    document.removeEventListener('focusin', focusin)
  }
}
