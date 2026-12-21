import { useEffect, useRef } from 'react'
import {
  ArrivalIcon,
  Button,
  ICON_SIZE_LG,
  IconButton,
  InnerSkyIcon,
  LeaveInnerSkyIcon,
  MOVE_ICONS,
  NextStarIcon,
  PreviousStarIcon,
} from '@cosimosi/ui'
import type { InnerSkyVisit } from '@cosimosi/universe-render'
import { flightDirections, m } from '../../../shared/i18n/index.ts'
import { attachControls } from './inner-sky-controls.ts'
import './inner-sky.css'

// UI-66 exception: round icon controls (UI-44) are lit by a halo hugging the strokes, not by a rim
// or a plate. The movement controls and the star stepper are borderless icon controls under it.
const HUD_HALO = 'drop-shadow-md'
const ROUND = 'rounded-full'
export function GistExplorer({
  visit,
  available = true,
}: {
  visit: InnerSkyVisit
  available?: boolean
}) {
  const { flight, phase, quote, focus, selected, hovered, count } = visit
  const { enter, leave, pick, hover, travel, select } = visit
  const surface = useRef<HTMLDivElement>(null)
  const entrance = useRef<HTMLDivElement>(null)
  const entered = useRef(false)
  const live = phase === 'inside' && !quote
  useEffect(() => {
    if (flight) {
      entered.current = true
      surface.current?.focus({ preventScroll: true })
    } else if (entered.current) {
      entered.current = false
      entrance.current?.querySelector('button')?.focus({ preventScroll: true })
    }
  }, [flight])
  useEffect(() => {
    if (!flight || !surface.current || !live) return
    return attachControls(surface.current, flight, pick, leave, hover)
  }, [flight, live, pick, leave, hover])
  const moves = flightDirections()
  // UI-69: one inner-sky control in one place, entering outside and leaving inside. It stays the
  // same element across the visit, so focus can return to it without a remount.
  const control =
    flight || (available && count > 0) ? (
      // A dust primitive takes no ref of its own, so the wrapper carries the place and the focus
      // hand-back finds the button inside it. It stays the same element across the visit.
      <div
        ref={entrance}
        className="absolute bottom-24 left-1/2 z-10 -translate-x-1/2 sm:bottom-auto sm:left-6 sm:top-20 sm:translate-x-0"
      >
        <Button
          variant="outlined"
          color="neutral"
          onClick={flight ? leave : enter}
          aria-label={flight ? m.inner_sky_leave() : m.inner_sky_enter()}
          className="whitespace-nowrap"
          leadingIcon={
            flight ? (
              <LeaveInnerSkyIcon size={ICON_SIZE_LG} className="shrink-0" />
            ) : (
              <InnerSkyIcon size={ICON_SIZE_LG} className="shrink-0" />
            )
          }
        >
          {flight ? (
            m.inner_sky_leave()
          ) : (
            <>
              {m.inner_sky_name()}
              <span className="font-mono text-xs text-text-muted">{count}</span>
            </>
          )}
        </Button>
      </div>
    ) : null
  return (
    <>
      {control}
      {flight && (
        // No z-index: the page chrome is a later sibling of the canvas host, so it paints over
        // this surface, and its pointer-events-none container leaves the sky draggable around it.
        <section
          className="inner-sky absolute inset-0 isolate overflow-hidden text-text select-none"
          aria-label={m.inner_sky_name()}
          inert={!!quote}
        >
          <div
            ref={surface}
            tabIndex={-1}
            aria-label={m.inner_sky_controls()}
            className="inner-sky-surface absolute inset-0 touch-none outline-none"
          />
          {phase === 'inside' && (
            <>
              <div
                aria-hidden
                className="inner-sky-reticle pointer-events-none absolute top-1/2 left-1/2 size-9 -translate-1/2 rounded-full outline outline-text/35"
              />
              {/* Below `sm` the stepper is centred over the inner-sky control with the pad at the
              left above it; from `sm` both sit in the bottom-left corner, clear of the centred
              writing control. */}
              <div className="pointer-events-none absolute inset-x-0 bottom-40 flex flex-col items-start gap-3 px-4 sm:inset-x-auto sm:bottom-6 sm:left-6 sm:px-0">
                <div
                  className={`inner-sky-pad pointer-events-auto grid grid-cols-3 gap-1 ${HUD_HALO}`}
                >
                  {moves.map(([code, name, icon]) => {
                    const Icon = MOVE_ICONS[icon]
                    return (
                      <IconButton
                        key={code}
                        variant="text"
                        color="neutral"
                        className={`${ROUND} touch-none`}
                        label={name}
                        icon={<Icon />}
                        onPointerDown={(e) => {
                          e.currentTarget.setPointerCapture(e.pointerId)
                          flight.keys.add(code)
                        }}
                        onLostPointerCapture={() => flight.keys.delete(code)}
                        onPointerUp={() => flight.keys.delete(code)}
                        onPointerCancel={() => flight.keys.delete(code)}
                        onContextMenu={(e) => e.preventDefault()}
                        onClick={(e) => {
                          if (e.detail === 0) {
                            flight.keys.add(code)
                            window.setTimeout(() => flight.keys.delete(code), 160)
                          }
                        }}
                      />
                    )
                  })}
                </div>
                <div className="flex items-center gap-3 self-center sm:self-start">
                  <div
                    className={`pointer-events-auto flex max-w-full items-center justify-center ${HUD_HALO}`}
                  >
                    <IconButton
                      variant="text"
                      color="neutral"
                      className={ROUND}
                      label={m.inner_sky_previous()}
                      title={m.inner_sky_previous()}
                      icon={<PreviousStarIcon />}
                      onClick={() => travel(-1)}
                    />
                    <div
                      aria-live="polite"
                      className="flex min-w-0 items-center gap-2 px-2 text-sm"
                    >
                      {focus >= 0 ? (
                        <Button
                          variant="text"
                          color="neutral"
                          size="sm"
                          className="min-w-0"
                          onClick={() => select(focus)}
                        >
                          <span className="truncate">{selected}</span>
                          <span className="shrink-0 text-xs underline underline-offset-4">
                            {m.inner_sky_read()}
                          </span>
                        </Button>
                      ) : (
                        <span className="truncate">{hovered ?? m.inner_sky_next()}</span>
                      )}
                    </div>
                    <IconButton
                      variant="text"
                      color="neutral"
                      className={ROUND}
                      label={m.inner_sky_next()}
                      title={m.inner_sky_next()}
                      icon={<NextStarIcon />}
                      onClick={() => travel(1)}
                    />
                    <IconButton
                      variant="text"
                      color="neutral"
                      className={ROUND}
                      label={m.inner_sky_reset()}
                      title={m.inner_sky_reset()}
                      icon={<ArrivalIcon />}
                      onClick={() => travel(0)}
                    />
                  </div>
                  <div className="hidden max-w-48 text-xs text-text-muted drop-shadow-md sm:block">
                    <p className="inner-sky-hint">{m.inner_sky_controls()}</p>
                    <p className="inner-sky-touch">{m.inner_sky_touch()}</p>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      )}
    </>
  )
}
