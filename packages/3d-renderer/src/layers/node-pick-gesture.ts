import { canAttachDomControls } from './dom-controls.ts'

// The native canvas shim has no DOM pointer coordinates.
interface CanvasPointer extends Event {
  pointerId: number
  isPrimary: boolean
  offsetX: number
  offsetY: number
}

// R3F uses a rounded distance in CSS pixels for misses, but a hit on any instance
// of the pressed mesh still reaches its click handlers, even after a long orbit.
const CLICK_TOLERANCE = 2
const PRESS_EVENTS = [
  'pointerdown',
  'pointermove',
  'pointerup',
  'pointercancel',
  'pointerleave',
  'lostpointercapture',
]

export function createNodePickGesture() {
  let active: Event | null = null
  let pointerId: number | undefined
  let x = 0
  let y = 0
  let rejected = false
  let previousRejected = false

  function finish(reject: boolean) {
    if (!active) return
    for (const name of PRESS_EVENTS) active.target?.removeEventListener(name, observe)
    active = null
    rejected = reject
  }

  function observe(event: Event) {
    if (!active || event === active) return
    const pointer = event as CanvasPointer
    if (pointer.type === 'pointerdown') return finish(true)
    if (pointer.pointerId !== pointerId) return
    if (pointer.type !== 'pointermove' && pointer.type !== 'pointerup') return finish(true)
    const distance = Math.round(Math.hypot(pointer.offsetX - x, pointer.offsetY - y))
    if (distance > CLICK_TOLERANCE) return finish(true)
    // The controls normally lose capture between pointerup and click.
    if (pointer.type === 'pointerup') finish(false)
  }

  function onPointerDown({ nativeEvent }: { nativeEvent: Event }) {
    // Overlapping instances receive the same native press.
    if (active === nativeEvent) return
    finish(true)
    previousRejected = rejected
    rejected = false
    pointerId = undefined
    const target = nativeEvent.target
    if (!target || !canAttachDomControls(target)) return
    const pointer = nativeEvent as CanvasPointer
    pointerId = pointer.pointerId
    if (pointer.isPrimary === false) {
      rejected = true
      return
    }
    active = nativeEvent
    x = pointer.offsetX
    y = pointer.offsetY
    // Observe the controls' target without taking capture or opting into move raycasts.
    for (const name of PRESS_EVENTS) target.addEventListener(name, observe)
  }

  function allows({ nativeEvent, delta }: { nativeEvent: Event; delta: number }) {
    if (pointerId === undefined || ('detail' in nativeEvent && nativeEvent.detail === 0))
      return true
    if ('pointerId' in nativeEvent && nativeEvent.pointerId !== pointerId) return false
    if (delta > CLICK_TOLERANCE) rejected = true
    // A browser can pair a dragged touch with the next genuine tap as a double click.
    return !active && !rejected && !(nativeEvent.type === 'dblclick' && previousRejected)
  }

  return { onPointerDown, allows, cancel: () => finish(true) }
}
