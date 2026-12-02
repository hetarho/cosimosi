# REVIEW about-design-261202
> st:open@261202 | scope:apps/web/src/pages/landing packages/ui apps/mobile/src/pages/design | at:8ee10fe | base:ARCH@8

## summary
- The shared system has documented contrast pairs, theme gates and real primitives in the design showcase. The about page has a clear visual story through its live walkthrough. The theory section and pointers to related reading are where it loses that clarity.

## findings
- F1 [o] P2 `LandingTheory.tsx`, `LandingBlogLink.tsx`, `LandingScrollCue.tsx`: the text-only theory introduction gives the reader no visual transition from their example diary, identical links do not identify distinct destinations out of context, and the scroll cue bounces indefinitely ← UI-3/4/11/56 →T308
- F2 [o] P1 `packages/ui/src/primitives/tooltip.tsx`: bug: the pointer cannot move to the tooltip to read it, and Escape dismisses only a held tooltip ← overlapping or long tooltip content fails the hoverable and dismissible conditions in WCAG 2.2 SC 1.4.13 →T309
- F3 [?] P2 `packages/ui/src/primitives/menu.tsx`: bug: every enabled web menu item has a tab stop and leaving the menu with Tab does not close it ← the composite differs from the keyboard behavior expected by UI-11 and the WAI-ARIA menu pattern; confirm requirements for UI-52 focus return and nested dialogs
- F4 [?] P2 `packages/ui/src/primitives/checkbox.native.tsx`: a checkbox without a visible label can inherit the 20-point glyph box as its touch area ← verify on a supported native device against UI-9 and web parity before choosing shared geometry

## notes
- This explicit self-improve run covers presentation and accessibility. T308 preserves the existing five sections, live hero and walkthrough, copy, demo and blog destinations, and data isolation. T309 preserves the public API, click and press behavior of each tooltip kind, placement and native behavior.
- Budget: one focused cycle, up to 60 minutes with a 15-minute command limit. The owner asked for completion by December 3, 08:00 KST with remote WIP for anything remaining.
- Linear evidence: `LandingTheory.tsx:15,26,35-41`; `LandingScrollCue.tsx:35-40`; `tooltip.tsx:114-134,145-158,181-187`; `menu.tsx:84-117,157-174`; `checkbox.native.tsx:29-50` at the baseline.
- References: [WCAG content on hover or focus](https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html), [WCAG link purpose in context](https://www.w3.org/WAI/WCAG22/Understanding/link-purpose-in-context.html), [ARIA menu keyboard interaction](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/).
