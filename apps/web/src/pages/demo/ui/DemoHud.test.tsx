// @vitest-environment jsdom
import { StrictMode, useState } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { dustRegistry } from '@cosimosi/ui'

import { m } from '../../../shared/i18n/index.ts'
import {
  attachDrawingHost,
  stepDustFrame,
  stubCoverLayout,
  type TestBox,
} from '../../../shared/testing/index.ts'
import type { DemoTaste } from '../model/use-demo-run.ts'
import { DemoDecorationSheet } from './DemoDecorationSheet.tsx'
import { DemoHud } from './DemoHud.tsx'

afterEach(cleanup)

it('keeps both exit actions compact, reserves the broad band for writing and releases all three', async () => {
  const props = {
    phase: { kind: 'freePlay' } as const,
    displayTime: '2026-12-12',
    onDraw: vi.fn(),
    onAdvanceDays: vi.fn(),
    onOpenDecoration: vi.fn(),
    onSignUp: vi.fn(),
    onReset: vi.fn(),
  }
  const host = dustRegistry.attachHost()
  try {
    const view = render(
      <StrictMode>
        <DemoHud {...props} modalOpen={false} />
      </StrictMode>,
    )
    await act(async () => {})
    const button = (name: string) => screen.getByRole('button', { name })
    const signup = button(m.demo_signup_action())
    const reset = button(m.demo_reset_action())
    const write = button(m.universe_home_write())
    for (const control of [signup, reset, write]) expect(control.dataset.dust).toBe('canvas')
    expect(signup.dataset.dustEmphasis).toBe('normal')
    expect(reset.dataset.dustEmphasis).toBe('normal')
    expect(write.dataset.dustEmphasis).toBe('accent')
    const registered = dustRegistry.surfaces().map((surface) => surface.id)
    // The three actions above, and the HUD's text controls, whose dust only answers the hand.
    const worn = [...document.querySelectorAll<HTMLElement>('[data-dust]')]
    expect(registered).toHaveLength(worn.length)
    const others = worn.filter((control) => ![signup, reset, write].includes(control))
    expect(others).toHaveLength(worn.length - 3)
    for (const control of others) expect(control.classList.contains('btn-text')).toBe(true)
    view.rerender(
      <StrictMode>
        <DemoHud {...props} modalOpen />
      </StrictMode>,
    )
    await act(async () => {})
    expect(dustRegistry.surfaces().map((surface) => surface.id)).toEqual(registered)
    view.unmount()
    await act(async () => {})
    expect(dustRegistry.surfaces()).toHaveLength(0)
  } finally {
    host.release()
  }
})

// UI-70: the demo's chrome follows the same cover rule as the product's, under its own decoration sheet.
const box = (left: number, top: number, width: number, height: number): TestBox => ({
  left,
  top,
  width,
  height,
})
const taste: DemoTaste = {
  background: null,
  bodyShape: null,
  summaryShape: null,
  mote: null,
  moteField: null,
  palette: false,
}
const settle = async () => {
  await act(async () => {})
  act(() => stepDustFrame())
  await act(async () => {})
  act(() => stepDustFrame())
  await act(async () => {})
}
const covered = (element: Element) => element.hasAttribute('data-dust-covered')
const hidden = (element: Element) => getComputedStyle(element).visibility === 'hidden'

function Screen() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <DemoHud
        phase={{ kind: 'freePlay' }}
        modalOpen={false}
        displayTime="2026-12-12"
        onDraw={() => {}}
        onAdvanceDays={() => {}}
        onOpenDecoration={() => setOpen(true)}
        onSignUp={() => {}}
        onReset={() => {}}
      />
      <DemoDecorationSheet
        open={open}
        phase={{ kind: 'freePlay' }}
        taste={taste}
        canClose
        onApplyOrnament={() => {}}
        onApplyPalette={() => {}}
        onClose={() => setOpen(false)}
      />
    </>
  )
}

it.each([
  [
    'wide (the sheet takes the right edge)',
    box(848, 0, 352, 800),
    // decoration, sign-up, reset sit under the sheet; the clock and writing sit beside it.
    {
      decorate: box(1136, 80, 40, 40),
      signup: box(1000, 140, 80, 32),
      reset: box(1090, 140, 90, 32),
    },
    { clock: box(540, 24, 130, 20), write: box(500, 720, 200, 48) },
  ],
  [
    'wide, a clock cut by the sheet edge is hidden whole',
    box(848, 0, 352, 800),
    { clock: box(790, 24, 130, 20), decorate: box(1136, 80, 40, 40) },
    { write: box(500, 720, 200, 48) },
  ],
  [
    'narrow (the sheet is the lower part)',
    box(0, 480, 390, 320),
    { write: box(95, 724, 200, 48) },
    { clock: box(16, 52, 130, 20), decorate: box(334, 80, 40, 40), signup: box(180, 140, 80, 32) },
  ],
] as const)(
  'hides what the open decoration sheet overlaps whole and keeps the rest, %s',
  async (_name, sheetBox, under, beside) => {
    const release = attachDrawingHost()
    const boxes = new Map<Element, TestBox>()
    const restore = stubCoverLayout(boxes)
    try {
      const user = userEvent.setup()
      render(<Screen />)
      await act(async () => {})
      const named = (name: string) => screen.getByRole('button', { name, hidden: true })
      const places: Record<string, HTMLElement> = {
        decorate: named(m.store_open_action()),
        signup: named(m.demo_signup_action()),
        reset: named(m.demo_reset_action()),
        write: named(m.universe_home_write()),
        clock: screen.getByText(m.demo_time_hud_label()).closest('div')!.parentElement!,
      }
      await user.click(places.decorate!)
      await act(async () => {})
      boxes.set(document.querySelector('section')!, sheetBox)
      const placed = { ...under, ...beside } as Record<string, TestBox>
      for (const [key, rect] of Object.entries(placed)) boxes.set(places[key]!, rect)
      await settle()

      for (const key of Object.keys(under)) {
        expect(covered(places[key]!), `${key} is covered`).toBe(true)
        expect(hidden(places[key]!), `${key} is hidden`).toBe(true)
      }
      for (const key of Object.keys(beside)) {
        expect(covered(places[key]!), `${key} stays`).toBe(false)
        expect(hidden(places[key]!), `${key} stays visible`).toBe(false)
      }
      // A covered control is out of the accessibility tree.
      for (const key of Object.keys(under)) {
        expect(screen.queryAllByRole('button').includes(places[key]!)).toBe(false)
      }

      await user.click(screen.getByRole('button', { name: m.store_panel_close() }))
      await settle()
      for (const key of Object.keys(under)) {
        expect(covered(places[key]!), `${key} comes back`).toBe(false)
        expect(hidden(places[key]!)).toBe(false)
      }
    } finally {
      restore()
      release()
    }
  },
)
