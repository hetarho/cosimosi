// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import * as renderer from '@cosimosi/3d-renderer'
import { NebulaDemoPanel } from './nebula-panel.tsx'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('updates the mounted nebula stars on motion changes with either renderer selected', () => {
  const preference = Object.assign(new EventTarget(), { matches: true })
  vi.stubGlobal('matchMedia', () => preference)
  const reduce = (matches: boolean) => {
    preference.matches = matches
    act(() => {
      preference.dispatchEvent(new Event('change'))
    })
  }

  // Exercise the real media subscription and panel, replacing GPU layers at the renderer boundary.
  const canvas = vi
    .spyOn(renderer, 'UniverseCanvas')
    .mockImplementation(({ children }) => <div>{children}</div>)
  vi.spyOn(renderer, 'StarField').mockImplementation(({ reducedMotion }) => (
    <output>{reducedMotion ? 'still' : 'moving'}</output>
  ))
  const field = vi.spyOn(renderer, 'ColorField').mockImplementation(() => <div />)
  vi.spyOn(renderer, 'CameraControls').mockReturnValue(null)
  vi.spyOn(renderer, 'PostFX').mockReturnValue(null)

  render(<NebulaDemoPanel />)
  for (const forceWebGL of [false, true]) {
    if (forceWebGL) fireEvent.click(screen.getByRole('button'))
    const stars = screen.getByRole('status')
    const positions = field.mock.lastCall![0].positions
    expect(stars.textContent).toBe('still')

    reduce(false)
    expect(stars.textContent).toBe('moving')
    reduce(true)
    expect(stars.textContent).toBe('still')
    expect(screen.getByRole('status')).toBe(stars)
    expect(field.mock.lastCall![0].positions).toBe(positions)
    expect(canvas.mock.lastCall![0].forceWebGL).toBe(forceWebGL)
  }
})
