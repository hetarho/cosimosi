import type { HTMLAttributes } from 'react'

import { cx } from '../lib/cx.ts'
import { useDustSurface } from '../material/use-dust-surface.ts'
import type { CardOwnProps } from './types.ts'

export type CardProps = CardOwnProps & HTMLAttributes<HTMLDivElement>

// The design-system surface container. `solid` is an elevated *opaque* content panel — content
// must stay legible — while `glass` (the name the variant keeps) wears the dust material for cards
// that float over the live universe. Radius + padding are baked for a consistent surface;
// `className` overrides (Tailwind utilities win over the components layer).
const VARIANTS: Record<NonNullable<CardOwnProps['variant']>, string> = {
  solid: 'card-surface',
  glass: 'dust-surface',
}

export function Card({ variant = 'solid', className, children, ...rest }: CardProps) {
  const { register: registerDust, material: dustMaterial } = useDustSurface<HTMLDivElement>(
    'panel',
    { enabled: variant === 'glass' },
  )
  return (
    <div
      ref={registerDust}
      data-dust={variant === 'glass' ? dustMaterial : undefined}
      className={cx('rounded-2xl p-4 text-text', VARIANTS[variant], className)}
      {...rest}
    >
      {children}
    </div>
  )
}
