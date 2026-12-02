import { useState } from 'react'

import { useTransport } from '@connectrpc/connect-query'
import { useQuery } from '@tanstack/react-query'

import {
  type AICapability,
  createListProviderModelsQueryOptions,
  type ProviderKey,
} from '@cosimosi/api-client'
import { Select } from '@cosimosi/ui'

import { ERROR_REASONS, isReason } from '@cosimosi/errors'
import { useErrorToast } from '@cosimosi/errors/react'
import { m } from '../../../shared/i18n/index.ts'
import { useSetAIConfig } from '../api/ai-config-mutations.ts'
import { modelOptionLabel } from '../lib/model-option-label.ts'
import {
  type CapabilitySelectionView,
  CapabilityRowFrame,
  ProviderSelect,
  SaveControl,
} from './capability-row-parts.tsx'

// A capability under the curated policy (ADMIN-19): the server's listing is the selectable set. There
// is no default model, no unlisted entry, no typed id and no manual path when the listing fails;
// saving waits for a listed model. The current selection stays visible as state, never as an option
// the list no longer holds.
export function CuratedCapabilityRow({
  capability,
  label,
  fixed,
  providers,
  selection,
  onChanged,
}: {
  capability: AICapability
  label: string
  /** The capability's one capable provider, shown as text; absent when there is a choice. */
  fixed?: ProviderKey
  /** The keyed providers that support and implement the capability. */
  providers: ProviderKey[]
  selection?: CapabilitySelectionView
  onChanged: () => void
}) {
  const transport = useTransport()
  const showError = useErrorToast()
  const setConfig = useSetAIConfig()
  const keyed = (name: string) => providers.some((p) => p.provider === name)
  const [chosenProvider, setChosenProvider] = useState(
    selection && keyed(selection.provider) ? selection.provider : '',
  )
  const provider = fixed ? (keyed(fixed.provider) ? fixed.provider : '') : chosenProvider
  const [model, setModel] = useState(
    selection && selection.provider === provider ? selection.model : '',
  )
  const [saved, setSaved] = useState(false)

  // No retries: an outage should show at once that the model cannot change right now.
  const modelsQuery = useQuery({
    ...createListProviderModelsQueryOptions(transport, { provider, capability }),
    enabled: provider !== '',
    retry: false,
  })
  // Only a listing that is current right now counts: after a failed refetch the query keeps its last
  // data, which must neither stay selectable nor keep save enabled.
  const listedModels = modelsQuery.isSuccess ? modelsQuery.data.models : []
  const listingFailed = provider !== '' && modelsQuery.isError
  const listingEmpty = modelsQuery.isSuccess && listedModels.length === 0
  // Only a model the current listing holds can be chosen or saved.
  const chosen = listedModels.some((entry) => entry.id === model) ? model : ''

  // A selection saved before the curated policy may carry no model (the adapter default); it is
  // still the current state.
  const current =
    selection && selection.provider !== ''
      ? m.admin_model_current({
          provider: selection.provider,
          model: selection.model !== '' ? selection.model : m.admin_model_default_option(),
        })
      : undefined
  const note = listingFailed
    ? m.admin_model_curated_list_failed()
    : listingEmpty
      ? m.admin_model_curated_empty()
      : undefined

  return (
    <CapabilityRowFrame label={label} source={selection?.source}>
      {provider === '' && (fixed || providers.length === 0) ? (
        <span className="text-sm text-text-muted">{m.admin_model_none_available()}</span>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          {fixed ? (
            <span className="text-sm text-text">{fixed.provider}</span>
          ) : (
            <ProviderSelect
              label={label}
              providers={providers}
              value={chosenProvider}
              onValueChange={(next) => {
                setChosenProvider(next)
                setModel(next === selection?.provider ? selection.model : '')
              }}
            />
          )}
          <div className="min-w-48 flex-1">
            <Select
              label={m.admin_ai_model()}
              items={
                modelsQuery.isLoading
                  ? [{ value: '', label: m.admin_model_loading() }]
                  : [
                      { value: '', label: m.admin_model_select_placeholder() },
                      ...listedModels.map((entry) => ({
                        value: entry.id,
                        label: modelOptionLabel(entry),
                      })),
                    ]
              }
              value={chosen}
              disabled={provider === '' || !modelsQuery.isSuccess || listingEmpty}
              description={note}
              onValueChange={setModel}
            />
          </div>
          <SaveControl
            pending={setConfig.isPending}
            disabled={chosen === ''}
            saved={saved}
            onSave={() => {
              setSaved(false)
              setConfig.mutate(
                { capability, provider, model: chosen },
                {
                  onSuccess: () => {
                    setSaved(true)
                    onChanged()
                  },
                  onError: (error) => {
                    // The listing moved under the operator: refresh it and say so, so the next
                    // pick comes from what is reviewed now.
                    if (isReason(error, ERROR_REASONS.adminModelNotCurated)) {
                      setModel('')
                      void modelsQuery.refetch()
                    }
                    showError(error)
                  },
                },
              )
            }}
          />
        </div>
      )}
      {current ? <span className="text-sm text-text-muted">{current}</span> : null}
    </CapabilityRowFrame>
  )
}
