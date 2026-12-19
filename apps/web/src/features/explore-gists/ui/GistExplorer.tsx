import { useEffect, useMemo, useRef } from 'react'
import type { InnerSkyVisit } from '@cosimosi/universe-render'
import {
  AltitudeIcon,
  BackIcon,
  DropdownIcon,
  GalaxyIcon,
  ICON_SIZE_LG,
  ResetIcon,
  SpiralIcon,
} from '@cosimosi/ui'
import { INNER_SKY } from '@cosimosi/universe'
import { flightDirections, m } from '../../../shared/i18n/index.ts'
import { spiralOrder } from '../lib/spiral-order.ts'
import { attachControls } from './inner-sky-controls.ts'
import './inner-sky.css'

const moveIcons = {
  KeyA: <BackIcon size={ICON_SIZE_LG} />,
  KeyW: <BackIcon size={ICON_SIZE_LG} rotate={90} />,
  KeyD: <BackIcon size={ICON_SIZE_LG} rotate={180} />,
  KeyQ: <AltitudeIcon size={ICON_SIZE_LG} rotate={180} />,
  KeyS: <BackIcon size={ICON_SIZE_LG} rotate={270} />,
  KeyE: <AltitudeIcon size={ICON_SIZE_LG} />,
}
const pill =
  'flex items-center justify-center gap-2 rounded-full bg-bg/70 text-text backdrop-blur-md'
const action = 'grid size-11 shrink-0 place-items-center rounded-full text-lg hover:bg-text/15'
function SpiralTour({ visit }: { visit: InnerSkyVisit }) {
  const { flight, focus, instances, navigateTo } = visit
  const route = useMemo(() => (flight ? spiralOrder(flight.map) : []), [flight])
  const order = useMemo(() => {
    const live = new Set(instances.map(({ memoryId }) => memoryId))
    return flight ? route.filter((i) => live.has(flight.map.ids[i])) : []
  }, [flight, route, instances])
  if (order.length < 2) return null
  const step = order.indexOf(focus)
  function move(direction: 1 | -1) {
    const start = step < 0 && direction === -1 ? 0 : step
    navigateTo(order[(start + direction + order.length) % order.length])
  }
  return (
    <div
      role="group"
      aria-label={m.inner_sky_spiral()}
      className={pill + ' pointer-events-auto gap-0 p-1'}
    >
      <button
        type="button"
        className={action}
        aria-label={m.inner_sky_spiral_previous()}
        title={m.inner_sky_spiral_previous()}
        onClick={() => move(-1)}
      >
        <DropdownIcon size={ICON_SIZE_LG} rotate={90} />
      </button>
      <button
        type="button"
        aria-label={m.inner_sky_spiral()}
        onClick={() => move(1)}
        className="flex min-h-11 items-center gap-2 rounded-full px-1 text-sm hover:bg-text/15"
      >
        <SpiralIcon size={ICON_SIZE_LG} />
        {m.inner_sky_spiral()}
        <span className="font-mono text-xs text-text-muted" aria-live="polite" aria-atomic="true">
          {step + 1}/{order.length}
        </span>
      </button>
      <button
        type="button"
        className={action}
        aria-label={m.inner_sky_spiral_next()}
        title={m.inner_sky_spiral_next()}
        onClick={() => move(1)}
      >
        <DropdownIcon size={ICON_SIZE_LG} rotate={270} />
      </button>
    </div>
  )
}

export function GistExplorer({
  visit,
  available = true,
}: {
  visit: InnerSkyVisit
  available?: boolean
}) {
  const { flight, phase, quote, focus, selected, count, enter, leave, pick, travel, select } = visit
  const surface = useRef<HTMLDivElement>(null)
  const entrance = useRef<HTMLButtonElement>(null)
  const entered = useRef(false)
  const live = phase === 'inside' && !quote
  useEffect(() => {
    if (flight) {
      entered.current = true
      surface.current?.focus({ preventScroll: true })
    } else if (entered.current) {
      entered.current = false
      entrance.current?.focus({ preventScroll: true })
    }
  }, [flight])
  useEffect(() => {
    if (!flight || !surface.current || !live) return
    return attachControls(surface.current, flight, pick, leave)
  }, [flight, live, pick, leave])
  if (!flight)
    return available && count > 0 ? (
      <button
        ref={entrance}
        type="button"
        onClick={enter}
        aria-label={m.inner_sky_enter()}
        className={
          pill +
          ' absolute bottom-24 left-1/2 z-10 -translate-x-1/2 px-4 py-2 text-sm whitespace-nowrap transition-colors hover:bg-bg/90 sm:bottom-auto sm:left-6 sm:top-20 sm:translate-x-0'
        }
      >
        <GalaxyIcon size={28} className="shrink-0" />
        {m.inner_sky_name()}
        <span className="font-mono text-xs text-text-muted">{count}</span>
      </button>
    ) : null
  const moves = flightDirections()
  return (
    <section
      className="inner-sky absolute inset-0 z-20 isolate overflow-hidden text-text select-none"
      aria-label={m.inner_sky_name()}
      inert={!!quote}
    >
      <div
        ref={surface}
        tabIndex={-1}
        aria-label={m.inner_sky_controls()}
        className="absolute inset-0 cursor-grab touch-none outline-none active:cursor-grabbing"
      />
      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between gap-3 bg-linear-to-b from-bg/75 to-transparent p-4 pb-12 sm:p-7 sm:pb-16">
        <div className="flex items-center gap-3 drop-shadow-md">
          <GalaxyIcon size={28} className="shrink-0" />
          <div>
            <h2 className="text-base font-semibold tracking-wide">{m.inner_sky_name()}</h2>
            <p className="text-xs text-text-muted">{m.inner_sky_count({ count })}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={leave}
          aria-label={m.inner_sky_leave()}
          title={m.inner_sky_leave()}
          className={pill + ' pointer-events-auto min-h-11 px-4 text-sm'}
        >
          <BackIcon size={ICON_SIZE_LG} />
          <span className="hidden sm:inline">{m.inner_sky_leave()}</span>
        </button>
      </header>
      {phase === 'inside' && (
        <>
          <div
            aria-hidden
            className="inner-sky-reticle pointer-events-none absolute top-1/2 left-1/2 size-9 -translate-1/2 rounded-full outline outline-text/35"
          />
          <aside className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 bg-linear-to-t from-bg/85 to-transparent px-3 pt-10 pb-6 sm:pb-9">
            <div className="flex w-full items-end justify-between gap-3 px-2">
              <div className="inner-sky-pad pointer-events-auto grid grid-cols-3 gap-1">
                {moves.map(([code, name]) => (
                  <button
                    key={code}
                    type="button"
                    className={pill + ' size-11 touch-none text-lg active:bg-text/30'}
                    aria-label={name}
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
                  >
                    {moveIcons[code]}
                  </button>
                ))}
              </div>
              <span className="shrink-0 font-mono text-xs tracking-widest opacity-80">
                1 / {INNER_SKY.scale}
              </span>
            </div>
            <SpiralTour visit={visit} />
            <div className={pill + ' pointer-events-auto max-w-full gap-0 p-1'}>
              <button
                className={action}
                aria-label={m.inner_sky_previous()}
                title={m.inner_sky_previous()}
                onClick={() => travel(-1)}
              >
                <DropdownIcon size={ICON_SIZE_LG} rotate={90} />
              </button>
              <div aria-live="polite" className="flex min-w-0 items-center gap-2 px-2 text-sm">
                {focus >= 0 ? (
                  <button
                    type="button"
                    className="flex min-w-0 items-center gap-2"
                    onClick={() => select(focus)}
                  >
                    <span className="truncate">{selected}</span>
                    <span className="shrink-0 text-xs underline underline-offset-4">
                      {m.inner_sky_read()}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="min-h-11 rounded-full hover:bg-text/15"
                    aria-label={`${m.inner_sky_next()} · ${m.inner_sky_name()}`}
                    onClick={() => travel(1)}
                  >
                    {m.inner_sky_next()}
                  </button>
                )}
              </div>
              <button
                className={action}
                aria-label={m.inner_sky_next()}
                title={m.inner_sky_next()}
                onClick={() => travel(1)}
              >
                <DropdownIcon size={ICON_SIZE_LG} rotate={270} />
              </button>
              <button
                className={action}
                aria-label={m.inner_sky_reset()}
                title={m.inner_sky_reset()}
                onClick={() => travel(0)}
              >
                <ResetIcon size={ICON_SIZE_LG} />
              </button>
            </div>
            <p className="inner-sky-hint text-center text-xs text-text-muted">
              {m.inner_sky_controls()}
            </p>
            <p className="inner-sky-touch text-center text-xs text-text-muted">
              {m.inner_sky_touch()}
            </p>
          </aside>
        </>
      )}
    </section>
  )
}
