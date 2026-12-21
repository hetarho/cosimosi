---
gusta-kind: review
---
# REVIEW about-design-261202
> st:converted@261202 | scope:apps/web/src/pages/landing packages/ui apps/mobile/src/pages/design | at:8ee10fe | base:ARCH@8

## summary
- The shared system has documented contrast pairs, theme gates and real primitives in the design showcase. The about page has a clear visual story through its live walkthrough. The theory section and pointers to related reading are where it loses that clarity.

## findings
- F1 [o] P2 `LandingTheory.tsx`, `LandingBlogLink.tsx`, `LandingScrollCue.tsx`: the text-only theory introduction gives the reader no visual transition from their example diary, identical links do not identify distinct destinations out of context, and the scroll cue bounces indefinitely ← UI-3/4/11/56 →T308
- F2 [o] P1 `packages/ui/src/primitives/tooltip.tsx`: bug: the pointer cannot move to the tooltip to read it, and Escape dismisses only a held tooltip ← overlapping or long tooltip content fails the hoverable and dismissible conditions in WCAG 2.2 SC 1.4.13 →T309
- F3 [?] P2 `packages/ui/src/primitives/menu.tsx`: bug: Tab traverses the enabled items and leaves the menu open after moving focus outside ← the Web menu should use arrow keys within the composite and close on Tab or Shift+Tab. UI-52 needs a focus-return rule for this exit, including menus within dialogs
- F4 [?] P2 `packages/ui/src/primitives/checkbox.tsx`, `checkbox.native.tsx`: a checkbox without visible text can inherit the 18px or 20-point glyph box as its touch area ← measure the web target and check supported native devices against UI-9 before choosing shared geometry
- F5 [?] P2 `packages/ui/src/base.css`, `button-styles.ts`: bug: forced-colors drops the field's keyboard focus ring ← Chromium matched `:focus-visible` while computing no outline or shadow. The border still changed in the sampled palette. Review all field states and shared button focus across light and dark forced-colors palettes (UI-7/9/58)
- F6 [?] P2 `LandingWalkthrough.tsx`: the caption that explains each step has no stable live announcement ← verify what a screen reader announces after the visitor presses Next before choosing the live region (UI-9)
- F7 [?] P3 `LandingLocaleSwitch.tsx`: locale uses two separate pressed buttons ← compare `SegmentedControl`'s two-option treatment, keyboard behavior and 320px layout against MKT-4 and UI-48

## notes
- This explicit self-improve run covers presentation and accessibility. T308 preserves the existing five sections, live hero and walkthrough, copy, demo and blog destinations, and data isolation. T309 preserves the public API, click and press behavior of each tooltip kind, placement and native behavior.
- Budget: one focused cycle, up to 60 minutes with a 15-minute command limit. The owner asked for completion by December 3, 08:00 KST with remote WIP for anything remaining.
- Baseline source evidence: `LandingTheory.tsx:15,26,35-41`, `LandingScrollCue.tsx:35-40`, `tooltip.tsx:114-134,145-158,181-187`, `menu.tsx:84-117,157-174`, `checkbox.tsx:18-27`, `checkbox.native.tsx:29-50`, `base.css:720-750,766-775`, `LandingWalkthrough.tsx:112-116,191-204`, `LandingLocaleSwitch.tsx:26-43`.
- Contrast on opaque surfaces passed the registered theme tests. Primary ink against the background, surface and raised surface measured 7.25:1, 6.29:1 and 4.97:1. The landing link ink against adjacent muted ink measured 1.88:1, so the underline helps signal where to act.
- The baseline menu reproduced in a React DOM harness: open, Tab to the second item, Tab to the outside control, menu still visible. The forced-colors field result came from the current CSS loaded in Chrome. Checkbox native hit areas and assistive announcements still need direct observation.
- References [WCAG content on hover or focus](https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html), [WCAG link purpose in context](https://www.w3.org/WAI/WCAG22/Understanding/link-purpose-in-context.html), [WCAG use of color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html), [ARIA menu keyboard interaction](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/).
