// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { createRouterTransport } from '@connectrpc/connect'
import { TransportProvider } from '@connectrpc/connect-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect, type ReactNode } from 'react'
import { createActor } from 'xstate'

import userEvent from '@testing-library/user-event'

import { MemoryService } from '@cosimosi/api-client'
import { ErrorToastContext } from '@cosimosi/errors/react'
import {
  UNIVERSE_DEFAULT_VIEW_MODE,
  resetUniverseUserState,
  useUniverseViewStore,
} from '@cosimosi/universe'
import { useDecorationRequestStore } from '@cosimosi/store'
import { universeNavigationMachine } from '@cosimosi/universe/scene'

import { defaultLocale, m, setActiveLocale } from '../../../shared/i18n/index.ts'
import {
  attachDrawingHost,
  stepDustFrame,
  stubCoverLayout,
  type TestBox,
} from '../../../shared/testing/index.ts'

// The canvas, the preview renderer and the flows that are not under test run no GPU in jsdom: they
// are stood in for, so what is left is the HUD, the star panel and the writing sheet the page lays out.
// The canvas stand-in drives the inner-sky visit the real widget hands its overlay: entering swaps
// in a flight, leaving drops it.
vi.mock('../../../widgets/universe-canvas/index.ts', async () => {
  const { useState } = await import('react')
  return {
    UniverseCanvasWidget: ({
      Overlay,
    }: {
      Overlay?: (props: { visit: Record<string, unknown> }) => ReactNode
    }) => {
      const [flight, setFlight] = useState<{ keys: Set<string> } | null>(null)
      const visit = {
        flight,
        phase: flight ? 'inside' : 'outside',
        quote: null,
        focus: -1,
        selected: undefined,
        count: 2,
        enter: () => setFlight({ keys: new Set() }),
        leave: () => setFlight(null),
        pick: () => {},
        travel: () => {},
        select: () => {},
      }
      return (
        <>
          <div data-testid="canvas" />
          {Overlay ? <Overlay visit={visit} /> : null}
        </>
      )
    },
  }
})
vi.mock('../../../widgets/recall-flow/index.ts', () => ({ RecallFlowSheet: () => null }))
vi.mock('../../../widgets/deletion-flow/index.ts', () => ({ DeletionFlowSheet: () => null }))
// The panel stands in as the real one's frame: a `Sheet` opened by the one-slot decoration request.
vi.mock('../../../widgets/decoration-panel/index.ts', async () => {
  const { useDecorationRequestStore } = await import('@cosimosi/store')
  const { Sheet } = await import('@cosimosi/ui')
  return {
    DecorationPanelSheet: () => {
      const requested = useDecorationRequestStore((state) => state.requested)
      const clear = useDecorationRequestStore((state) => state.clear)
      return (
        <Sheet open={requested} onClose={clear} closeLabel="close panel" ariaLabel="decoration">
          panel body
        </Sheet>
      )
    },
  }
})
vi.mock('@cosimosi/universe-render', async () => {
  const { createContext } = await import('react')
  const Active = createContext(true)
  return {
    StarPreviewActivity: ({ children }: { active: boolean; children: ReactNode }) => (
      <Active.Provider value>{children}</Active.Provider>
    ),
    StarPreview: () => {
      useEffect(() => {}, [])
      return <div data-testid="star-preview" />
    },
  }
})
vi.mock('@cosimosi/observability/react', () => ({
  ObservedErrorBoundary: ({ children }: { children: ReactNode }) => children,
}))
vi.mock('@cosimosi/store/react', () => ({ useWornOrnaments: () => ({}) }))
vi.mock('@cosimosi/memory/react', () => ({
  useProvenanceQuery: () => ({ entries: [], status: 'ready', retry: () => undefined }),
}))

const screenController = vi.hoisted(() => ({ navigation: null as unknown, firstRun: true }))
vi.mock('@cosimosi/universe/react', async (importOriginal) => {
  const original = await importOriginal<typeof import('@cosimosi/universe/react')>()
  return {
    ...original,
    useUniverseScreen: () => ({
      navigationActorRef: screenController.navigation,
      tour: {
        active: false,
        anchorRect: null,
        progress: null,
        skip: () => {},
        remeasure: () => {},
      },
      tourCaption: () => '',
      firstRun: screenController.firstRun,
      handleRecallRequested: () => {},
      handleOpenDiary: () => {},
      handleLetGo: () => {},
      handleDeleteSourceDiary: () => {},
    }),
  }
})

const { UniversePage } = await import('./UniversePage.tsx')

let release: () => void
let restoreLayout: (() => void) | null = null
const clients: QueryClient[] = []

beforeEach(() => {
  setActiveLocale(defaultLocale)
  release = attachDrawingHost()
  screenController.firstRun = true
  useUniverseViewStore.getState().choose(UNIVERSE_DEFAULT_VIEW_MODE)
  useDecorationRequestStore.getState().clear()
})

afterEach(() => {
  cleanup()
  restoreLayout?.()
  restoreLayout = null
  release()
  for (const client of clients.splice(0)) client.clear()
  resetUniverseUserState()
})

const flush = () => act(async () => {})

const box = (left: number, top: number, width: number, height: number): TestBox => ({
  left,
  top,
  width,
  height,
})

// What the page puts on screen, found even while covered (a covered control leaves the accessibility
// tree, so these are looked up with `hidden`).
function chrome() {
  const named = (name: string | RegExp) => screen.getByRole('button', { name, hidden: true })
  const balances = screen.getAllByRole('button', {
    name: m.twinkle_balance_title(),
    hidden: true,
  })
  const clockLabel = screen.getByText(m.universe_time_hud_label())
  return {
    viewToggle: screen
      .getAllByRole('button', { hidden: true })
      .find((button) => button.hasAttribute('aria-pressed'))!,
    // The wide form, then the phone form: only one of the pair has a box at a given width.
    balanceWide: balances[0]!,
    balancePhone: balances[1]!,
    clock: clockLabel.closest('[data-sequence-anchor]')!.parentElement as HTMLElement,
    settings: named(m.universe_home_settings()),
    decorate: named(m.store_open_action()),
    archive: named(m.diary_reader_title()),
    write: named(m.universe_home_write()),
    innerSky: named(m.inner_sky_enter()),
    firstRun: screen.getByText(m.universe_first_run_welcome()),
  }
}

type Chrome = ReturnType<typeof chrome>

async function mountUniverse(onOpenDiary = () => {}) {
  const navigation = createActor(universeNavigationMachine).start()
  screenController.navigation = navigation
  const transport = createRouterTransport(({ service }) => {
    service(MemoryService, {
      getUniverse: () => ({ memories: [], neurons: [], synapses: [], universeTime: '' }),
    })
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })
  clients.push(client)
  render(
    <TransportProvider transport={transport}>
      <QueryClientProvider client={client}>
        <ErrorToastContext.Provider value={vi.fn()}>
          <UniversePage onOpenDiary={onOpenDiary} />
        </ErrorToastContext.Provider>
      </QueryClientProvider>
    </TransportProvider>,
  )
  await flush()
  return navigation
}

/** The registry reads a surface that opens on a host's frame, a tick after it mounts. */
async function settle() {
  await flush()
  act(() => stepDustFrame())
  await flush()
  act(() => stepDustFrame())
  await flush()
}

const isCovered = (element: Element) => element.hasAttribute('data-dust-covered')
const isHidden = (element: Element) => getComputedStyle(element).visibility === 'hidden'

function expectGone(element: Element) {
  expect(isCovered(element)).toBe(true)
  expect(isHidden(element)).toBe(true)
}
function expectShown(element: Element) {
  expect(isCovered(element)).toBe(false)
  expect(isHidden(element)).toBe(false)
}

/** Every element a keyboard visits in one lap of the page. */
async function tabLap(user: ReturnType<typeof userEvent.setup>) {
  const visited: Element[] = []
  for (let step = 0; step < 40; step += 1) {
    await user.tab()
    const now = document.activeElement
    if (!now || visited.includes(now)) break
    visited.push(now)
  }
  return visited
}

// Wide: the sheet takes the right 22rem of a 1200 x 800 window, full height.
const WIDE_SHEET = box(848, 0, 352, 800)
// Narrow: a 390 x 800 window, the sheet is the lower part, full width.
const NARROW_SHEET = box(0, 480, 390, 320)

function layoutWide(c: Chrome, sheet = WIDE_SHEET) {
  return new Map<Element, TestBox>([
    [c.viewToggle, box(24, 24, 120, 32)],
    [c.innerSky, box(24, 68, 140, 32)],
    [c.clock, box(540, 24, 130, 20)],
    // The wide balance reads on one line and runs under the sheet's left edge.
    [c.balanceWide, box(776, 60, 400, 32)],
    [c.settings, box(1136, 104, 40, 40)],
    [c.decorate, box(1136, 152, 40, 40)],
    [c.archive, box(1136, 200, 40, 40)],
    [c.write, box(500, 720, 200, 48)],
    [c.firstRun, box(450, 680, 300, 20)],
    [document.querySelector('section[aria-label="decoration"]')!, sheet],
  ])
}

function layoutNarrow(c: Chrome, sheet = NARROW_SHEET) {
  return new Map<Element, TestBox>([
    [c.viewToggle, box(16, 16, 110, 32)],
    [c.clock, box(16, 52, 130, 20)],
    [c.balancePhone, box(320, 60, 54, 60)],
    [c.settings, box(334, 128, 40, 40)],
    [c.decorate, box(334, 176, 40, 40)],
    [c.archive, box(334, 224, 40, 40)],
    // Above writing, centred, and under the sheet's top edge.
    [c.innerSky, box(125, 640, 140, 32)],
    [c.firstRun, box(45, 690, 300, 20)],
    [c.write, box(95, 724, 200, 48)],
    [document.querySelector('section[aria-label="decoration"]')!, sheet],
  ])
}

describe('the universe chrome under an open decoration panel (UI-70, UI-69)', () => {
  it('wide: hides the balance and the toolbar under the sheet, keeps the rest usable, and gives it all back on close', async () => {
    const navigation = await mountUniverse()
    const c = chrome()
    const boxes = new Map<Element, TestBox>()
    restoreLayout = stubCoverLayout(boxes)
    const user = userEvent.setup()

    // The sheet is not open yet: its section does not exist, so lay the page out first.
    await user.click(c.decorate)
    await flush()
    for (const [element, placed] of layoutWide(c)) boxes.set(element, placed)
    await settle()

    // Under the sheet: gone whole — the balance too, though it begins well left of the sheet's edge.
    for (const covered of [c.balanceWide, c.settings, c.decorate, c.archive]) expectGone(covered)
    expect(screen.queryByRole('button', { name: m.twinkle_balance_title() })).not.toBe(
      c.balanceWide,
    )
    for (const name of [
      m.universe_home_settings(),
      m.store_open_action(),
      m.diary_reader_title(),
    ]) {
      expect(screen.queryByRole('button', { name })).toBeNull()
    }
    // Beside the sheet: untouched.
    for (const shown of [c.viewToggle, c.clock, c.write, c.innerSky, c.firstRun]) expectShown(shown)

    // Not focusable: a lap of the keyboard never lands on a covered control.
    const visited = await tabLap(user)
    for (const covered of [c.balanceWide, c.settings, c.decorate, c.archive]) {
      expect(visited).not.toContain(covered)
    }
    for (const reached of [c.viewToggle, c.write, c.innerSky]) expect(visited).toContain(reached)

    // The view toggle still answers while the sheet is open.
    const before = useUniverseViewStore.getState().mode
    await user.click(c.viewToggle)
    expect(useUniverseViewStore.getState().mode).not.toBe(before)

    // Closing brings every covered one back.
    await user.click(screen.getByRole('button', { name: 'close panel' }))
    await settle()
    for (const back of [c.balanceWide, c.settings, c.decorate, c.archive]) expectShown(back)
    expect(screen.getByRole('button', { name: m.universe_home_settings() })).toBe(c.settings)
    navigation.stop()
  })

  it('narrow: hides whole whatever the bottom sheet overlaps and keeps what lies above its top edge', async () => {
    const navigation = await mountUniverse()
    const c = chrome()
    const boxes = new Map<Element, TestBox>()
    restoreLayout = stubCoverLayout(boxes)
    const user = userEvent.setup()

    await user.click(c.decorate)
    await flush()
    for (const [element, placed] of layoutNarrow(c)) boxes.set(element, placed)
    await settle()

    for (const covered of [c.write, c.firstRun, c.innerSky]) expectGone(covered)
    expect(screen.queryByRole('button', { name: m.universe_home_write() })).toBeNull()
    expect(screen.queryByRole('button', { name: m.inner_sky_enter() })).toBeNull()
    for (const shown of [
      c.viewToggle,
      c.clock,
      c.balancePhone,
      c.settings,
      c.decorate,
      c.archive,
    ]) {
      expectShown(shown)
    }

    await user.click(screen.getByRole('button', { name: 'close panel' }))
    await settle()
    for (const back of [c.write, c.firstRun, c.innerSky]) expectShown(back)
    navigation.stop()
  })

  it('hides a balance wider than the sheet whole, not half beside it', async () => {
    const navigation = await mountUniverse()
    const c = chrome()
    const boxes = new Map<Element, TestBox>()
    restoreLayout = stubCoverLayout(boxes)
    const user = userEvent.setup()

    await user.click(c.decorate)
    await flush()
    // A 520-wide reading against a 352-wide sheet: only its right edge is under the sheet.
    for (const [element, placed] of layoutWide(c)) boxes.set(element, placed)
    boxes.set(c.balanceWide, box(700, 60, 520, 32))
    await settle()

    expectGone(c.balanceWide)
    expect(c.balanceWide.getBoundingClientRect().left).toBeLessThan(WIDE_SHEET.left)
    navigation.stop()
  })

  it('leaves the universe beside the panel as it was: no scrim, no focus trap, no second balance line', async () => {
    const navigation = await mountUniverse()
    const c = chrome()
    const boxes = new Map<Element, TestBox>()
    restoreLayout = stubCoverLayout(boxes)
    const user = userEvent.setup()

    await user.click(c.decorate)
    await flush()
    for (const [element, placed] of layoutWide(c)) boxes.set(element, placed)
    await settle()

    expect(document.querySelector('.dust-scrim')).toBeNull()
    expect(screen.getByTestId('canvas')).toBeTruthy()
    // The panel states no balance of its own (DECOR-8: the save button owns the total and the shortfall).
    const panel = document.querySelector('section[aria-label="decoration"]')!
    expect(panel.textContent).not.toContain(m.twinkle_balance_title())
    navigation.stop()
  })
})
