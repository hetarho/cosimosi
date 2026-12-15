import type { HTMLAttributes } from 'react'

import { cx } from '../lib/cx.ts'
import { useDustSurface, type DustProps } from '../material/use-dust-surface.ts'
import type { CardOwnProps } from './types.ts'

export type CardProps = DustProps &
  CardOwnProps &
  HTMLAttributes<HTMLDivElement> & {
    /** Only for a `glass` card composed above the modal layer, such as the guide caption. */
    readonly aboveScrim?: boolean
  }

// The design-system surface container. `solid` is an elevated *opaque* content panel — content
// must stay legible — while `glass` (the name the variant keeps) wears the dust material for cards
// that float over the live universe. Radius + padding are baked for a consistent surface;
// `className` overrides (Tailwind utilities win over the components layer).
const VARIANTS: Record<NonNullable<CardOwnProps['variant']>, string> = {
  solid: 'card-surface',
  glass: 'dust-surface',
}

export function Card({
  variant = 'solid',
  aboveScrim,
  dust,
  style,
  className,
  children,
  ...rest
}: CardProps) {
  const { register: registerDust, attributes } = useDustSurface<HTMLDivElement>('panel', {
    aboveScrim,
    dust,
    style,
    enabled: variant === 'glass',
  })
  return (
    <div
      ref={registerDust}
      {...attributes}
      className={cx('rounded-2xl p-4 text-text', VARIANTS[variant], className)}
      {...rest}
    >
      {children}
    </div>
  )
}
