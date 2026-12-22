---
gusta-kind: review
---
# REVIEW latent-web-reuse-261222
> st:converted@261222 | scope:packages/universe packages/universe-render apps/web | at:6bd21858 | base:ARCH@10

## summary
Stop rebuilding the identical latent web each time a sky surface mounts.

## findings
- F1 [o] P2 `packages/universe-render/src/use-scene-assembly.ts:84` and `apps/web/src/widgets/empty-sky/ui/EmptySky.tsx:102` call `generateLatentWeb` once per mount, synchronously on the main thread. Its inputs are the shipped seed, the lens constants and a detail profile, so every web mount computes the same arrays. The scout measured a 91 ms warm median and 238 ms for the first call on the web profile (Node 26.15.1, this 2-core host). Returning from `/diary`, `/me` or `/admin` to `/universe`, and going from login or landing to a scene without a reload, repeats it (inferred from the route tree, not traced in a browser). →T449 →T452

## notes
- Hold at most one generated web at module level, matched on all four detail fields. Another profile replaces it. The retained arrays are about 1.9 MB for the web profile (computed by the scout) and hold no user data.
- `generateLatentWeb` stays uncached for showcase scenes and determinism tests. GPU geometry and materials are still created and disposed per mount.
- Measure in fresh Node processes, at least 7 per revision in alternating order: the first call and the second call of the shipped entry point. Require a second call under 1 ms, byte equality of every typed array with the uncached generator, and a first-call median no more than 5% or the paired MAD (whichever is larger) above the base.
- Gains concern scene remounts in one document. The first mount and a full reload are unchanged. No frame rate or browser timing is claimed.
- Coordinator measurement on the idle host (Node 26.15.1, AMD EPYC 9354P, 2 cores, load 0.8, 21 pairs of fresh processes in alternating order, web profile, base 9bae0344 and candidate a79bdb49): first call 76.1 ms and 73.9 ms, paired difference -2.5 ms with MAD 6.1; second call 60.9 ms and 0.004 ms. The worker's own timing ran while another suite loaded the host.
