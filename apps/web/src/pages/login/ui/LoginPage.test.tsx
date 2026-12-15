// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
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

  it('keeps the side doors bare text', () => {
    render(<LoginPage mode={mode} onTryDemo={() => undefined} onAbout={() => undefined} />)
    for (const name of [m.login_try_demo(), m.login_about()]) {
      expect(screen.getByRole('button', { name }).dataset.dust).toBeUndefined()
    }
  })
})
