import { useState } from 'react'

import { useTransport } from '@connectrpc/connect-query'
import { useQuery } from '@tanstack/react-query'

import {
  AICapability,
  createGetAIConfigQueryOptions,
  createListProviderKeysQueryOptions,
  type ProviderKey,
} from '@cosimosi/api-client'
import { Badge, Button, TextField } from '@cosimosi/ui'

import { useErrorToast } from '@cosimosi/errors/react'
import { m } from '../../../shared/i18n/index.ts'
import { useClearProviderKey, useSetProviderKey } from '../api/ai-config-mutations.ts'
import { capableProviders, fixedProvider, modelPolicyFor } from '../model/model-policy.ts'
import { AdvisoryCapabilityRow } from './AdvisoryCapabilityRow.tsx'
import { CuratedCapabilityRow } from './CuratedCapabilityRow.tsx'
// Provider API keys are managed once per provider (not per capability). Each capability then selects
// among the keyed providers. The key input is WRITE-ONLY — only "set/unset" + a masked hint shows.
export function ProviderKeysSection() {
  const transport = useTransport()
  const query = useQuery(createListProviderKeysQueryOptions(transport))

  if (query.isPending) {
    return <p className="text-sm text-text-muted">{m.admin_loading()}</p>
  }
  if (query.isError) {
    return <p className="text-sm text-danger">{m.admin_load_error()}</p>
  }
  const providers = query.data?.providers ?? []
  if (providers.length === 0) {
    return <p className="text-sm text-text-muted">{m.admin_provider_empty()}</p>
  }
  return (
    <div className="flex flex-col gap-4">
      {providers.map((provider) => (
        <ProviderKeyRow
          key={provider.provider}
          provider={provider}
          onChanged={() => {
            void query.refetch()
          }}
        />
      ))}
    </div>
  )
}

function ProviderKeyRow({ provider, onChanged }: { provider: ProviderKey; onChanged: () => void }) {
  const showError = useErrorToast()
  const [apiKey, setApiKey] = useState('')
  const setKey = useSetProviderKey()
  const clearKey = useClearProviderKey()
  const busy = setKey.isPending || clearKey.isPending
  const settled = {
    onSuccess: () => {
      setApiKey('')
      onChanged()
    },
    onError: showError,
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-text">{provider.provider}</span>
          {provider.supportsLlm ? (
            <Badge variant={provider.implementedLlm ? 'primary' : 'neutral'}>
              {m.admin_ai_capability_llm()}
              {provider.implementedLlm ? '' : ` · ${m.admin_provider_unimplemented()}`}
            </Badge>
          ) : null}
          {provider.supportsEmbedding ? (
            <Badge variant={provider.implementedEmbedding ? 'primary' : 'neutral'}>
              {m.admin_ai_capability_embedding()}
              {provider.implementedEmbedding ? '' : ` · ${m.admin_provider_unimplemented()}`}
            </Badge>
          ) : null}
        </div>
        <Badge variant={provider.keySet ? 'success' : 'neutral'}>
          {provider.keySet ? `${m.admin_ai_key_set()} ${provider.keyHint}` : m.admin_ai_key_unset()}
        </Badge>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <TextField
            label={m.admin_ai_key()}
            type="password"
            autoComplete="off"
            placeholder={m.admin_provider_key_placeholder()}
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
          />
        </div>
        <Button
          color="primary"
          size="sm"
          loading={busy}
          disabled={apiKey.trim() === ''}
          onClick={() => setKey.mutate({ provider: provider.provider, apiKey }, settled)}
        >
          {m.admin_ai_save()}
        </Button>
        <Button
          variant="outlined"
          color="danger"
          size="sm"
          disabled={busy || (!provider.keySet && apiKey === '')}
          onClick={() => {
            // Reset: if a key is stored, remove it (encrypted row deleted); otherwise just clear the
            // untyped input. Either way the row returns to "no key".
            if (provider.keySet) {
              clearKey.mutate({ provider: provider.provider }, settled)
            } else {
              setApiKey('')
            }
          }}
        >
          {m.admin_provider_clear()}
        </Button>
      </div>
    </div>
  )
}

// Each capability selects a provider among those with a key that support + implement it, plus a
// model, under its own model policy (AI-40): the curated row offers only the server's listing, the
// advisory row treats it as input help. No key here — keys live in the provider-keys tab.
export function ModelSelectSection() {
  const transport = useTransport()
  const keysQuery = useQuery(createListProviderKeysQueryOptions(transport))
  const configQuery = useQuery(createGetAIConfigQueryOptions(transport))

  if (keysQuery.isPending || configQuery.isPending) {
    return <p className="text-sm text-text-muted">{m.admin_loading()}</p>
  }
  if (keysQuery.isError || configQuery.isError) {
    return <p className="text-sm text-danger">{m.admin_load_error()}</p>
  }
  const providers = keysQuery.data?.providers ?? []
  const selections = configQuery.data?.selections ?? []
  const rows = [
    { capability: AICapability.AI_CAPABILITY_LLM, label: m.admin_ai_capability_llm() },
    { capability: AICapability.AI_CAPABILITY_EMBEDDING, label: m.admin_ai_capability_embedding() },
  ]

  return (
    <div className="flex flex-col gap-4">
      {rows.map(({ capability, label }) => {
        const keyed = capableProviders(capability, providers).filter((p) => p.keySet)
        const selection = selections.find((entry) => entry.capability === capability)
        const onChanged = () => void configQuery.refetch()
        return modelPolicyFor(capability) === 'curated' ? (
          <CuratedCapabilityRow
            key={capability}
            capability={capability}
            label={label}
            fixed={fixedProvider(capability, providers)}
            providers={keyed}
            selection={selection}
            onChanged={onChanged}
          />
        ) : (
          <AdvisoryCapabilityRow
            key={capability}
            capability={capability}
            label={label}
            providers={keyed}
            selection={selection}
            onChanged={onChanged}
          />
        )
      })}
    </div>
  )
}
