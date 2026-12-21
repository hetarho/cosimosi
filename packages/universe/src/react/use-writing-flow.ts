import { useCallback, useEffect, useRef, useState } from 'react'
import { useTransport } from '@connectrpc/connect-query'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createGetUniverseQueryKey,
  createGetUniverseQueryOptions,
  createSyncStatusQueryOptions,
} from '@cosimosi/api-client'
import { requestSplitDiary, requestReviseSplit } from '@cosimosi/memory'
import { useMachine } from '@cosimosi/state-machine/react'
import { advanceAnnouncementFromLaunch } from '../advance-interval.ts'
import { useAdvanceAnnouncementStore } from '../advance-announcement-store.ts'
import {
  insertLaunchedMemories,
  isPastDated,
  requestLaunchStars,
  skipsUnwrittenDates,
} from '../launch-stars.ts'
import { writingFlowMachine, type WritingFlowStatus } from '../writing-flow.machine.ts'
import { useDiaryDraftStore } from '../diary-draft-store.ts'
import { useProposalStore } from '../proposal-store.ts'
import { useLaunchedNeuronsStore } from '../launched-neurons-store.ts'
import { useCompletionScope } from './use-completion-scope.ts'

// Fallback seed only, for a pending or failed SyncStatus read: the server's profile-zone today is
// the authority ([W5][T12]); the launch refusal of a future date stays the enforcement ([T13]).
const todayIso = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

// The writing flow's three server calls. Tests inject them; hosts use the ambient transport's RPCs.
export interface WritingFlowRequests {
  split: typeof requestSplitDiary
  revise: typeof requestReviseSplit
  launch: typeof requestLaunchStars
}

const rpcWritingRequests: WritingFlowRequests = {
  split: requestSplitDiary,
  revise: requestReviseSplit,
  launch: requestLaunchStars,
}

export function useWritingFlowController({
  onError: showError,
  requests = rpcWritingRequests,
}: {
  onError(error: unknown): void
  requests?: WritingFlowRequests
}) {
  const [snapshot, send, actor] = useMachine(writingFlowMachine)
  const status = snapshot.value as WritingFlowStatus

  const capture = useCompletionScope()
  const generation = useRef(0)
  const captureIntent = useCallback(() => {
    const current = capture()
    const intent = generation.current
    return () => current() && intent === generation.current
  }, [capture])
  const transport = useTransport()
  const queryClient = useQueryClient()
  // Shares the canvas's GetUniverse cache (same key → no extra fetch); only universe time is read,
  // to *predict* a past-dated launch and warn before the button is pressed. This is a pre-launch
  // prediction, not the authority — the server returns the real outcome on `pastDated`. A
  // loading/errored read leaves it null → treated as not-past.
  const universeQuery = useQuery(createGetUniverseQueryOptions(transport))
  const universeTime =
    universeQuery.data && universeQuery.data.universeTime !== ''
      ? universeQuery.data.universeTime
      : null

  // The profile zone's today comes from the server, never from a client zone conversion ([T11]);
  // it shares the recall flow's SyncStatus cache entry (that flow forwards a failed read, so this
  // one stays silent). Empty or failed ⇒ null ⇒ the device-local day seeds and caps the date.
  const syncStatusQuery = useQuery(createSyncStatusQueryOptions(transport))
  const serverToday = syncStatusQuery.data?.today || null
  const maxDiaryDate = serverToday ?? todayIso()

  const body = useDiaryDraftStore((state) => state.body)
  const diaryDate = useDiaryDraftStore((state) => state.diaryDate)
  const resetDraft = useDiaryDraftStore((state) => state.reset)
  const setDiaryDate = useDiaryDraftStore((state) => state.setDiaryDate)
  // The day the draft was last seeded with: tells "the writer has not changed the date" apart.
  const seededDay = useRef('')
  // Only a full ISO date can be "after": anything else is the server's MEMORY_DIARY_DATE_INVALID.
  const dateAfterMax = /^\d{4}-\d{2}-\d{2}$/.test(diaryDate) && diaryDate > maxDiaryDate

  const proposal = useProposalStore((state) => state.memories)
  const setFromResponse = useProposalStore((state) => state.setFromResponse)
  const rename = useProposalStore((state) => state.rename)
  const setMood = useProposalStore((state) => state.setMood)
  const setSourceText = useProposalStore((state) => state.setSourceText)
  const merge = useProposalStore((state) => state.merge)
  const splitMemory = useProposalStore((state) => state.split)
  const resetProposal = useProposalStore((state) => state.reset)

  const announce = useLaunchedNeuronsStore((state) => state.announce)
  const announceAdvance = useAdvanceAnnouncementStore((state) => state.announce)

  // The one-shot "discard what you wrote?" question: local, like WRITE-9's confirming step.
  const [discardAsked, setDiscardAsked] = useState(false)

  const seedDraft = useCallback(() => {
    seededDay.current = maxDiaryDate
    resetDraft(maxDiaryDate)
  }, [maxDiaryDate, resetDraft])

  const open = useCallback(() => {
    generation.current += 1
    setDiscardAsked(false)
    seedDraft()
    resetProposal()
    send({ type: 'OPEN' })
    // A session opened after midnight must not seed yesterday: refresh a stale read; the effect
    // below moves an untouched date when the new day arrives.
    queryClient.fetchQuery(createSyncStatusQueryOptions(transport)).catch(() => undefined)
  }, [seedDraft, resetProposal, send, queryClient, transport])

  const close = useCallback(() => {
    generation.current += 1
    setDiscardAsked(false)
    send({ type: 'CLOSE' })
    resetProposal()
  }, [resetProposal, send])

  const hasUnsavedWork = body.trim().length > 0 || proposal.length > 0
  const requestClose = useCallback(() => {
    if (hasUnsavedWork) setDiscardAsked(true)
    else close()
  }, [hasUnsavedWork, close])
  const confirmDiscard = close
  const keepWriting = useCallback(() => setDiscardAsked(false), [])

  // The server's day arrived while the writer is still on the seeded date: follow it. A date the
  // writer changed is never overwritten.
  useEffect(() => {
    if (status !== 'writing' || serverToday === null) return
    if (serverToday === seededDay.current || diaryDate !== seededDay.current) return
    seededDay.current = serverToday
    setDiaryDate(serverToday)
  }, [status, serverToday, diaryDate, setDiaryDate])

  const runSplit = useCallback(() => {
    if (actor.getSnapshot().value !== 'writing') return
    if (dateAfterMax) return
    const isCurrent = captureIntent()
    send({ type: 'SPLIT' })
    requests
      .split(transport, { body, diaryDate })
      .then((response) => {
        if (!isCurrent()) return
        setFromResponse(response)
        send({ type: 'SPLIT_OK' })
      })
      .catch((caught) => {
        if (!isCurrent()) return
        showError(caught)
        send({ type: 'SPLIT_ERR', error: 'split' })
      })
  }, [
    requests,
    transport,
    body,
    diaryDate,
    dateAfterMax,
    setFromResponse,
    showError,
    send,
    actor,
    captureIntent,
  ])

  const runRevise = useCallback(
    (instruction: string) => {
      if (actor.getSnapshot().value !== 'reviewing') return
      const isCurrent = captureIntent()
      send({ type: 'REVISE' })
      requests
        .revise(transport, { body, diaryDate, previous: proposal, instruction })
        .then((response) => {
          if (!isCurrent()) return
          setFromResponse(response)
          send({ type: 'REVISE_OK' })
        })
        .catch((caught) => {
          if (!isCurrent()) return
          showError(caught)
          send({ type: 'REVISE_ERR', error: 'revise' })
        })
    },
    [
      requests,
      transport,
      body,
      diaryDate,
      proposal,
      setFromResponse,
      showError,
      send,
      actor,
      captureIntent,
    ],
  )

  const runLaunch = useCallback(() => {
    if (actor.getSnapshot().value !== 'reviewing') return
    const isCurrent = captureIntent()
    send({ type: 'LAUNCH' })
    const memories = proposal
    requests
      .launch(transport, { body, diaryDate, memories })
      .then((response) => {
        if (!isCurrent()) return
        // The server's monotonic guard is authoritative: a past-dated launch saves the diary
        // but creates no memory, so no star appears ([T1][I10]). Gate the optimistic insert on
        // its `pastDated` flag rather than inferring it from an empty id list.
        if (!response.pastDated) {
          insertLaunchedMemories(memories, response.memoryIds, diaryDate, response.diaryId)
          // The reveal rides the clock ([T2] case 1: accelerate → then the star appears): a
          // clock-advancing launch hands the interval + awaken ids to the acceleration seam and
          // the overlay releases them when the transition completes. Presentation only — the
          // insert above and the invalidate below stay immediate. No advance (same-day launch)
          // keeps the immediate awaken.
          const advance = advanceAnnouncementFromLaunch(response)
          if (advance) announceAdvance(advance)
          else announce(response.newNeuronIds)
        }
        queryClient
          .invalidateQueries({ queryKey: createGetUniverseQueryKey(transport) })
          .catch(() => undefined)
        send({ type: 'LAUNCH_OK' })
      })
      .catch((caught) => {
        if (!isCurrent()) return
        showError(caught)
        send({ type: 'LAUNCH_ERR', error: 'launch' })
      })
  }, [
    requests,
    transport,
    body,
    diaryDate,
    proposal,
    announce,
    announceAdvance,
    queryClient,
    showError,
    send,
    actor,
    captureIntent,
  ])

  const editThen = useCallback(
    (apply: () => void) => {
      apply()
      send({ type: 'EDIT' })
    },
    [send],
  )

  // On done, reconcile: close the sheet and clear the session draft/proposal. The optimistic star
  // already lives in the episodic-memory store; the GetUniverse refetch fills its real detail.
  useEffect(() => {
    if (status !== 'done') return
    resetProposal()
    seedDraft()
    send({ type: 'RESET' })
  }, [status, resetProposal, seedDraft, send])

  // The question belongs to a live session: it is gone once the phase is idle or done, including a
  // launch that lands while it is up.
  const discardPending = discardAsked && status !== 'idle' && status !== 'done'
  const busy = status === 'splitting' || status === 'revising' || status === 'launching'
  return {
    status,
    errorKind: snapshot.context.error,
    body,
    proposal,
    open,
    close,
    requestClose,
    confirmDiscard,
    keepWriting,
    discardPending,
    runSplit,
    runRevise,
    runLaunch,
    editThen,
    rename,
    setMood,
    setSourceText,
    merge,
    splitMemory,
    busy,
    back: () => send({ type: 'BACK' }),
    pastDated: isPastDated(diaryDate, universeTime),
    skipsDates: skipsUnwrittenDates(diaryDate, universeTime),
    maxDiaryDate,
    dateAfterMax,
  }
}
