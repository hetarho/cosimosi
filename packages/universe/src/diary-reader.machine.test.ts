import { createActor } from 'xstate'
import { describe, expect, it } from 'vitest'

import { diaryReaderMachine } from './diary-reader.machine.ts'
import type { PaidActionAttempt } from './paid-action-session.ts'

const attempt = (operationId: string): PaidActionAttempt => ({
  operationId,
  targetKey: 'diary-1',
  epoch: 1,
})

function started() {
  const reader = createActor(diaryReaderMachine).start()
  reader.send({ type: 'START', attempt: attempt('op-1') })
  return reader
}

describe('diaryReaderMachine', () => {
  it('reads only after the cost display proceeds', () => {
    const reader = started()
    expect(reader.getSnapshot().value).toBe('locked')
    reader.send({ type: 'PROCEED' })
    expect(reader.getSnapshot().value).toBe('locked')
    reader.send({ type: 'BEGIN' })
    expect(reader.getSnapshot().value).toBe('quoting')
    reader.send({ type: 'PROCEED' })
    expect(reader.getSnapshot().value).toBe('reading')
    reader.send({ type: 'OPENED' })
    expect(reader.getSnapshot().value).toBe('opened')
  })

  it('cancel relocks the entry and keeps the attempt', () => {
    const reader = started()
    reader.send({ type: 'BEGIN' })
    reader.send({ type: 'CANCEL' })
    expect(reader.getSnapshot().value).toBe('locked')
    expect(reader.getSnapshot().context.attempt?.operationId).toBe('op-1')
  })

  it('an ambiguous failure keeps the attempt for the retry; cancel or proceed leave it', () => {
    const reader = started()
    reader.send({ type: 'BEGIN' })
    reader.send({ type: 'PROCEED' })
    reader.send({ type: 'AMBIGUOUS' })
    expect(reader.getSnapshot().value).toBe('failed')
    reader.send({ type: 'PROCEED' })
    expect(reader.getSnapshot().value).toBe('reading')
    expect(reader.getSnapshot().context.attempt?.operationId).toBe('op-1')
    reader.send({ type: 'AMBIGUOUS' })
    reader.send({ type: 'CANCEL' })
    expect(reader.getSnapshot().value).toBe('locked')
  })

  it('a known refusal re-quotes under the fresh attempt', () => {
    const reader = started()
    reader.send({ type: 'BEGIN' })
    reader.send({ type: 'PROCEED' })
    reader.send({ type: 'REFUSED', attempt: attempt('op-2') })
    expect(reader.getSnapshot().value).toBe('quoting')
    expect(reader.getSnapshot().context.attempt?.operationId).toBe('op-2')
  })

  it('the in-flight read ignores cancel', () => {
    const reader = started()
    reader.send({ type: 'BEGIN' })
    reader.send({ type: 'PROCEED' })
    reader.send({ type: 'CANCEL' })
    expect(reader.getSnapshot().value).toBe('reading')
  })
})
