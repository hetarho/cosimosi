import { describe, expect, it, vi } from 'vitest'
import type { WebGPURenderer } from 'three/webgpu'

import { disposeInitializedRenderer } from './renderer-lifetime.ts'

// The host tests attach a `Map` cache to every device they inspect. A three whose renderer has no
// such cache, or no canvas target, must still reach plain disposal without reading further.
describe('disposeInitializedRenderer', () => {
  it.each([
    ['absent cache', { getCanvasTarget: vi.fn() }],
    ['no canvas target', { _frameBufferTargets: new Map(), getCanvasTarget: vi.fn(() => null) }],
  ])('falls back to plain disposal (%s)', (shape, fields) => {
    const dispose = vi.fn()
    const renderer = { ...fields, dispose } as unknown as WebGPURenderer
    expect(() => disposeInitializedRenderer(renderer)).not.toThrow()
    expect(dispose).toHaveBeenCalledOnce()
    if (shape === 'absent cache') expect(fields.getCanvasTarget).not.toHaveBeenCalled()
  })
})
