// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { m, setActiveLocale } from '../../../shared/i18n/index.ts'
import { attachDrawingHost, expectDustSeated } from '../../../shared/testing/index.ts'

// The renderer has no GPU in jsdom: the empty sky and the walkthrough's scene are stood in for, so
// what is left is the chrome the page lays out.
vi.mock('../../../widgets/empty-sky/index.ts', () => ({ EmptySky: () => null }))
vi.mock('./LandingWalkthroughScene.tsx', () => ({ LandingWalkthroughScene: () => null }))

const { LandingPage } = await import('./LandingPage.tsx')

let release: () => void
beforeEach(() => {
  setActiveLocale('en')
  release = attachDrawingHost()
})
afterEach(() => {
  release()
  cleanup()
})

const props = {
  locale: 'en' as const,
  onSelectLocale: vi.fn(),
  onTryDemo: vi.fn(),
  onSignUp: vi.fn(),
  onSignIn: vi.fn(),
}

describe('the landing page wears the dust material', () => {
  it('seats every call to action and leaves the rest bare', async () => {
    render(<LandingPage {...props} />)
    const demo = await screen.findAllByRole('button', { name: m.landing_cta_demo() })
    const signup = screen.getByRole('button', { name: m.landing_cta_signup() })
    for (const control of [...demo, signup]) expect(control.dataset.dust).toBe('canvas')
    expectDustSeated(document.body, 3)
  })

  it('spends one accent band, on the signup, and keeps every other control normal', async () => {
    render(<LandingPage {...props} />)
    await screen.findByRole('button', { name: m.landing_cta_signup() })
    const surfaces = [...document.querySelectorAll<HTMLElement>('[data-dust]')]
    const accent = surfaces.filter((surface) => surface.dataset.dustEmphasis === 'accent')
    expect(accent).toHaveLength(1)
    expect(accent[0]?.textContent).toBe(m.landing_cta_signup())
    expect(
      surfaces.filter((surface) => surface.dataset.dustEmphasis !== 'accent'),
    ).not.toHaveLength(0)
    for (const surface of surfaces) {
      if (surface !== accent[0]) expect(surface.dataset.dustEmphasis).toBe('normal')
    }
  })

  it('keeps the language switch and the scroll cue borderless, round and bare', () => {
    render(<LandingPage {...props} />)
    const english = screen.getByRole('button', { name: m.landing_locale_en() })
    expect(english.dataset.dust).toBeUndefined()
    expect(english.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: m.landing_locale_ko() }))
    expect(props.onSelectLocale).toHaveBeenCalledWith('ko')
    const cues = screen.getAllByRole('button', { name: m.landing_scroll_cue() })
    expect(cues.length).toBeGreaterThan(0)
    for (const cue of cues) {
      expect(cue.dataset.dust).toBeUndefined()
      expect(cue.className).toContain('rounded-full')
    }
  })
})
