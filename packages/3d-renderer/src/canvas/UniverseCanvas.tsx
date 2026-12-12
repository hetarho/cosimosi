import { Canvas, extend, type RootState } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three/webgpu'

import { VALUES } from '@cosimosi/config'

import { UNIVERSE_CANVAS_FAR } from '../backdrop-scale.ts'
import { createAsyncResourceLifetime } from '../resource-lifetime.ts'
import {
  DEFAULT_CANVAS_CAMERA_POSITION,
  DEFAULT_CANVAS_DPR,
  DEFAULT_CANVAS_FOV,
} from './canvas-defaults.ts'
import { resolveToneMapping, type ToneMappingKey } from './tone-mapping.ts'

// Register three/webgpu's catalogue with R3F (runtime side of jsx-elements.ts).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
extend(THREE as any)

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
function releaseAcquired(canvas: unknown, backends: readonly unknown[]) {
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

function disposeInitializedRenderer(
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

export interface UniverseCanvasProps {
  readonly children: ReactNode
  /**
   * devicePixelRatio (single or [min,max]). Defaults to the full range the adaptive sampler walks,
   * `[1, rendering.max_pixel_ratio]` — read from the cap rather than repeated, so raising the cap
   * can never leave a surface silently pinned to yesterday's ceiling.
   */
  readonly dpr?: number | [number, number]
  /** Vertical field of view. Defaults to the active skin's, the same value every mount passes. */
  readonly fov?: number
  /** Opaque scene clear color. The active sky owns this bare-night value. */
  readonly clearColor?: number
  /**
   * Far clip plane. It must clear the whole backdrop from the farthest framing — the layers nest as
   * camera zoom-out limit < StarField shell < SkySphere radius < this — or the sky is cut away
   * straight ahead and the scene opens onto a hole. (R3F's own default is 1000, too near for the
   * enclosing sky.)
   *
   * Code-owned, not a values.yaml scalar: it is one end of that nesting chain, and
   * `universe-render/backdrop-scale.test` walks the whole chain as one invariant — a knob a
   * deployment could turn independently is exactly what would break it.
   */
  readonly far?: number
  /**
   * Where the camera enters the world. Defaults to the straight-down bench framing; universe
   * surfaces pass `UNIVERSE_ARRIVAL_CAMERA_POSITION` so the lens's depth reads on arrival.
   */
  readonly cameraPosition?: readonly [number, number, number]
  /** Pin the WebGL2 fallback (skip WebGPU) — for parity testing. */
  readonly forceWebGL?: boolean
  /**
   * Clear to transparent instead of `clearColor`, so a DOM/CSS layer behind the canvas shows
   * through (the emotion-lit background sits under the scene, chrome floats over it).
   */
  readonly transparent?: boolean
  /**
   * The curve that lands accumulated light on the display. The scene ADDS light everywhere (stars,
   * the colour field, bloom), so without a curve a dense region clips per channel and reads white
   * regardless of what colour it was — see `tone-mapping.ts`. three's post pipeline reads this off
   * the renderer and folds it in after the bloom composite, so PostFX stays unaware of it.
   *
   * Defaults to `rendering.tone_mapping`, so every surface hosting a universe gets the shipped curve
   * without threading a prop; pass it only to deliberately render off-spec.
   */
  readonly toneMapping?: ToneMappingKey
  /** Exposure multiplier applied before the curve; defaults to `rendering.tone_mapping_exposure`. */
  readonly exposure?: number
  /**
   * Whether the render loop runs. `false` parks it at frameloop `never` — no frames, no GPU work —
   * while the device, the scene graph and the sim stay alive, so resuming is the next frame rather
   * than a rebuild. A host passes its own visibility here (offscreen, hidden document).
   */
  readonly active?: boolean
}

/**
 * The web renderer host: a three.js WebGPURenderer under R3F. The `.native` sibling hosts the
 * same scene via react-native-webgpu. Slices consume this — they never import `three`/R3F directly.
 *
 * Init follows the standard R3F + WebGPU pattern (Anderson Mancini's r3f-webgpu starter): the
 * WebGPURenderer initializes asynchronously, so the canvas must render NOTHING until init
 * completes. We start with `frameloop="never"` and allow `"always"` only once
 * `renderer.init().then(...)` has resolved, and then only while `active`. Rendering before init leaves the renderer unsized and its render
 * targets created at the default 300×150, which never matches the real swapchain — every frame
 * then throws a WebGPU validation error ("resolve target size … does not match … attachments")
 * and the canvas goes black. `onCreated` applies the measured size up front, and antialiasing is
 * done in the post chain (PostFX) rather than as a swapchain MSAA buffer that fights the pipeline.
 */
export function UniverseCanvas(props: UniverseCanvasProps) {
  // R3F creates the renderer once per root. A backend change needs a fresh canvas and
  // its own readiness, error and disposal state, even if the old device is still starting.
  return <CanvasDevice key={props.forceWebGL ? 'webgl2' : 'auto'} {...props} />
}

function CanvasDevice({
  children,
  dpr = DEFAULT_CANVAS_DPR,
  fov = DEFAULT_CANVAS_FOV,
  far = UNIVERSE_CANVAS_FAR,
  cameraPosition = DEFAULT_CANVAS_CAMERA_POSITION,
  clearColor = 0x000000,
  forceWebGL = false,
  transparent = false,
  toneMapping = VALUES.rendering.toneMapping,
  exposure = VALUES.rendering.toneMappingExposure,
  active = true,
}: UniverseCanvasProps) {
  const [rendererError, setRendererError] = useState<unknown>(null)
  const mounted = useRef(true)
  const [ready, setReady] = useState(false)
  const frameloop = ready && active ? 'always' : 'never'
  const readRoot = useRef<RootState['get'] | null>(null)
  const rendererRef = useRef<THREE.WebGPURenderer | null>(null)
  const releaseRenderer = useRef<(() => void) | null>(null)
  const pendingDispose = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clearRGB = transparent ? 0x000000 : clearColor
  const clearAlpha = transparent ? 0 : 1

  // Canvas configures size before frameloop, so a resize can queue one last automatic frame.
  // R3F 9 still runs it in 'never' mode and reads the browser's millisecond timestamp as
  // manual seconds. Clear only this root's pending work after Canvas layout and before paint.
  useLayoutEffect(() => {
    if (active) return
    const state = readRoot.current?.()
    if (!state) return
    // Canvas skips configuration altogether when its container has collapsed.
    if (state.frameloop !== 'never') state.setFrameloop('never')
    state.internal.frames = 0
  }, [active])

  // Update the live device before its next frame. A clear change must not overwrite
  // the exposure currently applied by SceneExposure.
  useLayoutEffect(() => {
    rendererRef.current?.setClearColor(clearRGB, clearAlpha)
  }, [clearRGB, clearAlpha])

  // Applied here rather than only in the `gl` factory (which R3F runs once) so the curve can change
  // without tearing down the WebGPU device. three's RenderPipeline diffs `renderer.toneMapping`
  // every frame and rebuilds its output node when it moves, so assignment is all that is needed.
  useEffect(() => {
    const renderer = rendererRef.current
    if (!renderer) return
    renderer.toneMapping = resolveToneMapping(toneMapping)
    renderer.toneMappingExposure = exposure
  }, [toneMapping, exposure, ready])

  // Releasing the device is ours to do: R3F's unmount path (`unmountComponentAtNode`) only reaches
  // for `renderLists?.dispose()` and `forceContextLoss?.()`, both WebGL-shaped and both absent from
  // WebGPURenderer, so its optional chaining quietly no-ops and the device outlives the route.
  //
  // The dispose is deferred one macrotask instead of running inline, because R3F keeps its root —
  // and with it `state.gl` — across StrictMode's simulated unmount/remount, and re-`configure` skips
  // the `gl` factory whenever a renderer already exists. Disposing inline would therefore hand the
  // dev build a disposed device on remount. A real unmount has no remount to cancel the timer.
  useEffect(() => {
    mounted.current = true
    if (pendingDispose.current !== null) {
      clearTimeout(pendingDispose.current)
      pendingDispose.current = null
    }
    return () => {
      mounted.current = false
      pendingDispose.current = setTimeout(() => {
        pendingDispose.current = null
        const renderer = rendererRef.current
        rendererRef.current = null
        if (renderer) releaseRenderer.current?.()
        releaseRenderer.current = null
      }, 0)
    }
  }, [])

  if (rendererError) throw rendererError
  return (
    <Canvas
      frameloop={frameloop}
      dpr={dpr}
      camera={{ fov, far, position: cameraPosition as [number, number, number] }}
      style={transparent ? { background: 'transparent' } : undefined}
      onCreated={(state) => {
        readRoot.current = state.get
        state.setSize(state.size.width, state.size.height)
      }}
      gl={(props) => {
        const renderer = new THREE.WebGPURenderer({
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ...(props as any),
          forceWebGL,
          // AA lives in the post chain (PostFX), not the swapchain: a built-in MSAA color buffer
          // fights the post pipeline's resolve target. This matches the standard WebGPU-in-R3F setup.
          antialias: false,
        })
        // R3F already requests an alpha context (default `alpha: true` → premultiplied swapchain),
        // so transparency needs only a zero-alpha clear: the DOM background behind the canvas then
        // shows through the scene's empty space, and the bloom pipeline preserves the per-pixel alpha.
        renderer.setClearColor(clearRGB, clearAlpha)
        renderer.toneMapping = resolveToneMapping(toneMapping)
        renderer.toneMappingExposure = exposure
        rendererRef.current = renderer
        // Both backends report a lost device here. Three must still mark it lost and stop drawing.
        const onDeviceLost = renderer.onDeviceLost
        renderer.onDeviceLost = (info) => {
          onDeviceLost.call(renderer, info)
          if (mounted.current && rendererRef.current === renderer) {
            setRendererError(new Error(`${info.api} device lost: ${info.message}`))
          }
        }
        // A WebGPU failure swaps in the WebGL2 fallback, so keep the first backend before init.
        const firstBackend = renderer.backend
        const lifetime = createAsyncResourceLifetime((initialized) => {
          // A WebGL2 dispose can itself lose the context. Only Three owns that notification.
          renderer.onDeviceLost = onDeviceLost
          // Three tears down only an initialized renderer. On one whose init rejected, dispose()
          // still calls setAnimationLoop(null), which awaits the same rejected init and drops the
          // promise: a second, uncaught rejection after the boundary already holds the original.
          if (initialized) disposeInitializedRenderer(renderer)
          else releaseAcquired(renderer.domElement, [firstBackend, renderer.backend])
        })
        releaseRenderer.current = lifetime.release
        // Start the render loop only once WebGPU is ready (see the frameloop note above).
        void Promise.resolve()
          .then(() => renderer.init())
          .then(() => {
            if (!lifetime.finish()) return
            if (!mounted.current || rendererRef.current !== renderer) {
              lifetime.release()
              if (rendererRef.current === renderer) rendererRef.current = null
              return
            }
            setReady(true)
          })
          .catch((error: unknown) => {
            lifetime.fail()
            if (mounted.current && rendererRef.current === renderer) setRendererError(error)
          })
        return renderer
      }}
    >
      {children}
    </Canvas>
  )
}
