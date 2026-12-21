import { Code, ConnectError, createRouterTransport } from '@connectrpc/connect'
import { AccountService, ErrorInfoSchema } from '@cosimosi/api-client'
import { toAppError } from '@cosimosi/errors/core'
import { describe, expect, it } from 'vitest'

import { readWithdrawnRefusal, restoreDeadlineDay, restoreWithdrawnAccount } from './restore.ts'

function refusal(code: Code, reason: string, metadata: Record<string, string> = {}) {
  return new ConnectError('refused', code, undefined, [
    { desc: ErrorInfoSchema, value: { reason, domain: 'platform', metadata } },
  ])
}

function restoreTransport(handler: () => unknown) {
  return createRouterTransport(({ service }) => {
    service(AccountService, {
      restoreAccount: handler as never,
    })
  })
}

describe('readWithdrawnRefusal', () => {
  it('reads the restore deadline from a withdrawn refusal', () => {
    const error = refusal(Code.PermissionDenied, 'PLATFORM_ACCOUNT_WITHDRAWN', {
      withdrawn_at: '2026-12-01T00:00:00Z',
      restore_deadline_at: '2026-12-31T00:00:00Z',
    })
    expect(readWithdrawnRefusal(error)).toEqual({ restoreDeadlineAt: '2026-12-31T00:00:00Z' })
  })

  it('yields an empty deadline when the metadata key is absent', () => {
    const error = refusal(Code.PermissionDenied, 'PLATFORM_ACCOUNT_WITHDRAWN')
    expect(readWithdrawnRefusal(error)).toEqual({ restoreDeadlineAt: '' })
  })

  it('returns null for every other failure', () => {
    expect(readWithdrawnRefusal(refusal(Code.PermissionDenied, 'ADMIN_FORBIDDEN'))).toBeNull()
    expect(readWithdrawnRefusal(new ConnectError('denied', Code.PermissionDenied))).toBeNull()
    expect(readWithdrawnRefusal(new Error('boom'))).toBeNull()
    expect(readWithdrawnRefusal(undefined)).toBeNull()
  })
})

describe('restoreWithdrawnAccount', () => {
  it('resolves restored on success', async () => {
    await expect(restoreWithdrawnAccount(restoreTransport(() => ({})))).resolves.toBe('restored')
  })

  it('resolves restored when the account is already live', async () => {
    const transport = restoreTransport(() => {
      throw refusal(Code.FailedPrecondition, 'ACCOUNT_NOT_WITHDRAWN')
    })
    await expect(restoreWithdrawnAccount(transport)).resolves.toBe('restored')
  })

  it('resolves expired when the window has closed', async () => {
    const transport = restoreTransport(() => {
      throw refusal(Code.FailedPrecondition, 'ACCOUNT_RESTORE_WINDOW_EXPIRED')
    })
    await expect(restoreWithdrawnAccount(transport)).resolves.toBe('expired')
  })

  it('rethrows any other failure unchanged', async () => {
    const transport = restoreTransport(() => {
      throw refusal(Code.Unavailable, 'PLATFORM_UNAVAILABLE')
    })
    const thrown = await restoreWithdrawnAccount(transport).catch((error: unknown) => error)
    // The router transport rebuilds the error, so compare what the caller can observe.
    expect(thrown).toBeInstanceOf(ConnectError)
    expect(toAppError(thrown)).toMatchObject({
      connectCode: Code.Unavailable,
      reason: 'PLATFORM_UNAVAILABLE',
    })
  })
})

describe('restoreDeadlineDay', () => {
  it('returns the device-local day of the instant', () => {
    const instant = '2026-12-31T23:30:00Z'
    const date = new Date(instant)
    const expected = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    expect(restoreDeadlineDay(instant)).toBe(expected)
  })

  it('returns null for an empty or unparsable value', () => {
    expect(restoreDeadlineDay('')).toBeNull()
    expect(restoreDeadlineDay('not a date')).toBeNull()
  })
})
