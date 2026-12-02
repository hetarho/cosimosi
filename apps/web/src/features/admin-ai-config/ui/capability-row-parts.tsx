import type { ReactNode } from 'react'

import type { ProviderKey } from '@cosimosi/api-client'
import { Badge, Button, Select } from '@cosimosi/ui'

import { m } from '../../../shared/i18n/index.ts'

// The pieces both capability rows share, whatever their model policy: the frame with the selection's
// source, the provider choice and the save control.

export interface CapabilitySelectionView {
  provider: string
  model: string
  source: string
}

export function CapabilityRowFrame({
  label,
  source,
  children,
}: {
  label: string
  source?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-text">{label}</span>
        <Badge variant="neutral">
          {m.admin_ai_source()}: {sourceLabel(source)}
        </Badge>
      </div>
      {children}
    </div>
  )
}

export function ProviderSelect({
  label,
  providers,
  value,
  onValueChange,
}: {
  label: string
  providers: ProviderKey[]
  value: string
  onValueChange: (next: string) => void
}) {
  return (
    <Select
      ariaLabel={label}
      items={[
        { value: '', label: m.admin_model_provider_placeholder() },
        ...providers.map((p) => ({ value: p.provider, label: p.provider })),
      ]}
      value={value}
      onValueChange={onValueChange}
    />
  )
}

export function SaveControl({
  disabled,
  pending,
  saved,
  onSave,
}: {
  disabled: boolean
  pending: boolean
  saved: boolean
  onSave: () => void
}) {
  return (
    <>
      <Button color="primary" size="sm" loading={pending} disabled={disabled} onClick={onSave}>
        {m.admin_ai_save()}
      </Button>
      {saved ? <span className="text-sm text-text-muted">{m.admin_ai_saved()}</span> : null}
    </>
  )
}

// The server's source enum ('db' | 'env' | 'unset') rendered through the i18n seam; anything
// unexpected reads as unset rather than leaking a raw enum value.
function sourceLabel(source: string | undefined): string {
  switch (source) {
    case 'db':
      return m.admin_ai_source_db()
    case 'env':
      return m.admin_ai_source_env()
    default:
      return m.admin_ai_source_unset()
  }
}
