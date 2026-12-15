import { useLayoutEffect } from 'react'

/**
 * Which dust host draws a page's chrome (UI-67): a canvas that covers the viewport, when one is
 * there, and otherwise the one shared host the web app mounts above the page. This store is how the
 * shared host learns that a viewport canvas is present: every such canvas holds a place here for as
 * long as it is mounted — parked by a hidden tab or not — and the shared host stays unmounted while
 * any place is held. The surface registry cannot say it: the shared host is itself one of its hosts.
 *
 * No `three` and no DOM in here; it is read from the DOM side of the app boundary.
 */
export interface DustViewportHosts {
  /** A viewport canvas is here; the returned function lets go of its place. */
  hold(): () => void
  /** Whether any viewport canvas holds a place right now. */
  present(): boolean
  /** Fires when presence changes. */
  subscribe(listener: () => void): () => void
}

export function createDustViewportHosts(): DustViewportHosts {
  const held = new Set<object>()
  const listeners = new Set<() => void>()
  const notify = () => {
    for (const listener of listeners) listener()
  }
  return {
    hold() {
      const token = {}
      const was = held.size > 0
      held.add(token)
      if (!was) notify()
      return () => {
        if (!held.delete(token)) return
        if (held.size === 0) notify()
      }
    },
    present: () => held.size > 0,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

/** The one store every web canvas host shares. */
export const dustViewportHosts: DustViewportHosts = createDustViewportHosts()

/**
 * Hold a viewport canvas's place from the DOM side, before its renderer is up: the component that
 * mounts the canvas calls it next to `useDustHostAnnouncement`, so the shared host is not mounted in
 * the moment between the page arriving and the canvas starting. `DustChromeLayer` holds its own
 * place once it is mounted, so a host that skips this only lets the shared host run in that moment.
 */
export function useDustViewportHost(enabled = true): void {
  useLayoutEffect(() => (enabled ? dustViewportHosts.hold() : undefined), [enabled])
}
