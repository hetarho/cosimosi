// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { dustRegistry } from '@cosimosi/ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { m, setActiveLocale } from '../../../shared/i18n/index.ts'
import { attachDrawingHost, expectDustSeated } from '../../../shared/testing/index.ts'

// The door needs a session snapshot and a facade, and its sky needs a GPU: the first two are stood in
// for with a signed-out snapshot, the third with nothing, so what is left is the form the page lays out.
vi.mock('@cosimosi/auth/react', () => ({
  useAuthFacade: () => ({ cancelSignIn: () => undefined }),
  useSessionSnapshot: () => ({ status: 'signedOut', error: null }),
}))
vi.mock('../../../widgets/empty-sky/index.ts', () => ({ EmptySky: () => null }))

const { LoginPage } = await import('./LoginPage.tsx')

let release: () => void
beforeEach(() => {
  setActiveLocale('en')
  release = attachDrawingHost()
})
afterEach(() => {
  release()
  cleanup()
})

describe.each(['signIn', 'signUp'] as const)('the %s door wears the dust material', (mode) => {
  it('seats the form: the card, the fields and the buttons report the canvas form', () => {
    render(<LoginPage mode={mode} onModeChange={() => undefined} />)
    const google = screen.getByRole('button', {
      name: mode === 'signUp' ? m.signup_google() : m.login_google(),
    })
    const submit = screen.getByRole('button', {
      name: mode === 'signUp' ? m.signup_submit() : m.login_submit(),
    })
    const [email, password] = [...document.querySelectorAll('input')]
    for (const control of [google, submit, email!, password!]) {
      expect(control.closest('[data-dust]')?.getAttribute('data-dust')).toBe('canvas')
    }
    // The card the form sits in, two fields and two buttons: five surfaces at least.
    expectDustSeated(document.body, 5)
  })

  it('keeps the side doors and the mode switch text controls that answer the hand in dust', async () => {
    const add = vi.spyOn(dustRegistry, 'add')
    try {
      render(
        <LoginPage
          mode={mode}
          onModeChange={() => undefined}
          onTryDemo={() => undefined}
          onAbout={() => undefined}
        />,
      )
      // The primitives register in a microtask after the commit.
      await act(async () => {})
      const kindOf = (element: Element) =>
        add.mock.calls.findLast(([registered]) => registered === element)?.[1]
      for (const name of [
        m.login_try_demo(),
        m.login_about(),
        mode === 'signUp' ? m.signup_to_login() : m.login_to_signup(),
      ]) {
        const control = screen.getByRole('button', { name })
        expect(control.classList.contains('btn-text'), name).toBe(true)
        expect(kindOf(control), name).toBe('button-text')
        expect(control.dataset.dust, name).toBe('canvas')
        // The label never waits for the cloud.
        expect(control.style.getPropertyValue('--dust-content'), name).toBe('1')
        // Keyboard focus still lands on the control and shows the shared CSS ring (UI-9).
        control.focus()
        expect(document.activeElement === control, name).toBe(true)
        expect(control.className, name).toContain('focus-visible:ring-2')
      }
    } finally {
      add.mockRestore()
    }
  })
})

// Tailwind's blur steps and its spacing unit, so a class list can be read as pixels without a layout.
const BLUR_PX: Readonly<Record<string, number>> = {
  'blur-sm': 8,
  blur: 8,
  'blur-md': 12,
  'blur-lg': 16,
  'blur-xl': 24,
  'blur-2xl': 40,
  'blur-3xl': 64,
}
const SPACING_PX = 4

describe.each(['signIn', 'signUp'] as const)('the %s door leaves the sky moving', (mode) => {
  function renderDoor() {
    render(
      <LoginPage
        mode={mode}
        onModeChange={() => undefined}
        onTryDemo={() => undefined}
        onAbout={() => undefined}
      />,
    )
    const main = screen.getByRole('main')
    const column = main.querySelector('[data-door-column]')
    const shade = main.querySelector('[data-door-shade]')
    if (!(column instanceof HTMLElement) || !(shade instanceof HTMLElement)) {
      throw new Error('the door has no column or no reading shade')
    }
    return { main, column, shade }
  }

  it('lays nothing over the sky but the column: the pinned sky is the only viewport-wide element', () => {
    const { main } = renderDoor()
    const pinned = [...main.querySelectorAll('*')].filter((element) =>
      /(^|\s)(fixed|inset-0)(\s|$)/.test(element.className.toString()),
    )
    // The sky's own wrapper, and nothing else, is pinned to the viewport.
    expect(pinned).toHaveLength(1)
    expect(pinned[0]?.querySelector('[data-door-shade]')).toBeNull()
    // No veil anywhere is sized by the viewport rather than by what it seats.
    for (const element of main.querySelectorAll('[aria-hidden]')) {
      expect(element.className.toString()).not.toMatch(/\d+v[wh]|dvh|w-screen|h-screen|w-\d{3}/)
    }
  })

  it('seats the shade in the column and spreads it no further than its own soft edge, at every width', () => {
    const { column, shade } = renderDoor()
    expect(shade.parentElement).toBe(column)
    const classes = shade.className.split(/\s+/)
    expect(classes).toContain('absolute')
    expect(classes).not.toContain('fixed')
    const blur = classes.map((name) => BLUR_PX[name]).find((px) => px !== undefined)
    expect(blur).toBeGreaterThan(0)
    // Every inset, at the phone width and at every breakpoint, reaches past the column by at most
    // the blur that softens it: the column plus its own soft edge, never a wider veil.
    const insets = classes
      .map((name) => /^(?:\w+:)?-inset-[xy]-(\d+)$/.exec(name)?.[1])
      .filter((step): step is string => step !== undefined)
    expect(insets.length).toBeGreaterThanOrEqual(2)
    for (const step of insets) expect(Number(step) * SPACING_PX).toBeLessThanOrEqual(blur!)
    // No unprefixed inset class is wider than the phone's: the phone reading is the bare classes.
    expect(classes.some((name) => /^-inset-x-\d+$/.test(name))).toBe(true)
  })

  it('keeps the title and the panel over the shade and the panel on its dust face (UI-7)', () => {
    const { column, shade } = renderDoor()
    // The shade is the title's floor: the same density the door has always read the title over.
    expect(shade.className).toMatch(/(^|\s)bg-bg\/35(\s|$)/)
    expect(column.contains(screen.getByRole('heading', { level: 1 }))).toBe(true)
    const google = screen.getByRole('button', {
      name: mode === 'signUp' ? m.signup_google() : m.login_google(),
    })
    expect(column.contains(google)).toBe(true)
    // The panel keeps its own face: the card registers as a dust surface the canvas seats.
    expect(google.closest('[data-dust]')?.getAttribute('data-dust')).toBe('canvas')
  })
})
