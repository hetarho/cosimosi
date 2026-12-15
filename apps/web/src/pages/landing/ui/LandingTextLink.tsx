import type { AnchorHTMLAttributes } from 'react'

import { cx } from '@cosimosi/ui'

const TEXT_LINK =
  'self-start rounded-sm py-1.5 text-xs text-primary underline underline-offset-4 hover:text-text ' +
  'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg' // UI-66 exception: a plain text link, whose keyboard focus ring stays CSS (UI-9)

/**
 * The page's "read on" affordance: a plain native anchor, because the blog is Worker-served static
 * HTML outside this router. The two places that offer it (the theory cards and the blog line) read as
 * one thing because they are one thing.
 */
export function LandingTextLink({
  className,
  children,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a className={cx(TEXT_LINK, className)} {...rest}>
      {children}
    </a>
  )
}
