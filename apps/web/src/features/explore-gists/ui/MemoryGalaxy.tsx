import { useEffect, useRef } from 'react'
import type { InnerSkyVisit } from '@cosimosi/universe-render'
import { BackIcon, ICON_SIZE_LG } from '@cosimosi/ui'
import { m } from '../../../shared/i18n/index.ts'
import { attachControls } from './inner-sky-controls.ts'

// The glow is the visible entrance. Keyboard users can reach the same action
// without a second permanent control covering the web.
export function MemoryGalaxy({ visit }: { visit: InnerSkyVisit }) {
  const { flight, phase, count, enter, leave, pick, quote } = visit
  const surface = useRef<HTMLDivElement>(null)
  const live = phase === 'inside' && !quote
  useEffect(() => {
    if (!flight || !live || !surface.current) return
    const target = surface.current
    target.focus({ preventScroll: true })
    return attachControls(target, flight, pick, leave)
  }, [flight, live, pick, leave])
  if (!flight)
    return count ? (
      <button
        type="button"
        onClick={enter}
        className="sr-only focus:not-sr-only focus:absolute focus:top-20 focus:left-6 focus:z-20 focus:rounded-full focus:bg-bg focus:px-4 focus:py-3"
      >
        {m.inner_sky_enter()}
      </button>
    ) : null
  return (
    <section
      className="absolute inset-0 z-20 isolate overflow-hidden text-text select-none"
      inert={!!quote}
      aria-label={m.inner_sky_name()}
    >
      <div
        ref={surface}
        tabIndex={-1}
        aria-label={m.inner_sky_name()}
        className="absolute inset-0 cursor-grab touch-none outline-none data-star-hover:cursor-pointer active:cursor-grabbing"
      />
      <button
        type="button"
        aria-label={m.inner_sky_leave()}
        onClick={leave}
        className="absolute top-4 left-4 flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-bg/45 px-4 text-sm text-text-muted backdrop-blur-sm hover:text-text sm:top-6 sm:left-6"
      >
        <BackIcon size={ICON_SIZE_LG} />
        {m.inner_sky_leave()}
      </button>
    </section>
  )
}
