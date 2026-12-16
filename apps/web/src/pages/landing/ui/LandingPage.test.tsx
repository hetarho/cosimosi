// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { m, moodLabel, setActiveLocale } from '../../../shared/i18n/index.ts'
import { attachDrawingHost, expectDustSeated } from '../../../shared/testing/index.ts'
import { experienceContent } from '../config/experience-content.ts'
import {
  INITIAL_EXPERIENCE_STATE,
  experienceFacts,
  pickDay,
  sharedNeurons,
  touchScene,
} from '../model/experience.ts'

// The renderer has no GPU in jsdom: the empty sky is stood in for, so what is left is the chrome the
// page lays out and the experience's real buttons over the stars.
vi.mock('../../../widgets/empty-sky/index.ts', () => ({ EmptySky: () => null }))

const { LandingPage } = await import('./LandingPage.tsx')

let release: () => void
beforeEach(() => {
  setActiveLocale('en')
  release = attachDrawingHost()
})
afterEach(() => {
  release()
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const props = {
  locale: 'en' as const,
  onSelectLocale: vi.fn(),
  onTryDemo: vi.fn(),
  onSignUp: vi.fn(),
  onSignIn: vi.fn(),
}

const heading = () => screen.getByRole('heading', { level: 1 })
const button = (name: string) => screen.getByRole('button', { name })

// What one act puts in front of the visitor: the caption, the words shown, every action and every
// link, in reading order. Two acts are the same screen when these agree.
function currentScreen() {
  return {
    heading: heading().textContent,
    quotes: [...document.querySelectorAll('blockquote')].map((quote) => quote.textContent),
    texts: [...document.querySelectorAll('[data-experience-band] p')].map((p) => p.textContent),
    buttons: screen
      .getAllByRole('button')
      .map((control) => control.getAttribute('aria-label') ?? control.textContent),
    links: screen.queryAllByRole('link').map((link) => link.getAttribute('href')),
  }
}

describe('the landing page is the header chrome and the experience', () => {
  it('renders the header and the first act, and none of the old sections', () => {
    render(<LandingPage {...props} />)
    expect(screen.getByText(m.landing_wordmark())).toBeTruthy()
    fireEvent.click(button(m.landing_sign_in()))
    expect(props.onSignIn).toHaveBeenCalled()
    fireEvent.click(button(m.landing_locale_ko()))
    expect(props.onSelectLocale).toHaveBeenCalledWith('ko')

    for (const retired of [
      m.landing_theory_title(),
      m.landing_blog_title(),
      m.landing_closing_title(),
      m.landing_hero_title(),
    ]) {
      expect(screen.queryByText(retired)).toBeNull()
    }
    expect(screen.queryByRole('button', { name: m.landing_scroll_cue() })).toBeNull()

    expect(heading().textContent).toBe(m.landing_exp_choose_title())
    expect(screen.getByText(m.landing_exp_choose_body())).toBeTruthy()
    const days = within(screen.getByRole('group', { name: m.landing_exp_days_label() }))
    expect(days.getAllByRole('button')).toHaveLength(3)
    expect(screen.queryByRole('button', { name: m.landing_exp_back() })).toBeNull()
    expect(screen.queryByRole('button', { name: m.landing_cta_demo() })).toBeNull()
    expect(screen.queryByRole('button', { name: m.landing_cta_signup() })).toBeNull()
  })
})

describe('walking one day', () => {
  for (const locale of ['ko', 'en'] as const) {
    const content = experienceContent(locale)
    content.days.forEach((day, dayIndex) => {
      it(`walks ${locale} day ${dayIndex} forward and back`, () => {
        setActiveLocale(locale)
        render(<LandingPage {...props} locale={locale} />)
        const choose = currentScreen()

        fireEvent.click(button(day.label))
        expect(heading().textContent).toBe(m.landing_exp_born_title())
        for (const scene of day.scenes) {
          expect(button([scene.name, moodLabel(scene.mood)].join(', '))).toBeTruthy()
        }
        const born = currentScreen()
        fireEvent.click(button(m.landing_exp_back()))
        expect(currentScreen()).toEqual(choose)
        fireEvent.click(button(day.label))
        expect(currentScreen()).toEqual(born)

        const bornState = pickDay(INITIAL_EXPERIENCE_STATE, dayIndex)
        day.scenes.forEach((scene, sceneIndex) => {
          fireEvent.click(button([scene.name, moodLabel(scene.mood)].join(', ')))
          const facts = experienceFacts(content, touchScene(bornState, sceneIndex))
          const earlierIndex = content.earlier.findIndex(
            (earlier) => sharedNeurons(scene.neurons, earlier.neurons).length > 0,
          )
          const [shared] = sharedNeurons(scene.neurons, content.earlier[earlierIndex].neurons)
          expect(heading().textContent).toBe(
            m.landing_exp_linked_title({ neuron: content.neuronLabels[shared] }),
          )
          // The earlier memory's button reads its words as they now stand: eroded.
          const eroded = facts.earlierTexts[earlierIndex]
          expect(eroded).not.toBe(content.earlier[earlierIndex].text)
          expect(button(eroded)).toBeTruthy()

          if (sceneIndex < day.scenes.length - 1) {
            fireEvent.click(button(m.landing_exp_back()))
            expect(currentScreen()).toEqual(born)
            return
          }
          const linked = currentScreen()
          fireEvent.click(button(eroded))
          expect(heading().textContent).toBe(m.landing_exp_recalled_title())
          expect(screen.getByText(m.landing_exp_definition())).toBeTruthy()
          expect(screen.getByText(content.earlier[earlierIndex].reconsolidatedText)).toBeTruthy()

          const demo = button(m.landing_cta_demo())
          const signup = button(m.landing_cta_signup())
          expect(
            demo.compareDocumentPosition(signup) & Node.DOCUMENT_POSITION_FOLLOWING,
          ).toBeTruthy()
          expect(demo.classList.contains('btn-outlined')).toBe(true)
          expect(signup.classList.contains('btn-contained')).toBe(true)
          expect(document.querySelectorAll('.btn-contained')).toHaveLength(1)
          expect(screen.getByText(m.landing_exp_research())).toBeTruthy()
          const research = screen.getByRole('link', { name: m.landing_exp_research_link() })
          expect(research.getAttribute('href')).toBe('/blog/')
          fireEvent.click(demo)
          expect(props.onTryDemo).toHaveBeenCalled()
          fireEvent.click(signup)
          expect(props.onSignUp).toHaveBeenCalled()
          const recalled = currentScreen()

          fireEvent.click(button(m.landing_exp_back()))
          expect(currentScreen()).toEqual(linked)
          fireEvent.click(button(eroded))
          expect(currentScreen()).toEqual(recalled)

          fireEvent.click(button(m.landing_exp_restart()))
          expect(currentScreen()).toEqual(choose)
        })
      })
    })
  }
})

describe('only the visitor moves the experience', () => {
  it('ignores timers, wheel, scroll and paging keys, and pushes no history entry', () => {
    vi.useFakeTimers()
    const push = vi.spyOn(window.history, 'pushState')
    const replace = vi.spyOn(window.history, 'replaceState')
    const length = window.history.length
    const { container } = render(<LandingPage {...props} />)
    const root = container.querySelector('main') as HTMLElement
    expect(root.classList.contains('h-dvh')).toBe(true)
    expect(root.classList.contains('overflow-hidden')).toBe(true)

    const content = experienceContent('en')
    for (const step of [() => undefined, () => fireEvent.click(button(content.days[0].label))]) {
      step()
      const before = heading().textContent
      fireEvent.wheel(root, { deltaY: 400 })
      fireEvent.scroll(root)
      fireEvent.scroll(window)
      for (const key of ['PageDown', 'ArrowDown', ' ']) {
        fireEvent.keyDown(heading(), { key })
        fireEvent.keyDown(document.body, { key })
      }
      act(() => {
        vi.advanceTimersByTime(60_000)
      })
      expect(heading().textContent).toBe(before)
    }
    expect(push).not.toHaveBeenCalled()
    expect(replace).not.toHaveBeenCalled()
    expect(window.history.length).toBe(length)
  })
})

describe('assistive technology and keyboard', () => {
  it('moves focus to the new caption and announces it once, never on arrival', () => {
    render(<LandingPage {...props} />)
    const live = document.querySelectorAll('[aria-live="polite"]')
    expect(live).toHaveLength(1)
    expect(live[0]?.textContent).toBe('')
    expect(document.activeElement).not.toBe(heading())

    const content = experienceContent('en')
    fireEvent.click(button(content.days[1].label))
    expect(document.activeElement).toBe(heading())
    expect(heading().tabIndex).toBe(-1)
    expect(live[0]?.textContent).toBe(m.landing_exp_born_title())

    fireEvent.click(button(m.landing_exp_back()))
    expect(document.activeElement).toBe(heading())
    expect(live[0]?.textContent).toBe(m.landing_exp_choose_title())
  })

  it('makes every action a focus-ringed button, the experience controls text apart from the days and asks', () => {
    render(<LandingPage {...props} />)
    const content = experienceContent('en')
    const day = content.days[0]
    const days = screen
      .getAllByRole('button')
      .filter((control) => content.days.some((entry) => entry.label === control.textContent))
    for (const control of days) expect(control.classList.contains('btn-outlined')).toBe(true)

    fireEvent.click(button(day.label))
    fireEvent.click(button([day.scenes[0].name, moodLabel(day.scenes[0].mood)].join(', ')))
    fireEvent.click(
      screen
        .getAllByRole('button')
        .find(
          (control) => control.getAttribute('aria-label') !== null && !control.textContent,
        ) as HTMLElement,
    )

    for (const control of screen.getAllByRole('button')) {
      expect(control.tagName).toBe('BUTTON')
      expect(control.className).toContain('focus-visible:ring')
    }
    for (const name of [m.landing_exp_back(), m.landing_exp_restart()]) {
      expect(button(name).classList.contains('btn-text')).toBe(true)
    }
  })
})

describe('the experience wears the dust material', () => {
  it('seats the asks and spends one accent band, on the signup', () => {
    render(<LandingPage {...props} />)
    const content = experienceContent('en')
    const day = content.days[2]
    fireEvent.click(button(day.label))
    fireEvent.click(button([day.scenes[0].name, moodLabel(day.scenes[0].mood)].join(', ')))
    const facts = experienceFacts(content, touchScene(pickDay(INITIAL_EXPERIENCE_STATE, 2), 0))
    fireEvent.click(button(facts.earlierTexts[facts.linked?.earlierIndex ?? 0]))

    const demo = button(m.landing_cta_demo())
    const signup = button(m.landing_cta_signup())
    for (const control of [demo, signup]) expect(control.dataset.dust).toBe('canvas')
    expectDustSeated(document.body, 2)
    const surfaces = [...document.querySelectorAll<HTMLElement>('[data-dust]')]
    const accent = surfaces.filter((surface) => surface.dataset.dustEmphasis === 'accent')
    expect(accent).toEqual([signup])
  })

  it('lays no translucent pane behind the words', () => {
    render(<LandingPage {...props} />)
    const band = document.querySelector('[data-experience-band]') as HTMLElement
    const panes = [band, ...band.querySelectorAll<HTMLElement>('*')].filter(
      (element) =>
        /(^|\s)(?:[\w-]+:)*bg-[\w-]+\/\d+(\s|$)/.test(element.getAttribute('class') ?? '') &&
        !/(^|\s)blur-/.test(element.getAttribute('class') ?? ''),
    )
    expect(panes).toEqual([])
  })
})
