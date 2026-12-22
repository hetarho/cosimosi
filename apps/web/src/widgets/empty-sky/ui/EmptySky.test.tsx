// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { Component, useEffect, type ComponentType, type ReactNode } from 'react'

import { Button, TextField, dustRegistry } from '@cosimosi/ui'
import { LATENT_WEB_DETAIL, universeLatentWeb } from '@cosimosi/universe/scene'

// The renderer cannot run in jsdom. The stub canvas reports whether the sky's loop is asked to run;
// the stub dust layer attaches once the commit is done, as a renderer that has started does, and
// claims or declines every surface the registry holds.
const layer = vi.hoisted(() => ({ claim: true, props: null as Record<string, unknown> | null }))
const viewport = vi.hoisted(() => ({ held: 0 }))
// What the two scene layers are handed, and whether the canvas throws while it renders.
const scene = vi.hoisted(() => ({
  bloom: { strength: 0.5, radius: 0.3, threshold: 1 },
  sky: null as Record<string, unknown> | null,
  web: null as Record<string, unknown> | null,
  throwOnRender: false,
}))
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
  PostFX: ({ bloom }: { bloom: unknown }) => {
    expect(bloom).toBe(scene.bloom)
    return <i data-testid="scene-pass" />
  },
  SkySphere: (props: Record<string, unknown>) => {
    scene.sky = props
    return null
  },
  SkinProvider: ({ children }: { children: ReactNode }) => children,
  UniverseCanvas: ({ active, children }: { active?: boolean; children?: ReactNode }) => {
    if (scene.throwOnRender) throw new Error('renderer threw while rendering')
    return (
      <div data-testid="empty-sky-canvas" data-active={String(active ?? true)}>
        {children}
      </div>
    )
  },
  resolveActiveSkin: () => 'default',
  useSkin: () => ({ skin: { camera: { fov: 50 }, sky: { night: 0 }, bloom: scene.bloom } }),
}))

vi.mock('@cosimosi/universe-render', () => ({
  LatentWebLayer: (props: Record<string, unknown>) => {
    scene.web = props
    return null
  },
}))

// A plain boundary with the observed one's shape: a throw below renders the fallback it was given.
vi.mock('@cosimosi/observability/react', () => ({
  ObservedErrorBoundary: class extends Component<
    { children?: ReactNode; fallback: ComponentType },
    { failed: boolean }
  > {
    override state = { failed: false }
    static getDerivedStateFromError() {
      return { failed: true }
    }
    override render() {
      const Fallback = this.props.fallback
      return this.state.failed ? <Fallback /> : this.props.children
    }
  },
}))

const { EmptySky } = await import('./EmptySky.tsx')
const { EMPTY_SKY_DUST_TWINKLE_RATE, EMPTY_SKY_RATE } = await import('../config/illustration.ts')

let visibility: DocumentVisibilityState = 'visible'
let reducedMotion = false

beforeEach(() => {
  layer.claim = true
  layer.props = null
  scene.sky = null
  scene.web = null
  scene.throwOnRender = false
  visibility = 'visible'
  reducedMotion = false
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  // The design system caches the first query it builds, so the answer is read live from a getter.
  vi.stubGlobal(
    'matchMedia',
    (query: string): MediaQueryList =>
      ({
        get matches() {
          return query.includes('prefers-reduced-motion') && reducedMotion
        },
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      }) as MediaQueryList,
  )
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const poster = () => document.querySelector('img[src="/landing-hero.png"]')

function setVisibility(next: DocumentVisibilityState) {
  act(() => {
    visibility = next
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

describe('EmptySky', () => {
  it('runs its loop from the first render with no input and moves both layers at the public pace', () => {
    render(<EmptySky />)
    // Active on the first commit: no pointer, key or visibility event was needed to start it.
    expect(screen.getByTestId('empty-sky-canvas').getAttribute('data-active')).toBe('true')
    expect(poster()).not.toBeNull()
    // The wash reads the public rate from a ref every frame, and the web's dust sparks at the public
    // pace; the web itself is unlit (no coordinate buffer) and the universe's own (no bench web).
    expect((scene.sky?.rateRef as { current: number } | undefined)?.current).toBe(EMPTY_SKY_RATE)
    expect(scene.sky?.reducedMotion).toBe(false)
    expect(scene.web?.paceScale).toBe(EMPTY_SKY_DUST_TWINKLE_RATE)
    expect(scene.web?.reducedMotion).toBe(false)
    expect(scene.web?.positions).toBeUndefined()
    expect(scene.web?.consumed).toEqual(new Set())
    expect(
      (scene.web?.web as { knots: { count: number } } | undefined)?.knots.count,
    ).toBeGreaterThan(0)
  })

  it('draws the shared universe web again on a later mount', () => {
    const view = render(<EmptySky />)
    const web = scene.web?.web
    view.unmount()
    scene.web = null
    render(<EmptySky />)
    expect(web).toBe(universeLatentWeb(LATENT_WEB_DETAIL.web))
    expect((scene.web as Record<string, unknown> | null)?.web).toBe(web)
  })

  it('mounts only the poster under reduced motion, never the canvas', () => {
    reducedMotion = true
    render(<EmptySky />)
    expect(poster()).not.toBeNull()
    expect(screen.queryByTestId('empty-sky-canvas')).toBeNull()
    expect(scene.sky).toBeNull()
    expect(scene.web).toBeNull()
  })

  it('leaves the poster showing when the canvas throws while it renders', () => {
    scene.throwOnRender = true
    // React reports a caught render error to the console; the boundary is what is under test.
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(<EmptySky />)
    expect(screen.queryByTestId('empty-sky-canvas')).toBeNull()
    expect(poster()).not.toBeNull()
  })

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

  // What the door renders: the poster and the canvas holding exactly its two layers.
  it('renders the door unchanged with no children: the poster first, then one canvas', () => {
    render(<EmptySky />)
    const canvas = screen.getByTestId('empty-sky-canvas')
    expect(poster()?.compareDocumentPosition(canvas)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(canvas.lastElementChild).toBe(screen.getByTestId('scene-pass'))
    expect(scene.sky?.facing).toBeUndefined()
    expect(scene.sky?.livePalette).toBe(false)
  })

  it('mounts children inside the same canvas, with one host announcement', () => {
    const announce = vi.spyOn(dustRegistry, 'announceHost')
    render(
      <EmptySky
        skyStops={[{ color: '#ffffff', weight: 1 }]}
        skyFacing={0}
        posterChildren={<i data-testid="stand-in" />}
      >
        <b data-testid="scene-layer" />
      </EmptySky>,
    )
    expect(screen.getAllByTestId('empty-sky-canvas')).toHaveLength(1)
    expect(screen.getByTestId('empty-sky-canvas').contains(screen.getByTestId('scene-layer'))).toBe(
      true,
    )
    expect(screen.getByTestId('empty-sky-canvas').lastElementChild).toBe(
      screen.getByTestId('scene-pass'),
    )
    expect(announce).toHaveBeenCalledTimes(1)
    expect(viewport.held).toBe(1)
    expect(scene.sky?.stops).toEqual([{ color: '#ffffff', weight: 1 }])
    expect(scene.sky?.facing).toBe(0)
    expect(scene.sky?.livePalette).toBe(true)
    // The stand-in lies over the poster and under the canvas.
    const standIn = screen.getByTestId('stand-in')
    expect(poster()?.compareDocumentPosition(standIn)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(standIn.compareDocumentPosition(screen.getByTestId('empty-sky-canvas'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })

  it('never mounts children under reduced motion, but keeps the stand-in', () => {
    reducedMotion = true
    render(
      <EmptySky posterChildren={<i data-testid="stand-in" />}>
        <b data-testid="scene-layer" />
      </EmptySky>,
    )
    expect(screen.queryByTestId('scene-layer')).toBeNull()
    expect(screen.getByTestId('stand-in')).not.toBeNull()
    expect(poster()).not.toBeNull()
  })

  it('takes children out with the canvas after a render-time throw', () => {
    scene.throwOnRender = true
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(
      <EmptySky posterChildren={<i data-testid="stand-in" />}>
        <b data-testid="scene-layer" />
      </EmptySky>,
    )
    expect(screen.queryByTestId('scene-layer')).toBeNull()
    expect(screen.getByTestId('stand-in')).not.toBeNull()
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
