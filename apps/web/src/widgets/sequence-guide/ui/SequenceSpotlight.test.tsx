// @vitest-environment jsdom
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { act, cleanup, render as mount } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { VALUES } from '@cosimosi/config'
import { dustRegistry, useReducedMotion } from '@cosimosi/ui'

import { SequenceSpotlight } from './SequenceSpotlight.tsx'

// Only the motion preference is stubbed; `cx` stays real so the rendered class list is the real one.
vi.mock('@cosimosi/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cosimosi/ui')>()),
  useReducedMotion: vi.fn(),
}))

const mockUseReducedMotion = vi.mocked(useReducedMotion)
const RECT = { x: 40, y: 120, width: 200, height: 48 }

function render(rect: typeof RECT | null) {
  return renderToString(createElement(SequenceSpotlight, { rect }))
}

describe('SequenceSpotlight (web)', () => {
  beforeEach(() => {
    mockUseReducedMotion.mockReset()
    mockUseReducedMotion.mockReturnValue(false)
  })
  afterEach(cleanup)

  it('is decorative and never takes over the screen (A9)', () => {
    const html = render(RECT)
    // The three properties that make the chrome non-modal: it cannot be hit, it is not announced, and
    // it draws no backdrop. Nothing here can disable or defocus the control it circles.
    expect(html).toContain('pointer-events-none')
    expect(html).toContain('aria-hidden')
    expect(html).not.toContain('disabled')
  })

  it('pulses at the tuned period', () => {
    expect(render(RECT)).toContain(`animation-duration:${VALUES.sequence.highlightPulseMs}ms`)
    expect(render(RECT)).toContain('animate-pulse')
  })

  it('collapses to a static ring under reduced motion (A9)', () => {
    mockUseReducedMotion.mockReturnValue(true)
    const html = render(RECT)
    expect(html).not.toContain('animate-pulse')
    expect(html).not.toContain('animation-duration')
    // The ring itself stays — the pulse draws the eye, but the ring is what says "here".
    expect(html).toContain('border-primary')
  })

  it('hands the ring to a canvas that draws dust, and takes it back the moment that canvas declines it', async () => {
    const host = dustRegistry.attachHost()
    try {
      const view = mount(createElement(SequenceSpotlight, { rect: RECT }))
      await act(async () => {})
      const ring = view.container.firstElementChild as HTMLElement
      // The canvas draws the points; this element is the box that says where. Its border stays
      // declared, transparent, so `forced-colors` still paints a real edge — and it stays as
      // inert and as unannounced as the CSS ring.
      expect(ring.getAttribute('data-dust')).toBe('canvas')
      expect(ring.className).toContain('border-2')
      expect(ring.className).toContain('border-transparent')
      expect(ring.className).not.toContain('animate-pulse')
      expect(ring.style.animationDuration).toBe('')
      expect(ring.className).toContain('pointer-events-none')
      expect(ring.getAttribute('aria-hidden')).toBe('true')
      // The dust keeps the one tuned beat.
      const cue = dustRegistry.surfaces().find((surface) => surface.kind === 'cue')!
      expect(cue).toMatchObject({
        pulseMs: VALUES.sequence.highlightPulseMs,
        emphasis: 'accent',
        tone: 'primary',
        brightness: 1.1,
      })

      // Nothing on that canvas for it to circle: the CSS ring is the highlight, exactly as before.
      act(() => host.claim(cue.id, false))
      expect(ring.getAttribute('data-dust')).toBe('css')
      expect(ring.className).toContain('border-primary')
      expect(ring.className).toContain('animate-pulse')
    } finally {
      host.release()
    }
  })

  it('renders nothing at all when the anchor could not be measured (A10)', () => {
    // Not an error state, and no timeout: the caption is the guaranteed channel, so an unresolvable
    // anchor simply leaves the highlight out and the run stays completable.
    expect(render(null)).toBe('')
  })
})
