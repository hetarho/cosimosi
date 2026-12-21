// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { SURFACE_PANEL_ATTR } from '@cosimosi/ui'
import type { SkyFlight } from '@cosimosi/universe'
import { attachControls } from './inner-sky-controls.ts'

const flight = () => ({ keys: new Set<string>() }) as unknown as SkyFlight
let detach = () => {}
afterEach(() => {
  detach()
  document.body.replaceChildren()
})
function mount() {
  const surface = document.createElement('div')
  const panel = document.createElement('div')
  panel.setAttribute(SURFACE_PANEL_ATTR, '')
  const field = document.createElement('textarea')
  const menu = document.createElement('div')
  menu.setAttribute('role', 'menu')
  const item = document.createElement('button')
  menu.append(item)
  panel.append(field)
  document.body.append(surface, panel, menu)
  const f = flight()
  const leave = vi.fn()
  detach = attachControls(surface, f, vi.fn(), leave)
  return { surface, panel, field, item, f, leave }
}
const press = (target: EventTarget, code: string, type = 'keydown') => {
  const event = new KeyboardEvent(type, { code, bubbles: true, cancelable: true })
  target.dispatchEvent(event)
  return event
}
const FLIGHT_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ShiftLeft']

it('lets a text field, a dialog and a menu keep the flight keys and Escape (CONSOL-26)', () => {
  const { field, panel, item, f, leave } = mount()
  for (const target of [field, panel, item])
    for (const code of [...FLIGHT_KEYS, 'Escape']) {
      const event = press(target, code)
      expect(event.defaultPrevented).toBe(false)
    }
  expect(f.keys.size).toBe(0)
  expect(leave).not.toHaveBeenCalled()
})

it('flies and leaves when nothing holds focus', () => {
  const { surface, f, leave } = mount()
  for (const code of FLIGHT_KEYS) expect(press(surface, code).defaultPrevented).toBe(true)
  expect([...f.keys]).toEqual(FLIGHT_KEYS)
  press(surface, 'KeyW', 'keyup')
  expect(f.keys.has('KeyW')).toBe(false)
  press(document.body, 'Escape')
  expect(leave).toHaveBeenCalledOnce()
})

it('releases held keys when a field takes focus', () => {
  const { surface, field, f } = mount()
  press(surface, 'KeyW')
  expect(f.keys.size).toBe(1)
  field.focus()
  expect(f.keys.size).toBe(0)
})
