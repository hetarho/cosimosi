import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useMemo,
  useSyncExternalStore,
  type CSSProperties,
  type RefObject,
} from 'react'

import {
  DUST_FACE_ATTRIBUTE,
  dustBrightness,
  dustRegistry,
  type DustAppearance,
  type DustChromeHandle,
  type DustSurfaceHandle,
  type DustSurfaceKind,
  type DustSurfaceTone,
} from './dust-registry.ts'

/** Optional on any web primitive that wears the material. */
export interface DustProps {
  readonly dust?: DustAppearance
}

export interface DustSurfaceOptions extends DustProps {
  /** Keep the host element's own inline styles alongside the CSS fallback variables. */
  readonly style?: CSSProperties
  /** The surface is on its way out (its presence hold is in the leaving phase). */
  readonly leaving?: boolean
  /** The surface interrupts: the chrome behind it loosens and dims while it is open. */
  readonly scrim?: boolean
  /** Content such as the guide skip action lives above the modal layer. */
  readonly aboveScrim?: boolean
  /** What lies under the surface's box is hidden whole and inert while it is open (UI-70). Set by
   *  `Sheet` and `Dialog` alone: no other primitive and no slice covers. */
  readonly covers?: boolean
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
  /** Spread onto the same element as register for the shared CSS fallback. */
  readonly attributes: {
    readonly 'data-dust'?: 'canvas' | 'css'
    /** Present, as `css`, while the surface is in the canvas form under hosts that draw points
     *  alone: its face stays the CSS's and only its edge gives way (UI-67). */
    readonly [DUST_FACE_ATTRIBUTE]?: 'css'
    readonly 'data-dust-emphasis'?: DustAppearance['emphasis']
    readonly style?: CSSProperties
  }
}

const noSubscription = () => () => {}

/** The form a surface wears, whether a host draws it, and, with `+face`, a face that stays CSS
 *  under the canvas form. One string, so the store hands React one comparable value. */
type DustState = 'css' | 'canvas' | 'drawn' | 'canvas+face' | 'drawn+face'

/**
 * Wear the dust material: register the element while it is mounted, report when it starts to
 * leave, and learn which form the surface wears. A surface composes the ref with its own.
 *
 * The registration is keyed on the element and lives as long as the element does: `register`
 * never changes identity, and a detach that is followed by an attach of the same node in the same
 * tick (StrictMode's double effects, a re-attached ref) is folded into nothing, so the surface
 * keeps its id and its place in the choreography. A change to colour, emphasis or brightness reaches
 * the host by the next frame without a second gather or any new listeners.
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
    aboveScrim = false,
    covers = false,
    primary = false,
    enabled = true,
    pulseMs,
    tone: role,
    dust,
    style,
    attachRef,
  }: DustSurfaceOptions = {},
): DustSurface<T> {
  const tone = dust?.color ?? role
  const brightness = dustBrightness(dust?.brightness)
  const emphasis = dust?.emphasis ?? (scrim || kind === 'cue' ? 'accent' : 'normal')
  const node = useRef<T | null>(null)
  const handle = useRef<DustSurfaceHandle | null>(null)
  const options = useMemo(
    () => ({
      kind,
      enabled,
      leaving,
      scrim,
      aboveScrim,
      covers,
      primary,
      pulseMs,
      tone,
      brightness,
      emphasis,
    }),
    [
      kind,
      enabled,
      leaving,
      scrim,
      aboveScrim,
      covers,
      primary,
      pulseMs,
      tone,
      brightness,
      emphasis,
    ],
  )
  const wanted = useRef(options)
  const scheduled = useRef(false)

  // Bring the registry in line with the refs — once per tick, after every attach and detach of
  // the tick has landed, so a surface that is detached and re-attached keeps its registration.
  const sync = useCallback(() => {
    if (scheduled.current || (!wanted.current.enabled && !handle.current)) return
    scheduled.current = true
    queueMicrotask(() => {
      scheduled.current = false
      const element = node.current
      const want = element !== null && wanted.current.enabled
      const current = handle.current
      if (current && (!want || current.element !== element)) {
        handle.current = null
        current.remove()
      }
      if (want && !handle.current && element) {
        handle.current = dustRegistry.add(element, wanted.current.kind, wanted.current)
      }
      handle.current?.setLeaving(wanted.current.leaving)
    })
  }, [])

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

  useLayoutEffect(() => {
    wanted.current = options
    if (handle.current && options.enabled) {
      handle.current.update(options.kind, options)
      handle.current.setLeaving(options.leaving)
    } else if (handle.current || (options.enabled && node.current)) sync()
  }, [options, sync])

  // The last word on unmount, in case the ref cleanup did not run (a detached tree).
  useEffect(
    () => () => {
      node.current = null
      sync()
    },
    [sync],
  )

  const readState = useCallback((): DustState => {
    if (!enabled) return 'css'
    const current = handle.current
    if (!current) return dustRegistry.provisional()
    const form = dustRegistry.drawn(current.id) ? 'drawn' : dustRegistry.material(current.id)
    if (form === 'css') return form
    return dustRegistry.face(current.id) === 'css' ? `${form}+face` : form
  }, [enabled])
  const state = useSyncExternalStore(
    enabled ? dustRegistry.subscribe : noSubscription,
    readState,
    (): DustState => 'css',
  )
  const drawn = state === 'drawn' || state === 'drawn+face'
  const material = state === 'css' ? 'css' : 'canvas'
  const cssFace = state === 'canvas+face' || state === 'drawn+face'

  // The store subscription above starts in a passive effect, which may run after the first
  // paint. A host announced or attached by a later sibling in this same commit (the canvas's own
  // layout effect) would then reach the screen one frame late — one frame of the complete CSS
  // form, which is the flash this material exists to not have. So the form is re-read before
  // paint, and the registry is listened to from the layout phase until the store takes over.
  // Keyed on the form that was rendered, so it wakes the component only when that is out of date.
  const [, wake] = useReducer((tick: number) => tick + 1, 0)
  const earlySubscription = useRef<(() => void) | null>(null)
  useLayoutEffect(() => {
    if (!enabled) return
    const check = () => {
      if (readState() !== state) wake()
    }
    check()
    const stop = dustRegistry.subscribe(check)
    earlySubscription.current = stop
    return stop
  }, [enabled, readState, state])
  useEffect(() => {
    earlySubscription.current?.()
    earlySubscription.current = null
  })

  const attributes: DustSurface<T>['attributes'] = enabled
    ? {
        'data-dust': material,
        ...(cssFace ? { [DUST_FACE_ATTRIBUTE]: 'css' as const } : {}),
        'data-dust-emphasis': emphasis,
        style: {
          ...style,
          '--dust-hue':
            tone === 'neutral'
              ? 'color-mix(in oklab, var(--color-surface-raised) 35%, var(--color-text))'
              : `var(--color-${tone ?? 'primary'})`,
          '--dust-brightness': brightness,
        } as CSSProperties,
      }
    : { style }
  return { register, drawn, material, attributes }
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

/**
 * Put an element that wears no dust under the cover rule (UI-70): the universe's raw markup, such
 * as a plain button or a text readout. Put the returned ref on that element. While an open `Dialog`
 * or `Sheet` overlaps any part of it, it is hidden whole, inert and absent from the accessibility
 * tree, by the same predicate as a dust control, and it returns when the surface leaves. It is
 * never a surface: it takes no points and draws nothing, with a host attached or without one.
 *
 * It takes no rect, no flag and no "is open" input: the registry measures and decides. A control
 * that holds focus when it becomes covered hands focus to the covering surface and has it back
 * when that surface closes.
 */
export function useCoveredChrome<T extends Element>(): (node: T | null) => void | (() => void) {
  const handle = useRef<DustChromeHandle | null>(null)
  return useCallback((node: T | null) => {
    handle.current?.remove()
    handle.current = null
    if (node === null) return undefined
    const own = dustRegistry.addChrome(node)
    handle.current = own
    // React 19 calls this instead of `ref(null)` when the node goes.
    return () => {
      own.remove()
      if (handle.current === own) handle.current = null
    }
  }, [])
}
