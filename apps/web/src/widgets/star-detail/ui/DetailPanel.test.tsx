// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, type ReactNode } from 'react'
import { createActor } from 'xstate'
import { TransportProvider } from '@connectrpc/connect-query'
import type { Transport } from '@connectrpc/connect'

import { createEmotion } from '@cosimosi/emotion'
import type { EpisodicMemory } from '@cosimosi/memory'
import {
  useEpisodicMemoryStore,
  useInnerSkyTargetStore,
  useRecallTargetStore,
  useUniverseClockStore,
} from '@cosimosi/universe'
import { useDiaryMemoryNavigationStore } from '@cosimosi/universe/testing'
import { universeNavigationMachine } from '@cosimosi/universe/scene'

import { defaultLocale, m, setActiveLocale } from '../../../shared/i18n/index.ts'

// The preview's renderer cannot run in jsdom; the stub counts its mounts, which is what decides
// whether a phase change built a second WebGPU device, and reports whether it is asked to render.
const preview = vi.hoisted(() => ({ mounts: 0 }))
vi.mock('@cosimosi/universe-render', async () => {
  const { createContext, useContext } = await import('react')
  const Active = createContext(true)
  return {
    StarPreviewActivity: ({ active, children }: { active: boolean; children: ReactNode }) => (
      <Active.Provider value={active}>{children}</Active.Provider>
    ),
    StarPreview: () => {
      const active = useContext(Active)
      useEffect(() => {
        preview.mounts++
      }, [])
      return <div data-testid="star-preview" data-active={String(active)} />
    },
  }
})
vi.mock('@cosimosi/store/react', () => ({ useWornOrnaments: () => ({}) }))
vi.mock('@cosimosi/memory/react', () => ({
  useProvenanceQuery: () => ({ entries: [], status: 'ready', retry: () => undefined }),
}))

const { DetailPanel } = await import('./DetailPanel.tsx')

const memory = {
  id: 'm1',
  diaryId: 'd1',
  name: 'Market run',
  emotion: createEmotion('JOY'),
  baseStrength: 0.5,
  recallCount: 0,
  createdUniverseTime: '2026-06-20',
  lastRecalledUniverseTime: null,
  seed: 123n,
  activations: [],
  decayStages: [],
  forgettingOffsetDays: 0,
  currentText: 'a memory',
  semanticStage: 0,
} as EpisodicMemory

beforeEach(() => {
  setActiveLocale(defaultLocale)
  useDiaryMemoryNavigationStore.getState().clear()
  preview.mounts = 0
  useEpisodicMemoryStore.getState().clear()
  useEpisodicMemoryStore.getState().reconcile([memory])
  useRecallTargetStore.getState().clear()
  useInnerSkyTargetStore.getState().clear()
  useUniverseClockStore.getState().clear()
})

afterEach(() => {
  cleanup()
  useEpisodicMemoryStore.getState().clear()
})

function renderPanel(onRecallRequested = vi.fn(), transport?: Transport) {
  const navigation = createActor(universeNavigationMachine).start()
  const panel = (
    <DetailPanel
      navigationActorRef={navigation}
      onRecallRequested={onRecallRequested}
      onOpenDiary={vi.fn()}
      onDeleteSourceDiary={vi.fn()}
      onLetGo={vi.fn()}
    />
  )
  render(transport ? <TransportProvider transport={transport}>{panel}</TransportProvider> : panel)
  act(() => navigation.send({ type: 'SELECT', nodeId: memory.id }))
  return { onRecallRequested, navigation }
}

const shownPreview = () => screen.getByTestId('star-preview').getAttribute('data-active')

describe('DetailPanel star preview', () => {
  it('browses all diary members and clears the controls on close', async () => {
    const user = userEvent.setup()
    useDiaryMemoryNavigationStore.getState().start(['m1', 'm2', 'm3'])
    useEpisodicMemoryStore
      .getState()
      .reconcile([
        memory,
        { ...memory, id: 'm2', name: 'Second scene' },
        { ...memory, id: 'm3', name: 'Third scene' },
      ])
    const { navigation } = renderPanel()
    expect(
      (screen.getByRole('button', { name: m.diary_memory_previous() }) as HTMLButtonElement)
        .disabled,
    ).toBe(true)
    await user.click(screen.getByRole('button', { name: m.diary_memory_next() }))
    expect(navigation.getSnapshot().context).toMatchObject({
      selectedNodeId: 'm2',
      travelNodeId: 'm2',
    })
    expect(screen.getByText(m.diary_memory_position({ current: 2, total: 3 }))).toBeTruthy()
    await user.click(screen.getByRole('button', { name: m.diary_memory_next() }))
    expect(
      (screen.getByRole('button', { name: m.diary_memory_next() }) as HTMLButtonElement).disabled,
    ).toBe(true)
    expect(preview.mounts).toBe(1)
    await user.click(screen.getByRole('button', { name: m.common_dismiss() }))
    expect(useDiaryMemoryNavigationStore.getState().memoryIds).toEqual([])
    navigation.stop()
  })

  it('keeps one preview across meta → provenance → meta, parked while hidden', async () => {
    const user = userEvent.setup()
    renderPanel()
    expect(shownPreview()).toBe('true')
    expect(preview.mounts).toBe(1)

    await user.click(screen.getByRole('button', { name: m.star_detail_actions_label() }))
    await user.click(screen.getByText(m.star_detail_provenance()))
    expect(shownPreview()).toBe('false')

    await user.click(screen.getByRole('button', { name: m.star_detail_back() }))
    expect(shownPreview()).toBe('true')
    expect(preview.mounts).toBe(1)
  })

  it('keeps the preview through a recall request and the refreshed memory it brings back', async () => {
    const user = userEvent.setup()
    const { onRecallRequested } = renderPanel()

    await user.click(screen.getByRole('button', { name: m.star_detail_recall() }))
    expect(onRecallRequested).toHaveBeenCalledWith(memory.id)
    act(() => {
      useEpisodicMemoryStore.getState().reconcile([{ ...memory, recallCount: 1 }])
    })

    expect(shownPreview()).toBe('true')
    expect(preview.mounts).toBe(1)
  })
})

// A memory whose stored stage text has lost words reads with a lost run; the whole one reads whole.
const blurred = {
  ...memory,
  baseStrength: 0,
  createdUniverseTime: '2026-05-18',
  currentText: 'I met Ada at Seoul today.',
  decayStages: ['I xxxx at xxxx today.'],
} as EpisodicMemory

describe('DetailPanel restoration offer', () => {
  it('offers no restoration for a memory whose text has no lost run', async () => {
    const user = userEvent.setup()
    renderPanel()
    await user.click(screen.getByRole('button', { name: m.star_detail_actions_label() }))
    expect(screen.getByText(m.star_detail_provenance())).toBeTruthy()
    expect(screen.queryByText(m.memory_restore_title())).toBeNull()
  })

  it('offers none while the stage text is not stored yet, since the panel then reads whole', async () => {
    const user = userEvent.setup()
    useEpisodicMemoryStore.getState().clear()
    useEpisodicMemoryStore.getState().reconcile([blurred])
    // Far enough on for a stage past the one stored string.
    useUniverseClockStore.getState().setCurrent('2026-12-01')
    renderPanel()
    await user.click(screen.getByRole('button', { name: m.star_detail_actions_label() }))
    expect(screen.queryByText(m.memory_restore_title())).toBeNull()
  })

  it('offers restoration for a lost run, requests restore mode and keeps the panel in meta', async () => {
    const user = userEvent.setup()
    useEpisodicMemoryStore.getState().clear()
    useEpisodicMemoryStore.getState().reconcile([blurred])
    useUniverseClockStore.getState().setCurrent('2026-08-01')
    renderPanel()
    await user.click(screen.getByRole('button', { name: m.star_detail_actions_label() }))
    await user.click(screen.getByText(m.memory_restore_title()))

    expect(useRecallTargetStore.getState()).toMatchObject({ memoryId: memory.id, mode: 'restore' })
    // Still the panel: the star preview stays shown and its title stays.
    expect(shownPreview()).toBe('true')
    expect(screen.getByText(memory.name)).toBeTruthy()
  })
})

describe('DetailPanel gist action', () => {
  it('closes the panel and names the memory for the inner sky, with no RPC', async () => {
    const user = userEvent.setup()
    const calls: string[] = []
    const transport = {
      unary: (...args: unknown[]) => {
        calls.push(String(args[0]))
        return Promise.reject(new Error('no call expected'))
      },
      stream: (...args: unknown[]) => {
        calls.push(String(args[0]))
        throw new Error('no call expected')
      },
    } as unknown as Transport
    useEpisodicMemoryStore.getState().reconcile([{ ...memory, semanticStage: 2 }])
    const { navigation } = renderPanel(vi.fn(), transport)

    await user.click(screen.getByRole('button', { name: m.star_detail_open_gist() }))

    expect(navigation.getSnapshot().context.selectedNodeId).toBeNull()
    expect(useInnerSkyTargetStore.getState().memoryId).toBe(memory.id)
    expect(useRecallTargetStore.getState().memoryId).toBeNull()
    expect(calls).toEqual([])
    navigation.stop()
  })
})
