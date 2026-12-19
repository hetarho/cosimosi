// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react'
import { type ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { dustViewportHosts } from '@cosimosi/3d-renderer'
import { DustChromeHost } from '../../../widgets/dust-chrome-host/index.ts'
import { UniverseCanvasWidget } from '../../../widgets/universe-canvas/index.ts'

// Render the two DOM hosts together. The GPU never starts in this test, so only the
// page-side ownership can keep a second canvas out during a visibility change.
const visit = vi.hoisted(() => ({ flight: null as object | null }))
vi.mock('@cosimosi/universe-render', () => ({
  UNIVERSE_BACKDROP: { web: {} },
  useUniverseScene: () => ({}),
  useInnerSky: () => visit,
  UniverseSceneLayers: () => null,
}))
vi.mock('@cosimosi/observability/react', () => ({
  useObservabilityFacade: () => ({ getFeatureFlag: () => false }),
  ObservedErrorBoundary: ({ children }: { children: ReactNode }) => children,
}))
vi.mock('@cosimosi/3d-renderer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cosimosi/3d-renderer')>()),
  UniverseCanvas: ({ children, active }: { children: ReactNode; active: boolean }) => (
    <div data-testid="scene" data-active={String(active)}>
      {children}
    </div>
  ),
  DustChromeLayer: ({ coversViewport = true, pointsOnly = false }) =>
    coversViewport && !pointsOnly ? <i data-testid="viewport-dust" /> : null,
}))

afterEach(() => {
  cleanup()
  visit.flight = null
  vi.restoreAllMocks()
})

it('keeps the same dust layer and a single viewport through entry, parking, resume and exit', () => {
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  const app = () => (
    <>
      <UniverseCanvasWidget />
      <DustChromeHost canDraw={() => true} />
    </>
  )
  const view = render(app())
  const scene = screen.getByTestId('scene')
  const dust = screen.getByTestId('viewport-dust')
  visit.flight = {}
  view.rerender(app())
  expect(screen.getByTestId('viewport-dust')).toBe(dust)
  for (const state of ['hidden', 'visible'] as const) {
    visibility.mockReturnValue(state)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(dustViewportHosts.present()).toBe(true)
    expect(screen.getByTestId('scene')).toBe(scene)
    expect(scene.getAttribute('data-active')).toBe(String(state === 'visible'))
    expect(screen.getByTestId('viewport-dust')).toBe(dust)
  }
  visit.flight = null
  view.rerender(app())
  expect(screen.getByTestId('viewport-dust')).toBe(dust)
  view.unmount()
  expect(dustViewportHosts.present()).toBe(false)
})
