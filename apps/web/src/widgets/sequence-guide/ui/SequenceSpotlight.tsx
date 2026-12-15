import { VALUES } from '@cosimosi/config'
import type { SequenceRect } from '@cosimosi/sequence'
import { cx, useDustSurface, useReducedMotion } from '@cosimosi/ui'

// widgets/sequence-guide ui ([O2]): a ring drawn over the measured rect of the control the
// current step names. Non-modal by construction — `pointer-events: none` and `aria-hidden`, no
// backdrop, nothing disabled — so the screen underneath stays fully operable INCLUDING the controls
// this step does not name. A mis-tap is simply not progress, never a blocked interaction, and the
// real control keeps its own focus and semantics because nothing here is able to take them.
//
// It renders nothing when the anchor could not be measured: the caption is the guaranteed channel and
// the highlight is an enhancement, so an unresolved anchor is not an error state to surface.
//
// The ring is a dust CUE (`useDustSurface('cue')`). Where a canvas draws the control it circles, the
// canvas draws the ring too — of points, not a line: a bright, wide band around the control,
// which follows it, arrives after its dust, goes with it, and crosses to the next control when the
// step moves on. This element is then only the box that says where, with its border declared but
// transparent, so `forced-colors` still has a real edge to paint. Everywhere else — no canvas, or a
// control the canvas does not draw — the registry leaves it in its CSS form, and the ring below is
// the highlight exactly as before. Which of the two it is, and when, is the registry's decision.
export function SequenceSpotlight({ rect }: { rect: SequenceRect | null }) {
  const reducedMotion = useReducedMotion()
  const { register, material } = useDustSurface<HTMLDivElement>('cue', {
    // The same tuned period the CSS ring pulses at: the dust keeps the one beat.
    pulseMs: VALUES.sequence.highlightPulseMs,
    dust: { emphasis: 'accent', color: 'primary', brightness: 1.1 },
  })
  if (!rect) return null
  const dust = material === 'canvas'
  // The points pulse on the canvas; a CSS pulse here would animate the opacity the dust drives.
  const pulses = !reducedMotion && !dust

  return (
    <div
      ref={register}
      data-dust={material}
      aria-hidden
      className={cx(
        // Same `z-guide` layer as the caption and the skip, so a ring around a control inside the
        // writing dialog is not hidden by it. It renders first inside the guide, so equal z-index still
        // paints it beneath the two it must not cover.
        'pointer-events-none fixed z-[var(--z-guide)] rounded-xl border-2',
        dust ? 'border-transparent' : 'border-primary',
        pulses && 'animate-pulse',
      )}
      style={{
        // Rects arrive in logical pixels relative to the app window — the same units on both
        // platforms — which is why a fixed-position box can consume them directly.
        left: rect.x - RING_PADDING_PX,
        top: rect.y - RING_PADDING_PX,
        width: rect.width + RING_PADDING_PX * 2,
        height: rect.height + RING_PADDING_PX * 2,
        // Overrides the shared `animate-pulse` period only; inline longhand wins over the utility's
        // shorthand. Under reduced motion the class is gone and the ring simply holds still — the
        // pulse draws the eye, but the ring is what actually says "here".
        animationDuration: pulses ? `${VALUES.sequence.highlightPulseMs}ms` : undefined,
      }}
    />
  )
}

// Slice-local geometry: how far the ring stands off the control it circles. Visual language, not a
// shared tuning value — it belongs to this chrome and to nothing else.
const RING_PADDING_PX = 8
