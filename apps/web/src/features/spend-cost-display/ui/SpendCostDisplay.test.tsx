// @vitest-environment jsdom

import { createElement } from 'react'
import { cleanup, render as mountInDom, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { defaultLocale, m, setActiveLocale } from '../../../shared/i18n/index.ts'
import { gistViewSpend, recallSpend } from '@cosimosi/twinkle'
import { useSpendQuote } from '@cosimosi/twinkle/react'
import { Dialog } from '@cosimosi/ui'

import { expectNoCardInDust } from '../../../shared/testing/index.ts'

import { SpendCostDisplay } from './SpendCostDisplay.tsx'

// The quote hook is mocked so the display renders a fixed server quote with no transport —
// the display renders the figure verbatim and never prices (A3). SSR can't click, so the
// coverage/shortfall branches are asserted by which affordances render; the "never calls
// spend" guarantee is structural (the feature imports no spend RPC — see the boundary audit).
vi.mock('@cosimosi/twinkle/react', () => ({ useSpendQuote: vi.fn() }))

const mockUseSpendQuote = vi.mocked(useSpendQuote)

function render() {
  return renderToString(
    createElement(SpendCostDisplay, {
      pending: recallSpend('memory-1'),
      onProceed: () => {},
      onCancel: () => {},
      onEarn: () => {},
    }),
  )
}

describe('SpendCostDisplay (web)', () => {
  beforeEach(() => {
    setActiveLocale(defaultLocale)
    mockUseSpendQuote.mockReset()
  })

  it('renders the server cost figure verbatim (A3 — the FE never prices)', () => {
    mockUseSpendQuote.mockReturnValue({
      data: { cost: 17n, covered: true, shortfall: 0n },
      isError: false,
    } as ReturnType<typeof useSpendQuote>)
    expect(render()).toContain('17')
  })

  it('a covered quote reaches the proceed path with no shortfall/charge (A9)', () => {
    mockUseSpendQuote.mockReturnValue({
      data: { cost: 8n, covered: true, shortfall: 0n },
      isError: false,
    } as ReturnType<typeof useSpendQuote>)
    const html = render()
    expect(html).toContain(m.twinkle_cost_proceed())
    expect(html).not.toContain(m.twinkle_cost_earn())
  })

  it('a shortfall shows the amount short and offers charge instead of dead-ending (A4)', () => {
    mockUseSpendQuote.mockReturnValue({
      data: { cost: 40n, covered: false, shortfall: 13n },
      isError: false,
    } as ReturnType<typeof useSpendQuote>)
    const html = render()
    expect(html).toContain('13') // the shortfall amount
    expect(html).toContain(m.twinkle_cost_earn())
    expect(html).not.toContain(m.twinkle_cost_proceed())
  })

  it('prices a gist-view through the same display from its own quote (A3/A5)', () => {
    mockUseSpendQuote.mockReturnValue({
      data: { cost: 3n, covered: true, shortfall: 0n },
      isError: false,
    } as ReturnType<typeof useSpendQuote>)
    const html = renderToString(
      createElement(SpendCostDisplay, {
        pending: gistViewSpend('memory-1'),
        onProceed: () => {},
        onCancel: () => {},
        onEarn: () => {},
      }),
    )
    expect(html).toContain('3')
    expect(html).toContain(m.twinkle_cost_gist_label())
  })

  describe('on the face of its dialog (UI-42, UI-66)', () => {
    afterEach(cleanup)

    const quotes = {
      covered: { data: { cost: 8n, covered: true, shortfall: 0n }, isError: false },
      shortfall: { data: { cost: 40n, covered: false, shortfall: 13n }, isError: false },
      loading: { data: undefined, isError: false },
      error: { data: undefined, isError: true },
    }

    for (const [state, quote] of Object.entries(quotes)) {
      it(`draws no card of its own while ${state}`, () => {
        mockUseSpendQuote.mockReturnValue(quote as unknown as ReturnType<typeof useSpendQuote>)
        mountInDom(
          createElement(
            Dialog,
            { open: true, onClose: () => {}, title: 'gist', closeLabel: 'close' },
            createElement(SpendCostDisplay, {
              pending: gistViewSpend('memory-1'),
              onProceed: () => {},
              onCancel: () => {},
              onEarn: () => {},
            }),
          ),
        )
        expect(screen.getByRole('dialog').classList.contains('dust-surface')).toBe(true)
        expectNoCardInDust()
        expect(document.body.querySelector('.dust-surface .card-surface')).toBeNull()
      })
    }
  })
})
