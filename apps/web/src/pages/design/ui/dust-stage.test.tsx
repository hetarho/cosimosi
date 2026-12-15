// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { dustRegistry } from '@cosimosi/ui'

import { T } from '../lib/showcase-copy.ts'
import { DustStage } from './dust-stage.tsx'

vi.mock('./ShowcaseCanvas.tsx', () => ({ ShowcaseCanvas: () => null }))
afterEach(cleanup)

it('tunes the live example in place and carries the selection across the hand-off', async () => {
  const view = render(<DustStage />)
  await act(async () => {})
  const release = screen.getByRole('button', { name: T.dustStagePrimary })
  const target = dustRegistry.surfaces().find((item) => item.kind === 'button-contained')
  expect(target).toMatchObject({ emphasis: 'accent', tone: 'primary', brightness: 1 })
  fireEvent.click(screen.getByRole('radio', { name: T.dustNormal }))
  fireEvent.change(screen.getByLabelText(T.dustColor), { target: { value: 'tertiary' } })
  fireEvent.change(screen.getByRole('slider', { name: T.dustBrightness }), {
    target: { value: '70' },
  })
  const tuned = { emphasis: 'normal', tone: 'tertiary', brightness: 0.7 }
  expect(dustRegistry.surfaces().find((item) => item.id === target?.id)).toMatchObject(tuned)
  fireEvent.click(release)
  await act(async () => {})
  expect(screen.getByRole('button', { name: T.dustStageReopen }).dataset.dustEmphasis).toBe(
    'normal',
  )
  expect(dustRegistry.surfaces().some((item) => item.id === target?.id)).toBe(false)
  expect(
    dustRegistry
      .surfaces()
      .find((item) => item.kind === 'button-outlined' && item.tone === 'tertiary'),
  ).toMatchObject(tuned)
  view.unmount()
  await act(async () => {})
  expect(dustRegistry.surfaces()).toHaveLength(0)
})
