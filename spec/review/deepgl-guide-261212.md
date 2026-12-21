---
gusta-kind: review
---
# REVIEW deepgl-guide-261212
> st:converted@261212 | scope:apps/web/src/pages/demo | at:75f7a0da | base:ARCH@8

## summary
Keep the guided selection visible during WebGL decoration previews. The demo and sequence files are unchanged since the initial reproduction.

## findings
- F1 [o] P2 `model/use-demo-guide.ts:65–132`, `ui/DemoDecorationSheet.tsx:119–165,208–225` and `shared/lib/measure-arrival.ts:55–58`: bug: The ring can sit in open sky when a decoration row scrolls outside the compact sheet. The raw connected element box survives clipping. A normal Diffraction click during beat nine followed by a resize to 390×844 reproduced the misplaced ring. →T333

## notes
- Direct gusta-self-improve delegation on 261212 for immersive WebGL, performance and related defects until 23:00 KST. Source paths relative to apps/web/src/pages/demo unless qualified. The coordinator inspected the cited evidence on 75f7a0da51392d9d523f39f2f3e462b785520f6f. The active AI task is unrelated. No changes to domain meaning, settings, stored data, public interfaces or existing verification gates.
- The attached tasks pin touches, comparisons and acceptance. Use identical fixtures, camera, seed, device and runtime before and after, record raw inputs and results locally and separate first upload or cold compile from steady state. Require reproducible counts, no visual regression and no inferred frame-rate gains. Stop at failed invariants, revert by unit. Review all before integration.
- Task gate under ARCH-47 is `pnpm lint && pnpm typecheck:affected && VITEST_MAX_WORKERS=3 pnpm test:affected && pnpm gates:affected`. One final `pnpm check` on the shared candidate. Reserve time for independent review and correction.
- F1 from /root/cosmic, 45 minutes. Keep the guide ring and mask aligned with the same visible target when browsing other ornaments or resizing the demo.
