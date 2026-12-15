// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { useEffect, type ReactNode } from 'react'

import { Button, TextField, dustRegistry } from '@cosimosi/ui'

// The renderer cannot run in jsdom. The stub canvas reports whether the sky's loop is asked to run;
// the stub dust layer attaches once the commit is done, as a renderer that has started does, and
// claims or declines every surface the registry holds.
const layer = vi.hoisted(() => ({ claim: true, props: null as Record<string, unknown> | null }))
const viewport = vi.hoisted(() => ({ held: 0 }))
vi.mock('@cosimosi/3d-renderer', () => ({
  DustChromeLayer: (props: { source: typeof dustRegistry; coversViewport?: boolean }) => {
    layer.props = props
    useEffect(() => {
      const host = props.source.attachHost()
      const answer = () => {
        for (const surface of props.source.surfaces()) host.claim(surface.id, layer.claim)
      }
      answer()
      // A host answers on its next frame, never inside the registry's own notification.
      const stop = dustRegistry.subscribe(() => queueMicrotask(answer))
      return () => {
        stop()
        host.release()
      }
    }, [props.source])
    return null
  },
  useDustViewportHost: () => {
    useEffect(() => {
      viewport.held++
      return () => {
        viewport.held--
      }
    }, [])
  },
  SkySphere: () => null,
  SkinProvider: ({ children }: { children: ReactNode }) => children,
  UniverseCanvas: ({ active, children }: { active?: boolean; children?: ReactNode }) => (
    <div data-testid="empty-sky-canvas" data-active={String(active ?? true)}>
      {children}
    </div>
  ),
  resolveActiveSkin: () => 'default',
  useSkin: () => ({ skin: { camera: { fov: 50 }, sky: { night: 0 } } }),
}))

vi.mock('@cosimosi/universe-render', () => ({ LatentStarField: () => null }))

vi.mock('@cosimosi/observability/react', () => ({
  ObservedErrorBoundary: ({ children }: { children: ReactNode }) => children,
}))

const { EmptySky } = await import('./EmptySky.tsx')

let visibility: DocumentVisibilityState = 'visible'

beforeEach(() => {
  layer.claim = true
  layer.props = null
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function setVisibility(next: DocumentVisibilityState) {
  act(() => {
    visibility = next
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

describe('EmptySky', () => {
  it('parks the sky while the document is hidden and resumes when it returns', () => {
    render(<EmptySky />)
    const canvas = () => screen.getByTestId('empty-sky-canvas').getAttribute('data-active')
    expect(canvas()).toBe('true')

    setVisibility('hidden')
    expect(canvas()).toBe('false')

    setVisibility('visible')
    expect(canvas()).toBe('true')
  })

  it('is the viewport host: draws the page chrome with the full pass and holds its place', () => {
    render(<EmptySky />)
    expect(layer.props).toMatchObject({ source: dustRegistry })
    expect(layer.props?.coversViewport ?? true).toBe(true)
    expect(layer.props?.pointsOnly).toBeUndefined()
    expect(viewport.held).toBe(1)
  })

  // The sign-in screen's composition: the sky pinned behind a column of a button and a field.
  function SignIn() {
    return (
      <>
        <div aria-hidden className="fixed inset-0">
          <EmptySky />
        </div>
        <TextField label="email" />
        <Button>sign in</Button>
      </>
    )
  }

  const forms = () =>
    [...document.querySelectorAll('[data-dust]')].map((element) =>
      element.getAttribute('data-dust'),
    )

  it('hands the button and the field to the canvas once its host attaches', async () => {
    render(<SignIn />)
    await act(async () => {})
    expect(screen.getByRole('button', { name: 'sign in' }).getAttribute('data-dust')).toBe('canvas')
    expect(forms().length).toBeGreaterThanOrEqual(2)
    expect(forms().every((form) => form === 'canvas')).toBe(true)
  })

  it('leaves the button and the field their CSS form when the host declines them', async () => {
    layer.claim = false
    render(<SignIn />)
    // Registration lands in a microtask and the host's verdict in the notification it causes.
    await act(async () => {})
    await act(async () => {})
    expect(screen.getByRole('button', { name: 'sign in' }).getAttribute('data-dust')).toBe('css')
    expect(forms().length).toBeGreaterThanOrEqual(2)
    expect(forms().every((form) => form === 'css')).toBe(true)
  })
})
