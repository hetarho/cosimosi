---
gusta-kind: review
---
# REVIEW sky-painting-cache-261222
> st:converted@261222 | scope:packages/3d-renderer | at:4fad8ea0 | base:ARCH@10

## summary
Keep a visited exterior sky's material available after the galaxy painting loads during the first entry into the inner sky.

## findings
- F1 [o] P3 `packages/3d-renderer/src/layers/SkySphere.tsx:255–278,300–346` includes the galaxy painting in the shared palette memo. Completion of the asynchronous image loads a new palette and disposes every visited material. Only galaxy reads that image. `UniverseSceneLayers.tsx:124–142` switches from the equipped exterior recipe to galaxy during the close part of a flight, then restores the exterior recipe. Its material and node graph have to be constructed again on the return despite identical shader inputs. Count the committed material instances and disposals through the same path before and after. GPU compile duration is unmeasured. →T440

## notes
- Freeze code base 4fad8ea0301d6a9863f68781e47eeeb2c2ec328d. At adoption more than two hours and fifteen minutes remained. Allow up to 75 minutes for the candidate. Restrict changes to the SkySphere component and its adjacent lifecycle test. Scope the painting dependency to galaxy, retaining every other palette dependency and lifetime rule. Keep the material builder and shader code unchanged. Replace the galaxy placeholder at the normal commit after texture resolution. No new rendering passes, assets, knobs, changes to loading behavior or gamut changes.
- Reuse the existing browserless R3F test harness and real Three materials, with a deferred texture load. Drive the same mounted sphere from lightfall to unpainted galaxy, resolve a deterministic 1×1 DataTexture inside the commit, then return to lightfall with the same stops and opacity while toggling radius and camera following as the host does. Record the baseline and candidate committed non-galaxy materials (unique identity) and disposals before unmount. Require 2→1 committed instances and 1→0 early disposals. Count the two galaxy versions independently and require both to remain distinct, with the new material reading the resolved texture. The old material is disposed once after replacement, and the new one, visited exterior and painting once at cleanup.
- Include StrictMode, preserved behavior while crossing away before the texture resolves, and existing reweight and opacity invalidation. No extra retained fallback material or promoted uncommitted render. Use existing tests where they prove unchanged paths. This experiment measures work avoided at the production component boundary, not frame time. Record actual test outputs and version digests. Stop if cache work could change the picture, retain obsolete resources, or require angle, animation, renderer or platform changes.
- Verify with the existing adjacent suites, ARCH-47 fast checks and final `pnpm check`. Independent review checks lifecycle (including no duplicate disposal), actual baseline failure, resource gate, allowed scope and existing contracts.
