// @vitest-environment jsdom
import { render, fireEvent, within, cleanup, act } from '@testing-library/react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import type { ReactNode } from 'react'
import { projectFlight, tickFlight, type SkyFlight } from '@cosimosi/universe/showcase'
import { InnerSkyPanel } from './inner-sky-panel.tsx'

// Drive the panel's frame callback directly, without a graphics device.
let frame: () => void
let sky: SkyFlight
vi.mock('./ShowcaseCanvas.tsx', () => ({
  ShowcaseCanvas: ({ children }: { children: ReactNode }) => children,
}))
vi.mock('@cosimosi/ui', () => ({ useReducedMotion: () => true }))
vi.mock('@cosimosi/universe-render', () => ({
  FlightScene: ({ flight, onFrame }: { flight: SkyFlight; onFrame: () => void }) => {
    sky = flight
    frame = () => {
      tickFlight(flight, 1 / 60)
      projectFlight(flight, 900, 600)
      onFrame()
    }
    return null
  },
}))
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})
function mount() {
  const { getByRole, container } = render(<InnerSkyPanel />)
  const dialog = container.querySelector('dialog')!
  dialog.showModal = () => {
    dialog.open = true
  }
  dialog.close = () => {
    dialog.open = false
  }
  const button = (name: string) => getByRole('button', { name })
  fireEvent.click(button('기억 안으로'))
  act(frame)
  return { button, dialog }
}
describe('flight controls', () => {
  it('keeps the quotation separate from reading, then returns to the selected star', () => {
    const { button, dialog } = mount()
    fireEvent.click(button('기억 지도 열기'))
    const search = within(dialog).getByRole('textbox')
    fireEvent.change(search, { target: { value: '강변 산책' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /강변 산책/ }))
    act(frame)
    expect(sky.focus).toBe(0)
    const pose = { ...sky.eye }
    fireEvent.click(button('강변 산책 · 선택'))
    expect(dialog.textContent).toContain('별가루 7개')
    expect(dialog.textContent).not.toContain('엄마와 나란히')
    expect(sky.paused).toBe(true)
    fireEvent.click(button('요지 보기'))
    expect(dialog.textContent).toContain('엄마와 나란히')
    fireEvent.click(button('다시 둘러보기'))
    expect(sky.paused).toBe(false)
    expect(sky.eye).toEqual(pose)
    fireEvent.click(button('바깥으로'))
    expect(sky.phase).toBe('outside')
  })
  it('can redirect the flight and return to the entry point', () => {
    const { button } = mount()
    const start = { ...sky.eye }
    fireEvent.click(button('하늘빛'))
    expect(sky.selectedHue).toBe(1)
    act(frame)
    expect(sky.eye).not.toEqual(start)
    fireEvent.click(button('처음 위치'))
    act(frame)
    expect(sky.eye).toEqual(start)
    expect(sky.selectedHue).toBe(-1)
  })
})
