// @vitest-environment jsdom
import { useLayoutEffect } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { createEmotion } from '@cosimosi/emotion'
import type { EpisodicMemory } from '@cosimosi/memory'
import { projectFlight, tickFlight, useEpisodicMemoryStore } from '@cosimosi/universe'
import { useInnerSky, type InnerSkyVisit, type SceneAssembly } from '@cosimosi/universe-render'
import { m } from '../../../shared/i18n/index.ts'
import { GistExplorer } from './GistExplorer.tsx'

// CONSOL-24, CONSOL-25: under normal motion a plain click on an inner star flies to it and opens
// its quote; real pointer events on the flight surface, frames stepped as the canvas steps them.
const W = 1280,
  H = 800
const data = ['a', 'b', 'c', 'd', 'e', 'f'].map(
  (id, i) =>
    ({
      id,
      name: 'star ' + id,
      emotion: createEmotion('JOY'),
      semanticStage: 1,
      baseStrength: 0.3 + i * 0.2,
      recallCount: 0,
    }) as EpisodicMemory,
)
const scene = {
  bridge: {
    coordinates: {
      current: new Float32Array([1, 0, 0, 0, 1, 2, -2, -1, 1, 1, 1, -3, -1, 0.5, -2, 0.5, -1, -4]),
    },
  },
  paletteVersion: 0,
  nodeIndex: { episodicMemories: { a: 0, b: 1, c: 2, d: 3, e: 4, f: 5 } },
} as unknown as SceneAssembly
let sky: InnerSkyVisit
function Host() {
  const current = useInnerSky(scene, 55, false)
  useLayoutEffect(() => {
    sky = current
  }, [current])
  return <GistExplorer visit={current} />
}
afterEach(() => {
  cleanup()
  act(() => useEpisodicMemoryStore.getState().setAll([]))
})
function frame(dt = 0.05) {
  act(() => {
    const f = sky.flight!
    tickFlight(f, dt)
    projectFlight(f, W, H)
    sky.frame()
  })
}
function inside() {
  act(() => useEpisodicMemoryStore.getState().setAll(data))
  render(<Host />)
  fireEvent.click(screen.getByRole('button', { name: m.inner_sky_enter() }))
  for (let i = 0; i < 80 && sky.phase !== 'inside'; i++) frame()
  expect(sky.phase).toBe('inside')
  frame()
  const surface = screen.getByLabelText(m.inner_sky_controls())
  surface.setPointerCapture = vi.fn()
  surface.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: W, height: H, right: W, bottom: H, x: 0, y: 0 }) as DOMRect
  return { surface, f: sky.flight! }
}
const at = (x: number, y: number) => ({ pointerId: 1, button: 0, clientX: x, clientY: y })
function visible(f: NonNullable<InnerSkyVisit['flight']>) {
  for (let i = 0; i < f.map.ids.length; i++) {
    const [x, y, depth] = f.projected.subarray(i * 3, i * 3 + 3)
    if (depth > 0.3 && x > 30 && x < W - 30 && y > 30 && y < H - 30) return { i, x, y }
  }
  throw new Error('no visible star')
}
function settle() {
  for (let n = 0; n < 80 && !sky.quote; n++) frame()
}

it('selects a clicked star, flies to it and opens its quote, also 3 px off (CONSOL-25)', () => {
  for (const off of [0, 3]) {
    const { surface, f } = inside()
    const star = visible(f)
    fireEvent.pointerDown(surface, at(star.x + off, star.y))
    fireEvent.pointerUp(surface, at(star.x + off, star.y))
    fireEvent(surface, new Event('lostpointercapture'))
    expect(sky.focus).toBe(star.i)
    settle()
    expect(sky.quote).toBe(f.map.ids[star.i])
    cleanup()
  }
})

it('turns the view and selects nothing on a drag past the threshold', () => {
  const { surface, f } = inside()
  const star = visible(f)
  const yaw = f.eye.yaw
  fireEvent.pointerDown(surface, at(star.x, star.y))
  fireEvent.pointerMove(surface, at(star.x + 30, star.y))
  fireEvent.pointerUp(surface, at(star.x + 30, star.y))
  settle()
  expect(f.eye.yaw).not.toBe(yaw)
  expect(sky.focus).toBe(-1)
  expect(sky.quote).toBeNull()
})

it('shows the pointer cursor and the name over a star, and hit tests only on pointer input', () => {
  const { surface, f } = inside()
  const star = visible(f)
  const project = f.projected.slice()
  expect(surface.hasAttribute('data-star-hover')).toBe(false)
  fireEvent.pointerMove(surface, { ...at(star.x, star.y), buttons: 0 })
  expect(surface.hasAttribute('data-star-hover')).toBe(true)
  expect(screen.getByText('star ' + f.map.ids[star.i])).toBeTruthy()
  fireEvent.pointerMove(surface, { ...at(2, 2), buttons: 0 })
  expect(surface.hasAttribute('data-star-hover')).toBe(false)
  expect(screen.queryByText('star ' + f.map.ids[star.i])).toBeNull()
  // Frames alone never test hits: with the pointer resting on a star, the hover holds still.
  fireEvent.pointerMove(surface, { ...at(star.x, star.y), buttons: 0 })
  fireEvent.keyDown(window, { code: 'ArrowLeft' })
  for (let n = 0; n < 10; n++) frame()
  fireEvent.keyUp(window, { code: 'ArrowLeft' })
  expect(f.projected).not.toEqual(project)
  expect(sky.hovered).toBe('star ' + f.map.ids[star.i])
})

it('retargets a second click during the flight and clears the label when input cancels it', () => {
  const { surface, f } = inside()
  const stars = [] as { i: number; x: number; y: number }[]
  for (let i = 0; i < f.map.ids.length; i++) {
    const [x, y, depth] = f.projected.subarray(i * 3, i * 3 + 3)
    if (depth > 0.3 && x > 30 && x < W - 30 && y > 30 && y < H - 30) stars.push({ i, x, y })
  }
  expect(stars.length).toBeGreaterThan(1)
  const [first, second] = stars
  fireEvent.pointerDown(surface, at(first.x, first.y))
  fireEvent.pointerUp(surface, at(first.x, first.y))
  frame(0.02)
  const s2 = { x: f.projected[second.i * 3], y: f.projected[second.i * 3 + 1] }
  fireEvent.pointerDown(surface, at(s2.x, s2.y))
  fireEvent.pointerUp(surface, at(s2.x, s2.y))
  expect(sky.focus).toBe(second.i)
  settle()
  expect(sky.quote).toBe(f.map.ids[second.i])
  act(() => sky.close())
  frame()
  // A fresh choice, then a key press mid-leg: the focus label goes in the same frame and no quote
  // opens later for the abandoned star.
  act(() => sky.select(first.i))
  frame(0.02)
  expect(screen.getByText('star ' + f.map.ids[first.i])).toBeTruthy()
  fireEvent.keyDown(window, { code: 'KeyW' })
  frame()
  expect(sky.focus).toBe(-1)
  expect(screen.queryByText(m.inner_sky_read())).toBeNull()
  fireEvent.keyUp(window, { code: 'KeyW' })
  for (let n = 0; n < 60; n++) frame()
  expect(sky.quote).toBeNull()
})

it('draws every inner control as a named product icon, never a character (UI-57)', () => {
  inside()
  const buttons = screen.getAllByRole('button')
  const names = buttons.map((b) => b.getAttribute('aria-label'))
  for (const name of [
    m.inner_sky_leave(),
    m.inner_sky_previous(),
    m.inner_sky_next(),
    m.inner_sky_reset(),
    m.inner_sky_left(),
    m.inner_sky_forward(),
    m.inner_sky_right(),
    m.inner_sky_down(),
    m.inner_sky_backward(),
    m.inner_sky_up(),
  ])
    expect(names).toContain(name)
  for (const button of buttons.filter((b) => b.getAttribute('aria-label'))) {
    const icon = button.querySelector('svg')
    expect(icon?.getAttribute('aria-hidden')).toBe('true')
    const text = [...button.childNodes]
      .filter((n) => n.nodeType === Node.TEXT_NODE)
      .map((n) => n.textContent)
      .join('')
    expect(text).not.toMatch(/[^\p{L}\p{N}\s]/u)
  }
})

// UI-42, UI-66, UI-44: the enter and leave control and the movement controls are design-system
// primitives, not a translucent blurred pane of the slice's own, and the same element stays through
// the visit so focus returns to it.
it('wears dust primitives with no fill, blur or rim of its own, outside and inside', () => {
  act(() => useEpisodicMemoryStore.getState().setAll(data))
  const { container } = render(<Host />)
  const enter = screen.getByRole('button', { name: m.inner_sky_enter() })
  expect(enter.hasAttribute('data-dust')).toBe(true)
  fireEvent.click(enter)
  for (let i = 0; i < 80 && sky.phase !== 'inside'; i++) frame()
  const leave = screen.getByRole('button', { name: m.inner_sky_leave() })
  expect(leave).toBe(enter)
  expect(document.activeElement).toBe(surfaceOf())
  const buttons = screen.getAllByRole('button')
  expect(buttons.length).toBeGreaterThan(8)
  for (const button of buttons) expect(button.hasAttribute('data-dust')).toBe(true)
  expect(container.innerHTML).not.toMatch(/backdrop|bg-bg\/|bg-text\//)
  fireEvent.click(leave)
  for (let n = 0; n < 80 && sky.flight; n++) frame()
  expect(document.activeElement).toBe(enter)
})
function surfaceOf() {
  return screen.getByLabelText(m.inner_sky_controls())
}
