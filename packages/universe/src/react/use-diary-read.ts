import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useTransport } from '@connectrpc/connect-query'
import { useMachine } from '@cosimosi/state-machine/react'
import { diaryReaderMachine, type DiaryReaderPhase } from '../diary-reader.machine.ts'
import { useOpenedDiaryBodyStore } from '../opened-diary-body-store.ts'
import { classifyPaidActionError, createPaidActionSession } from '../paid-action-session.ts'
import { requestViewDiary, type ViewDiaryInput, type ViewDiaryResponse } from '../view-diary.ts'
import { useCompletionScope } from './use-completion-scope.ts'

export interface DiaryReadPorts {
  diaryId: string
  onError(error: unknown): void
  invalidateBalance(): void
  // The paid read itself; defaults to the ViewDiary RPC on the ambient transport. Tests inject it.
  request?(input: ViewDiaryInput): Promise<ViewDiaryResponse>
}

// useDiaryReadController is the paid read of one diary's original body (DIARY-29): the entry stays
// locked until the diarist begins the read, the cost display quotes it, and only its proceed fires
// ViewDiary. The body read is kept for the rest of the reader visit, so reopening the entry shows it
// with no second read. The read carries a client operation id: an ambiguous failure retries under the
// same id so the server replays the receipt, and a known refusal re-quotes under a fresh one.
export function useDiaryReadController(ports: DiaryReadPorts) {
  const { diaryId } = ports
  const [snapshot, send, actor] = useMachine(diaryReaderMachine)
  const body = useOpenedDiaryBodyStore((state) => state.byId[diaryId] ?? null)
  const phase: DiaryReaderPhase = body !== null ? 'opened' : (snapshot.value as DiaryReaderPhase)
  const paidSession = useMemo(() => createPaidActionSession(), [])
  const capture = useCompletionScope()
  const transport = useTransport()
  // The ports change identity with every host render; the read takes them at call time.
  const latest = useRef({ ports, transport })
  useLayoutEffect(() => {
    latest.current = { ports, transport }
  })

  // One operation id per read intent, keyed on the diary. A retarget relocks the entry and invalidates
  // the previous attempt, so it can never replay the previous diary's receipt.
  useEffect(() => {
    const attempt = paidSession.begin(diaryId)
    send({ type: 'START', attempt })
    return () => paidSession.invalidate(attempt)
  }, [paidSession, diaryId, send])

  const proceed = useCallback(async () => {
    const { attempt } = actor.getSnapshot().context
    const state = actor.getSnapshot().value
    if (!attempt || (state !== 'quoting' && state !== 'failed')) return
    if (!paidSession.start(attempt)) return
    const isCurrent = capture()
    const isActive = () => isCurrent() && paidSession.isActive(attempt)
    const { ports: current, transport: activeTransport } = latest.current
    const request =
      current.request ?? ((input: ViewDiaryInput) => requestViewDiary(activeTransport, input))

    send({ type: 'PROCEED' })
    try {
      const response = await request({
        diaryId: attempt.targetKey,
        operationId: attempt.operationId,
      })
      if (!isActive()) return
      useOpenedDiaryBodyStore.getState().open(attempt.targetKey, response.body)
      current.invalidateBalance()
      send({ type: 'OPENED' })
    } catch (error) {
      if (!isActive()) return
      // A refused paid action can still have moved the balance, so it is refreshed on both paths.
      current.invalidateBalance()
      current.onError(error)
      // A known refusal committed nothing: the next attempt is a fresh spend, re-quoted, and the
      // re-quoted cost display shows a shortfall with its way to the earn guide. An ambiguous failure
      // may have committed: the retry keeps the id so the server replays the receipt.
      if (classifyPaidActionError(error) === 'known-refusal') {
        paidSession.finish(attempt)
        send({ type: 'REFUSED', attempt: paidSession.begin(attempt.targetKey) })
        return
      }
      send({ type: 'AMBIGUOUS' })
    } finally {
      paidSession.finish(attempt)
    }
  }, [actor, paidSession, capture, send])

  const begin = useCallback(() => send({ type: 'BEGIN' }), [send])
  const cancel = useCallback(() => send({ type: 'CANCEL' }), [send])
  // Only an ambiguous failure reaches `failed`, so its retry replays the same operation id.
  const retry = useCallback(() => {
    if (actor.getSnapshot().value === 'failed') void proceed()
  }, [actor, proceed])

  return {
    phase,
    body,
    busy: phase === 'reading',
    failed: phase === 'failed',
    begin,
    proceed,
    cancel,
    retry,
  }
}
