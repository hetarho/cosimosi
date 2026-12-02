// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Code, ConnectError, createRouterTransport } from '@connectrpc/connect'
import { TransportProvider } from '@connectrpc/connect-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { AdminService, AICapability, ErrorInfoSchema } from '@cosimosi/api-client'
import { ERROR_REASONS, presentAppError } from '@cosimosi/errors'

import { ErrorToastContext } from '@cosimosi/errors/react'
import { defaultLocale, m, setActiveLocale } from '../../../shared/i18n/index.ts'
import { ModelSelectSection } from './AiConfigSection.tsx'

// Provider and model names are fixtures: the feature names no vendor and no model (ADMIN-19).
const LLM = AICapability.AI_CAPABILITY_LLM
const EMBEDDING = AICapability.AI_CAPABILITY_EMBEDDING

const queryClients = new Set<QueryClient>()

afterEach(() => {
  for (const queryClient of queryClients) queryClient.clear()
  queryClients.clear()
  cleanup()
  vi.restoreAllMocks()
  setActiveLocale(defaultLocale)
})

describe('ModelSelectSection — curated LLM row', () => {
  it('shows the one LLM provider as text and offers only the listed models, with no default', async () => {
    const saves: SaveInput[] = []
    renderSection({ setAIConfig: (input) => saves.push(input) })
    const user = userEvent.setup()

    const row = await llmRow()
    expect(within(row).getByText('gateway')).toBeTruthy()
    expect(within(row).queryByRole('combobox', { name: m.admin_ai_capability_llm() })).toBeNull()
    const model = await within(row).findByRole('combobox', { name: m.admin_ai_model() })
    await waitFor(() => expect(optionValues(model)).toEqual(['', 'vendor/a', 'vendor/b']))
    expect(optionLabels(model)).not.toContain(m.admin_model_default_option())
    expect(optionLabels(model)).not.toContain(m.admin_model_custom_option())
    expect(within(row).queryByRole('textbox')).toBeNull()

    const save = within(row).getByRole('button', { name: m.admin_ai_save() })
    expect(save.hasAttribute('disabled')).toBe(true)
    await user.selectOptions(model, 'vendor/b')
    expect(save.hasAttribute('disabled')).toBe(false)
    await user.click(save)

    await waitFor(() =>
      expect(saves).toEqual([{ capability: LLM, provider: 'gateway', model: 'vendor/b' }]),
    )
  })

  it('preselects the current model when the listing still holds it', async () => {
    renderSection({ selections: [selection(LLM, 'gateway', 'vendor/a')] })

    const row = await llmRow()
    const model = await within(row).findByRole('combobox', { name: m.admin_ai_model() })
    await waitFor(() => expect((model as HTMLSelectElement).value).toBe('vendor/a'))
    expect(
      within(row).getByText(m.admin_model_current({ provider: 'gateway', model: 'vendor/a' })),
    ).toBeTruthy()
  })

  it('offers a choice of provider when several serve the LLM capability', async () => {
    renderSection({
      providers: [
        providerKey('gateway', { llm: true }),
        providerKey('direct', { llm: true }),
        providerKey('embedder', { embedding: true }),
      ],
    })

    const row = await llmRow()
    const providerSelect = within(row).getByRole('combobox', { name: m.admin_ai_capability_llm() })
    expect(optionValues(providerSelect)).toEqual(['', 'gateway', 'direct'])
  })

  it('keeps the current selection visible through a listing outage and cannot save', async () => {
    renderSection({
      selections: [selection(LLM, 'gateway', 'vendor/a')],
      listProviderModels: () => {
        throw new ConnectError('down', Code.Unavailable)
      },
    })

    const row = await llmRow()
    expect(await within(row).findByText(m.admin_model_curated_list_failed())).toBeTruthy()
    expect(
      within(row).getByText(m.admin_model_current({ provider: 'gateway', model: 'vendor/a' })),
    ).toBeTruthy()
    const model = within(row).getByRole('combobox', { name: m.admin_ai_model() })
    expect(model.hasAttribute('disabled')).toBe(true)
    expect(optionValues(model)).not.toContain('vendor/a')
    expect(within(row).queryByRole('textbox')).toBeNull()
    expect(
      within(row).getByRole('button', { name: m.admin_ai_save() }).hasAttribute('disabled'),
    ).toBe(true)
  })

  it('says no reviewed model exists yet when the listing is empty', async () => {
    renderSection({ listProviderModels: () => [] })

    const row = await llmRow()
    expect(await within(row).findByText(m.admin_model_curated_empty())).toBeTruthy()
    expect(
      within(row).getByRole('button', { name: m.admin_ai_save() }).hasAttribute('disabled'),
    ).toBe(true)
  })

  it('disables save when a refetch fails after a model was picked', async () => {
    let failing = false
    const queryClient = renderSection({
      listProviderModels: (capability) => {
        if (capability === LLM && failing) throw new ConnectError('down', Code.Unavailable)
        return undefined
      },
    })
    const user = userEvent.setup()

    const row = await llmRow()
    const model = await within(row).findByRole('combobox', { name: m.admin_ai_model() })
    await waitFor(() => expect(optionValues(model)).toContain('vendor/a'))
    await user.selectOptions(model, 'vendor/a')
    const save = within(row).getByRole('button', { name: m.admin_ai_save() })
    expect(save.hasAttribute('disabled')).toBe(false)

    failing = true
    await queryClient.refetchQueries()
    expect(await within(row).findByText(m.admin_model_curated_list_failed())).toBeTruthy()
    expect(optionValues(model)).toEqual([''])
    expect(save.hasAttribute('disabled')).toBe(true)
  })

  it('shows a selection saved without a model as the provider default', async () => {
    renderSection({ selections: [selection(LLM, 'gateway', '')] })

    const row = await llmRow()
    expect(
      await within(row).findByText(
        m.admin_model_current({ provider: 'gateway', model: m.admin_model_default_option() }),
      ),
    ).toBeTruthy()
  })

  it('refetches the listing and shows its copy when the server says the model left the curated set', async () => {
    const showError = vi.fn()
    let listings = 0
    renderSection(
      {
        listProviderModels: (capability) => {
          if (capability === LLM) listings += 1
          return listings > 1 && capability === LLM
            ? [{ id: 'vendor/b', displayName: '' }]
            : undefined
        },
        setAIConfig: () => {
          throw new ConnectError('refused', Code.FailedPrecondition, undefined, [
            {
              desc: ErrorInfoSchema,
              value: { reason: ERROR_REASONS.adminModelNotCurated, domain: 'admin' },
            },
          ])
        },
      },
      showError,
    )
    const user = userEvent.setup()

    const row = await llmRow()
    const model = await within(row).findByRole('combobox', { name: m.admin_ai_model() })
    await waitFor(() => expect(optionValues(model)).toContain('vendor/a'))
    await user.selectOptions(model, 'vendor/a')
    await user.click(within(row).getByRole('button', { name: m.admin_ai_save() }))

    await waitFor(() => expect(showError).toHaveBeenCalledTimes(1))
    expect(presentAppError(showError.mock.calls[0]?.[0]).message).toBe(
      m.error_admin_model_not_curated(),
    )
    await waitFor(() => expect(optionValues(model)).toEqual(['', 'vendor/b']))
    expect((model as HTMLSelectElement).value).toBe('')
  })
})

describe('ModelSelectSection — advisory embedding row', () => {
  it('keeps the saved unlisted id, the custom entry and the manual path on an outage', async () => {
    let failing = false
    renderSection({
      selections: [selection(EMBEDDING, 'embedder', 'vendor/older')],
      listProviderModels: (capability) => {
        if (capability === EMBEDDING && failing) throw new ConnectError('down', Code.Unavailable)
        return undefined
      },
    })
    const user = userEvent.setup()

    const row = await embeddingRow()
    const model = await within(row).findByRole('combobox', { name: m.admin_ai_model() })
    await waitFor(() => expect((model as HTMLSelectElement).value).toBe('vendor/older'))
    expect(optionLabels(model)).toContain(`vendor/older ${m.admin_model_unlisted_suffix()}`)
    expect(optionLabels(model)).toContain(m.admin_model_default_option())
    expect(optionLabels(model)).toContain(m.admin_model_custom_option())

    failing = true
    const providerSelect = within(row).getByRole('combobox', {
      name: m.admin_ai_capability_embedding(),
    })
    await user.selectOptions(providerSelect, '')
    await user.selectOptions(providerSelect, 'embedder')
    expect(await within(row).findByText(m.admin_model_list_failed())).toBeTruthy()
    expect(within(row).getByRole('textbox', { name: m.admin_ai_model() })).toBeTruthy()
  })
})

interface SaveInput {
  capability: AICapability
  provider: string
  model: string
}

interface Handlers {
  providers?: ReturnType<typeof providerKey>[]
  selections?: ReturnType<typeof selection>[]
  /** Return a list to override the default one, undefined to keep it, or throw. */
  listProviderModels?: (
    capability: AICapability,
    provider: string,
  ) => { id: string; displayName: string }[] | undefined
  setAIConfig?: (input: SaveInput) => void
}

const DEFAULT_MODELS = [
  { id: 'vendor/a', displayName: '' },
  { id: 'vendor/b', displayName: 'Model B' },
]

function renderSection(handlers: Handlers = {}, showError = vi.fn()) {
  const providers = handlers.providers ?? [
    providerKey('gateway', { llm: true }),
    providerKey('embedder', { embedding: true }),
  ]
  const transport = createRouterTransport(({ service }) => {
    service(AdminService, {
      listProviderKeys: () => ({ providers }),
      getAIConfig: () => ({ selections: handlers.selections ?? [] }),
      listProviderModels: (request) => ({
        models:
          handlers.listProviderModels?.(request.capability, request.provider) ?? DEFAULT_MODELS,
      }),
      setAIConfig: (request) => {
        const input = {
          capability: request.capability,
          provider: request.provider,
          model: request.model,
        }
        handlers.setAIConfig?.(input)
        return { selection: { ...input, source: 'db' } }
      },
    })
  })
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false },
    },
  })
  queryClients.add(queryClient)
  render(
    <ErrorToastContext.Provider value={showError}>
      <TransportProvider transport={transport}>
        <QueryClientProvider client={queryClient}>
          <ModelSelectSection />
        </QueryClientProvider>
      </TransportProvider>
    </ErrorToastContext.Provider>,
  )
  return queryClient
}

function providerKey(provider: string, serves: { llm?: boolean; embedding?: boolean }) {
  return {
    provider,
    keySet: true,
    keyHint: '…test',
    supportsLlm: serves.llm ?? false,
    implementedLlm: serves.llm ?? false,
    supportsEmbedding: serves.embedding ?? false,
    implementedEmbedding: serves.embedding ?? false,
  }
}

function selection(capability: AICapability, provider: string, model: string) {
  return { capability, provider, model, source: 'db' }
}

async function llmRow(): Promise<HTMLElement> {
  return rowLabelled(m.admin_ai_capability_llm())
}

async function embeddingRow(): Promise<HTMLElement> {
  return rowLabelled(m.admin_ai_capability_embedding())
}

async function rowLabelled(label: string): Promise<HTMLElement> {
  const heading = await screen.findByText(label, { selector: 'span.font-semibold' })
  const row = heading.closest('div.rounded-xl')
  if (!(row instanceof HTMLElement)) throw new Error(`no row for ${label}`)
  return row
}

function optionValues(select: HTMLElement): string[] {
  return Array.from((select as HTMLSelectElement).options).map((option) => option.value)
}

function optionLabels(select: HTMLElement): string[] {
  return Array.from((select as HTMLSelectElement).options).map((option) => option.textContent ?? '')
}
