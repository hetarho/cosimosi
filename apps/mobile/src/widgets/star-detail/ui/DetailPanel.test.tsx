import { act, fireEvent, render } from '@testing-library/react-native'
import { createActor } from 'xstate'
import type { Transport } from '@connectrpc/connect'
import { TransportProvider } from '@connectrpc/connect-query'

import { createEmotion } from '@cosimosi/emotion'
import { defaultLocale, m, setActiveLocale } from '@cosimosi/i18n'
import type { EpisodicMemory } from '@cosimosi/memory'
import {
  useEpisodicMemoryStore,
  useInnerSkyTargetStore,
  useRecallTargetStore,
  useUniverseClockStore,
} from '@cosimosi/universe'
import { useDiaryMemoryNavigationStore } from '@cosimosi/universe/testing'
import { universeNavigationMachine } from '@cosimosi/universe/scene'

// The preview's renderer cannot run under Jest; a stub keeps the panel's own behaviour in view.
jest.mock('@cosimosi/universe-render', () => ({
  StarPreviewActivity: ({ children }: { children: unknown }) => children,
  StarPreview: () => null,
}))
jest.mock('@cosimosi/store/react', () => ({ useWornOrnaments: () => ({}) }))
jest.mock('@cosimosi/memory/react', () => ({
  useProvenanceQuery: () => ({ entries: [], status: 'ready', retry: () => undefined }),
}))

import { DetailPanel } from './DetailPanel.tsx'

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

// A memory whose stored stage text has lost words reads with a lost run; the whole one reads whole.
const blurred = {
  ...memory,
  baseStrength: 0,
  createdUniverseTime: '2026-05-18',
  currentText: 'I met Ada at Seoul today.',
  decayStages: ['I xxxx at xxxx today.'],
} as EpisodicMemory

beforeEach(() => {
  setActiveLocale(defaultLocale)
  useDiaryMemoryNavigationStore.getState().clear()
  useEpisodicMemoryStore.getState().clear()
  useEpisodicMemoryStore.getState().reconcile([memory])
  useRecallTargetStore.getState().clear()
  useInnerSkyTargetStore.getState().clear()
  useUniverseClockStore.getState().clear()
})

afterEach(() => {
  useEpisodicMemoryStore.getState().clear()
})

function renderPanel(transport?: Transport) {
  const navigation = createActor(universeNavigationMachine).start()
  const panel = (
    <DetailPanel
      navigationActorRef={navigation}
      onRecallRequested={jest.fn()}
      onOpenDiary={jest.fn()}
      onDeleteSourceDiary={jest.fn()}
      onLetGo={jest.fn()}
    />
  )
  const view = render(
    transport ? <TransportProvider transport={transport}>{panel}</TransportProvider> : panel,
  )
  act(() => navigation.send({ type: 'SELECT', nodeId: memory.id }))
  return { view, navigation }
}

describe('DetailPanel restoration offer (mobile)', () => {
  it('offers no restoration for a memory whose text has no lost run', () => {
    const { view, navigation } = renderPanel()
    fireEvent.press(view.getByLabelText(m.star_detail_actions_label()))
    expect(view.getByText(m.star_detail_provenance())).toBeTruthy()
    expect(view.queryByText(m.memory_restore_title())).toBeNull()
    navigation.stop()
  })

  it('offers restoration for a lost run, requests restore mode and keeps the panel in meta', () => {
    useEpisodicMemoryStore.getState().clear()
    useEpisodicMemoryStore.getState().reconcile([blurred])
    useUniverseClockStore.getState().setCurrent('2026-08-01')
    const { view, navigation } = renderPanel()
    fireEvent.press(view.getByLabelText(m.star_detail_actions_label()))
    fireEvent.press(view.getByText(m.memory_restore_title()))

    expect(useRecallTargetStore.getState()).toMatchObject({ memoryId: memory.id, mode: 'restore' })
    // Still the panel: its title stays and the recall footer action is still there.
    expect(view.getByText(memory.name)).toBeTruthy()
    expect(view.getByText(m.star_detail_recall())).toBeTruthy()
    navigation.stop()
  })
})

describe('DetailPanel gist action (mobile)', () => {
  it('closes the panel and names the memory for the inner sky, with no RPC', () => {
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
    const { view, navigation } = renderPanel(transport)

    fireEvent.press(view.getByText(m.star_detail_open_gist()))

    expect(navigation.getSnapshot().context.selectedNodeId).toBeNull()
    expect(useInnerSkyTargetStore.getState().memoryId).toBe(memory.id)
    expect(useRecallTargetStore.getState().memoryId).toBeNull()
    expect(calls).toEqual([])
    navigation.stop()
  })
})
