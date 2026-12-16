import type { HTMLAttributes } from 'react'

import { cx } from '../lib/cx.ts'
import { useDustSurface } from '../material/use-dust-surface.ts'
import type { DustSurfaceTone } from '../material/dust-registry.ts'
import type { AlertOwnProps, AlertVariant } from './types.ts'

export type AlertProps = AlertOwnProps & HTMLAttributes<HTMLDivElement>

// The inline alert: one row that stays on the surface after a toast has gone. The recipe (rim,
// whisper of fill, plain ink) lives in base.css `.alert*`; only geometry and type are utilities here.
// Its rim is dust in the variant's role tone (UI-49): points under a host, a dotted stipple without
// one. Alerts are few, so every one registers, with the smallest informational surface's budget.
const BASE = 'rounded-lg px-3 py-2 text-sm leading-6'

const VARIANTS: Record<AlertVariant, string> = {
  info: 'alert-info',
  success: 'alert-success',
  warning: 'alert-warning',
  danger: 'alert-danger',
}

const TONES: Record<AlertVariant, DustSurfaceTone> = {
  info: 'primary',
  success: 'success',
  warning: 'warning',
  danger: 'danger',
}

export function Alert({
  variant = 'danger',
  live = 'alert',
  children,
  className,
  ...rest
}: AlertProps) {
  const { register, attributes } = useDustSurface<HTMLDivElement>('tooltip', {
    tone: TONES[variant],
  })
  return (
    <div
      role={live}
      className={cx('alert', BASE, VARIANTS[variant], className)}
      ref={register}
      {...attributes}
      {...rest}
    >
      {children}
    </div>
  )
}
