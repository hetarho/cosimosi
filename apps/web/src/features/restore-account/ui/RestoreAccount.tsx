import { useState } from 'react'

import { useTransport } from '@connectrpc/connect-query'
import { useMutation } from '@tanstack/react-query'

import { restoreDeadlineDay, restoreWithdrawnAccount } from '@cosimosi/account'
import { useAuthFacade } from '@cosimosi/auth/react'
import { useErrorToast } from '@cosimosi/errors/react'
import { Button, Card } from '@cosimosi/ui'

import { m } from '../../../shared/i18n/index.ts'

export function RestoreAccount({
  restoreDeadlineAt,
  onRestored,
}: {
  restoreDeadlineAt: string
  onRestored: () => Promise<unknown>
}) {
  const transport = useTransport()
  const facade = useAuthFacade()
  const showError = useErrorToast()
  const [expired, setExpired] = useState(false)
  const mutation = useMutation({
    gcTime: 0,
    mutationFn: async () => {
      const outcome = await restoreWithdrawnAccount(transport)
      if (outcome === 'expired') setExpired(true)
      // Awaited here so `loading` spans the profile re-read.
      else await onRestored()
    },
    onError: showError,
  })
  const day = restoreDeadlineDay(restoreDeadlineAt)

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg p-6 text-text">
      <Card className="flex w-full max-w-sm flex-col gap-4">
        <h1 className="text-lg font-medium text-text">{m.restore_account_title()}</h1>
        {expired ? (
          <p role="alert" className="text-sm text-text-muted">
            {m.restore_account_expired()}
          </p>
        ) : (
          <>
            {day === null ? null : (
              <p className="text-sm text-text-muted">{m.restore_account_deadline({ date: day })}</p>
            )}
            <p className="text-sm text-text-muted">{m.restore_account_description()}</p>
            <Button onClick={() => mutation.mutate()} loading={mutation.isPending}>
              {m.restore_account_action()}
            </Button>
          </>
        )}
        <Button variant="text" color="neutral" onClick={() => facade.signOut()}>
          {m.signup_profile_sign_out()}
        </Button>
      </Card>
    </main>
  )
}
