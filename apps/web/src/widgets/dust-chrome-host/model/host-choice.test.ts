import { describe, expect, it } from 'vitest'

import { sharedHostShows } from './host-choice.ts'

describe('sharedHostShows', () => {
  it.each([
    [{ viewportHost: true, registryBusy: false, showing: false }, false],
    [{ viewportHost: true, registryBusy: true, showing: true }, false],
    [{ viewportHost: false, registryBusy: true, showing: false }, false],
    [{ viewportHost: false, registryBusy: false, showing: false }, true],
    [{ viewportHost: false, registryBusy: true, showing: true }, true],
  ])('%o → %s', (inputs, expected) => {
    expect(sharedHostShows(inputs)).toBe(expected)
  })
})
