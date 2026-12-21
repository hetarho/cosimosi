import { vi } from 'vitest'

import { dustRegistry } from '@cosimosi/ui'

// The rule `packages/ui/src/base.css` states for a covered element (UI-70). jsdom runs no cascade and
// the test bundler blanks every stylesheet, even one imported `?raw`, so the one rule is restated here;
// the design system's own tests read it from `base.css` itself.
const COVER_RULE = '[data-dust-covered], [data-dust-covered] * { visibility: hidden !important; }'

/** One element's box in viewport pixels. */
export interface TestBox {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/**
 * Lays out an element tree for the cover rule (UI-70): jsdom computes no layout, so every box the
 * rule reads is stated here. An element not in `boxes` has no box, which covers nothing and is
 * covered by nothing. The map is read when the registry measures, so entries may be added after the
 * first render. The returned function removes the stub and the stylesheet rule.
 *
 * The cover rule (`visibility: hidden` on `[data-dust-covered]`) is added as a stylesheet, because
 * jsdom would otherwise report a hidden control as visible.
 */
export function stubCoverLayout(boxes: Map<Element, TestBox>): () => void {
  const style = document.createElement('style')
  style.textContent = COVER_RULE
  document.head.append(style)
  const rects = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: Element,
  ) {
    const box = boxes.get(this) ?? { left: 0, top: 0, width: 0, height: 0 }
    return {
      ...box,
      x: box.left,
      y: box.top,
      right: box.left + box.width,
      bottom: box.top + box.height,
      toJSON: () => box,
    } as DOMRect
  })
  return () => {
    rects.mockRestore()
    style.remove()
  }
}

/** A host's frame: measures every surface the registry holds, so the cover pass runs. */
export function stepDustFrame(): void {
  for (const surface of dustRegistry.surfaces()) surface.measure()
}
