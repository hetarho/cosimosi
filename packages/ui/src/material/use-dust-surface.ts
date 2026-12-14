import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react'

import { dustRegistry, type DustSurfaceHandle, type DustSurfaceKind } from './dust-registry.ts'

export interface DustSurfaceOptions {
  /** The surface is on its way out (its presence hold is in the leaving phase). */
  readonly leaving?: boolean
  /** The surface interrupts: the chrome behind it loosens and dims while it is open. */
  readonly scrim?: boolean
  /** The screen's primary action: more dust, and glints that pulse. */
  readonly primary?: boolean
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
  readonly register: (node: T | null) => void | (() => void)
  /** Whether a canvas host is drawing the surface this moment. */
  readonly drawn: boolean
  /**
   * The attribute value the material's CSS keys on: `canvas` from the first frame whenever a
   * canvas host exists (so the surface never paints the complete CSS form and then scatters),
   * `css` when there is no host or every host has declined the surface.
   */
  readonly material: 'canvas' | 'css'
}

/**
 * Wear the dust material: register the element while it is mounted, report when it starts to
 * leave, and learn which form the surface wears. A surface composes the ref with its own.
 *
 * The registration is keyed on the element and lives as long as the element does: `register`
 * never changes identity, and a detach that is followed by an attach of the same node in the same
 * tick (StrictMode's double effects, a re-attached ref) is folded into nothing, so the surface
 * keeps its id and its place in the choreography. `kind`, `scrim` and `primary` are read once, at
 * registration — they describe what the surface IS, not a state it moves through.
 *
 * Callers destructure the result (`const { register, material } = …`): the React lint reads
 * whatever lands on a `ref` prop as a ref box, and would then refuse every other property read
 * off the same object during render.
 */
export function useDustSurface<T extends Element>(
  kind: DustSurfaceKind,
  {
    leaving = false,
    scrim = false,
    primary = false,
    enabled = true,
    attachRef,
  }: DustSurfaceOptions = {},
): DustSurface<T> {
  const [identity] = useState(() => ({ kind, scrim, primary }))
  const node = useRef<T | null>(null)
  const handle = useRef<DustSurfaceHandle | null>(null)
  const wanted = useRef({ leaving, enabled })
  const scheduled = useRef(false)

  // Bring the registry in line with the refs — once per tick, after every attach and detach of
  // the tick has landed, so a surface that is detached and re-attached keeps its registration.
  const sync = useCallback(() => {
    if (scheduled.current) return
    scheduled.current = true
    queueMicrotask(() => {
      scheduled.current = false
      const element = node.current
      const want = element !== null && wanted.current.enabled
      const current = handle.current
      if (current && (!want || current.element !== element)) {
        current.remove()
        handle.current = null
      }
      if (want && !handle.current && element) {
        handle.current = dustRegistry.add(element, identity.kind, {
          scrim: identity.scrim,
          primary: identity.primary,
        })
      }
      handle.current?.setLeaving(wanted.current.leaving)
    })
  }, [identity])

  const register = useCallback(
    (next: T | null) => {
      if (attachRef) attachRef.current = next
      node.current = next
      sync()
      if (next === null) return undefined
      // React 19 calls this instead of `register(null)` when the node goes.
      return () => {
        if (attachRef && attachRef.current === next) attachRef.current = null
        if (node.current === next) node.current = null
        sync()
      }
    },
    [attachRef, sync],
  )

  useEffect(() => {
    wanted.current = { leaving, enabled }
    // The leave is a state change, not a registration: apply it at once so the scatter starts on
    // this frame rather than the next tick's.
    if (handle.current && wanted.current.enabled) handle.current.setLeaving(leaving)
    else sync()
  }, [leaving, enabled, sync])

  // The last word on unmount, in case the ref cleanup did not run (a detached tree).
  useEffect(
    () => () => {
      node.current = null
      sync()
    },
    [sync],
  )

  const material = useSyncExternalStore<'canvas' | 'css'>(
    dustRegistry.subscribe,
    () => {
      if (!wanted.current.enabled) return 'css'
      const current = handle.current
      if (current) return dustRegistry.material(current.id)
      return dustRegistry.hosted() ? 'canvas' : 'css'
    },
    () => 'css',
  )
  const drawn = useSyncExternalStore(
    dustRegistry.subscribe,
    () => (handle.current ? dustRegistry.drawn(handle.current.id) : false),
    () => false,
  )

  return { register, drawn, material }
}
