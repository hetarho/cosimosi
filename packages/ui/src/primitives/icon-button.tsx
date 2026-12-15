import type { ButtonHTMLAttributes } from 'react'

import { cx } from '../lib/cx.ts'
import { useDustSurface, type DustProps } from '../material/use-dust-surface.ts'
import { BUTTON_APPEARANCE, BUTTON_COLOR, FOCUS_RING, dustKindOf } from './button-styles.ts'
import { Spinner } from './spinner.tsx'
import type { ControlSize, IconButtonOwnProps } from './types.ts'

export type IconButtonProps = DustProps &
  IconButtonOwnProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'children' | 'color'>

const BASE =
  'inline-flex items-center justify-center rounded-md transition select-none ' +
  `${FOCUS_RING} disabled:opacity-50 disabled:pointer-events-none`

const SIZES: Record<ControlSize, string> = {
  sm: 'size-8',
  md: 'size-10',
  lg: 'size-12',
}

export function IconButton({
  variant = 'text',
  color = 'neutral',
  size = 'md',
  loading = false,
  disabled,
  label,
  icon,
  dust,
  style,
  className,
  type = 'button',
  ...rest
}: IconButtonProps) {
  const kind = dustKindOf(variant)
  const { register: registerDust, attributes } = useDustSurface<HTMLButtonElement>(
    kind ?? 'button-outlined',
    {
      dust,
      style,
      enabled: !!kind,
      primary: kind === 'button-contained' && color === 'primary',
      tone: color,
    },
  )
  return (
    <button
      ref={registerDust}
      {...attributes}
      type={type}
      aria-label={label}
      className={cx(BASE, BUTTON_APPEARANCE[variant], BUTTON_COLOR[color], SIZES[size], className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner /> : <span aria-hidden="true">{icon}</span>}
    </button>
  )
}
