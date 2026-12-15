import type { DustSurfaceKind } from '../material/dust-registry.ts'
import type { ButtonColor, ButtonVariant } from './types.ts'

/** Shared focus-ring utilities for web controls (Button, IconButton, fields, switch). */
export const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg'

/**
 * Which dust the appearance wears. One material at three densities: text is bare — it registers
 * nothing — outlined is a loose ring of points, and contained is that ring packed down into a
 * band. None of them fills its face.
 */
export function dustKindOf(variant: ButtonVariant): DustSurfaceKind | null {
  if (variant === 'contained') return 'button-contained'
  if (variant === 'outlined') return 'button-outlined'
  return null
}

/**
 * Web buttons are TWO composable axes — appearance × colour — shared by Button and IconButton.
 * `BUTTON_APPEARANCE` picks the skin (packed band of dust / ring of dust / bare text); `BUTTON_COLOR`
 * carries the role colour as CSS vars the skin reads. Both live in `base.css` (`.btn-*`) so they
 * reskin with the theme and carry no hardcoded colour. Any appearance combines with any colour.
 */
export const BUTTON_APPEARANCE: Record<ButtonVariant, string> = {
  contained: 'btn-contained',
  outlined: 'btn-outlined',
  text: 'btn-text',
}

export const BUTTON_COLOR: Record<ButtonColor, string> = {
  primary: 'btn-c-primary',
  secondary: 'btn-c-secondary',
  tertiary: 'btn-c-tertiary',
  neutral: 'btn-c-neutral',
  danger: 'btn-c-danger',
}
