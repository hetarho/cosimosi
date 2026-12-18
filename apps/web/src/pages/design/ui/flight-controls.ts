import { flyTo, starsAt, stopFlight, type SkyFlight } from '@cosimosi/universe/showcase'

export function attachControls(
  el: HTMLElement,
  f: SkyFlight,
  open: (ids: number[]) => void,
  idle: () => void,
) {
  const points = new Map<number, { x: number; y: number; travel: number }>()
  const keys = new Set([
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'KeyQ',
    'KeyE',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'ShiftLeft',
    'ShiftRight',
  ])
  const cursor = el.querySelector<HTMLElement>('.fo-cursor')!
  const reset = () => {
    stopFlight(f)
    points.clear()
    cursor.hidden = true
    el.classList.remove('fo-drag')
  }
  function key(event: KeyboardEvent) {
    if (f.phase !== 'inside' || f.paused || event.metaKey || event.ctrlKey || event.altKey) return
    const down = event.type === 'keydown'
    if (keys.has(event.code)) {
      event.preventDefault()
      if (down) {
        f.leg = null
        f.keys.add(event.code)
      } else f.keys.delete(event.code)
    } else if (down && event.code === 'Home') {
      event.preventDefault()
      flyTo(f, -1)
    } else if (down && event.code === 'Escape') {
      idle()
    } else if (down && event.code === 'Enter' && event.target === el) {
      const hits = starsAt(f, f.width / 2, f.height / 2, 30)
      if (f.focus >= 0) open([f.focus])
      else if (hits.length) open(hits.map((hit) => hit.id))
    }
  }
  function wheel(e: WheelEvent) {
    if (f.phase !== 'inside' || f.paused || e.ctrlKey) return
    e.preventDefault()
    f.leg = null
    const delta = e.deltaY * (e.deltaMode === 0 ? 1 : 18)
    f.wheel = Math.min(11, Math.max(-11, f.wheel - delta * 0.024))
  }
  function pinch() {
    const [a, b] = points.values()
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || f.paused || f.phase !== 'inside') return
    el.focus({ preventScroll: true })
    points.set(e.pointerId, { x: e.clientX, y: e.clientY, travel: points.size ? 10 : 0 })
    if (points.size > 1) for (const point of points.values()) point.travel = 10
    el.setPointerCapture(e.pointerId)
    cursor.hidden = true
    el.classList.add('fo-drag')
  }
  function locate(e: PointerEvent) {
    const r = el.getBoundingClientRect()
    const x = ((e.clientX - r.left) * f.width) / r.width,
      y = ((e.clientY - r.top) * f.height) / r.height
    return starsAt(f, x, y, e.pointerType === 'mouse' ? 22 : 27)
  }
  function move(e: PointerEvent) {
    if (f.paused || f.phase !== 'inside') return
    const p = points.get(e.pointerId)
    if (!p) {
      if (e.pointerType !== 'mouse') return
      const hit = locate(e)[0]
      cursor.hidden = !hit
      if (hit) cursor.dataset.id = String(hit.id)
      el.style.cursor = hit ? 'pointer' : 'grab'
      return
    }
    const before = pinch()
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y
    p.travel += Math.hypot(dx, dy)
    p.x = e.clientX
    p.y = e.clientY
    if (p.travel <= 4) return
    f.leg = null
    if (points.size > 1) {
      f.wheel += 0.065 * (pinch() - before)
      return
    }
    // Grab the sky. Horizontal and vertical deltas are independent of frame rate.
    const speed = 2.45 / Math.max(325, Math.min(f.width, f.height))
    f.dragX += dx * speed
    f.dragY += dy * speed
  }
  function up(e: PointerEvent) {
    const p = points.get(e.pointerId)
    points.delete(e.pointerId)
    if (!points.size) el.classList.remove('fo-drag')
    if (p && p.travel < 5 && e.type === 'pointerup' && !f.paused) {
      const hits = locate(e)
      if (hits.length)
        open(hits.filter((hit) => hit.distance <= hits[0].distance + 8).map((hit) => hit.id))
    }
  }
  const leave = () => {
    cursor.hidden = true
  }
  const ac = new window.AbortController(),
    opts = { signal: ac.signal }
  el.addEventListener('pointerdown', down, opts)
  el.addEventListener('pointermove', move, opts)
  el.addEventListener('pointerup', up, opts)
  el.addEventListener('pointerleave', leave, opts)
  el.addEventListener('pointercancel', up, opts)
  el.addEventListener('lostpointercapture', up, opts)
  el.addEventListener('wheel', wheel, { ...opts, passive: false })
  el.parentElement?.addEventListener('keydown', key, opts)
  window.addEventListener('keyup', key, opts)
  window.addEventListener('blur', reset, opts)
  document.addEventListener('visibilitychange', reset, opts)
  return () => {
    reset()
    ac.abort()
  }
}
