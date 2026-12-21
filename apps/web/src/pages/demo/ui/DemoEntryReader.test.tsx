// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { DEMO_DIARY_SETS, resolveDemoDiarySet } from '@cosimosi/demo'

import { setActiveLocale, type Locale } from '../../../shared/i18n/index.ts'
import { DemoEntryReader } from './DemoEntryReader.tsx'

afterEach(() => {
  cleanup()
})

// DEMO-29: the twin of the opened diary entry shows the body verbatim with no lock and no price;
// the product's paid read (DIARY-29) has no twin in the sandbox.
const LOCK_OR_PRICE: Readonly<Record<Locale, RegExp>> = {
  en: /\b(unlock|locked|price|cost|pay|paid|stardust)\b/i,
  ko: /잠금|잠긴|열기|가격|비용|결제|별가루/,
}

const LOCALES: readonly Locale[] = ['en', 'ko']

describe('the demo diary reader', () => {
  it.each(LOCALES)('renders the diary body verbatim with no lock or price (%s)', (locale) => {
    setActiveLocale(locale)
    const { diaries } = resolveDemoDiarySet(DEMO_DIARY_SETS[0], locale, '2026-01-01')
    const diary = diaries[0]

    render(<DemoEntryReader diary={diary} onClose={() => undefined} />)

    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toContain(diary.body.trim().slice(0, 40))
    expect(dialog.querySelector('article p')?.textContent).toBe(diary.body)
    expect(screen.queryByRole('button', { name: LOCK_OR_PRICE[locale] })).toBeNull()
    expect(dialog.textContent ?? '').not.toMatch(LOCK_OR_PRICE[locale])
    for (const member of diary.memories) {
      expect(dialog.textContent).toContain(member.name)
    }
  })

  it('renders nothing without a diary', () => {
    const { container } = render(<DemoEntryReader diary={null} onClose={() => undefined} />)
    expect(container.innerHTML).toBe('')
  })
})
