import { cx } from '../lib/cx.ts'
import { useDustSurface, type DustProps } from '../material/use-dust-surface.ts'
import type { BadgeOwnProps, BadgeVariant } from './types.ts'

export type BadgeProps = BadgeOwnProps & DustProps

// Lists can contain hundreds of passive chips. Only explicitly styled badges register with the
// canvas, using the smallest informational surface's budget.
const VARIANTS: Record<BadgeVariant, string> = {
  neutral: 'badge-neutral',
  primary: 'badge-primary',
  success: 'badge-success',
  warning: 'badge-warning',
  danger: 'badge-danger',
}

export function Badge({ variant = 'neutral', dust, children, ...rest }: BadgeProps) {
  if (dust) {
    return (
      <DustBadge variant={variant} dust={dust} {...rest}>
        {children}
      </DustBadge>
    )
  }
  return (
    <span className={cx('badge', VARIANTS[variant])} {...rest}>
      {children}
    </span>
  )
}

function DustBadge({ variant = 'neutral', dust, children, ...rest }: BadgeProps) {
  const { register, attributes } = useDustSurface<HTMLSpanElement>('tooltip', {
    dust,
    tone: variant,
  })
  return (
    <span className={cx('badge', VARIANTS[variant])} ref={register} {...attributes} {...rest}>
      {children}
    </span>
  )
}
