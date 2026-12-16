// @vitest-environment jsdom
import { StrictMode } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { dustRegistry } from '@cosimosi/ui'

import { m } from '../../../shared/i18n/index.ts'
import { DemoHud } from './DemoHud.tsx'

afterEach(cleanup)

it('keeps both exit actions compact, reserves the broad band for writing and releases all three', async () => {
  const props = {
    phase: { kind: 'freePlay' } as const,
    displayTime: '2026-12-12',
    onDraw: vi.fn(),
    onAdvanceDays: vi.fn(),
    onOpenDecoration: vi.fn(),
    onSignUp: vi.fn(),
    onReset: vi.fn(),
  }
  const host = dustRegistry.attachHost()
  try {
    const view = render(
      <StrictMode>
        <DemoHud {...props} modalOpen={false} />
      </StrictMode>,
    )
    await act(async () => {})
    const button = (name: string) => screen.getByRole('button', { name })
    const signup = button(m.demo_signup_action())
    const reset = button(m.demo_reset_action())
    const write = button(m.universe_home_write())
    for (const control of [signup, reset, write]) expect(control.dataset.dust).toBe('canvas')
    expect(signup.dataset.dustEmphasis).toBe('normal')
    expect(reset.dataset.dustEmphasis).toBe('normal')
    expect(write.dataset.dustEmphasis).toBe('accent')
    const registered = dustRegistry.surfaces().map((surface) => surface.id)
    // The three actions above, and the HUD's text controls, whose dust only answers the hand.
    const worn = [...document.querySelectorAll<HTMLElement>('[data-dust]')]
    expect(registered).toHaveLength(worn.length)
    const others = worn.filter((control) => ![signup, reset, write].includes(control))
    expect(others).toHaveLength(worn.length - 3)
    for (const control of others) expect(control.classList.contains('btn-text')).toBe(true)
    view.rerender(
      <StrictMode>
        <DemoHud {...props} modalOpen />
      </StrictMode>,
    )
    await act(async () => {})
    expect(dustRegistry.surfaces().map((surface) => surface.id)).toEqual(registered)
    view.unmount()
    await act(async () => {})
    expect(dustRegistry.surfaces()).toHaveLength(0)
  } finally {
    host.release()
  }
})
