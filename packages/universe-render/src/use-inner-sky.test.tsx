// @vitest-environment jsdom
import { useLayoutEffect } from 'react'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { createEmotion } from '@cosimosi/emotion'
import type { EpisodicMemory } from '@cosimosi/memory'
import { TransportProvider } from '@connectrpc/connect-query'
import { createApiTransport } from '@cosimosi/api-client'
import {
  INNER_SKY_CROSSING,
  beginCrossing,
  projectFlight,
  tickFlight,
  useAdvanceAnnouncementStore,
  useEpisodicMemoryStore,
  useInnerSkyTargetStore,
} from '@cosimosi/universe'
import { useInnerSky, type InnerSkyVisit } from './use-inner-sky.ts'
import type { SceneAssembly } from './use-scene-assembly.ts'

const data = ['a', 'b', 'c'].map(
  (id, i) =>
    ({
      id,
      name: 'star ' + id,
      emotion: createEmotion('JOY'),
      semanticStage: 1,
      baseStrength: 0.3 + i * 0.2,
      recallCount: 0,
    }) as EpisodicMemory,
)
const scene = {
  bridge: { coordinates: { current: new Float32Array([1, 0, 0, 0, 1, 2, -2, -1, 1]) } },
  paletteVersion: 0,
  nodeIndex: { episodicMemories: { a: 0, b: 1, c: 2 } },
} as unknown as SceneAssembly
let sky: InnerSkyVisit
const commits: boolean[] = []
function Host({ reduced }: { reduced: boolean }) {
  const current = useInnerSky(scene, 55, reduced)
  useLayoutEffect(() => {
    sky = current
    commits.push(current.near)
  }, [current])
  return null
}
afterEach(() => {
  cleanup()
  commits.length = 0
  act(() => useEpisodicMemoryStore.getState().setAll([]))
  act(() => useInnerSkyTargetStore.getState().clear())
  act(() => useAdvanceAnnouncementStore.getState().reset())
  calls.length = 0
})
const distance = () => Math.hypot(sky.flight!.eye.x, sky.flight!.eye.y, sky.flight!.eye.z)
// One canvas frame as CrossingCamera steps it.
function frame(dt = 0.03) {
  act(() => {
    const f = sky.flight!
    tickFlight(f, dt)
    projectFlight(f, 1280, 800)
    sky.frame()
  })
}
function start(reduced: boolean) {
  act(() => useEpisodicMemoryStore.getState().setAll(data))
  render(<Host reduced={reduced} />)
  act(() => sky.enter())
  // The outside camera 30 outside units out, as PoseCamera hands it over.
  beginCrossing(sky.flight!, {
    position: [0, 0, 30],
    right: [1, 0, 0],
    up: [0, 1, 0],
    forward: [0, 0, -1],
  })
}
// Every change of `near` the host saw, with the eye distance it saw it at.
const changes = (seen: boolean[]) => seen.filter((v, i) => i > 0 && v !== seen[i - 1]).length

it('keeps the far part until the handoff and flips once per direction (CONSOL-22)', () => {
  start(false)
  expect(sky.flight).not.toBeNull()
  expect(sky.near).toBe(false)
  const seen: boolean[] = [sky.near]
  let flippedAt = -1
  for (let n = 0; n < 400 && sky.phase !== 'inside'; n++) {
    frame()
    if (sky.near !== seen[seen.length - 1]) flippedAt = distance()
    seen.push(sky.near)
    // far while the eye is beyond the handoff, near from it on
    expect(sky.near).toBe(distance() <= INNER_SKY_CROSSING.handoff)
  }
  expect(sky.phase).toBe('inside')
  expect(sky.near).toBe(true)
  expect(flippedAt).toBeLessThanOrEqual(INNER_SKY_CROSSING.handoff)
  expect(changes(seen)).toBe(1)
  // moving about inside never leaves the near part
  for (let n = 0; n < 20; n++) frame()
  expect(sky.near).toBe(true)
  const out: boolean[] = [sky.near]
  act(() => sky.leave())
  for (let n = 0; n < 400 && sky.flight; n++) {
    frame()
    out.push(sky.near)
    if (sky.flight) expect(sky.near).toBe(distance() <= INNER_SKY_CROSSING.handoff)
  }
  expect(sky.flight).toBeNull()
  expect(sky.near).toBe(false)
  expect(changes(out)).toBe(1)
})

it('is near in the commit that starts a reduced-motion flight (CONSOL-22)', () => {
  act(() => useEpisodicMemoryStore.getState().setAll(data))
  render(<Host reduced />)
  commits.length = 0
  act(() => sky.enter())
  expect(sky.flight).not.toBeNull()
  expect(commits).toEqual([true])
  act(() => sky.leave())
  expect(sky.flight).toBeNull()
  expect(sky.near).toBe(false)
})

it('is false with no flight', () => {
  act(() => useEpisodicMemoryStore.getState().setAll(data))
  render(<Host reduced={false} />)
  expect(sky.flight).toBeNull()
  expect(sky.near).toBe(false)
})

// Star detail's gist request (RECALL-23, CONSOL-25). Any RPC through this transport is recorded
// and fails, so serving a request must reach the quote without one.
const calls: string[] = []
const failing = createApiTransport({
  baseUrl: 'http://rpc.invalid',
  interceptors: [
    () => async (req) => {
      calls.push(req.method.name)
      throw new Error('no RPC while serving a gist request')
    },
  ],
})
let index: SceneAssembly['nodeIndex'] = scene.nodeIndex
function Gist({ reduced }: { reduced: boolean }) {
  const current = useInnerSky({ ...scene, nodeIndex: index }, 55, reduced)
  useLayoutEffect(() => {
    sky = current
  }, [current])
  return null
}
function mount(reduced: boolean, loaded = true) {
  index = loaded ? scene.nodeIndex : null
  act(() => useEpisodicMemoryStore.getState().setAll(loaded ? data : []))
  return render(
    <TransportProvider transport={failing}>
      <Gist reduced={reduced} />
    </TransportProvider>,
  )
}
// The entry runs as a callback after the commit that sees the request, so each step settles it.
const settle = () => act(async () => {})
const request = (id: string) =>
  act(async () => {
    useInnerSkyTargetStore.getState().request(id)
  })
const requested = () => useInnerSkyTargetStore.getState().memoryId
const hand = (f: NonNullable<InnerSkyVisit['flight']>) =>
  beginCrossing(f, { position: [0, 0, 30], right: [1, 0, 0], up: [0, 1, 0], forward: [0, 0, -1] })
function until(done: () => boolean) {
  for (let n = 0; n < 600 && !done(); n++) frame()
}

it('enters by the one crossing, flies to the gist star and opens its quote without an RPC', async () => {
  mount(false)
  await request('b')
  const f = sky.flight!
  expect(f).not.toBeNull()
  // the crossing the inner-sky control starts, still on its far part
  expect(sky.phase).toBe('entering')
  expect(sky.near).toBe(false)
  hand(f)
  let frames = 0
  for (; frames < 600 && sky.phase !== 'inside'; frames++) frame()
  expect(frames).toBeGreaterThan(1)
  expect(sky.flight).toBe(f)
  expect(sky.quote).toBeNull()
  until(() => sky.quote !== null)
  expect(sky.quote).toBe('b')
  expect(sky.selected).toBe('star b')
  expect(requested()).toBeNull()
  expect(calls).toEqual([])
})

it('selects directly while already inside, with no second crossing', async () => {
  mount(true)
  act(() => sky.enter())
  const f = sky.flight!
  until(() => sky.phase === 'inside')
  expect(sky.phase).toBe('inside')
  await request('c')
  // the next canvas frame selects the star, on the same flight
  frame()
  expect(sky.flight).toBe(f)
  expect(sky.phase).toBe('inside')
  expect(sky.focus).toBe(2)
  expect(requested()).toBeNull()
  until(() => sky.quote !== null)
  expect(sky.quote).toBe('c')
  expect(calls).toEqual([])
})

it('drops a request for a memory with no live gist once the read is known', async () => {
  mount(true)
  act(() =>
    useEpisodicMemoryStore.getState().setAll([...data, { ...data[0], id: 'd', semanticStage: 0 }]),
  )
  await request('d')
  expect(requested()).toBeNull()
  expect(sky.flight).toBeNull()
  await request('gone')
  expect(requested()).toBeNull()
  expect(sky.flight).toBeNull()
})

it('keeps a request made before the read lands and serves it when it lands', async () => {
  const view = mount(true, false)
  await request('a')
  expect(requested()).toBe('a')
  expect(sky.flight).toBeNull()
  index = scene.nodeIndex
  act(() => useEpisodicMemoryStore.getState().setAll(data))
  view.rerender(
    <TransportProvider transport={failing}>
      <Gist reduced />
    </TransportProvider>,
  )
  await settle()
  expect(sky.flight).not.toBeNull()
  until(() => sky.quote !== null)
  expect(sky.quote).toBe('a')
  expect(requested()).toBeNull()
})

it('a leave on the way cancels the request without a quote or a second entry', async () => {
  mount(false)
  await request('b')
  hand(sky.flight!)
  frame()
  expect(sky.phase).toBe('entering')
  act(() => sky.leave())
  expect(requested()).toBeNull()
  until(() => sky.flight === null)
  expect(sky.flight).toBeNull()
  for (let n = 0; n < 3; n++) await settle()
  expect(sky.flight).toBeNull()
  expect(sky.quote).toBeNull()
})

it('a launch cutting the visit short cancels the request', async () => {
  mount(false)
  await request('b')
  hand(sky.flight!)
  frame()
  act(() =>
    useAdvanceAnnouncementStore.getState().announce({
      interval: { previous: '2026-07-21', current: '2026-07-22' },
      revealNeuronIds: [],
    }),
  )
  expect(sky.flight).toBeNull()
  expect(requested()).toBeNull()
  act(() => useAdvanceAnnouncementStore.getState().reset())
  await settle()
  expect(sky.flight).toBeNull()
  expect(sky.quote).toBeNull()
})

it('the gist disappearing on the way cancels the request and never enters again', async () => {
  mount(false)
  await request('b')
  hand(sky.flight!)
  frame()
  act(() => useEpisodicMemoryStore.getState().setAll(data.filter((m) => m.id !== 'b')))
  expect(requested()).toBeNull()
  until(() => sky.phase === 'inside')
  for (let n = 0; n < 60; n++) frame()
  expect(sky.quote).toBeNull()
  // with no gist left at all the viewer returns outside and stays there
  act(() => useEpisodicMemoryStore.getState().setAll([]))
  expect(sky.flight).toBeNull()
  expect(requested()).toBeNull()
})
