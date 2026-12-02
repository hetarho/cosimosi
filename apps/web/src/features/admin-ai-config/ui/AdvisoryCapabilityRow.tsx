import { useState } from 'react'

import { useTransport } from '@connectrpc/connect-query'
import { useQuery } from '@tanstack/react-query'

import {
  type AICapability,
  createListProviderModelsQueryOptions,
  type ProviderKey,
} from '@cosimosi/api-client'
import { Select, TextField } from '@cosimosi/ui'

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

// The model select's sentinel for "type the id yourself" — never a real vendor model id.
const CUSTOM_MODEL_OPTION = '__custom__'

// A capability under the advisory policy (ADMIN-12): the vendor's list is input help, so an unlisted
// or typed id is saved as given and the client build enforces it.
export function AdvisoryCapabilityRow({
  capability,
  label,
  providers,
  selection,
  onChanged,
}: {
  capability: AICapability
  label: string
  /** The keyed providers that support and implement the capability. */
  providers: ProviderKey[]
  selection?: CapabilitySelectionView
  onChanged: () => void
}) {
  const transport = useTransport()
  const showError = useErrorToast()
  const [provider, setProvider] = useState(selection?.provider ?? '')
  const [model, setModel] = useState(selection?.model ?? '')
  const [customEntry, setCustomEntry] = useState(false)
  const setConfig = useSetAIConfig()
  const [saved, setSaved] = useState(false)

  // The vendor's live model list for the selected provider — advisory input help only. A failed
  // fetch degrades to manual entry below (no retries: the operator should not wait through
  // backoff to type an id); saving stays possible either way.
  const modelsQuery = useQuery({
    ...createListProviderModelsQueryOptions(transport, { provider, capability }),
    enabled: provider !== '',
    retry: false,
  })
  const listedModels = modelsQuery.data?.models ?? []
  const listingFailed = provider !== '' && modelsQuery.isError
  const manualEntry = customEntry || listingFailed
  // The saved/current id may predate the list or be a brand-new vendor model — keep it
  // selectable rather than silently dropping it.
  const unlisted = model !== '' && !listedModels.some((entry) => entry.id === model)

  return (
    <CapabilityRowFrame label={label} source={selection?.source}>
      {providers.length === 0 ? (
        <span className="text-sm text-text-muted">{m.admin_model_none_available()}</span>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <ProviderSelect
              label={label}
              providers={providers}
              value={provider}
              onValueChange={(next) => {
                setProvider(next)
                setCustomEntry(false)
                // A model id belongs to its provider — carrying one across a provider switch
                // (invisibly, while the new list loads) could save a stale cross-vendor pair.
                // Returning to the saved provider restores the saved model; anywhere else
                // starts from the adapter default.
                setModel(next === selection?.provider ? selection.model : '')
              }}
            />
            <div className="min-w-48 flex-1">
              {manualEntry ? (
                <TextField
                  label={m.admin_ai_model()}
                  placeholder={m.admin_model_placeholder()}
                  // Why this control replaced the list, said beside it and programmatically associated
                  // — the field is not invalid, the list is simply missing.
                  description={listingFailed ? m.admin_model_list_failed() : undefined}
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                />
              ) : (
                <Select
                  label={m.admin_ai_model()}
                  items={
                    modelsQuery.isLoading
                      ? [{ value: '', label: m.admin_model_loading() }]
                      : [
                          { value: '', label: m.admin_model_default_option() },
                          ...(unlisted
                            ? [
                                {
                                  value: model,
                                  label: `${model} ${m.admin_model_unlisted_suffix()}`,
                                },
                              ]
                            : []),
                          ...listedModels.map((entry) => ({
                            value: entry.id,
                            label: modelOptionLabel(entry),
                          })),
                          { value: CUSTOM_MODEL_OPTION, label: m.admin_model_custom_option() },
                        ]
                  }
                  value={modelsQuery.isLoading ? '' : model}
                  disabled={provider === '' || modelsQuery.isLoading}
                  onValueChange={(next) => {
                    if (next === CUSTOM_MODEL_OPTION) {
                      setCustomEntry(true)
                      return
                    }
                    setModel(next)
                  }}
                />
              )}
            </div>
            <SaveControl
              pending={setConfig.isPending}
              disabled={provider === ''}
              saved={saved}
              onSave={() => {
                setSaved(false)
                setConfig.mutate(
                  { capability, provider, model },
                  {
                    onSuccess: () => {
                      setSaved(true)
                      onChanged()
                    },
                    onError: showError,
                  },
                )
              }}
            />
          </div>
          {customEntry && !listingFailed ? (
            <button
              type="button"
              className="self-start text-sm text-text-muted underline underline-offset-2"
              onClick={() => setCustomEntry(false)}
            >
              {m.admin_model_pick_from_list()}
            </button>
          ) : null}
        </>
      )}
    </CapabilityRowFrame>
  )
}
