// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DEMO_DIARY_SETS } from '@cosimosi/demo'

import { m, setActiveLocale } from '../../../shared/i18n/index.ts'
import { attachDrawingHost, expectDustSeated } from '../../../shared/testing/index.ts'

// No GPU in jsdom: the scene is stood in for by a probe that keeps the props the page hands it, so
// the test can pick a star the way the canvas would. What is left is the chrome the page lays out.
const scene = vi.hoisted(() => ({
  props: null as null | {
    scene: { memories: readonly { id: string }[] }
    onSelectMemory: (id: string | null) => void
  },
}))
vi.mock('./DemoUniverseScene.tsx', () => ({
  DemoUniverseScene: (props: NonNullable<typeof scene.props>) => {
    scene.props = props
    return <div data-testid="demo-scene" />
  },
}))
vi.mock('@cosimosi/universe-render', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cosimosi/universe-render')>()),
  StarPreview: () => <div data-testid="star-preview" />,
}))

const { DemoPage } = await import('./DemoPage.tsx')

let release: () => void
beforeEach(() => {
  setActiveLocale('en')
  scene.props = null
  release = attachDrawingHost()
})
afterEach(() => {
  release()
  cleanup()
})

// The visitor skips the tour, which is what puts the run in free play with every control live.
async function enterFreePlay() {
  render(<DemoPage onSignUp={() => undefined} />)
  await act(async () => {})
  fireEvent.click(screen.getByRole('button', { name: m.sequence_skip_action() }))
  await act(async () => {})
}

const settle = () => act(async () => {})

it('skips straight to the tutorial memories and leaves the first extra for writing', async () => {
  const draw = vi.spyOn(Math, 'random').mockReturnValue(0)
  try {
    await enterFreePlay()
  } finally {
    draw.mockRestore()
  }
  const { structure, text } = DEMO_DIARY_SETS[0]
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.querySelector('[data-sequence-caption-band]')).toBeNull()
  expect(screen.queryByRole('button', { name: m.sequence_skip_action() })).toBeNull()
  expect(scene.props).toMatchObject({
    cameraFree: true,
    overviewHold: true,
    recallFocusId: null,
    decorationFocusId: null,
  })
  expect(scene.props!.scene.memories.map((memory) => memory.id)).toEqual(
    structure.diaries.flatMap((diary) => diary.memories.map((memory) => memory.id)),
  )

  fireEvent.click(screen.getByRole('button', { name: m.universe_home_write() }))
  await settle()
  const extra = structure.extraDiaries[0]
  expect(
    within(screen.getByRole('dialog')).getByDisplayValue(text.en.diaries[extra.id]!.body),
  ).toBeTruthy()
})

describe('the demo page wears the dust material', () => {
  it('seats the HUD controls', async () => {
    await enterFreePlay()
    expect(screen.getByRole('button', { name: m.universe_home_write() })).toBeTruthy()
    expectDustSeated(document.body, 3)
  })

  it('seats the writing sheet', async () => {
    await enterFreePlay()
    fireEvent.click(screen.getByRole('button', { name: m.universe_home_write() }))
    await settle()
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getAllByRole('button').length).toBeGreaterThan(0)
    expectDustSeated(document.body, 4)
  })

  it('seats the decoration sheet', async () => {
    await enterFreePlay()
    fireEvent.click(screen.getByRole('button', { name: m.store_open_action() }))
    await settle()
    expect(screen.getByRole('region', { name: m.store_panel_title() })).toBeTruthy()
    expectDustSeated(document.body, 4)
  })

  it('seats the split review, then a launched star panel and the diary reader opened from it', async () => {
    await enterFreePlay()
    fireEvent.click(screen.getByRole('button', { name: m.universe_home_write() }))
    await settle()
    // Some drafts offer reading the whole diary before the split; either way the split is one press.
    const read = screen.queryByRole('button', { name: m.demo_diary_read_action() })
    if (read) fireEvent.click(read)
    await settle()
    fireEvent.click(screen.getByRole('button', { name: m.writing_flow_split_action() }))
    await settle()
    // The proposed memories carry their mood as a badge (UI-49), parted by hairlines rather than rims.
    expect(document.querySelectorAll('.badge').length).toBeGreaterThan(0)
    expectDustSeated(document.body, 3)
    fireEvent.click(screen.getByRole('button', { name: m.writing_flow_launch_action() }))
    await settle()
    const launched = scene.props!.scene.memories
    expect(launched.length).toBeGreaterThan(0)
    act(() => scene.props!.onSelectMemory(launched[0]!.id))
    await settle()
    expect(screen.getByTestId('star-preview')).toBeTruthy()
    expectDustSeated(document.body, 3)
    const badgesBefore = document.querySelectorAll('.badge').length
    fireEvent.click(screen.getByRole('button', { name: m.star_detail_open_diary() }))
    await settle()
    // The reader names the memories its diary split into, as badges, never as rimmed chips.
    expect(document.querySelectorAll('.badge').length).toBeGreaterThan(badgesBefore)
    expectDustSeated(document.body, 2)
  })
})
