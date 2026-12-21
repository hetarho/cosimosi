import { useLayoutEffect, type ReactNode } from 'react'
import { act, fireEvent, render } from '@testing-library/react-native'
import type { EpisodicMemory } from '@cosimosi/memory'
import { createEmotion } from '@cosimosi/emotion'
import { useEpisodicMemoryStore } from '@cosimosi/universe'
import { useInnerSky, type InnerSkyVisit, type SceneAssembly } from '@cosimosi/universe-render'
import { m } from '../../../shared/i18n/index.ts'
import { GistExplorer } from '../../../features/explore-gists/index.ts'
import { UniversePage } from './UniversePage.tsx'

jest.mock('../../../shared/native/index.ts', () => ({
  useScreenInsets: () => ({ top: 0, bottom: 0 }),
}))
jest.mock('@cosimosi/universe/react', () => ({
  useUniverseScreen: () => ({
    navigationActorRef: null,
    tour: {
      active: false,
      anchorRect: null,
      progress: null,
      skip: jest.fn(),
      remeasure: jest.fn(),
    },
    tourCaption: null,
    firstRun: false,
    handleRecallRequested: jest.fn(),
    handleOpenDiary: jest.fn(),
    handleLetGo: jest.fn(),
    handleDeleteSourceDiary: jest.fn(),
  }),
}))
jest.mock('@cosimosi/observability/react', () => ({
  ObservedErrorBoundary: ({ children }: { children: ReactNode }) => children,
}))
jest.mock('../../../features/highlight-next-control/index.ts', () => ({
  SequenceAnchor: ({ children }: { children: ReactNode }) => children,
}))
jest.mock('../../../features/pin-universe-view/index.ts', () => {
  const { Pressable } = jest.requireActual('react-native')
  return {
    UniverseViewToggle: () => <Pressable accessibilityLabel="view-toggle" onPress={mockToggle} />,
  }
})
jest.mock('../../../widgets/universe-time/index.ts', () => {
  const { Text } = jest.requireActual('react-native')
  return { UniverseTimeOverlay: () => <Text>time-hud</Text> }
})
jest.mock('../../../widgets/stardust/index.ts', () => {
  const { Pressable } = jest.requireActual('react-native')
  return { StardustOverlay: () => <Pressable accessibilityLabel="balance" onPress={mockBalance} /> }
})
jest.mock('../../../widgets/writing-flow/index.ts', () => {
  const { Pressable } = jest.requireActual('react-native')
  return {
    WritingFlowSheet: () => <Pressable accessibilityLabel="writing" onPress={mockWrite} />,
  }
})
jest.mock('../../../widgets/decoration-panel/index.ts', () => ({
  DecorationPanelSheet: () => null,
}))
jest.mock('../../../widgets/sequence-guide/index.ts', () => ({ SequenceGuide: () => null }))
jest.mock('../../../widgets/deletion-flow/index.ts', () => ({ DeletionFlowSheet: () => null }))
jest.mock('../../../widgets/recall-flow/index.ts', () => ({ RecallFlowSheet: () => null }))
jest.mock('../../../widgets/star-detail/index.ts', () => ({
  DetailPanel: () => null,
  GistViewSheet: () => null,
}))
// The canvas widget is the real host of the explorer: the sky's responder view is mounted before
// the page's chrome, exactly as in the app.
jest.mock('../../../widgets/universe-canvas/index.ts', () => ({
  UniverseCanvasWidget: () => <mockCanvas.Host />,
}))

const mockToggle = jest.fn()
const mockBalance = jest.fn()
const mockWrite = jest.fn()
const mockCanvas: { Host: () => ReactNode } = { Host: () => null }

const scene = {
  bridge: { coordinates: { current: new Float32Array([1, 0, 0, 0, 1, 2]) } },
  paletteVersion: 0,
  nodeIndex: { episodicMemories: { a: 0, b: 1 } },
} as unknown as SceneAssembly
const data = ['a', 'b'].map(
  (id) =>
    ({
      id,
      name: 'star ' + id,
      emotion: createEmotion('JOY'),
      semanticStage: 1,
      baseStrength: 0.5,
      recallCount: 0,
    }) as EpisodicMemory,
)
let visit: InnerSkyVisit
mockCanvas.Host = function Host() {
  const current = useInnerSky(scene, 55, true)
  useLayoutEffect(() => {
    visit = current
  }, [current])
  return <GistExplorer visit={current} />
}

it('keeps every universe control rendered and pressable inside the inner sky', async () => {
  const onOpenMe = jest.fn()
  const onOpenDiary = jest.fn()
  const ui = await render(
    <UniversePage
      active
      onOpenDiary={onOpenDiary}
      onOpenMe={onOpenMe}
      onOpenAchievements={jest.fn()}
    />,
  )
  await act(() => useEpisodicMemoryStore.getState().setAll(data))
  fireEvent.press(ui.getByLabelText(m.inner_sky_enter()))
  expect(visit.flight).not.toBeNull()
  // One control, the same place: it now leaves.
  expect(ui.queryByLabelText(m.inner_sky_enter())).toBeNull()
  expect(ui.getAllByLabelText(m.inner_sky_leave())).toHaveLength(1)
  expect(ui.getByText('time-hud')).toBeTruthy()
  fireEvent.press(ui.getByLabelText('view-toggle'))
  fireEvent.press(ui.getByLabelText('balance'))
  fireEvent.press(ui.getByLabelText('writing'))
  fireEvent.press(ui.getByLabelText(m.universe_home_settings()))
  fireEvent.press(ui.getByLabelText(m.store_open_action()))
  fireEvent.press(ui.getByLabelText(m.diary_reader_title()))
  expect(mockToggle).toHaveBeenCalledTimes(1)
  expect(mockBalance).toHaveBeenCalledTimes(1)
  expect(mockWrite).toHaveBeenCalledTimes(1)
  expect(onOpenMe).toHaveBeenCalledTimes(1)
  expect(onOpenDiary).toHaveBeenCalledTimes(1)
  // Leaving through the same control.
  fireEvent.press(ui.getByLabelText(m.inner_sky_leave()))
  expect(visit.flight).toBeNull()
  expect(ui.getByLabelText(m.inner_sky_enter())).toBeTruthy()
})
