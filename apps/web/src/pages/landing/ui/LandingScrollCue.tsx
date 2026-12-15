import type { MouseEvent } from 'react'

import { DropdownIcon, IconButton, cx, useReducedMotion } from '@cosimosi/ui'

import { m } from '../../../shared/i18n/index.ts'

/**
 * The way down, said without words — and now also the way to take it.
 *
 * It finds its own destination: the enclosing `<section>` is one screen of this page, so the bottom of
 * that section is the top of the next one, and the cue needs no target handed to it. That keeps it
 * droppable into any screen-sized section without the page threading a ref to each place it appears.
 *
 * A round, borderless icon control (UI-44): it sits over the live sky, where a rimmed circle would read
 * as a hole punched in it. A real button, not a decorated div: it moves the viewport, so it has to be
 * reachable by keyboard and has to say what it does. Under reduced motion, the jump scrolls instantly.
 */
export function LandingScrollCue({ className }: { readonly className?: string }) {
  const reducedMotion = useReducedMotion()

  const goDown = (event: MouseEvent<HTMLButtonElement>) => {
    const screen = event.currentTarget.closest('section')
    if (!screen) return
    window.scrollTo({
      top: screen.getBoundingClientRect().bottom + window.scrollY,
      behavior: reducedMotion ? 'auto' : 'smooth',
    })
  }

  return (
    <IconButton
      variant="text"
      color="neutral"
      className={cx('absolute bottom-8 left-1/2 -translate-x-1/2 rounded-full', className)}
      label={m.landing_scroll_cue()}
      icon={<DropdownIcon />}
      onClick={goDown}
    />
  )
}
