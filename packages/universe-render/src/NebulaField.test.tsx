// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const { fields } = vi.hoisted(() => ({ fields: [] as Record<string, unknown>[] }))
vi.mock('@cosimosi/3d-renderer', () => ({
  ColorField: (props: Record<string, unknown>) => {
    fields.push(props)
    return null
  },
}))

import { NebulaField } from './NebulaField.tsx'

const positions = { current: null }
beforeEach(() => {
  fields.length = 0
})
afterEach(cleanup)

it('lets the gas drift unless the host asks for reduced motion', () => {
  const view = render(<NebulaField positions={positions} firstNodeIndex={0} />)
  expect(fields.at(-1)).toMatchObject({ reducedMotion: false })
  view.rerender(<NebulaField positions={positions} firstNodeIndex={0} reducedMotion />)
  expect(fields.at(-1)).toMatchObject({ reducedMotion: true })
  view.rerender(<NebulaField positions={positions} firstNodeIndex={0} reducedMotion={false} />)
  expect(fields.at(-1)).toMatchObject({ reducedMotion: false })
})
