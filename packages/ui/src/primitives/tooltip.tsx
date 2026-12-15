import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
} from 'react'
import { createPortal } from 'react-dom'

import { cx } from '../lib/cx.ts'
import { useDustSurface, type DustProps } from '../material/use-dust-surface.ts'
import type { TooltipOwnProps } from './types.ts'

export type TooltipProps = DustProps & TooltipOwnProps

/** The gap between the trigger and the tip, in px — the `mt-2` the tip used to carry itself. */
const GAP = 8
/**
 * Widest a wrapping tip may get, in px: a sentence's reading measure, not a paragraph's. It is a
 * number rather than a `max-w-*` class because the width is also bounded by the room the stated side
 * leaves — one `maxWidth` has to carry both, and the smaller of the two is the answer.
 */
const WRAP_MAX = 272
/** How close a wrapping tip may come to the viewport edge before it gives up width instead. */
const EDGE = 12

// A transparent extension of the placed tip joins its hover area to the trigger across the gap.
const HOVER_BRIDGE: Record<NonNullable<TooltipProps['side']>, CSSProperties> = {
  top: { insetInline: 0, top: '100%', height: GAP },
  bottom: { insetInline: 0, bottom: '100%', height: GAP },
  left: { insetBlock: 0, left: '100%', width: GAP },
}

export function Tooltip({
  dust,
  content,
  side = 'top',
  align = 'center',
  press = false,
  wrap = false,
  children,
}: TooltipProps) {
  const [open, setOpen] = useState(false)
  // A tip a press opened is HELD: it is the content the reader came for, so it must not go away when
  // the pointer moves off the little control that opened it. A hovered one is not held, and leaving
  // takes it.
  const [held, setHeld] = useState(false)
  const [position, setPosition] = useState<CSSProperties | null>(null)
  const anchorRef = useRef<HTMLSpanElement>(null)
  const tooltipRef = useRef<HTMLSpanElement>(null)
  const tooltipId = useId()
  const { register: registerDust, attributes } = useDustSurface<HTMLSpanElement>('tooltip', {
    dust,
    // The portal lives above the dialog even when its trigger is inside one.
    aboveScrim: true,
    enabled: open && !!position,
  })

  // Direction stays the CALLER's to state — nothing here flips a side or hunts for room. Measuring
  // is only how a stated side becomes pixels once the tip no longer lives beside its trigger.
  const place = useCallback(() => {
    const rect = anchorRef.current?.getBoundingClientRect()
    if (!rect) return
    // The viewport a `fixed` box is laid out in EXCLUDES the classic scrollbar, which `window.inner*`
    // counts — reading those would push every right/bottom-anchored tip inward by the scrollbar's
    // width on any page long enough to scroll.
    const viewportWidth = document.documentElement.clientWidth
    const viewportHeight = document.documentElement.clientHeight
    // A wrapping tip is capped by the room its stated side leaves, so it gives up WIDTH at a screen
    // edge rather than hanging off it — the tip stays where the caller put it, and only its measure
    // answers to the viewport. A single-line tip is left alone: it has no width to give up.
    const room = (available: number) => (wrap ? { maxWidth: Math.min(WRAP_MAX, available) } : null)
    if (side === 'left') {
      setPosition({
        right: viewportWidth - rect.left + GAP,
        top: rect.top + rect.height / 2,
        transform: 'translateY(-50%)',
        ...room(rect.left - GAP - EDGE),
      })
      return
    }
    const vertical =
      side === 'top' ? { bottom: viewportHeight - rect.top + GAP } : { top: rect.bottom + GAP }
    if (align === 'end') {
      setPosition({ ...vertical, right: viewportWidth - rect.right, ...room(rect.right - EDGE) })
      return
    }
    if (align === 'start') {
      setPosition({ ...vertical, left: rect.left, ...room(viewportWidth - rect.left - EDGE) })
      return
    }
    // Centred: the room is the smaller half doubled, since the tip grows both ways from the middle.
    const middle = rect.left + rect.width / 2
    setPosition({
      ...vertical,
      left: middle,
      transform: 'translateX(-50%)',
      ...room(2 * Math.min(middle - EDGE, viewportWidth - middle - EDGE)),
    })
  }, [side, align, wrap])

  useLayoutEffect(() => {
    if (!open) return
    place()
  }, [open, place])

  // A tip pinned to the viewport has to follow its trigger, and the trigger may sit in a list that
  // scrolls under it. `capture` catches scrolls on any ancestor, not just the document.
  useEffect(() => {
    if (!open) return
    const follow = () => place()
    window.addEventListener('scroll', follow, true)
    window.addEventListener('resize', follow)
    return () => {
      window.removeEventListener('scroll', follow, true)
      window.removeEventListener('resize', follow)
    }
  }, [open, place])

  // Capture Escape ahead of the dialog's focus trap, even if a hovered tip has no focus.
  useEffect(() => {
    if (!open) return
    const dismiss = () => {
      setOpen(false)
      setHeld(false)
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target
      if (
        target instanceof Node &&
        (anchorRef.current?.contains(target) || tooltipRef.current?.contains(target))
      )
        return
      dismiss()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      dismiss()
    }
    if (held) document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open, held])

  const onPointerLeave = ({ relatedTarget }: ReactPointerEvent<HTMLSpanElement>) => {
    if (held || anchorRef.current?.querySelector(':focus-visible')) return
    if (
      relatedTarget instanceof Node &&
      (anchorRef.current?.contains(relatedTarget) || tooltipRef.current?.contains(relatedTarget))
    )
      return
    setOpen(false)
  }

  // Attach the tooltip description to the focusable trigger and preserve its other descriptions.
  const child = isValidElement(children)
    ? (children as ReactElement<{ 'aria-describedby'?: string }>)
    : null
  const describedBy = child?.props['aria-describedby']
  const trigger =
    child && open
      ? cloneElement(child, { 'aria-describedby': cx(describedBy, tooltipId) })
      : children

  const toggleHold = () => {
    const holding = open && held
    setOpen(!holding)
    setHeld(!holding)
  }

  return (
    <>
      <span
        ref={anchorRef}
        className="relative inline-flex"
        onPointerEnter={({ pointerType }) => {
          if (pointerType !== 'touch') setOpen(true)
        }}
        onPointerLeave={onPointerLeave}
        onFocus={({ currentTarget, relatedTarget }) => {
          if (!currentTarget.contains(relatedTarget)) setOpen(true)
        }}
        onBlur={({ currentTarget, relatedTarget }) => {
          if (currentTarget.contains(relatedTarget)) return
          const hovered = currentTarget.matches(':hover') || tooltipRef.current?.matches(':hover')
          if (held || !hovered) setOpen(false)
          setHeld(false)
        }}
        // Pointerdown toggles the hold before the resulting focus event can open the tip.
        onPointerDown={press ? toggleHold : undefined}
        onClick={
          press
            ? (event) => {
                // Keyboard and assistive activation have no preceding pointerdown.
                if (event.detail === 0) toggleHold()
              }
            : undefined
        }
      >
        {trigger}
      </span>
      {/* Portalled to the document, like every other overlay in this package. A tip is the smallest
          thing on screen and the last thing that should lose a paint-order argument: rendered beside
          its trigger it is sealed inside whatever stacking context an ancestor happens to create —
          and this product's chrome is built out of exactly those (glass is a backdrop-filter, a lit
          label is a filter), so any z-index it carried would only sort it against its own siblings. */}
      {open && position && typeof document !== 'undefined'
        ? createPortal(
            <span
              ref={tooltipRef}
              role="tooltip"
              id={tooltipId}
              style={position}
              onPointerLeave={onPointerLeave}
              className="fixed z-[var(--z-tooltip)]"
            >
              <span
                ref={registerDust}
                {...attributes}
                className={cx(
                  'tooltip-surface block rounded-lg px-2.5 py-1.5 text-sm text-text',
                  wrap ? 'text-left' : 'whitespace-nowrap',
                )}
              >
                {content}
              </span>
              <span aria-hidden className="absolute" style={HOVER_BRIDGE[side]} />
            </span>,
            document.body,
          )
        : null}
    </>
  )
}
