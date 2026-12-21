---
gusta-kind: review
---
# REVIEW deepgl-showcase-261212
> st:converted@261212 | scope:apps/web/src/pages/design/ui | at:d571bab8 | base:ARCH@8

## summary
Reduce measured offscreen work on the diagnostics page. The approved scope covers all nine canvases in seven panels. The common device owner and product screens stay unchanged.

## findings
- F1 [o] P3 `DesignShowcasePage.tsx:40–43`, `universe-panel.tsx:36–66,101`, `star-forms-panel.tsx:242`, `gist-forms-panel.tsx:135`: A long page mounts all previews. Each visible or hidden canvas defaults to a running frame loop. With only the sky in view each of the eight offscreen contexts submitted 854 draws over 60 frame intervals. →T325
- F2 [o] P3 `backdrop-panel.tsx:208`, `ambient-panel.tsx:94`, `nebula-panel.tsx:25` and `states-panel.tsx:155,202,274`: Six additional loops include three in a single section. The measured frame interval median with only the sky visible changed from 49.9 to 16.7 and back to 49.9 ms when an isolated probe parked and restored offscreen roots. →T326

## notes
- Direct gusta-self-improve delegation on 261212 for immersive WebGL, performance and related defects until 23:00 KST. Source paths relative to apps/web/src/pages/design/ui unless qualified. The coordinator inspected the cited evidence on d571bab8106cb81cf7409f993d6d49a2cb4521d3. The active AI task is unrelated. No changes to domain meaning, settings, stored data, public interfaces or existing verification gates.
- The attached tasks pin touches, comparisons and acceptance. Use identical fixtures, camera, seed, device and runtime before and after, record raw inputs and results locally and separate first upload or cold compile from steady state. Require reproducible counts, no visual regression and no inferred frame-rate gains. Stop at failed invariants, revert by unit. Review all before integration.
- Task gate under ARCH-47 is `pnpm lint && pnpm typecheck:affected && VITEST_MAX_WORKERS=3 pnpm test:affected && pnpm gates:affected`. One final `pnpm check` on the shared candidate. Reserve time for independent review and correction.
- F1 from /root/cosmic, 45 minutes. Use one design-only visibility wrapper per canvas, starting with the sky and two material panels.
- F2 from /root/cosmic, 45 minutes. Use ShowcaseCanvas for the other six live previews and measure all nine in the real browser.
