import { act, render } from '@testing-library/react-native'

import { defaultLocale, m, setActiveLocale } from '@cosimosi/i18n'
import { useEarnRequestStore } from '@cosimosi/twinkle'

import { StardustOverlay } from './StardustOverlay.tsx'

// The earn guide is the overlay's own panel. Its balance read and error toast are out of scope here,
// so the two hooks that reach for a transport are stubbed to a settled, error-free read.
jest.mock('@cosimosi/twinkle/react', () => ({
  ...jest.requireActual('@cosimosi/twinkle/react'),
  useInvalidateTwinkleBalance: () => jest.fn(),
  useTwinkleBalanceQuery: () => ({ error: null }),
}))
jest.mock('@cosimosi/achievement/react', () => ({ useInvalidateAchievements: () => jest.fn() }))
jest.mock('@cosimosi/errors/react', () => ({ useErrorToast: () => jest.fn() }))

// DIARY-29, TWINK-34: a shortfall in the diary reader raises the earn request and the universe screen
// consumes it. The screen stays mounted under the reader, so it must wait until it is on top again.
describe('StardustOverlay (mobile) — the earn request', () => {
  beforeEach(() => {
    setActiveLocale(defaultLocale)
    useEarnRequestStore.getState().clear()
  })

  it('leaves a request pending while the screen is not active, and consumes it once it is', () => {
    const view = render(<StardustOverlay active={false} />)
    act(() => useEarnRequestStore.getState().request())
    expect(useEarnRequestStore.getState().requested).toBe(true)
    expect(view.queryByText(m.twinkle_charge_action())).toBeNull()

    view.rerender(<StardustOverlay active />)
    expect(useEarnRequestStore.getState().requested).toBe(false)
    expect(view.getByText(m.twinkle_charge_action())).toBeTruthy()
  })

  it('consumes a request at once while the screen is active', () => {
    const view = render(<StardustOverlay />)
    act(() => useEarnRequestStore.getState().request())
    expect(useEarnRequestStore.getState().requested).toBe(false)
    expect(view.getByText(m.twinkle_charge_action())).toBeTruthy()
  })
})
