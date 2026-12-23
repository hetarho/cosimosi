import { create } from '@bufbuild/protobuf'
import { createRouterTransport } from '@connectrpc/connect'
import { QueryClient } from '@tanstack/query-core'
import { describe, expect, it, vi } from 'vitest'

import {
  DiarySort,
  MemoryService,
  createGetDiariesInfiniteQueryKey,
  createGetDiariesInfiniteQueryOptions,
  createGetDiariesQueryKey,
  createGetDiariesQueryOptions,
  createGetUniverseQueryKey,
  createGetUniverseQueryOptions,
  createMemoryClient,
  createMemoryMockTransport,
  createListReleasesQueryKey,
  createListReleasesQueryOptions,
  createMemoryServiceQueryKey,
  withRelease,
  withoutRelease,
} from './memory.ts'
import {
  ListReleasesResponseSchema,
  ReleaseResponseSchema,
} from './gen/cosimosi/memory/v1/memory_pb.ts'

const universeFixture = () => ({
  memories: [
    {
      id: 'memory-1',
      name: 'first swim in the cold sea',
      emotion: { mood: 'JOY', valence: 0.82, arousal: 0.72, intensity: 0.7 },
      baseStrength: 0.61,
      recallCount: 2,
      createdUniverseTime: '2026-06-28',
      lastRecalledUniverseTime: '2026-07-01',
      seed: 42n,
      activations: [
        { neuronId: 'neuron-1', weight: 1 },
        { neuronId: 'neuron-2', weight: 1 },
      ],
    },
  ],
  neurons: [
    { id: 'neuron-1', name: 'sea', neuronType: 'semantic', connectivity: 3 },
    { id: 'neuron-2', neuronType: 'spatial', connectivity: 1 },
  ],
  synapses: [
    {
      id: 'synapse-1',
      neuronAId: 'neuron-1',
      neuronBId: 'neuron-2',
      strength: 0.32,
      coActivationCount: 1,
      lastActivatedUniverseTime: '2026-06-28',
    },
  ],
  universeTime: '2026-07-01',
})

describe('memory transport facade', () => {
  it('calls MemoryService.GetUniverse through an in-memory transport', async () => {
    const transport = createMemoryMockTransport(universeFixture)
    const client = createMemoryClient(transport)

    const response = await client.getUniverse({})

    expect(response.memories).toHaveLength(1)
    expect(response.memories[0].activations.map((a) => a.neuronId)).toEqual([
      'neuron-1',
      'neuron-2',
    ])
    expect(response.neurons[1].name).toBeUndefined()
    expect(response.synapses[0].neuronAId).toBe('neuron-1')
    expect(response.universeTime).toBe('2026-07-01')
  })

  it('marks GetUniverse NO_SIDE_EFFECTS so Connect clients may use HTTP GET', () => {
    // 1 = google.protobuf.MethodOptions.NO_SIDE_EFFECTS (same constant client-cache's
    // policy interceptor checks before allowing a GET registration).
    expect(MemoryService.method.getUniverse.idempotency).toBe(1)
  })

  it('creates TanStack Query options for GetUniverse without React or app globals', () => {
    const transport = createMemoryMockTransport(universeFixture)
    const options = createGetUniverseQueryOptions(transport)

    expect(options.queryKey[0]).toBe('connect-query')
    expect(typeof options.queryFn).toBe('function')
    expect(options.queryKey).toEqual(createGetUniverseQueryKey(transport))
    expect(createMemoryServiceQueryKey()[1].serviceName).toContain('MemoryService')
    // A refocus goes through the revision gate instead (CLIENT-39).
    expect(options.refetchOnWindowFocus).toBe(false)
  })

  it('hands back the previous GetUniverse response when a refetch changed nothing (R003)', async () => {
    // The whole scene invalidates off this response's identity: the domain mapping, the projected
    // graph, the sim worker, the sky material, every instance buffer. protobuf-es allocates a fresh
    // Message per response, so without structural sharing a refocus refetch that carried identical
    // facts would rebuild all of it. Query's default sharing walks plain JSON and skips Messages.
    const transport = createMemoryMockTransport(universeFixture)
    const options = createGetUniverseQueryOptions(transport)
    const share = options.structuralSharing

    const first = await createMemoryClient(transport).getUniverse({})
    const second = await createMemoryClient(transport).getUniverse({})
    expect(second).not.toBe(first)

    expect(share(first, second)).toBe(first)
    // A first load has nothing to share with, and a genuine change must pass straight through.
    expect(share(undefined, first)).toBe(first)
    const changed = await createMemoryClient(
      createMemoryMockTransport(() => {
        const fixture = universeFixture()
        return { ...fixture, universeTime: '2026-07-09' }
      }),
    ).getUniverse({})
    expect(share(first, changed)).toBe(changed)
  })

  describe('GetUniverse structural sharing by revision (CLIENT-39)', () => {
    const read = (overrides: Partial<ReturnType<typeof universeFixture>> = {}, revision = 7n) =>
      createMemoryClient(
        createMemoryMockTransport(() => ({
          ...universeFixture(),
          universeRevision: revision,
          ...overrides,
        })),
      ).getUniverse({})
    const share = createGetUniverseQueryOptions(
      createMemoryMockTransport(universeFixture),
    ).structuralSharing

    it('returns next when only the revision differs', async () => {
      const previous = await read()
      const next = await read({}, 8n)
      expect(share(previous, next)).toBe(next)
    })

    it('returns next when the revision is equal but content differs', async () => {
      const previous = await read()
      const next = await read({ universeTime: '2026-07-09' })
      expect(next.universeRevision).toBe(previous.universeRevision)
      expect(share(previous, next)).toBe(next)
    })

    it('returns previous when everything is equal', async () => {
      const previous = await read()
      const next = await read()
      expect(next).not.toBe(previous)
      expect(share(previous, next)).toBe(previous)
    })

    it('returns next when previous is undefined', async () => {
      const next = await read()
      expect(share(undefined, next)).toBe(next)
    })
  })

  it('creates paginated Query options for GetDiaries mirroring the universe read', () => {
    const transport = createMemoryMockTransport(universeFixture)
    const options = createGetDiariesQueryOptions({ pageSize: 20, pageToken: '' }, transport)

    expect(options.queryKey[0]).toBe('connect-query')
    expect(typeof options.queryFn).toBe('function')
    expect(createGetDiariesQueryKey()[1].serviceName).toContain('MemoryService')
  })

  it('drives GetDiaries pagination off next_page_token (empty = last page)', () => {
    const transport = createMemoryMockTransport(universeFixture)
    const infinite = createGetDiariesInfiniteQueryOptions(transport, {
      pageSize: 20,
      query: '커피',
      moods: ['JOY'],
      sort: DiarySort.OLDEST,
    })

    expect(infinite.initialPageParam).toBe('')
    const more = {
      $typeName: 'cosimosi.memory.v1.GetDiariesResponse' as const,
      diaries: [],
      nextPageToken: 'cursor-2',
    }
    const last = {
      $typeName: 'cosimosi.memory.v1.GetDiariesResponse' as const,
      diaries: [],
      nextPageToken: '',
    }
    expect(infinite.getNextPageParam(more, [more], 'cursor-1', [''])).toBe('cursor-2')
    expect(infinite.getNextPageParam(last, [last], 'cursor-2', [''])).toBeUndefined()
    expect(infinite.queryKey[1]).toHaveProperty('input')
    expect(createGetDiariesInfiniteQueryKey(transport)[1]).not.toHaveProperty('input')
  })

  it('carries stored facts only on the universe read (no position or coordinate field)', async () => {
    const transport = createMemoryMockTransport(universeFixture)
    const client = createMemoryClient(transport)

    const response = await client.getUniverse({})

    const wireShapes = [...response.memories, ...response.neurons, ...response.synapses]
    for (const shape of wireShapes) {
      for (const key of Object.keys(shape)) {
        expect(key).not.toMatch(/^(x|y|z|position|coordinates?)$/i)
      }
    }
  })
})

describe('ListReleases read contract', () => {
  const row = (diaryId: string, restoreDeadline: string, memoryCount = 1) => ({
    diaryId,
    memoryCount,
    restoreDeadline,
  })
  const list = () =>
    create(ListReleasesResponseSchema, {
      releases: [row('a', '2026-08-01T00:00:00Z', 2), row('c', '2026-08-20T00:00:00Z')],
    })
  const release = (diaryId: string, deletedAt: string, ids: string[]) =>
    create(ReleaseResponseSchema, { diaryId, episodicMemoryIds: ids, deletedAt })

  it('fetches once with an empty request and stores the response under the generated key', async () => {
    const listReleases = vi.fn(() => ({ releases: [row('a', '2026-08-01T00:00:00Z', 2)] }))
    const transport = createRouterTransport(({ service }) => {
      service(MemoryService, { listReleases })
    })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const options = createListReleasesQueryOptions(transport)

    const response = await queryClient.fetchQuery({ ...options, gcTime: Infinity })

    expect(listReleases).toHaveBeenCalledTimes(1)
    const request = listReleases.mock.calls[0] as unknown as [Record<string, unknown>]
    expect(Object.keys(request[0]).filter((key) => key !== '$typeName')).toEqual([])
    expect(queryClient.getQueryData(createListReleasesQueryKey(transport))).toBe(response)
    expect(response.releases.map((r) => r.diaryId)).toEqual(['a'])
  })

  it('withRelease adds a row at the deadline of deleted_at plus the retention days, soonest first', () => {
    const input = list()
    const next = withRelease(input, release('b', '2026-07-10T00:00:00Z', ['m1', 'm2', 'm3']), 30)

    expect(next.releases.map((r) => r.diaryId)).toEqual(['a', 'b', 'c'])
    const added = next.releases.find((r) => r.diaryId === 'b')
    expect(added?.memoryCount).toBe(3)
    expect(added?.restoreDeadline).toBe('2026-08-09T00:00:00Z')
    expect(next).not.toBe(input)
    expect(input.releases.map((r) => r.diaryId)).toEqual(['a', 'c'])
  })

  it('withRelease orders by deadline and replaces the row of the same diary', () => {
    const input = list()
    const early = withRelease(input, release('b', '2026-06-01T00:00:00Z', ['m1']), 30)
    expect(early.releases.map((r) => r.diaryId)).toEqual(['b', 'a', 'c'])

    const replaced = withRelease(input, release('a', '2026-07-30T12:00:00Z', ['m1']), 30)
    expect(replaced.releases.map((r) => r.diaryId)).toEqual(['c', 'a'])
    expect(replaced.releases[1]?.memoryCount).toBe(1)
    expect(replaced.releases[1]?.restoreDeadline).toBe('2026-08-29T12:00:00Z')
    expect(input.releases[0]?.memoryCount).toBe(2)
  })

  it('withRelease returns the list unchanged when deleted_at does not parse', () => {
    const input = list()
    expect(withRelease(input, release('b', 'not a time', ['m1']), 30)).toBe(input)
  })

  it('withoutRelease removes one row and leaves its input unchanged', () => {
    const input = list()
    const next = withoutRelease(input, 'a')

    expect(next.releases.map((r) => r.diaryId)).toEqual(['c'])
    expect(next).not.toBe(input)
    expect(input.releases.map((r) => r.diaryId)).toEqual(['a', 'c'])
    expect(withoutRelease(input, 'missing').releases).toHaveLength(2)
  })
})
