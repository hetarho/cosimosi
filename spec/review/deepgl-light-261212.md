---
gusta-kind: review
---
# REVIEW deepgl-light-261212
> st:converted@261212 | scope:packages/3d-renderer apps/web/src/pages/design apps/mobile/src/pages/design | at:b5d8fb66 | base:ARCH@8

## summary
Follow up measured optical artifacts in the default sky and the state left by the diagnostic awakening replay.

## findings
- F1 [o] P3 `layers/StarField.tsx:64–75,102–110`: The light profile retains a floor of 0.38. In a 1024×576 five-colour render a near star spans about 14×10 pixels. On row 333 its blue channel drops from 98 to 3 at the silhouette. In the live post pass the same abrupt edge appears at (383,296) as 120 to 8. →T328
- F2 [o] P2 `apps/web/src/pages/design/ui/states-panel.tsx:228–281`, `apps/mobile/src/pages/design/ui/universe-panel.tsx:388–420` and `packages/universe/src/awaken-registry.ts:11–24`: bug: Both previews restart at showcase-awaken-0 after leaving the page. They restore the consumed dust but leave the synthetic id in the live registry, so the first replay on return is ignored. Neither passes the motion preference into the flare. →T329

## notes
- Direct gusta-self-improve delegation on 261212 for immersive WebGL, performance and related defects until 23:00 KST. Source paths relative to packages/3d-renderer/src/ unless qualified. The coordinator inspected the cited evidence on b5d8fb661b904f5c5025baea154ee35b1a70a143. The active AI task is unrelated. No changes to domain meaning, settings, stored data, public interfaces or existing verification gates.
- The attached tasks pin touches, comparisons and acceptance. Use identical fixtures, camera, seed, device and runtime before and after, record raw inputs and results locally and separate first upload or cold compile from steady state. Require reproducible counts, no visual regression and no inferred frame-rate gains. Stop at failed invariants, revert by unit. Review all before integration.
- Task gate under ARCH-47 is `pnpm lint && pnpm typecheck:affected && VITEST_MAX_WORKERS=3 pnpm test:affected && pnpm gates:affected`. One final `pnpm check` on the shared candidate. Reserve time for independent review and correction.
- F1 from /root/cosmic, 55 minutes. Give well-resolved Pinprick stars a rounder apparent core and a soft optical shoulder, avoiding visible facets.
- F2 from /root/starlight, 50 minutes. Make the awakening specimen replayable after remount in both apps, respecting reduced motion and preserving real claims.
