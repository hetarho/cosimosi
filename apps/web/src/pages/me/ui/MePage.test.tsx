// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { TransportProvider } from '@connectrpc/connect-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { createAccountMockTransport } from '@cosimosi/api-client'
import { MOODS } from '@cosimosi/emotion'

import { defaultLocale, m, moodLabel, setActiveLocale } from '../../../shared/i18n/index.ts'
import { attachDrawingHost, expectDustSeated } from '../../../shared/testing/index.ts'
import { MePage } from './MePage.tsx'

let release: () => void

beforeEach(() => {
  setActiveLocale(defaultLocale)
  release = attachDrawingHost()
})

afterEach(() => {
  cleanup()
  release()
  setActiveLocale(defaultLocale)
})

describe('MePage under a drawing host (UI-66)', () => {
  it('seats the mood-colour controls in the canvas form and keeps the panel opaque', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
    })
    const { container } = render(
      <TransportProvider transport={createAccountMockTransport({})}>
        <QueryClientProvider client={queryClient}>
          <MePage activeTab="mood-colors" onTabChange={() => {}} onExit={() => {}} />
        </QueryClientProvider>
      </TransportProvider>,
    )
    for (const mood of MOODS) {
      const swatch = await screen.findByLabelText(m.palette_swatch_label({ mood: moodLabel(mood) }))
      await act(async () => {})
      expect(swatch.getAttribute('data-dust')).toBe('canvas')
    }
    // The editor's panel is an opaque card: it keeps its own look and joins no host.
    expect(container.querySelector('.card-surface')).not.toBeNull()
    expectDustSeated(container, MOODS.length)
  })
})
