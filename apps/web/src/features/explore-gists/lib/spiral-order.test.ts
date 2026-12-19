import { expect, it } from 'vitest'
import { spiralOrder } from './spiral-order.ts'

it('orders the two arms from rim through centre to rim without moving any star', () => {
  const positions = new Float32Array([0, 1, 0, 4, 0, 0, -4, 0, 0, 0, 0, 5, 0, -1, 0])
  const before = positions.slice()
  expect(spiralOrder({ positions, ids: ['a', 'b', 'c', 'd', 'e'] })).toEqual([2, 4, 3, 0, 1])
  expect(positions).toEqual(before)
})

it('resolves coincident projections by depth and includes each site once', () => {
  const positions = new Float32Array([0, 0, -4, 0, 0, 2, 0, 0, 2])
  expect(spiralOrder({ positions, ids: ['a', 'b', 'c'] })).toEqual([1, 2, 0])
})
