import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { useTransport } from '@connectrpc/connect-query'
import { useMutation } from '@tanstack/react-query'

import { restoreDeadlineDay, restoreWithdrawnAccount } from '@cosimosi/account'
import { useAuthFacade } from '@cosimosi/auth/react'
import { useErrorToast } from '@cosimosi/errors/react'
import { Button, Card, tokens } from '@cosimosi/ui'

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
    <View style={styles.root}>
      <Card style={styles.card}>
        <Text style={styles.title}>{m.restore_account_title()}</Text>
        {expired ? (
          <Text accessibilityRole="alert" style={styles.muted}>
            {m.restore_account_expired()}
          </Text>
        ) : (
          <>
            {day === null ? null : (
              <Text style={styles.muted}>{m.restore_account_deadline({ date: day })}</Text>
            )}
            <Text style={styles.muted}>{m.restore_account_description()}</Text>
            <Button onPress={() => mutation.mutate()} loading={mutation.isPending}>
              {m.restore_account_action()}
            </Button>
          </>
        )}
        <Button variant="text" color="neutral" onPress={() => facade.signOut()}>
          {m.signup_profile_sign_out()}
        </Button>
      </Card>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', flex: 1, justifyContent: 'center', padding: 24 },
  card: { gap: 16, width: '100%' },
  title: { color: tokens.color.text, fontSize: tokens.fontSize.lg, fontWeight: '500' },
  muted: { color: tokens.color['text-muted'], fontSize: tokens.fontSize.sm },
})
