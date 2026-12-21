// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRouterTransport } from '@connectrpc/connect'
import { TransportProvider } from '@connectrpc/connect-query'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect, type ReactNode } from 'react'
import { createActor } from 'xstate'

import { MemoryService } from '@cosimosi/api-client'
import { createEmotion } from '@cosimosi/emotion'
import { ErrorToastContext } from '@cosimosi/errors/react'
import type { EpisodicMemory } from '@cosimosi/memory'
import {
  resetUniverseUserState,
  useEpisodicMemoryStore,
  useUniverseViewStore,
} from '@cosimosi/universe'
import { useDecorationRequestStore } from '@cosimosi/store'
import { universeNavigationMachine } from '@cosimosi/universe/scene'

import { defaultLocale, m, setActiveLocale } from '../../../shared/i18n/index.ts'
import { attachDrawingHost } from '../../../shared/testing/index.ts'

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
vi.mock('../../../widgets/decoration-panel/index.ts', () => ({ DecorationPanelSheet: () => null }))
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

const screenController = vi.hoisted(() => ({ navigation: null as unknown }))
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
      firstRun: false,
      handleRecallRequested: () => {},
      handleOpenDiary: () => {},
      handleLetGo: () => {},
      handleDeleteSourceDiary: () => {},
    }),
  }
})

const { UniversePage } = await import('./UniversePage.tsx')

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

let release: () => void
const clients: QueryClient[] = []

beforeEach(() => {
  setActiveLocale(defaultLocale)
  release = attachDrawingHost()
  useEpisodicMemoryStore.getState().clear()
  useEpisodicMemoryStore.getState().reconcile([memory])
})

afterEach(() => {
  cleanup()
  release()
  for (const client of clients.splice(0)) client.clear()
  resetUniverseUserState()
  useEpisodicMemoryStore.getState().clear()
})

// A utility that draws an edge of its own: a border, a ring or a shadow beside the primitive's seam.
const OWN_EDGE =
  /(?<![\w-])(?:border(?:-(?!transparent)[\w./[\]-]+)?|shadow-(?:sm|md|lg|xl))(?![\w-])/

describe('UniversePage under a drawing host (UI-66)', () => {
  it('seats every surface in the canvas form, with no second edge, over the HUD, the star panel and the writing sheet', async () => {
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
            <UniversePage onOpenDiary={() => {}} />
          </ErrorToastContext.Provider>
        </QueryClientProvider>
      </TransportProvider>,
    )
    act(() => navigation.send({ type: 'SELECT', nodeId: memory.id }))
    fireEvent.click(screen.getByRole('button', { name: m.universe_home_write() }))
    await act(async () => {})

    const surfaces = [...document.querySelectorAll('[data-dust]')]
    // The view toggle, the star panel and the writing sheet each wear the material.
    expect(surfaces.filter((element) => element.getAttribute('role') === 'dialog')).toHaveLength(2)
    expect(surfaces.map((element) => element.getAttribute('data-dust'))).toEqual(
      surfaces.map(() => 'canvas'),
    )
    const transparent = (color: string) =>
      ['', 'transparent', 'rgba(0, 0, 0, 0)'].includes(color.trim())
    const drawn = (style: string, color: string) =>
      style !== '' && style !== 'none' && !transparent(color)
    for (const surface of surfaces) {
      const computed = getComputedStyle(surface)
      // jsdom runs no stylesheet, so the edge a slice adds by inline style or by a utility is what is
      // left to see: the surface carries none, and so never two edges at once.
      const border = drawn(computed.borderTopStyle, computed.borderTopColor)
      const outline = drawn(computed.outlineStyle, computed.outlineColor)
      expect(border).toBe(false)
      expect(border && outline).toBe(false)
      expect(surface.className.split(/\s+/).filter((name) => OWN_EDGE.test(name))).toEqual([])
    }
    // UI-44: the writing sheet spends its one accent on the step's committing action; every other
    // button in it, and the HUD's toggle, wears the normal dust.
    const sheet = screen.getByRole('dialog', { name: m.writing_flow_title() })
    const accented = [...sheet.querySelectorAll('button[data-dust]')].filter(
      (button) => button.getAttribute('data-dust-emphasis') === 'accent',
    )
    expect(accented.map((button) => button.textContent)).toEqual([m.writing_flow_split_action()])
    navigation.stop()
  })
})

describe('UniversePage inside the inner sky (CONSOL-26, UI-69)', () => {
  it('keeps every chrome control, each opening what it opens outside, and swaps only the inner-sky control', async () => {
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
    const onOpenDiary = vi.fn()
    const onOpenMe = vi.fn()
    render(
      <TransportProvider transport={transport}>
        <QueryClientProvider client={client}>
          <ErrorToastContext.Provider value={vi.fn()}>
            <UniversePage onOpenDiary={onOpenDiary} onOpenMe={onOpenMe} />
          </ErrorToastContext.Provider>
        </QueryClientProvider>
      </TransportProvider>,
    )
    const control = screen.getByRole('button', { name: m.inner_sky_enter() })
    fireEvent.click(control)
    await act(async () => {})
    expect(screen.getAllByRole('button', { name: m.inner_sky_leave() })).toEqual([control])
    expect(screen.queryByRole('button', { name: m.inner_sky_enter() })).toBeNull()

    expect(screen.getByText(m.universe_time_hud_label())).toBeTruthy()
    const mode = useUniverseViewStore.getState().mode
    fireEvent.click(screen.getByRole('button', { pressed: mode === 'pinned' }))
    expect(useUniverseViewStore.getState().mode).not.toBe(mode)
    fireEvent.click(screen.getByRole('button', { name: m.universe_home_settings() }))
    expect(onOpenMe).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: m.diary_reader_title() }))
    expect(onOpenDiary).toHaveBeenCalledOnce()
    act(() => useDecorationRequestStore.getState().clear())
    fireEvent.click(screen.getByRole('button', { name: m.store_open_action() }))
    expect(useDecorationRequestStore.getState().requested).toBe(true)
    const balance = screen
      .getAllByRole('button', { name: m.twinkle_balance_title() })
      .find((button) => button.getAttribute('aria-haspopup') === 'dialog')
    fireEvent.click(balance!)
    await act(async () => {})
    expect(screen.getByRole('dialog', { name: m.twinkle_balance_title() })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: m.universe_home_write() }))
    await act(async () => {})
    expect(screen.getByRole('dialog', { name: m.writing_flow_title() })).toBeTruthy()

    fireEvent.click(control)
    expect(screen.getByRole('button', { name: m.inner_sky_enter() })).toBe(control)
    navigation.stop()
  })
})
