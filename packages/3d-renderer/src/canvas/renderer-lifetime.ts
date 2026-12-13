/**
 * The web device lifetime: how a WebGPURenderer's device is hooked for loss, released after a
 * rejected init and disposed after a finished one (VIS-23). Every touch of three's private fields
 * lives here, so a three upgrade has this one file to re-verify.
 *
 * Verified against three 0.185.1: a backend's `device`, `_onContextLost` and `gl`, and the
 * renderer's `_frameBufferTargets` cache. Each read is guarded — `disposeInitializedRenderer`
 * checks the cache is a `Map` holding the expected output target and texture, and on any other
 * shape (or a throw) falls back to plain `renderer.dispose()`; `releaseAcquired` reads every
 * backend handle optionally.
 */
import type * as THREE from 'three/webgpu'

import { createAsyncResourceLifetime } from '../resource-lifetime.ts'

// Spelled structurally: the native typecheck also compiles this file, without the DOM library.
type LossListener = (event: unknown) => void

/** The handles a three (0.185) backend stores as its init acquires them, in acquisition order. */
interface AcquiringBackend {
  /** WebGPU: set once the adapter yields a device. */
  readonly device?: { destroy(): void } | null
  /** WebGL2: the canvas loss listener, installed before the context is even requested. */
  readonly _onContextLost?: LossListener | null
  /** WebGL2: the context, `null` when the canvas has none to give. */
  readonly gl?: {
    getExtension(name: 'WEBGL_lose_context'): { loseContext(): void } | null
  } | null
}

interface LossListenerHost {
  removeEventListener(type: 'webglcontextlost', listener: LossListener): void
}

/**
 * Release what a rejected init acquired, stage by stage. Neither the renderer's nor a backend's
 * dispose() is safe here: both assume an init that got further than this one did.
 */
export function releaseAcquired(canvas: unknown, backends: readonly unknown[]) {
  const host = canvas as LossListenerHost
  for (const backend of new Set(backends as readonly AcquiringBackend[])) {
    backend.device?.destroy()
    // Unhook before losing the context, so the release does not report itself as a device loss.
    if (backend._onContextLost) host.removeEventListener('webglcontextlost', backend._onContextLost)
    backend.gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

// Three 0.185.1 disposes the intermediate target without firing the colour texture's dispose
// event. That event releases the output material, whose listener on shared QuadGeometry would
// otherwise retain this renderer. Remove this cache lookup when Three handles that release.
type CanvasOutput = THREE.RenderTarget & { readonly isPostProcessingRenderTarget?: boolean }

export function disposeInitializedRenderer(
  renderer: THREE.WebGPURenderer & {
    readonly _frameBufferTargets?: Map<THREE.CanvasTarget, CanvasOutput>
  },
) {
  try {
    const targets = renderer._frameBufferTargets
    if (!(targets instanceof Map)) return
    const canvas = renderer.getCanvasTarget()
    if (!canvas) return
    const target = targets.get(canvas)
    if (target?.isRenderTarget !== true || target.isPostProcessingRenderTarget !== true) return
    const texture = target.texture
    if (texture?.isTexture !== true || texture.isRenderTargetTexture !== true) return
    if (texture.renderTarget === target && texture !== target.depthTexture) texture.dispose()
  } catch {
    // Optional output cleanup must never mask device loss or prevent the normal teardown.
  } finally {
    renderer.dispose()
  }
}

type DeviceLostInfo = Parameters<THREE.WebGPURenderer['onDeviceLost']>[0]

/**
 * Hook `renderer`'s device loss and return its release lifetime. Call it before `renderer.init()`:
 * a WebGPU failure swaps in the WebGL2 fallback, so the first backend is captured here.
 * `onLost` runs after three's own handler, which must still mark the device lost and stop drawing.
 */
export function createRendererLifetime(
  renderer: THREE.WebGPURenderer,
  onLost: (info: DeviceLostInfo) => void,
) {
  // Both backends report a lost device here. Three must still mark it lost and stop drawing.
  const onDeviceLost = renderer.onDeviceLost
  renderer.onDeviceLost = (info) => {
    onDeviceLost.call(renderer, info)
    onLost(info)
  }
  // A WebGPU failure swaps in the WebGL2 fallback, so keep the first backend before init.
  const firstBackend = renderer.backend
  return createAsyncResourceLifetime((initialized) => {
    // A WebGL2 dispose can itself lose the context. Only Three owns that notification.
    renderer.onDeviceLost = onDeviceLost
    // Three tears down only an initialized renderer. On one whose init rejected, dispose()
    // still calls setAnimationLoop(null), which awaits the same rejected init and drops the
    // promise: a second, uncaught rejection after the boundary already holds the original.
    if (initialized) disposeInitializedRenderer(renderer)
    else releaseAcquired(renderer.domElement, [firstBackend, renderer.backend])
  })
}
