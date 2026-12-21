import { expect } from 'vitest'

import { dustRegistry } from '@cosimosi/ui'

/**
 * Stands in for a running canvas host: attaches to the registry and claims every surface it holds,
 * now and as more arrive, so each primitive reports `data-dust='canvas'` as it does under a real
 * host. The renderer cannot run in jsdom. Call the returned function to release the host.
 */
export function attachDrawingHost(): () => void {
  const host = dustRegistry.attachHost()
  const claimAll = () => {
    for (const surface of dustRegistry.surfaces()) host.claim(surface.id, true)
  }
  claimAll()
  // A host answers on its next frame, never inside the registry's own notification.
  const stop = dustRegistry.subscribe(() => queueMicrotask(claimAll))
  return () => {
    stop()
    host.release()
  }
}

/**
 * What a page under a running host must show: every surface that wears the material reports the
 * canvas form, and an opaque `card-surface` keeps its own look and carries no dust attribute. The
 * transparent border a canvas-form surface wears is a stylesheet rule (`base.css`); jsdom runs no
 * cascade, so the attribute the rule keys on is what a page test can see.
 */
export function expectDustSeated(root: ParentNode, minimumSurfaces = 1): void {
  const surfaces = [...root.querySelectorAll('[data-dust]')]
  expect(surfaces.length).toBeGreaterThanOrEqual(minimumSurfaces)
  expect(surfaces.map((element) => element.getAttribute('data-dust'))).toEqual(
    surfaces.map(() => 'canvas'),
  )
  for (const opaque of root.querySelectorAll('.card-surface')) {
    expect(opaque.hasAttribute('data-dust')).toBe(false)
  }
  // A seated dust surface holds no second surface (UI-42, UI-66).
  expectNoCardInDust(root)
}

/**
 * A dust reading surface (`Dialog`, `Sheet`, `Menu`, `Card` glass) holds no second surface: an
 * opaque `card-surface` found inside a `.dust-surface` fails (UI-42, UI-66). A card beside a dust
 * surface is fine. `Dialog` is portalled, so the default root is the whole document body.
 */
export function expectNoCardInDust(root: ParentNode = document.body): void {
  const nested = [...root.querySelectorAll('.dust-surface .card-surface')]
  expect(
    nested.map((element) => element.outerHTML.slice(0, 120)),
    'a card-surface sits inside a dust reading surface',
  ).toEqual([])
}
