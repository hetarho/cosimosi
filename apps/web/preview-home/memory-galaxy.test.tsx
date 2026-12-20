// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryClient } from '@cosimosi/api-client'
import { universeFromResponse } from '@cosimosi/memory'
import { createForceSimulation } from '@cosimosi/force-sim'
import { buildUniverseGraph } from '@cosimosi/universe/scene'
import { useInnerSky, type SceneAssembly, type InnerSkyVisit } from '@cosimosi/universe-render'
import { projectFlight, tickFlight, useEpisodicMemoryStore } from '@cosimosi/universe'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { useLayoutEffect } from 'react'
import { MemoryGalaxy } from '../src/features/explore-gists/index.ts'
import { MemoryReading } from '../src/widgets/star-detail/index.ts'
import { m } from '../src/shared/i18n/index.ts'
import { transport } from './transport.ts'

afterEach(() => {
  cleanup()
  useEpisodicMemoryStore.getState().clear()
})

it('reads one real preview passage in place, with no quotation, tour or flight on tap', async () => {
  const snapshot = universeFromResponse(await createMemoryClient(transport).getUniverse({}))
  const simulation = createForceSimulation(buildUniverseGraph(snapshot))
  expect(snapshot.memories).toHaveLength(48)
  const scene = {
    bridge: { coordinates: { current: simulation.coordinates } },
    paletteVersion: 0,
    nodeIndex: simulation.nodeIndex,
  } as unknown as SceneAssembly
  useEpisodicMemoryStore.getState().setAll(snapshot.memories)
  let visit!: InnerSkyVisit
  function App() {
    const current = useInnerSky(scene, 55, true, undefined, true)
    useLayoutEffect(() => {
      visit = current
    }, [current])
    return (
      <>
        <MemoryGalaxy visit={current} />
        {current.quote && (
          <MemoryReading episodicMemoryId={current.quote} onClose={current.close} />
        )}
      </>
    )
  }
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: m.inner_sky_enter() }))
  expect(screen.getAllByRole('button')).toHaveLength(1)
  const f = visit.flight!
  act(() => {
    tickFlight(f, 0.04)
    projectFlight(f, 1000, 600)
    visit.frame()
  })
  const origin = { ...f.eye }
  const surface = screen.getByLabelText(m.inner_sky_name(), { selector: 'div' })
  surface.setPointerCapture = vi.fn()
  vi.spyOn(surface, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1000, 600))
  const tap = { pointerId: 1, button: 0, clientX: 500, clientY: 300, pointerType: 'mouse' }
  fireEvent.pointerMove(surface, tap)
  expect(surface.hasAttribute('data-star-hover')).toBe(true)
  fireEvent.pointerDown(surface, tap)
  fireEvent.pointerUp(surface, tap)
  const row = snapshot.memories.find((memory) => memory.id === f.map.ids[24])!
  const dialog = await screen.findByRole('dialog', { name: row.name })
  expect(dialog.textContent).toContain(row.currentText)
  expect(f.leg).toBeNull()
  expect(f.eye).toEqual(origin)
  fireEvent.click(screen.getByRole('button', { name: m.common_dismiss() }))
  expect(f.paused).toBe(false)
  expect(f.eye).toEqual(origin)
  fireEvent.click(screen.getByRole('button', { name: m.inner_sky_leave() }))
  expect(visit.flight).toBeNull()
})
