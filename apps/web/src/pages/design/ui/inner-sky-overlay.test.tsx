// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  createInnerSkyCameraPose,
  createInnerSkyNavigator,
  stepInnerSkyNavigator,
  type InnerSkyPhase,
} from '@cosimosi/universe/scene'
import { innerSkyShowcaseScene } from '@cosimosi/universe/showcase'

import { T } from '../lib/showcase-copy.ts'
import { InnerSkyOverlay, type InnerSkyOverlayProps } from './inner-sky-overlay.tsx'

// The overlay is the inner sky's whole DOM half, driven here without a GPU: the camera's crossing
// is stepped by hand through the same navigator the rig steps, so what is under test is the journey
// a viewer takes — enter, look, select, quote, read, return — and that nothing reads the gist early.
const scene = innerSkyShowcaseScene()
const positions = { current: scene.positions, version: 1 }

function arrivalCamera() {
  const camera = createInnerSkyCameraPose()
  camera.position.set([0, -80, 42])
  // Looking at the centre from −y, with +y as the trackball's up.
  const tilt = Math.atan2(42, 80)
  camera.quaternion.set([
    Math.sin((Math.PI / 2 - tilt) / 2),
    0,
    0,
    Math.cos((Math.PI / 2 - tilt) / 2),
  ])
  camera.fov = (55 * Math.PI) / 180
  return camera
}

function setup(published = scene.memories) {
  const navigator = createInnerSkyNavigator()
  const phases: InnerSkyPhase[] = []
  const props: Omit<InnerSkyOverlayProps, 'phase'> = {
    scene,
    positions,
    published,
    navigator,
    onPhase: (phase) => phases.push(phase),
    frameRef: { current: () => {} },
  }
  const view = render(<InnerSkyOverlay {...props} phase="outside" />)
  const show = (phase: InnerSkyPhase) => view.rerender(<InnerSkyOverlay {...props} phase={phase} />)
  return { navigator, phases, props, show }
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('inner sky overlay', () => {
  it('enters through the glow, quotes before it reads, and returns to the same star and heading', async () => {
    const { navigator, phases, props, show } = setup()
    fireEvent.click(screen.getByRole('button', { name: T.innerSkyEnterLabel }))
    expect(phases).toEqual(['entering'])

    const camera = arrivalCamera()
    for (let i = 0; i < 200 && navigator.phase !== 'inside'; i++) {
      stepInnerSkyNavigator(navigator, 1 / 60, camera, 1.5)
    }
    expect(navigator.phase).toBe('inside')
    show('inside')
    props.frameRef.current()

    // One reachable star per published gist, each a real button with its own name.
    const stars = screen.getAllByRole('button', { name: /요지 별 선택$/ })
    expect(stars).toHaveLength(scene.memories.length)
    expect(screen.getByRole('status').textContent).toContain(T.innerSkyQuarters.front)

    // A quarter turn eases from wherever the sweep is; it is not a jump to a fixed heading.
    const before = navigator.sweep.yaw
    fireEvent.click(screen.getByRole('button', { name: T.innerSkyTurnRightLabel }))
    expect(navigator.sweep.target).toBeCloseTo(before - Math.PI / 2)
    for (let i = 0; i < 240; i++) stepInnerSkyNavigator(navigator, 1 / 60, camera, 1.5)
    const heading = navigator.sweep.yaw
    expect(heading).toBeCloseTo(before - Math.PI / 2)

    const memory = scene.memories[0]!
    const gist = scene.gists[memory.id]!
    const star = screen.getByRole('button', { name: T.innerSkyStarLabel(memory.name) })
    fireEvent.click(star)
    const quote = screen.getByRole('dialog')
    expect(quote.textContent).toContain(T.innerSkyQuoteCount(gist.twinkleCost))
    expect(quote.textContent).toContain(T.innerSkyQuoteNote)
    // Selecting is navigation: the gist itself is not on screen until the quote is confirmed.
    expect(screen.queryByText(gist.gist)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: T.innerSkyConfirm }))
    expect(screen.getByText(gist.gist)).toBeTruthy()
    expect(screen.getByText(T.innerSkyFakedNote)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: T.innerSkyLookAgain }))
    await waitFor(() => expect(screen.queryByText(gist.gist)).toBeNull())
    expect(document.activeElement).toBe(star)
    expect(navigator.sweep.yaw).toBe(heading)

    fireEvent.click(screen.getByRole('button', { name: T.innerSkyLeave }))
    expect(phases.at(-1)).toBe('leaving')
  })

  it('cancelling the quote reads nothing and keeps the heading', async () => {
    const { navigator, props, show } = setup()
    fireEvent.click(screen.getByRole('button', { name: T.innerSkyEnterLabel }))
    stepInnerSkyNavigator(navigator, 2, arrivalCamera(), 1.5)
    show('inside')
    props.frameRef.current()
    const heading = navigator.sweep.yaw
    const memory = scene.memories[5]!
    fireEvent.click(screen.getByRole('button', { name: T.innerSkyStarLabel(memory.name) }))
    fireEvent.click(screen.getByRole('button', { name: T.innerSkyCancel }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.queryByText(scene.gists[memory.id]!.gist)).toBeNull()
    expect(navigator.sweep.yaw).toBe(heading)
  })

  it('offers no entrance when no gist is published', () => {
    setup([])
    expect(screen.queryByRole('button', { name: T.innerSkyEnterLabel })).toBeNull()
    expect(screen.getByText(T.innerSkyNoGistNote)).toBeTruthy()
  })
})
