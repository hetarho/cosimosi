// @vitest-environment jsdom

import { StrictMode } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { UniverseCanvasProps } from '@cosimosi/3d-renderer'

import { ShowcaseCanvas } from './ShowcaseCanvas.tsx'

vi.mock('@cosimosi/3d-renderer', () => ({
  UniverseCanvas: ({ active = true, children }: UniverseCanvasProps) => (
    <div data-active={String(active)}>{children}</div>
  ),
}))

type Entry = Pick<IntersectionObserverEntry, 'isIntersecting' | 'intersectionRatio'>
const outside = { isIntersecting: false, intersectionRatio: 0 }
const partial = { isIntersecting: true, intersectionRatio: 0.2 }
const edge = { isIntersecting: true, intersectionRatio: 0 }
const observers: Observer[] = []

class Observer {
  readonly observe = vi.fn()
  readonly disconnect = vi.fn()

  constructor(private readonly notify: (entries: Entry[]) => void) {
    observers.push(this)
  }

  send(...entries: Entry[]) {
    act(() => this.notify(entries))
  }
}

let visibility: DocumentVisibilityState
function setVisibility(state: DocumentVisibilityState) {
  act(() => {
    visibility = state
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

beforeEach(() => {
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  vi.stubGlobal('IntersectionObserver', Observer)
})

afterEach(() => {
  cleanup()
  observers.length = 0
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const active = (name: string) => screen.getByText(name).getAttribute('data-active') === 'true'

describe('ShowcaseCanvas', () => {
  it('starts parked and runs each visible box, including two partial views and edge contact', () => {
    render(
      <section>
        <ShowcaseCanvas>sky</ShowcaseCanvas>
        <ShowcaseCanvas>stars</ShowcaseCanvas>
      </section>,
    )
    const sky = screen.getByText('sky')
    const states = () => [active('sky'), active('stars')]
    expect(states()).toEqual([false, false])
    expect(observers[0]!.observe).toHaveBeenCalledWith(sky.parentElement)
    expect(observers[1]!.observe).toHaveBeenCalledWith(screen.getByText('stars').parentElement)
    observers[0]!.send(edge)
    expect(states()).toEqual([true, false])
    observers[0]!.send(partial)
    observers[1]!.send(partial)
    expect(states()).toEqual([true, true])
    observers[0]!.send(partial, outside)
    expect(states()).toEqual([false, true])
    setVisibility('hidden')
    expect(states()).toEqual([false, false])
    setVisibility('visible')
    expect(states()).toEqual([false, true])
    observers[0]!.send(outside, partial)
    expect(states()).toEqual([true, true])
    expect(screen.getByText('sky')).toBe(sky)
  })

  it('honours an explicit pause even on a visible page without replacing the scene', () => {
    const view = render(<ShowcaseCanvas active={false}>sky</ShowcaseCanvas>)
    const sky = screen.getByText('sky')
    observers[0]!.send(partial)
    expect(active('sky')).toBe(false)
    view.rerender(<ShowcaseCanvas active>sky</ShowcaseCanvas>)
    expect(active('sky')).toBe(true)
    expect(screen.getByText('sky')).toBe(sky)
    expect(observers).toHaveLength(1)
  })

  it('disconnects on StrictMode replay and unmount, ignoring queued entries from the old observer', () => {
    const view = render(
      <StrictMode>
        <ShowcaseCanvas>sky</ShowcaseCanvas>
      </StrictMode>,
    )
    expect(observers).toHaveLength(2)
    expect(observers[0]!.disconnect).toHaveBeenCalledTimes(1)
    observers[1]!.send(partial)
    observers[0]!.send(outside)
    expect(active('sky')).toBe(true)
    view.unmount()
    expect(observers[1]!.disconnect).toHaveBeenCalledTimes(1)
  })

  it('falls back to document visibility without IntersectionObserver', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    render(<ShowcaseCanvas>sky</ShowcaseCanvas>)
    expect(active('sky')).toBe(true)
    setVisibility('hidden')
    expect(active('sky')).toBe(false)
    setVisibility('visible')
    expect(active('sky')).toBe(true)
  })
})
