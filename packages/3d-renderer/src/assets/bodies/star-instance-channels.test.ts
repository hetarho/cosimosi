import { describe, expect, it } from 'vitest'

import { starInstanceChannels } from './star-instance-channels.ts'

describe('starInstanceChannels', () => {
  it('pins names, order, item sizes and array identity', () => {
    const arrays = {
      scales: new Float32Array([1, 2]),
      tint: new Float32Array([0, 0.1, 0.2, 0.3, 0.4, 0.5]),
      brightness: new Float32Array([0.5, 0.6]),
      seed: new Float32Array([0.25, 0.75]),
    }
    const channels = starInstanceChannels(arrays)

    expect(channels.scales).toBe(arrays.scales)
    expect(channels.vertexScaleAttribute).toBe('aStarScale')
    expect(channels.attributes).toEqual([
      { name: 'aStarTint', array: arrays.tint, itemSize: 3 },
      { name: 'aStarBrightness', array: arrays.brightness, itemSize: 1 },
      { name: 'aStarSeed', array: arrays.seed, itemSize: 1 },
    ])
    expect(channels.attributes?.[0]?.array).toBe(arrays.tint)
    expect(channels.attributes?.[1]?.array).toBe(arrays.brightness)
    expect(channels.attributes?.[2]?.array).toBe(arrays.seed)
  })
})
