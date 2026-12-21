import { assign, setup } from 'xstate'
import type { PaidActionAttempt } from './paid-action-session.ts'

// locked shows the read action; quoting shows the cost display; reading is the in-flight paid read
// (the entry cannot be dismissed); opened means the body was paid for; failed is an ambiguous failure,
// whose retry replays the same attempt (DIARY-29).
export type DiaryReaderPhase = 'locked' | 'quoting' | 'reading' | 'opened' | 'failed'

export interface DiaryReaderContext {
  attempt: PaidActionAttempt | null
}

export type DiaryReaderEvent =
  | { type: 'START'; attempt: PaidActionAttempt }
  | { type: 'BEGIN' }
  | { type: 'CANCEL' }
  | { type: 'PROCEED' }
  | { type: 'OPENED' }
  | { type: 'AMBIGUOUS' }
  | { type: 'REFUSED'; attempt: PaidActionAttempt }

// One owner for an entry's read phase and its paid intent. START locks the entry under a fresh
// attempt; cancel keeps the attempt, an ambiguous failure keeps it so the retry replays the receipt,
// and a known refusal re-quotes under the fresh attempt the next spend will use (TWINK-34).
export const diaryReaderMachine = setup({
  types: { events: {} as DiaryReaderEvent, context: {} as DiaryReaderContext },
  actions: {
    start: assign(({ event }) => (event.type === 'START' ? { attempt: event.attempt } : {})),
  },
}).createMachine({
  id: 'diaryReader',
  initial: 'locked',
  context: { attempt: null },
  on: { START: { target: '.locked', actions: 'start' } },
  states: {
    locked: { on: { BEGIN: 'quoting' } },
    quoting: { on: { PROCEED: 'reading', CANCEL: 'locked' } },
    reading: {
      on: {
        OPENED: 'opened',
        AMBIGUOUS: 'failed',
        REFUSED: {
          target: 'quoting',
          actions: assign(({ event }) => ({ attempt: event.attempt })),
        },
      },
    },
    opened: {},
    failed: { on: { PROCEED: 'reading', CANCEL: 'locked' } },
  },
})
