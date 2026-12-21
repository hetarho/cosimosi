---
gusta-kind: review
---
# REVIEW deepgl-demo-261212
> st:converted@261212 | scope:apps/web/src/pages/demo packages/3d-renderer packages/universe-render | at:d64f69d7 | base:ARCH@8

## summary
Check the real public demo against the product host, and bound a separate input and GPU resource probe. The camera return rule needs a policy decision.

## findings
- F1 [o] P2 `apps/web/src/pages/demo/ui/DemoUniverseScene.tsx:159–164,249–253`, `apps/web/src/widgets/universe-canvas/ui/UniverseCanvasWidget.tsx:49–72`, `packages/universe-render/src/UniverseSceneLayers.tsx:199`: bug: The demo uses a fixed pixel ratio range with no adaptive layer. Under a sustained slow window it cannot step down from the device ceiling as required by DEMO-30 and VIS-24. It also re-creates the range on each host render. →T335
- F2 [?] P2 `packages/universe-render/src/UniverseSceneLayers.tsx:181–199`, `packages/3d-renderer/src/layers/NavigationRig.tsx:304–336,442–452`: The rig still travels under reduced motion. UI-10 stops travel but VIS-46 forbids snapping home. A pinned return exception requires policy alignment.
- F3 [o] P2 `layers/InstancedNodeLayer.tsx:337–353`, `@react-three/fiber/dist/events-156d8d12.esm.js:856–871,924–928`: Hits share one mesh and movement distance is only checked on misses. Investigate whether a real orbit drag can open a star under the release point. →T336

## notes
- Direct gusta-self-improve delegation on 261212 for immersive WebGL, performance and related defects until 23:00 KST. Source paths relative to packages/3d-renderer/src/ unless qualified. The coordinator inspected the cited evidence on d64f69d7aa46aca259f42daca778fc58d7f56f93. The active AI task is unrelated. No changes to domain meaning, settings, stored data, public interfaces or existing verification gates.
- The attached tasks pin touches, comparisons and acceptance. Use identical fixtures, camera, seed, device and runtime before and after, record raw inputs and results locally and separate first upload or cold compile from steady state. Require reproducible counts, no visual regression and no inferred frame-rate gains. Stop at failed invariants, revert by unit. Review all before integration.
- Task gate under ARCH-47 is `pnpm lint && pnpm typecheck:affected && VITEST_MAX_WORKERS=3 pnpm test:affected && pnpm gates:affected`. One final `pnpm check` on the shared candidate. Reserve time for independent review and correction.
- F1 from /root/throughput, 45 minutes. Run the product frame-rate sampler in the public demo and apply its sustained-window steps through a stable host pixel ratio range.
- F2 from /root/throughput. Defer the camera rule, retain framing, stored elevation and the T316 latch. F3 is diagnostic only. Allow /root/throughput 25 minutes in /tmp/deepgl-drag to exercise actual R3F pointer sequences at d64f69d7, with 0–2 px click jitter and larger drags within and across stars on web. Try free play and both rigs at 1× and 2×, click, double click and touch when supported. Keep raw event and selection evidence before any new adoption.
- Allow a separate bounded stability probe, up to 45 minutes and 15 minutes per command, fixed product revision recorded at launch. Use local browser routes only, a fresh anonymous profile, automatic renderer and forced WebGL2 for 10–15 cycles each. On each pass navigate /about, its walkthrough and /demo free play, then local auth entry screens and back without signing in or submitting. Record canvases, disposal after idle, contexts, blank frames, errors, first and repeat costs and reduced motion. Compare to MKT-20. Save raw results, version, revisions and fixture under /tmp/deepgl-routes. Do not infer a leak from a transient mount, modify the repo or run external flows.
- F3 diagnostic confirmed by /root/throughput on d64f69d7. A 9 px same-star drag and 34 px cross-star drag moved the camera yet opened an entry in /demo. A 30 px loop in a real free rig also selected the start star with zero net displacement. See /tmp/deepgl-drag/test.json and rigs.json. Approve 50 minutes for local gesture filtering in T336 and require existing click tolerance and navigation controls.
