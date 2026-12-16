import { Button } from '@cosimosi/ui'

import { m, type Locale } from '../../../shared/i18n/index.ts'
import { LandingExperience } from './LandingExperience.tsx'
import { LandingLocaleSwitch } from './LandingLocaleSwitch.tsx'

export interface LandingPageProps {
  readonly locale: Locale
  readonly onSelectLocale: (next: Locale) => void
  readonly onTryDemo: () => void
  readonly onSignUp: () => void
  /**
   * The way in for someone who already has a universe. It is a page-level destination rather than a
   * third prop of the experience: the experience carries the two asks, and a visitor who is already
   * convinced is not being asked anything (MKT-15).
   */
  readonly onSignIn: () => void
}

// pages/landing: the product's front door, and the only screen a stranger sees before deciding anything.
//
// It composes and holds no logic: no session, no product read, and no way to obtain either. The public
// import closure puts the transport, the generated clients and the query seam out of reach (MKT-23).
//
// Every destination arrives as a callback, because a page may not import the router.
//
// The page is the viewport and nothing scrolls (MKT-1, MKT-18): the header chrome and the experience,
// nothing else.
export function LandingPage({
  locale,
  onSelectLocale,
  onTryDemo,
  onSignUp,
  onSignIn,
}: LandingPageProps) {
  return (
    <main data-landing-root className="relative h-dvh overflow-hidden text-text">
      {/* The header is chrome (MKT-16): the lockup, the language switch and the way back in for someone
          who already has an account, and nothing that competes with the experience's first sentence. */}
      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-2 py-4 md:px-6">
        {/* Mark then wordmark, as one lockup. The mark is ornamental to assistive technology because
            the wordmark beside it already names the product. */}
        <div className="flex items-center gap-2">
          <img aria-hidden src="/brand/symbol.svg" alt="" className="size-5" />
          <p className="text-sm text-text-muted">{m.landing_wordmark()}</p>
        </div>
        <div className="flex items-center gap-1">
          <LandingLocaleSwitch locale={locale} onSelectLocale={onSelectLocale} />
          {/* The quietest control the design system has: a returning user is not the page's argument,
              and the two asks live at the experience's invitation, never up here. */}
          <Button variant="text" color="neutral" size="sm" onClick={onSignIn}>
            {m.landing_sign_in()}
          </Button>
        </div>
      </header>
      <LandingExperience onTryDemo={onTryDemo} onSignUp={onSignUp} />
    </main>
  )
}
