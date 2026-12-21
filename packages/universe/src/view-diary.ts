import { createMemoryClient, type ApiTransport } from '@cosimosi/api-client'

// What ViewDiary answers: the diary's original body, verbatim.
export type ViewDiaryResponse = Awaited<
  ReturnType<ReturnType<typeof createMemoryClient>['viewDiary']>
>

// The diary whose original body the diarist chose to read (DIARY-29): the target diary and the client
// operation id (idempotency). No price: the server quotes and charges the read through the SpendGate.
export interface ViewDiaryInput {
  readonly diaryId: string
  readonly operationId: string
}

// The single synchronous ViewDiary call: receipt check, spend and body read commit atomically
// server-side, so the cost display fronts it (the quote) but never calls it. A response-loss retry
// with the same operation id re-reads the immutable diary without a second debit.
export async function requestViewDiary(
  transport: ApiTransport,
  input: ViewDiaryInput,
): Promise<ViewDiaryResponse> {
  return createMemoryClient(transport).viewDiary({
    diaryId: input.diaryId,
    operationId: input.operationId,
  })
}
