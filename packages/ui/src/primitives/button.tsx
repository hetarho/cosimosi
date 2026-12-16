import type { ButtonHTMLAttributes } from 'react'

import { cx } from '../lib/cx.ts'
import { useDustSurface, type DustProps } from '../material/use-dust-surface.ts'
import { BUTTON_APPEARANCE, BUTTON_COLOR, FOCUS_RING, dustKindOf } from './button-styles.ts'
import { Spinner } from './spinner.tsx'
import type { ButtonOwnProps, ControlSize } from './types.ts'

// Omit the DOM `color` attribute so our `color` prop (a role, not a CSS colour string) owns the name.
export type ButtonProps = DustProps &
  ButtonOwnProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'color'> & {
    /** Only for controls composed above the modal layer, such as the guide skip action. */
    readonly aboveScrim?: boolean
  }

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-md font-medium transition select-none ' +
  `${FOCUS_RING} disabled:opacity-50 disabled:pointer-events-none`

const SIZES: Record<ControlSize, string> = {
  sm: 'h-8 px-3 text-sm',
  md: 'h-10 px-4 text-base',
  lg: 'h-12 px-5 text-lg',
}

export function Button({
  variant = 'contained',
  color = 'primary',
  size = 'md',
  loading = false,
  disabled,
  leadingIcon,
  trailingIcon,
  children,
  aboveScrim,
  dust,
  style,
  className,
  type = 'button',
  ...rest
}: ButtonProps) {
  const kind = dustKindOf(variant)
  const { register: registerDust, attributes } = useDustSurface<HTMLButtonElement>(kind, {
    aboveScrim,
    dust,
    style,
    primary: kind === 'button-contained' && color === 'primary',
    tone: color,
  })
  return (
    <button
      ref={registerDust}
      {...attributes}
      type={type}
      className={cx(BASE, BUTTON_APPEARANCE[variant], BUTTON_COLOR[color], SIZES[size], className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner /> : leadingIcon}
      {variant === 'text' &&
      typeof children === 'string' &&
      !loading &&
      !leadingIcon &&
      !trailingIcon ? (
        <span data-dust-label>{children}</span>
      ) : (
        children
      )}
      {loading ? null : trailingIcon}
    </button>
  )
}
