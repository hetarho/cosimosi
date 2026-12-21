// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRouterTransport, type Transport } from '@connectrpc/connect'
import { TransportProvider } from '@connectrpc/connect-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { MemoryService } from '@cosimosi/api-client'
import { createEmotion } from '@cosimosi/emotion'
import type { EpisodicMemory } from '@cosimosi/memory'
import {
  useRecallTargetStore,
  useEpisodicMemoryStore,
  useUniverseClockStore,
} from '@cosimosi/universe'
import { useRecallDraftStore } from '@cosimosi/universe/testing'
import { ErrorToastContext } from '@cosimosi/errors/react'

import { defaultLocale, m, setActiveLocale } from '../../../shared/i18n/index.ts'
import { expectNoCardInDust } from '../../../shared/testing/index.ts'

// Only stored-text restoration quotes a price; the quote itself is not what this suite is about.
vi.mock('@cosimosi/twinkle/react', () => ({
  useInvalidateTwinkleBalance: () => vi.fn(async () => undefined),
  useSpendQuote: () => ({ data: { cost: 8n, covered: true, shortfall: 0n }, isError: false }),
}))
vi.mock('@cosimosi/achievement/react', () => ({
  useInvalidateAchievements: () => vi.fn(async () => undefined),
}))

const { RecallFlowSheet } = await import('./RecallFlowSheet.tsx')

const faded: EpisodicMemory = {
  id: 'm1',
  diaryId: 'd',
  name: 'Market run',
  emotion: createEmotion('CALM'),
  baseStrength: 0,
  recallCount: 0,
  createdUniverseTime: '2026-05-18',
  lastRecalledUniverseTime: null,
  seed: 7n,
  activations: [],
  decayStages: ['I xxxx at xxxx today.'],
  forgettingOffsetDays: 0,
  currentText: 'I met Ada at Seoul today.',
  semanticStage: 0,
}

const queryClients: QueryClient[] = []

afterEach(() => {
  cleanup()
  for (const client of queryClients.splice(0)) client.clear()
})

function renderSheet(transport: Transport) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Number.POSITIVE_INFINITY } },
  })
  queryClients.push(queryClient)
  return render(
    <QueryClientProvider client={queryClient}>
      <ErrorToastContext.Provider value={() => {}}>
        <TransportProvider transport={transport}>
          <RecallFlowSheet />
        </TransportProvider>
      </ErrorToastContext.Provider>
    </QueryClientProvider>,
  )
}

const response = {
  currentText: 'I met Ada at Seoul today.',
  seed: 7n,
  recallCount: 1,
  effectiveStrength: 0.9,
  previousUniverseTime: '2026-12-01',
  universeTime: '2026-12-01',
}

beforeEach(() => {
  setActiveLocale(defaultLocale)
  useRecallTargetStore.getState().clear()
  useRecallDraftStore.getState().reset()
  useEpisodicMemoryStore.getState().setAll([faded])
  useUniverseClockStore.getState().setCurrent('2026-12-01')
})

describe('RecallFlowSheet result', () => {
  it('says only that the stored text is back after a restoration', async () => {
    const user = userEvent.setup()
    const transport = createRouterTransport(({ service }) => {
      service(MemoryService, {
        syncStatus: () => ({ today: '2026-12-01', needsSync: false }),
        restoreMemoryText: () => ({ ...response, reconsolidated: false }),
      })
    })
    useRecallTargetStore.getState().request('m1', 'restore')
    renderSheet(transport)

    const proceed = await screen.findByRole('button', { name: m.twinkle_cost_proceed() })
    expectNoCardInDust()
    await user.click(proceed)
    await user.click(await screen.findByRole('button', { name: m.memory_restore_confirm() }))

    await waitFor(() => expect(screen.getAllByText(m.memory_restore_result())).toHaveLength(1))
    expect(screen.queryByText(m.recall_result_reinforced())).toBeNull()
    expect(screen.queryByText(m.recall_result_reconsolidated())).toBeNull()
  })

  it('leaves a free recall result as it was', async () => {
    const user = userEvent.setup()
    const transport = createRouterTransport(({ service }) => {
      service(MemoryService, {
        syncStatus: () => ({ today: '2026-12-01', needsSync: false }),
        recall: () => ({ ...response, reconsolidated: false }),
      })
    })
    useRecallTargetStore.getState().request('m1')
    renderSheet(transport)

    await user.click(await screen.findByRole('button', { name: m.recall_confirm() }))

    await waitFor(() => expect(screen.getByText(m.recall_result_reinforced())).toBeTruthy())
    expect(screen.queryByText(m.memory_restore_result())).toBeNull()
  })
})
