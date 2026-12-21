import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import { StrictMode, useState } from 'react'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { SHEET_GESTURE } from '../lib/sheet-geometry.ts'
import { Button } from '../primitives/button.tsx'
import { Card } from '../primitives/card.tsx'
import { Dialog } from '../primitives/dialog.tsx'
import { Sheet } from '../primitives/sheet.tsx'

import { dustRegistry } from './dust-registry.ts'
import { useCoveredChrome, useDustHostAnnouncement, useDustSurface } from './use-dust-surface.ts'

function Surface({ leaving = false }: { leaving?: boolean }) {
  const { register, material } = useDustSurface<HTMLDivElement>('panel', { leaving })
  return <div ref={register} data-dust={material} data-testid="surface" />
}

const flush = () => act(async () => {})

describe('useDustSurface', () => {
  it("registers once for the element's lifetime, through StrictMode's double effects", async () => {
    const before = dustRegistry.surfaces().length
    const view = render(
      <StrictMode>
        <Surface />
      </StrictMode>,
    )
    await flush()
    const added = dustRegistry.surfaces().slice(before)
    expect(added).toHaveLength(1)
    const [record] = added

    view.rerender(
      <StrictMode>
        <Surface leaving />
      </StrictMode>,
    )
    await flush()
    // The same registration, now leaving — not a second one.
    expect(dustRegistry.surfaces().slice(before)).toHaveLength(1)
    expect(dustRegistry.surfaces().slice(before)[0]?.id).toBe(record!.id)
    expect(record!.leaving).toBe(true)

    view.unmount()
    await flush()
    expect(dustRegistry.surfaces()).toHaveLength(before)
  })

  it('releases every subscription and claim as the same node switches material', async () => {
    const host = dustRegistry.attachHost()
    const before = dustRegistry.surfaces().length
    const subscribe = dustRegistry.subscribe
    const active = new Set<() => void>()
    const listener = vi.spyOn(dustRegistry, 'subscribe').mockImplementation((callback) => {
      active.add(callback)
      const stop = subscribe(callback)
      return () => {
        active.delete(callback)
        stop()
      }
    })
    function Toggle({ enabled }: { enabled: boolean }) {
      const { register, attributes } = useDustSurface<HTMLButtonElement>('button-outlined', {
        enabled,
      })
      return <button ref={register} {...attributes} type="button" />
    }
    const view = render(
      <StrictMode>
        <Toggle enabled={false} />
      </StrictMode>,
    )
    try {
      for (let i = 0; i < 12; i++) {
        view.rerender(
          <StrictMode>
            <Toggle enabled />
          </StrictMode>,
        )
        await flush()
        expect(active.size).toBe(1)
        const added = dustRegistry.surfaces().slice(before)
        expect(added).toHaveLength(1)
        const { id } = added[0]!
        await act(async () => host.claim(id, true))
        view.rerender(
          <StrictMode>
            <Toggle enabled={false} />
          </StrictMode>,
        )
        await flush()
        expect(active.size).toBe(0)
        expect(dustRegistry.drawn(id)).toBe(false)
        expect(dustRegistry.surfaces()).toHaveLength(before)
      }
    } finally {
      view.unmount()
      await flush()
      listener.mockRestore()
      host.release()
    }
    expect(active.size).toBe(0)
  })

  it('wears the canvas form from the first frame when a host exists', async () => {
    const host = dustRegistry.attachHost()
    try {
      const view = render(<Surface />)
      expect(view.getByTestId('surface').getAttribute('data-dust')).toBe('canvas')
      await flush()
      expect(view.getByTestId('surface').getAttribute('data-dust')).toBe('canvas')
      view.unmount()
      await flush()
    } finally {
      host.release()
    }
    const view = render(<Surface />)
    expect(view.getByTestId('surface').getAttribute('data-dust')).toBe('css')
    view.unmount()
    await flush()
  })

  it('starts in the canvas form when a canvas mounting in the same commit announces itself, even one rendered after it', async () => {
    // The announcement is a layout effect of a LATER sibling, so the surface has already rendered
    // as CSS once; it must be corrected before paint, not a frame after.
    function Canvas() {
      useDustHostAnnouncement()
      return null
    }
    const view = render(
      <>
        <Surface />
        <Canvas />
      </>,
    )
    expect(view.getByTestId('surface').getAttribute('data-dust')).toBe('canvas')
    await flush()
    expect(view.getByTestId('surface').getAttribute('data-dust')).toBe('canvas')

    // The canvas goes before its renderer ever started: nothing is left waiting on it.
    view.rerender(
      <>
        <Surface />
      </>,
    )
    await flush()
    expect(view.getByTestId('surface').getAttribute('data-dust')).toBe('css')
    view.unmount()
    await flush()
  })

  it('stays whole in CSS when a host attaches after it has painted, and changes form only once that host draws it', async () => {
    const view = render(<Surface />)
    await flush()
    const element = view.getByTestId('surface')
    expect(element.getAttribute('data-dust')).toBe('css')

    let host: ReturnType<typeof dustRegistry.attachHost> | null = null
    await act(async () => {
      host = dustRegistry.attachHost()
    })
    expect(element.getAttribute('data-dust')).toBe('css')

    const record = dustRegistry.surfaces().at(-1)!
    expect(record.arrived).toBe(true)
    await act(async () => {
      host!.claim(record.id, true)
    })
    expect(element.getAttribute('data-dust')).toBe('canvas')
    await act(async () => {
      host!.release()
    })
    expect(element.getAttribute('data-dust')).toBe('css')
    view.unmount()
    await flush()
  })

  it('keeps its registration when the host remounts the element under the same hook', async () => {
    function Toggle() {
      const [key, setKey] = useState(0)
      const { register } = useDustSurface<HTMLDivElement>('toast')
      return (
        <>
          <div key={key} ref={register} />
          <button type="button" onClick={() => setKey((k) => k + 1)} />
        </>
      )
    }
    const before = dustRegistry.surfaces().length
    const view = render(<Toggle />)
    await flush()
    expect(dustRegistry.surfaces().length - before).toBe(1)
    await act(async () => {
      view.getByRole('button').click()
    })
    await flush()
    // A new element is a new surface; the old one is gone, never two at once.
    expect(dustRegistry.surfaces().length - before).toBe(1)
    view.unmount()
    await flush()
  })

  it('registers a control with its role as its tone, and follows the role without registering again', async () => {
    function Action({ tone }: { tone: 'primary' | 'danger' }) {
      const { register } = useDustSurface<HTMLButtonElement>('button-contained', { tone })
      return <button type="button" ref={register} />
    }
    const before = dustRegistry.surfaces().length
    const view = render(<Action tone="danger" />)
    await flush()
    const [record] = dustRegistry.surfaces().slice(before)
    expect(record?.tone).toBe('danger')
    view.rerender(<Action tone="primary" />)
    await flush()
    const after = dustRegistry.surfaces().slice(before)
    expect(after).toHaveLength(1)
    expect(after[0]?.id).toBe(record!.id)
    expect(after[0]?.tone).toBe('primary')
    view.unmount()
    await flush()
  })
})

describe('covering surfaces (UI-70)', () => {
  const sources = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sources(path)
      return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : []
    })

  it('is set by Sheet and Dialog alone: no other primitive and no slice covers', () => {
    const root = join(process.cwd(), '..', '..')
    const setters = [join(root, 'packages', 'ui', 'src'), join(root, 'apps', 'web', 'src')]
      .flatMap(sources)
      .filter((file) => /\bcovers:\s*(?!false\b)[^\s,}]/.test(readFileSync(file, 'utf8')))
      .map((file) => relative(root, file))
      // The material itself defines the option and carries it through.
      .filter((file) => !file.startsWith('packages/ui/src/material/'))
      .sort()
    expect(setters).toEqual([
      'packages/ui/src/primitives/dialog.tsx',
      'packages/ui/src/primitives/sheet.tsx',
    ])
  })

  it('registers a Sheet and a Dialog as covering, the dialog outranking by its scrim, and a Card never', async () => {
    const before = dustRegistry.surfaces().length
    const view = render(
      <>
        <Card variant="glass">card</Card>
        <Sheet open onClose={() => {}} closeLabel="close" ariaLabel="sheet">
          body
        </Sheet>
        <Dialog open onClose={() => {}} closeLabel="close" ariaLabel="dialog">
          body
        </Dialog>
      </>,
    )
    await flush()
    const added = dustRegistry.surfaces().slice(before)
    expect(added.map(({ covers, scrim }) => ({ covers, scrim }))).toEqual(
      expect.arrayContaining([
        { covers: false, scrim: false },
        { covers: true, scrim: false },
        { covers: true, scrim: true },
      ]),
    )
    expect(added).toHaveLength(3)
    view.unmount()
    await flush()
  })

  it('hides a Button under an open Sheet and takes it out of the tab order, and gives it back on close', async () => {
    const css = readFileSync(join(process.cwd(), 'src', 'base.css'), 'utf8')
    const hide = /\[data-dust-covered\],\s*\[data-dust-covered\] \*\s*\{[^}]*\}/.exec(css)![0]
    const style = document.createElement('style')
    style.textContent = hide
    document.head.append(style)
    const rects = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const sheet = this.closest('section')
      if (sheet === this) return { left: 600, top: 0, width: 300, height: 800 } as DOMRect
      if (this.tagName === 'BUTTON' && !sheet)
        return { left: 620, top: 20, width: 80, height: 30 } as DOMRect
      return { left: 620, top: 60, width: 80, height: 30 } as DOMRect
    })
    function Screen({ open }: { open: boolean }) {
      return (
        <>
          <Button>under</Button>
          <Sheet open={open} onClose={() => {}} closeLabel="close" ariaLabel="sheet">
            body
          </Sheet>
        </>
      )
    }
    const user = userEvent.setup()
    try {
      const view = render(<Screen open={false} />)
      await flush()
      const under = screen.getByRole('button', { name: 'under' })
      expect(getComputedStyle(under).visibility).not.toBe('hidden')

      view.rerender(<Screen open />)
      await flush()
      await flush()
      expect(under.hasAttribute('data-dust-covered')).toBe(true)
      expect(getComputedStyle(under).visibility).toBe('hidden')
      // Hidden is out of the accessibility tree and the tab order: the first stop is the sheet's.
      expect(screen.queryByRole('button', { name: 'under' })).toBeNull()
      await user.tab()
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'close' }))
      const close = screen.getByRole('button', { name: 'close' })
      expect(close.hasAttribute('data-dust-covered')).toBe(false)

      view.rerender(<Screen open={false} />)
      await flush()
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, SHEET_GESTURE.settleMs + 50))
      })
      expect(under.hasAttribute('data-dust-covered')).toBe(false)
      expect(getComputedStyle(under).visibility).not.toBe('hidden')
      view.unmount()
    } finally {
      rects.mockRestore()
      style.remove()
    }
  })
})

describe('useCoveredChrome (UI-70)', () => {
  function Chrome() {
    const ref = useCoveredChrome<HTMLButtonElement>()
    return (
      <button ref={ref} type="button">
        balance
      </button>
    )
  }
  function Screen({ open }: { open: boolean }) {
    return (
      <>
        <Chrome />
        <Sheet open={open} onClose={() => {}} closeLabel="close" ariaLabel="sheet">
          body
        </Sheet>
      </>
    )
  }
  const hideRule = () => {
    const css = readFileSync(join(process.cwd(), 'src', 'base.css'), 'utf8')
    const style = document.createElement('style')
    style.textContent = /\[data-dust-covered\],\s*\[data-dust-covered\] \*\s*\{[^}]*\}/.exec(
      css,
    )![0]
    document.head.append(style)
    return style
  }
  const layout = () =>
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this.closest('section') === this && this.tagName === 'SECTION')
        return { left: 600, top: 0, width: 300, height: 800 } as DOMRect
      return { left: 620, top: 20, width: 80, height: 30 } as DOMRect
    })

  it.each([
    ['without a host', false],
    ['with a host attached', true],
  ])(
    'hides an element that wears no dust under an open Sheet and gives it back, %s',
    async (_name, hosted) => {
      const style = hideRule()
      const rects = layout()
      const host = hosted ? dustRegistry.attachHost() : null
      const user = userEvent.setup()
      try {
        const before = dustRegistry.surfaces().length
        const view = render(<Screen open={false} />)
        await flush()
        const chrome = screen.getByRole('button', { name: 'balance' })
        // Registered as nothing a host could draw.
        expect(dustRegistry.surfaces()).toHaveLength(before)
        expect(chrome.hasAttribute('data-dust')).toBe(false)

        view.rerender(<Screen open />)
        await flush()
        await flush()
        if (host) {
          // A host's frame measures the covering surface and carries the pass.
          for (const record of dustRegistry.surfaces().slice(before)) record.measure()
        }
        expect(chrome.hasAttribute('data-dust-covered')).toBe(true)
        expect(getComputedStyle(chrome).visibility).toBe('hidden')
        expect(screen.queryByRole('button', { name: 'balance' })).toBeNull()
        await user.tab()
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'close' }))

        view.rerender(<Screen open={false} />)
        await flush()
        expect(chrome.hasAttribute('data-dust-covered')).toBe(false)
        expect(screen.getByRole('button', { name: 'balance' })).toBeTruthy()
        view.unmount()
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, SHEET_GESTURE.settleMs + 50))
        })
      } finally {
        host?.release()
        rects.mockRestore()
        style.remove()
      }
    },
  )

  it('registers with the registry while mounted alone, through StrictMode', async () => {
    const add = vi.spyOn(dustRegistry, 'addChrome')
    try {
      const view = render(
        <StrictMode>
          <Chrome />
        </StrictMode>,
      )
      await flush()
      const handles = add.mock.results.map((result) => result.value as { element: Element })
      expect(handles.length).toBeGreaterThan(0)
      view.unmount()
      await flush()
      // Every handle went with its element: nothing is left to cover a removed node.
      expect(handles.every((handle) => !handle.element.isConnected)).toBe(true)
    } finally {
      add.mockRestore()
    }
  })
})
