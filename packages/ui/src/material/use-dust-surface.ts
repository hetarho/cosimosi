import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react'

import {
  dustRegistry,
  type DustSurfaceHandle,
  type DustSurfaceKind,
  type DustSurfaceTone,
} from './dust-registry.ts'

export interface DustSurfaceOptions {
  /** The surface is on its way out (its presence hold is in the leaving phase). */
  readonly leaving?: boolean
  /** The surface interrupts: the chrome behind it loosens and dims while it is open. */
  readonly scrim?: boolean
  /** The screen's primary action: more dust, and glints that pulse. */
  readonly primary?: boolean
  /** `false` leaves the surface out of the registry altogether (a variant without the material). */
  readonly enabled?: boolean
  /** A cue's pulse period in ms: the tuned value its owner already pulses its CSS ring at. */
  readonly pulseMs?: number
  /** A button's role: the tone its rim is drawn in. It may change while the button is mounted. */
  readonly tone?: DustSurfaceTone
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
   * The attribute value the material's CSS keys on. `canvas` while a host draws the surface, and
   * from the first frame of a new surface while a host runs or is announced — so what the viewer
   * first sees of it is its gather, never the complete CSS form and then a scatter. `css`
   * otherwise: no host, a host that declined it, or a wait that ran out (dust-registry.ts).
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
 * keeps its id and its place in the choreography. `kind`, `scrim`, `primary` and `pulseMs` are read
 * once, at registration — they describe what the surface IS, not a state it moves through.
 * `leaving` and `tone` are states, and follow their props.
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
    pulseMs,
    tone,
    attachRef,
  }: DustSurfaceOptions = {},
): DustSurface<T> {
  const [identity] = useState(() => ({ kind, scrim, primary, pulseMs }))
  const node = useRef<T | null>(null)
  const handle = useRef<DustSurfaceHandle | null>(null)
  const wanted = useRef({ leaving, enabled, tone })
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
          pulseMs: identity.pulseMs,
          tone: wanted.current.tone,
        })
      }
      handle.current?.setLeaving(wanted.current.leaving)
      handle.current?.setTone(wanted.current.tone ?? null)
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
    wanted.current = { leaving, enabled, tone }
    // The leave is a state change, not a registration: apply it at once so the scatter starts on
    // this frame rather than the next tick's. The tone goes with it.
    if (handle.current && wanted.current.enabled) {
      handle.current.setLeaving(leaving)
      handle.current.setTone(tone ?? null)
    } else sync()
  }, [leaving, enabled, tone, sync])

  // The last word on unmount, in case the ref cleanup did not run (a detached tree).
  useEffect(
    () => () => {
      node.current = null
      sync()
    },
    [sync],
  )

  const readMaterial = useCallback((): 'canvas' | 'css' => {
    if (!wanted.current.enabled) return 'css'
    const current = handle.current
    return current ? dustRegistry.material(current.id) : dustRegistry.provisional()
  }, [])
  const material = useSyncExternalStore<'canvas' | 'css'>(
    dustRegistry.subscribe,
    readMaterial,
    () => 'css',
  )
  const drawn = useSyncExternalStore(
    dustRegistry.subscribe,
    () => (handle.current ? dustRegistry.drawn(handle.current.id) : false),
    () => false,
  )

  // The store subscription above starts in a passive effect, which may run after the first
  // paint. A host announced or attached by a later sibling in this same commit (the canvas's own
  // layout effect) would then reach the screen one frame late — one frame of the complete CSS
  // form, which is the flash this material exists to not have. So the form is re-read before
  // paint, and the registry is listened to from the layout phase until the store takes over.
  // Keyed on the form that was rendered, so it wakes the component only when that is out of date.
  const [, wake] = useReducer((tick: number) => tick + 1, 0)
  useLayoutEffect(() => {
    const check = () => {
      if (readMaterial() !== material) wake()
    }
    check()
    return dustRegistry.subscribe(check)
  }, [readMaterial, material])

  return { register, drawn, material }
}

/**
 * Announce a canvas host from the DOM side of the app boundary: call it in the component that
 * mounts the viewport canvas whose `DustChromeLayer` reads the registry. The renderer starts
 * asynchronously, and without the announcement every surface on the page would paint its CSS form
 * first and be taken over a moment later. It runs in the layout phase so it lands before the
 * first paint, and lasts until a host attaches or the grace runs out (dust-registry.ts).
 *
 * Only a canvas that covers the viewport announces: a canvas that is one specimen on a page draws
 * what sits inside it, and everything else on the page must not wait for it.
 */
export function useDustHostAnnouncement(enabled = true): void {
  useLayoutEffect(() => (enabled ? dustRegistry.announceHost() : undefined), [enabled])
}
