import { create, equals, type MessageInitShape } from '@bufbuild/protobuf'
import {
  createClient,
  createRouterTransport,
  type Client,
  type Transport,
} from '@connectrpc/connect'
import {
  createConnectQueryKey,
  createInfiniteQueryOptions,
  createQueryOptions,
} from '@connectrpc/connect-query-core'

import {
  GetUniverseResponseSchema,
  ListReleasesResponseSchema,
  ReleaseSummarySchema,
  MemoryService,
  type GetUniverseResponse as GetUniverseResponseMessage,
  type ListReleasesResponse,
  type ReleaseResponse,
  type ReleaseSummary,
} from './gen/cosimosi/memory/v1/memory_pb.ts'

export { MemoryService } from './gen/cosimosi/memory/v1/memory_pb.ts'
export { DiarySort, ExportFormat } from './gen/cosimosi/memory/v1/memory_pb.ts'
export type {
  ConfirmedMemory,
  DiaryDayDto,
  DiaryDayMoodDto,
  DiaryDto,
  DiarySplitRef,
  EmotionDto,
  EpisodicMemoryDto,
  ExportRequest,
  ExportResponse,
  GetDiariesRequest,
  GetDiariesResponse,
  GetDiaryCalendarRequest,
  GetDiaryCalendarResponse,
  GetUniverseRequest,
  GetUniverseResponse,
  HeavyState,
  LaunchStarsRequest,
  LaunchStarsResponse,
  LetGoRequest,
  LetGoResponse,
  ListReleasesRequest,
  ListReleasesResponse,
  NeuronActivationDto,
  NeuronDto,
  ProposedMemory,
  ProposedNeuron,
  RecallDiaryStarsRequest,
  RecallDiaryStarsResponse,
  RecallRequest,
  RecallResponse,
  ReleaseRequest,
  ReleaseResponse,
  ReleaseSummary,
  RestoreRequest,
  RestoreResponse,
  ReviseSplitRequest,
  SealCandidate,
  SplitDiaryRequest,
  SplitDiaryResponse,
  SuggestLetGoRequest,
  SuggestLetGoResponse,
  SynapseDto,
  SyncStatusRequest,
  SyncStatusResponse,
  ViewSemanticRequest,
  ViewSemanticResponse,
} from './gen/cosimosi/memory/v1/memory_pb.ts'

export type GetDiariesInput = MessageInitShape<typeof MemoryService.method.getDiaries.input>
export type GetDiaryCalendarInput = MessageInitShape<
  typeof MemoryService.method.getDiaryCalendar.input
>

export function createMemoryClient(transport: Transport): Client<typeof MemoryService> {
  return createClient(MemoryService, transport)
}

export function createMemoryMockTransport(
  getUniverse: () => MessageInitShape<typeof GetUniverseResponseSchema>,
): Transport {
  return createRouterTransport(({ service }) => {
    service(MemoryService, {
      getUniverse() {
        return getUniverse()
      },
    })
  })
}

export function createMemoryServiceQueryKey(transport?: Transport) {
  return createConnectQueryKey({
    schema: MemoryService,
    transport,
    cardinality: undefined,
  })
}

export function createGetUniverseQueryKey(transport?: Transport) {
  return createConnectQueryKey({
    schema: MemoryService.method.getUniverse,
    input: {},
    transport,
    cardinality: 'finite',
  })
}

export function createGetUniverseQueryOptions(transport: Transport) {
  return {
    ...createQueryOptions(MemoryService.method.getUniverse, {}, { transport }),
    // A refocus asks `GetUniverseRevision` first and refetches only when it moved (CLIENT-39): the
    // snapshot grows with the account, the revision read does not.
    refetchOnWindowFocus: false,
    // The whole scene invalidates off this response's identity — the domain mapping, the projected
    // graph, the sim worker, the sky material, every instance buffer. protobuf-es allocates a fresh
    // `Message` per response, so without this the cheapest event in the system (a refocus refetch
    // that changed nothing) rebuilds all of it. Query's default structural sharing cannot help:
    // it walks plain JSON and leaves `Message` class instances alone.
    // The revision is compared first: it advances in every graph-mutating transaction (MEM-21), so
    // two responses that disagree on it cannot be equal and the deep walk is skipped.
    structuralSharing: (previous: unknown, next: unknown) =>
      previous !== undefined &&
      (previous as GetUniverseResponseMessage).universeRevision ===
        (next as GetUniverseResponseMessage).universeRevision &&
      equals(
        GetUniverseResponseSchema,
        previous as GetUniverseResponseMessage,
        next as GetUniverseResponseMessage,
      )
        ? previous
        : next,
  }
}

// The universe's freshness counter alone (MEM-21): 0 until the first graph write.
export async function readUniverseRevision(transport: Transport): Promise<bigint> {
  const response = await createMemoryClient(transport).getUniverseRevision({})
  return response.universeRevision
}

// The server-authoritative sync-status read ([R1a]): the client drives the sync-consent decision
// from `needsSync` here, never a local Date. Free/GET-eligible, so it caches like the other reads;
// a recall/diary-recall that advances the clock invalidates it alongside GetUniverse.
export function createSyncStatusQueryOptions(transport: Transport) {
  return createQueryOptions(MemoryService.method.syncStatus, {}, { transport })
}

export function createGetDiariesQueryKey(transport?: Transport) {
  return createConnectQueryKey({
    schema: MemoryService.method.getDiaries,
    input: {},
    transport,
    cardinality: 'finite',
  })
}

export function createGetDiariesQueryOptions(
  input: MessageInitShape<typeof MemoryService.method.getDiaries.input>,
  transport: Transport,
) {
  return createQueryOptions(MemoryService.method.getDiaries, input, { transport })
}

// The request input is part of the key, while page_token is replaced by each keyset page cursor.
export function createGetDiariesInfiniteQueryOptions(transport: Transport, input: GetDiariesInput) {
  return createInfiniteQueryOptions(
    MemoryService.method.getDiaries,
    { ...input, pageToken: '' },
    {
      transport,
      pageParamKey: 'pageToken',
      getNextPageParam: (lastPage) =>
        lastPage.nextPageToken === '' ? undefined : lastPage.nextPageToken,
    },
  )
}

// Omitting input makes this a partial key for every search/filter/sort variant. The finite
// GetDiaries key still does NOT match because its cardinality differs.
export function createGetDiariesInfiniteQueryKey(transport: Transport) {
  return createConnectQueryKey({
    schema: MemoryService.method.getDiaries,
    transport,
    cardinality: 'infinite',
  })
}

// The caller's releases still inside their restore window ([DEL-27]). Free and NO_SIDE_EFFECTS; the
// request carries nothing, so the key is the method's alone.
export function createListReleasesQueryKey(transport?: Transport) {
  return createConnectQueryKey({
    schema: MemoryService.method.listReleases,
    input: {},
    transport,
    cardinality: 'finite',
  })
}

export function createListReleasesQueryOptions(transport: Transport) {
  return createQueryOptions(MemoryService.method.listReleases, {}, { transport })
}

const MS_PER_DAY = 86_400_000

// RFC 3339 UTC without fractional seconds, the shape the server writes into `restore_deadline`.
function toRfc3339Utc(time: number): string {
  return new Date(time).toISOString().replace(/\.\d{3}Z$/, 'Z')
}

// The cached list after this session's own Release: the row of the same diary is replaced, the rest
// keep the server's soonest-deadline order. The deadline is the client's derivation of
// `deleted_at` + the retention days for the moment before the invalidated read brings the server's
// own. A `deletedAt` that does not parse leaves the list as it was. Pure: the input is never mutated.
export function withRelease(
  list: ListReleasesResponse,
  release: ReleaseResponse,
  retentionDays: number,
): ListReleasesResponse {
  const deletedAt = Date.parse(release.deletedAt)
  if (Number.isNaN(deletedAt)) return list
  const row: ReleaseSummary = create(ReleaseSummarySchema, {
    diaryId: release.diaryId,
    memoryCount: release.episodicMemoryIds.length,
    restoreDeadline: toRfc3339Utc(deletedAt + retentionDays * MS_PER_DAY),
  })
  const others = list.releases.filter((existing) => existing.diaryId !== release.diaryId)
  const releases = [...others, row].sort(
    (a, b) => Date.parse(a.restoreDeadline) - Date.parse(b.restoreDeadline),
  )
  return create(ListReleasesResponseSchema, { releases })
}

// The cached list after this session's own Restore: that diary's row is gone. Pure.
export function withoutRelease(list: ListReleasesResponse, diaryId: string): ListReleasesResponse {
  return create(ListReleasesResponseSchema, {
    releases: list.releases.filter((existing) => existing.diaryId !== diaryId),
  })
}

// The calendar month read ([D12]). The from/to range is part of the key, so stepping to another month is
// a new key and a natural fetch; page_token is replaced by each keyset day cursor. Free and time-frozen
// (NO_SIDE_EFFECTS): the request carries no consent, no operation id and no search query, and the method
// already holds its single http-policy classification — a second one hard-fails the transport (§2.7).
export function createGetDiaryCalendarInfiniteQueryOptions(
  transport: Transport,
  input: GetDiaryCalendarInput,
) {
  return createInfiniteQueryOptions(
    MemoryService.method.getDiaryCalendar,
    { ...input, pageToken: '' },
    {
      transport,
      pageParamKey: 'pageToken',
      getNextPageParam: (lastPage) =>
        lastPage.nextPageToken === '' ? undefined : lastPage.nextPageToken,
    },
  )
}

// Omitting input makes this a partial key for every month, so one invalidation refreshes them all.
export function createGetDiaryCalendarInfiniteQueryKey(transport: Transport) {
  return createConnectQueryKey({
    schema: MemoryService.method.getDiaryCalendar,
    transport,
    cardinality: 'infinite',
  })
}
