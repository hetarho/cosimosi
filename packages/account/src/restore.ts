import { type ApiTransport, createAccountClient } from '@cosimosi/api-client'
import { ERROR_REASONS, isReason, toAppError } from '@cosimosi/errors/core'

export interface WithdrawnRefusal {
  // RFC3339 instant the restore window closes; '' when the refusal carried none.
  restoreDeadlineAt: string
}

export type AccountRestoreOutcome = 'restored' | 'expired'

// The reason code alone decides: never the message text, never the Connect code.
export function readWithdrawnRefusal(error: unknown): WithdrawnRefusal | null {
  if (!isReason(error, ERROR_REASONS.platformAccountWithdrawn)) return null
  return { restoreDeadlineAt: toAppError(error).metadata.restore_deadline_at ?? '' }
}

export async function restoreWithdrawnAccount(
  transport: ApiTransport,
): Promise<AccountRestoreOutcome> {
  try {
    await createAccountClient(transport).restoreAccount({})
    return 'restored'
  } catch (error) {
    // Already live, for example restored on another device: the gate continues as usual.
    if (isReason(error, ERROR_REASONS.accountNotWithdrawn)) return 'restored'
    if (isReason(error, ERROR_REASONS.accountRestoreWindowExpired)) return 'expired'
    throw error
  }
}

// Device-local calendar day. A withdrawn session cannot read its profile zone, and React Native
// may lack time-zone Intl, so this uses plain Date parts.
export function restoreDeadlineDay(restoreDeadlineAt: string): string | null {
  const time = Date.parse(restoreDeadlineAt)
  if (Number.isNaN(time)) return null
  const date = new Date(time)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}
