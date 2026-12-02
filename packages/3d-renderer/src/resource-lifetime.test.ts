import { describe, expect, it, vi } from 'vitest'
import { createAsyncResourceLifetime } from './resource-lifetime.ts'

describe('asynchronous resource lifetime', () => {
  it('releases a late setup once without publishing it', () => {
    const dispose = vi.fn()
    const resource = createAsyncResourceLifetime(dispose)
    resource.release()
    expect(dispose).not.toHaveBeenCalled()
    expect(resource.finish()).toBe(false)
    resource.release()
    resource.finish()
    expect(dispose).toHaveBeenCalledExactlyOnceWith(true)
  })
  it('keeps a ready resource until the owner releases it', () => {
    const dispose = vi.fn()
    const resource = createAsyncResourceLifetime(dispose)
    expect(resource.finish()).toBe(true)
    expect(dispose).not.toHaveBeenCalled()
    resource.release()
    expect(dispose).toHaveBeenCalledExactlyOnceWith(true)
  })
  it('releases a rejected setup at once as incomplete', () => {
    const dispose = vi.fn()
    const resource = createAsyncResourceLifetime(dispose)
    resource.fail()
    expect(dispose).toHaveBeenCalledExactlyOnceWith(false)
    resource.release()
    resource.fail()
    expect(dispose).toHaveBeenCalledOnce()
  })
  it('releases a rejected setup whose owner was already lost once as incomplete', () => {
    const dispose = vi.fn()
    const resource = createAsyncResourceLifetime(dispose)
    resource.release()
    resource.fail()
    resource.release()
    expect(dispose).toHaveBeenCalledExactlyOnceWith(false)
  })
  it('keeps a completed setup complete when a later step fails', () => {
    const dispose = vi.fn()
    const resource = createAsyncResourceLifetime(dispose)
    resource.finish()
    resource.fail()
    expect(dispose).toHaveBeenCalledExactlyOnceWith(true)
  })
})
