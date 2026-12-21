---
gusta-kind: review
---
# REVIEW deepgl-motion-pref-261212
> st:converted@261212 | scope:apps/web/src/pages/design/ui | at:ea855600 | base:ARCH@8

## summary
Match the nebula specimen to the reduced-motion behavior of the other universe previews.

## findings
- F1 [o] P2 `nebula-panel.tsx:20–31` and `universe-panel.tsx:89–107`: bug: The nebula does not pass the motion preference to StarField. In forced WebGL2 with reduced motion on, its 2600 stars rotated by 0.0055 radians over 34 frames. The sky and demo controls both stayed still. →T331

## notes
- Direct gusta-self-improve delegation on 261212 for immersive WebGL, performance and related defects until 23:00 KST. Source paths relative to apps/web/src/pages/design/ui unless qualified. The coordinator inspected the cited evidence on ea85560034a739122701083e33815655426d7438. The active AI task is unrelated. No changes to domain meaning, settings, stored data, public interfaces or existing verification gates.
- The attached tasks pin touches, comparisons and acceptance. Use identical fixtures, camera, seed, device and runtime before and after, record raw inputs and results locally and separate first upload or cold compile from steady state. Require reproducible counts, no visual regression and no inferred frame-rate gains. Stop at failed invariants, revert by unit. Review all before integration.
- Task gate under ARCH-47 is `pnpm lint && pnpm typecheck:affected && VITEST_MAX_WORKERS=3 pnpm test:affected && pnpm gates:affected`. One final `pnpm check` on the shared candidate. Reserve time for independent review and correction.
- F1 from /root/throughput, 30 minutes. Freeze decorative twinkle and spin for the nebula sample when the viewer opts into reduced motion.
