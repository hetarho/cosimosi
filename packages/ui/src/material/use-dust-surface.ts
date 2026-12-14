import { useCallback, useEffect, useRef, useSyncExternalStore, type RefObject } from 'react'

import { dustRegistry, type DustSurfaceHandle, type DustSurfaceKind } from './dust-registry.ts'

export interface DustSurfaceOptions {
  /** The surface is on its way out (its presence hold is in the leaving phase). */
  readonly leaving?: boolean
  /** The surface interrupts: the sky dims under it while it is open. */
  readonly scrim?: boolean
  /** `false` leaves the surface out of the registry altogether (a variant without the material). */
  readonly enabled?: boolean
  /**
   * A ref of the surface's own to fill with the same node, so a component that already holds its
   * element (for a focus trap, a drag) composes the two without an inline ref — an inline ref is
   * a new function every render, and React re-attaches it each time, which would re-register
   * the surface on every render and never let its gather finish.
   */
  readonly attachRef?: RefObject<Element | null>
}

export interface DustSurface<T extends Element> {
  /**
   * Put this on the `ref` of the element that IS the surface — the box the points gather around.
   * Named for what it does rather than `ref`, so the React lint does not read the hook's result
   * as a ref box being opened during render.
   */
  readonly register: (node: T | null) => void
  /** Whether a canvas host is drawing the surface this moment; `false` means the CSS form shows. */
  readonly drawn: boolean
  /** The attribute value the material's CSS keys on. */
  readonly material: 'canvas' | 'css'
}

/**
 * Wear the dust material: register the element while it is mounted, report when it starts to
 * leave, and learn whether a canvas is drawing it. A surface composes the ref with its own.
 *
 * Callers destructure the result (`const { register, material } = …`): the React lint reads
 * whatever lands on a `ref` prop as a ref box, and would then refuse every other property read
 * off the same object during render.
 */
export function useDustSurface<T extends Element>(
  kind: DustSurfaceKind,
  { leaving = false, scrim = false, enabled = true, attachRef }: DustSurfaceOptions = {},
): DustSurface<T> {
  const handle = useRef<DustSurfaceHandle | null>(null)

  const register = useCallback(
    (node: T | null) => {
      if (attachRef) attachRef.current = node
      handle.current?.remove()
      handle.current = node && enabled ? dustRegistry.add(node, kind, { scrim }) : null
    },
    [attachRef, enabled, kind, scrim],
  )

  useEffect(() => {
    handle.current?.setLeaving(leaving)
  }, [leaving])

  const drawn = useSyncExternalStore(
    dustRegistry.subscribe,
    () => (handle.current ? dustRegistry.drawn(handle.current.id) : false),
    () => false,
  )

  return { register, drawn, material: drawn ? 'canvas' : 'css' }
}
