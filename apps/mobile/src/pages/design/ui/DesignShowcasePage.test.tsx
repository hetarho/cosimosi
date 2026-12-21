import { cleanup, render } from '@testing-library/react-native'

import { createObservabilityFacade, platformFeatureFlags } from '@cosimosi/observability'
import { ObservabilityProvider } from '@cosimosi/observability/react'

import { T } from '../lib/showcase-copy.ts'
import { DesignShowcasePage } from './DesignShowcasePage.tsx'

jest.mock('./foundations-panel.tsx', () => ({ FoundationsPanel: () => 'foundations-panel' }))
jest.mock('./primitives-panel.tsx', () => ({ PrimitivesPanel: () => 'primitives-panel' }))
jest.mock('./patterns-panel.tsx', () => ({ PatternsPanel: () => 'patterns-panel' }))
jest.mock('./universe-panel.tsx', () => ({ UniversePanel: () => 'universe-panel' }))

afterEach(cleanup)

function mount(enabled: boolean) {
  const flagRegistry = enabled
    ? platformFeatureFlags.withOverrides({ 'platform.diagnosticsSurface': true })
    : platformFeatureFlags
  const facade = createObservabilityFacade({ flagRegistry })
  const view = render(
    <ObservabilityProvider facade={facade}>
      <DesignShowcasePage onBack={() => {}} />
    </ObservabilityProvider>,
  )
  return { view, facade }
}

describe('DesignShowcasePage gate', () => {
  it('shows only the unavailable line and back control when the flag is off', () => {
    const { view, facade } = mount(false)
    expect(view.getByText(T.unavailable)).toBeTruthy()
    expect(view.getByText(T.back)).toBeTruthy()
    expect(view.queryByText(T.title)).toBeNull()
    for (const panel of ['foundations', 'primitives', 'patterns', 'universe']) {
      expect(view.queryByText(`${panel}-panel`)).toBeNull()
    }
    facade.dispose()
  })

  it('renders the showcase when the flag is on', () => {
    const { view, facade } = mount(true)
    expect(view.getByText(T.title)).toBeTruthy()
    expect(view.queryByText(T.unavailable)).toBeNull()
    facade.dispose()
  })
})
