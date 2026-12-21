---
gusta-kind: review
---
# REVIEW memory-genesis-runtime-260705
> st:converted@260705 | scope:all | at:70762edd | base:ARCH@1

## summary
- Epic A memory genesis runtime and gate audit — legacy code review 4 (2026-07-05); 14 findings, 14 adopted into tasks
- Fn = legacy R0nn (F1 = R001); the full report is kept verbatim under notes

## findings
- F1 [o] P1 backend / async engine (`internal/memory` + `internal/platform/jobqueue`): Job-queue lease has no fencing — poison-job crash loop, lost updates, and double-charged AI calls →T034
- F2 [o] P1 frontend / FSD promote-on-reuse (§3.1, §3.5): Epic A's write vertical is duplicated across web and mobile instead of promoted to `packages/`; the mobile half is 100% untested →T035
- F3 [o] P2 backend / AI retry: Provider `Retry-After` hint is captured but never honored →T034
- F4 [o] P2 backend / AI degraded-config: A named provider with an empty API key silently falls back to the keyless mock →T034
- F5 [o] P2 rendering / lifecycle (`packages/3d-renderer`): `InstancedNodeLayer` orphans per-instance GPU buffers on every node-count change →T037
- F6 [o] P2 readiness / CI parity: The renderer package is never standalone-typechecked by the gate or CI →T036
- F7 [o] P2 readiness / enforcement-vs-documentation drift + hygiene: The comment-history lint doesn't scan Go and misses the forms actually used, so process/spec-number comments pervade the code →T036
- F8 [o] P3 rendering / config-seam landmine: Renderer default props duplicate — and drift from — generated config values →T036
- F9 [o] P3 force-sim / config-seam: Layout-shaping force-sim constants are hardcoded instead of flowing through `values.yaml` →T036
- F10 [o] P3 backend / seam-without-consumer: Forward seams shipped without a consumer read as live behavior →T037
- F11 [o] P3 frontend / async (both apps): Optimistic launch flickers: the eager refetch can overwrite the just-inserted star →T035
- F12 [o] P3 tests / masking: Coverage gaps let core invariants regress silently →T037
- F13 [o] P3 hygiene / cross-platform divergence: Minor divergences, dead affordances, and defensive-but-wrong branches →T037
- F14 [o] P3 readiness / toolchain parity: `.node-version` pins a Node the gate never ran under, and only the engines floor is enforced →T036

## notes
- legacy report, verbatim (headings demoted):

### Code Review 04: Epic A memory genesis runtime and gate audit

> Read-only code-quality and architecture review. This report records refactor
> opportunities only; implementation belongs in `spec/jobs/`. Write it in English.

#### Scope

Epic A — Memory Genesis (Sprint 1): plans 16–28, delivered as jobs 20–32. Hand-written source only —
generated code (proto/sqlc/values/messages), native scaffolding, and deletions excluded.

- **Committed range:** `1864dd0..HEAD` (`9149d3e feat(plan16 …)` → `ad4eb8f refactor(code-review03 …)`) — the
  domain/use-case/rendering units and the universe-canvas vertical.
- **Working tree (uncommitted):** plans 26 (`nebula-color-field`) and 27 (`writing-flow-ui`) — the freshest units,
  which have not been through a per-job `/code-review`. Reviewed from disk.

Surfaces covered: the Go `memory` context (`apps/api/internal/memory/**`, `db/queries/memory`, `db/migrations`,
`proto/cosimosi/memory/v1`), the AI wrapper + async worker (`internal/ai/**`, `internal/platform/jobqueue`,
`cmd/api`, `cmd/worker`), the pure TS packages (`emotion`, `memory-logic`, `force-sim`, `memory`, `universe`), the
shared renderer (`packages/3d-renderer/src/layers` + `assets/bodies`), and the web + mobile FSD slices
(`apps/{web,mobile}/src` — universe-canvas, writing-flow, and the star/cell-star/filament/latent-star/nebula/awaken
slices).

#### Grounding

- **Branch/worktree:** `develop`; working tree carries the uncommitted plans 26/27.
- **Commands (all executed):** `pnpm lint` (PASS), `pnpm typecheck` (PASS), `pnpm test` (PASS — the Go suites ran
  against a real Postgres via `docker compose`, not skipped), `pnpm --filter @cosimosi/3d-renderer typecheck`
  (PASS, run by hand), plus targeted `git diff`, schema/query greps, and web↔mobile byte-diffs.
- **Docs consulted:** `spec/ARCHITECTURE.md` (§1 UL boundary, §2 domain-first Go, §2.8 async/ports, §2.9 forbidden
  patterns, §3 FSD, §3.4 domain→visual, §3.5 web/mobile parity, §4 cross-cutting), `spec/concept.md` §9–10 (the
  invariants [I1]–[I11] + the must-not-implement guardrails), `spec/principle/code-comments.md`, `spec/values.yaml`,
  and the owning plans 16–28.
- **Constraints:** read-only; no code changed; no commit.

#### Architecture Baseline

The rules judgment was measured against:

- **Backend = domain-first Go.** Domain types free of proto/sqlc/pgx/JSON tags; dependencies inward
  (`rpc`/`pg` → context behavior → pure domain); thin handlers; consumer-declared ports; external services behind
  ports with a keyless-mock fallback; async work via a `jobs` table claimed `FOR UPDATE SKIP LOCKED` with
  exponential backoff (§2.4, §2.8, §2.9).
- **Frontend = FSD.** One-way imports; `entities↔entities` only via `@x`; domain-mirror vs rendering entities split
  at one seam (§3.4); control-state in XState, data in Zustand/Query; **pure cross-app code promotes _down_ to
  `packages/`, never copied sideways** (§3.1, §3.5); a `*.native` sibling only where a primitive genuinely differs.
- **Cross-cutting.** Per-user isolation on every row/query; **derived-not-stored** (positions emergent from
  force-sim, never persisted — [I5]); config is build-time (`values.yaml` → `pnpm gen:values`, never hardcoded).
- **Domain invariants.** [I2] Diary never mutated by recall; [I3] emotion → color (arousal also → size/forgetting),
  never position/synapse; [I4]/[I6] synapses only between neurons; [I5] positions emergent; [I9] LTD ≠ downscaling;
  single 1.0 strength cap; [I10] universe time monotonic.
- **Comments.** `code-comments.md`: explain current code only — no ticket/plan numbers, no process/history.

**What is solid (verified, not assumed).** The gate baseline is green and the Go suites genuinely exercise a DB.
Schema honors the invariants: no coordinate column anywhere ([I5]); `synapses` reference `neuron_a_id`/`neuron_b_id`
with `CHECK (neuron_a_id < neuron_b_id)` + `UNIQUE(user_id, …)` so a memory↔memory edge is unrepresentable
([I4]/[I6]); every product table and query is user-scoped. Golden-parity is real and _guarded_: TS reads the shared
Go fixture directly (`packages/memory-logic/.../synapse-plasticity-golden.json`) and `emotion/strength.test.ts`
asserts the two arousal-strength copies stay byte-identical, so TS↔Go drift fails the build. The AI provider seam is
well-factored (vendor errors normalized at the port, schema-forced structured output against the real SDK, idempotent
terminal writes, cost meter that actually trips). The findings below are the exceptions.

#### Findings

##### R001 Job-queue lease has no fencing — poison-job crash loop, lost updates, and double-charged AI calls

- **Priority:** P1
- **Area:** backend / async engine (`internal/memory` + `internal/platform/jobqueue`)
- **Evidence:**
  - `apps/api/db/queries/memory/jobs.sql:11-14` — `ClaimDueJob` sets `status='running', next_run_at=lease_until`
    but **never** `attempts = attempts + 1`; it claims `WHERE next_run_at <= now_at AND status IN ('pending',
'running')`.
  - `apps/api/db/queries/memory/jobs.sql:17-39` — `CompleteJob`/`RetryJob`/`FailJob` key only on
    `WHERE user_id = $1 AND id = $2`; no `AND status='running'` / lease-token guard.
  - `apps/api/internal/memory/pg/store.go:427-429` — lease = `AiJobBackoffBaseMs * AiJobMaxAttempts` (5 min, fixed).
  - `apps/api/db/migrations/00002_memory_aggregate_schema.sql:71-80` — `jobs` has no `locked_by`/`lease_token`/
    `version` column.
- **Why it matters:** three failure modes share one root cause (a time-only lease with no fence, no attempts-on-claim):
  1. **Poison-job infinite loop.** A handler that kills the worker (panic/OOM/SIGKILL) or overruns the 5-min lease is
     re-claimed with `attempts` unchanged, so it can _never_ reach `MaxAttempts`/`failed` — it is retried forever and
     never quarantined. Attempts advance only on a _gracefully returned_ error.
  2. **Lost update.** A lease-expired worker A can still `CompleteJob`/`FailJob` a row that worker B has re-claimed,
     clobbering B's state with no fence.
  3. **Double-charged external calls.** Two workers running the same job concurrently each spend a metered LLM/
     embedding call — defeating the cost cap. (Data corruption is avoided only because the terminal writes
     `UpsertEmbeddings`/`SaveSemanticStages` happen to be idempotent.)

  This is the async substrate every future epic (B consolidation, C recall workers) builds on. Impact is latent
  pre-deployment (mock default is free; a handler crash is rare), but the fix is cheap now and expensive to retrofit
  onto a live queue.

- **Recommendation:** add a fencing column (`locked_by`/`lease_generation`) set at claim; guard the terminal
  transitions with `AND status='running' AND lease_generation = $n`; bump `attempts` (or a separate `claims`
  counter) _on claim_ so lease-lost/crash reclaims still converge to `failed`. Reconcile the lease duration with the
  backoff schedule (see R009 note).
- **Suggested job split:** one backend job — "job-queue lease fencing + crash-safe attempts."

##### R002 Epic A's write vertical is duplicated across web and mobile instead of promoted to `packages/`; the mobile half is 100% untested

- **Priority:** P1
- **Area:** frontend / FSD promote-on-reuse (§3.1, §3.5)
- **Evidence:** byte-identical (`diff` → 0 lines) in `apps/web/src` **and** `apps/mobile/src`:
  - `widgets/writing-flow/model/writing-flow.machine.ts` (pure XState, 92 lines)
  - `widgets/writing-flow/model/proposal.ts` (merge/split/dedupe algebra)
  - `features/awaken-neuron/model/pick-awaken-seed.ts`, `features/launch-stars/api/launch-stars.ts`,
    `entities/latent-star/model/latent-field.ts` (seeded PRNG), `entities/nebula/lib/contributors.ts`,
    `entities/star/model/star-channels.ts` (+ cell-star/filament channels), and the _non-forking_ R3F UI
    `entities/nebula/ui/NebulaField.tsx`, `entities/star/ui/StarLayer.tsx`, `entities/{cell-star,filament,
latent-star}/ui/*.tsx`, `features/awaken-neuron/ui/AwakenNeuron.tsx` (three imported only via
    `@cosimosi/3d-renderer` — no DOM/RN divergence).
  - Test asymmetry: `find apps/web/src/{features,widgets,entities} -name '*.test.*'` → **10**;
    `apps/mobile/src` → **0**.
  - Precedent it ignored: `packages/universe/src/universe-navigation.machine.ts` (+ test) — the same class of pure
    control-state, correctly packaged and consumed by both apps.
- **Why it matters:** §3.5 is explicit — machines and `model`/`api` are "imported from `packages/` and shared
  verbatim"; a `*.native` sibling exists "only where a primitive genuinely differs." Copying the entire write vertical
  sideways (a) violates that invariant, (b) means every fix must be hand-applied twice or the apps silently diverge,
  and (c) strands **all** Epic A logic tests on web — mobile, a first-class MVP target, ships its core write loop with
  zero test coverage over copied code. This is the largest cross-cutting issue in the epic.
- **Recommendation:** promote the pure `model`/`api`/`lib` modules and the writing-flow machine to `packages/`
  (e.g. `@cosimosi/memory-logic` / a new `@cosimosi/writing-flow` or `@cosimosi/universe`); keep the non-forking R3F
  UI in a shared package or a single slice both apps re-export; leave only genuinely platform-divergent primitives as
  `*.native`. Thin app-local Zustand stores (`draft-store.ts`, `launched-neurons-store.ts`) may stay per-app.
- **Suggested job split:** one FE job — "promote the writing-flow/awaken/star-channel pure code to `packages/` and
  wire both apps to it" (the tests move with the code).

##### R003 Provider `Retry-After` hint is captured but never honored

- **Priority:** P2
- **Area:** backend / AI retry
- **Evidence:** `apps/api/internal/ai/errors.go:20-24` — `RateLimitedError.RetryAfter time.Duration` (populated by
  `anthropic/client.go:115` and `voyage/client.go:178`). The runner keys retry timing off a
  `retryAtError{ RetryAt() time.Time }` interface (`internal/platform/jobqueue/runner.go:31-32,178-188`), and the
  **only** implementer of `RetryAt()` is `CostLimitError` (`internal/ai/metering.go:27`). `RateLimitedError` does not
  implement it, so `scheduledRetryAt` never matches it.
- **Why it matters:** on a `429 Retry-After: 3600`, the worker ignores the server's hint and reschedules on its own
  ~60–120 s exponential backoff, re-hammering a throttled provider well inside the window it was told to wait — the
  opposite of the cost/limit posture the meter enforces elsewhere.
- **Recommendation:** have `RateLimitedError` implement `RetryAt()` (returning `now + RetryAfter` when the hint is
  non-zero, else fall through to backoff), or teach `scheduledRetryAt` to read `RetryAfter`.
- **Suggested job split:** fold into the R001 job (both are job-queue/AI retry correctness).

##### R004 A named provider with an empty API key silently falls back to the keyless mock

- **Priority:** P2
- **Area:** backend / AI degraded-config
- **Evidence:** `apps/api/internal/ai/factory.go:119` (`if llmClient == nil && opts.LLM.APIKey != ""`) and `:130`
  (embedding) — the real-vs-mock decision gates **only** on a non-empty API key and ignores whether a provider was
  explicitly named. An unknown/empty provider _with_ a key present hard-errors (`factory_test.go:74-84`), so the
  asymmetry is the gap: key-without-provider errors, provider-without-key silently mocks. The only signal is the
  `ai_mode=…` log line (`cmd/api/memory.go:63`, `cmd/worker/main.go:55`).
- **Why it matters:** the classic "one env var of a pair unset" footgun. `COSIMOSI_LLM_PROVIDER=anthropic` with an
  unmounted/typo'd key boots happily and serves deterministic mock extractions/embeddings to real users, with no
  fatal and no warning that a named provider was downgraded.
- **Recommendation:** when a provider is explicitly named but its key is empty, fail fast (or emit a loud `warn`)
  rather than silently selecting the mock.
- **Suggested job split:** small backend job (may fold into R001/R003 as "AI seam hardening").

##### R005 `InstancedNodeLayer` orphans per-instance GPU buffers on every node-count change

- **Priority:** P2
- **Area:** rendering / lifecycle (`packages/3d-renderer`)
- **Evidence:** `packages/3d-renderer/src/layers/InstancedNodeLayer.tsx:116-123` — on a count change the else-branch
  does `mesh.geometry.setAttribute(name, new THREE.InstancedBufferAttribute(...))` **without** disposing the previous
  attribute; the per-instance attributes ride the _long-lived, memoized_ `body.geometry` (disposed only on body
  change/unmount at `:104`). The sibling `ColorField.tsx:89-93` performs the identical operation and **does**
  `existing?.dispose()` first, with a comment naming exactly this leak.
- **Why it matters:** `StarLayer`/`CellStarLayer` feed `count = ids.length`; launching a diary adds 2–5 stars, so
  count changes on the **core loop**. Each change orphans the `tint`/`brightness`/`seed` buffers (3 per change),
  accumulating GPU memory over a session. Two layers doing the same thing chose opposite behaviors — one correct.
- **Recommendation:** mirror `ColorField` — `existing?.dispose()` before `setAttribute` in the count-change branch.
- **Suggested job split:** rendering job — "dispose orphaned instance buffers in `InstancedNodeLayer`" (see also
  R008/R013 rendering items).

##### R006 The renderer package is never standalone-typechecked by the gate or CI

- **Priority:** P2
- **Area:** readiness / CI parity
- **Evidence:** `package.json` `typecheck` umbrella lists 16 packages but **not** `3d-renderer`, and no
  `typecheck:3d-renderer` script exists — yet `packages/3d-renderer/package.json` defines
  `"typecheck": "tsc -p tsconfig.json --noEmit"`. CI runs `pnpm check` → `pnpm typecheck` (`.github/workflows/ci.yml`),
  so the package's own `tsc` never runs in the gate. Epic A added 11 files under
  `packages/3d-renderer/src/layers/`. (Run by hand it passes clean today, so nothing is currently masked — but the
  gate cannot catch a future type error in files web/mobile don't transitively import.)
- **Why it matters:** a documented-but-unwired gate. A type error in the shared renderer — the package every render
  unit depends on — can merge green.
- **Recommendation:** add `typecheck:3d-renderer` and include it in the `typecheck` umbrella.
- **Suggested job split:** fold into R007 (both are gate/CI-parity fixes).

##### R007 The comment-history lint doesn't scan Go and misses the forms actually used, so process/spec-number comments pervade the code

- **Priority:** P2
- **Area:** readiness / enforcement-vs-documentation drift + hygiene
- **Evidence:**
  - `scripts/lint-comment-history.mjs:13` — `SRC_GLOBS = ['apps/web/src', 'apps/mobile/src', 'packages']` and
    `:15` `CODE_EXT = /\.[jt]sx?$/` → **`apps/api/**/*.go` is never scanned**.
  - `:19-32` — the `NARRATION` pattern set matches `used to be`/`Epic [A-Z]`/… but **not** `plan N`, `job N`,
    `R0NN`, `§N`, or `[E7a]`-style tags — so even in the packages it _does_ scan, plan-number comments slip.
  - Result — the rule is effectively unenforced where it matters. Backend (unscanned): ~100 occurrences, e.g.
    `internal/memory/ports.go:111-114` ("plan 21 … Job 27 provides the implementation"), `link.go:16`
    ("decided 2026-07"), `db/queries/memory/encode.sql:1` ("Encode use-case queries (plan 20)"),
    `internal/ai/errors.go:11` ("plan 22's job backoff"). Scanned-but-missed: `packages/memory/src/index.ts:1`,
    `packages/universe/src/build-graph.ts:4` ("plan 19"), `packages/force-sim/src/carry.test.ts:20` ("The R001
    regression"). FE: 61 files carry `[E7a]`/`[W5]`/`[I10]`-style acceptance-criteria tags
    (e.g. `features/awaken-neuron/ui/AwakenNeuron.tsx:11`).
- **Why it matters:** `code-comments.md` bans ticket/plan/history references precisely so the code reads correctly
  cold; the guard that claims to enforce it has a language hole and a pattern gap, so the diary-in-comments habit grew
  across the whole epic. Invariant tags like `[I2]`/`[E10]` that _name a rule_ are defensible; the `plan NN`/`job NN`/
  `(decided 2026-07)`/`§2.x`/`R0NN` references are the violations.
- **Recommendation:** extend `lint-comment-history.mjs` to scan `apps/api/**/*.go` and add `plan\s?\d`, `job\s?\d`,
  `\bR0\d\d\b`, `§\d` (and decide a policy on the `[E7a]`-style tags) to the pattern set; then clean the existing
  violations in the same job.
- **Suggested job split:** one job — "extend comment-history lint (Go + patterns) and clean the existing process/
  plan comments across `apps/api`, `packages`, and the FE."

##### R008 Renderer default props duplicate — and drift from — generated config values

- **Priority:** P3
- **Area:** rendering / config-seam landmine
- **Evidence:** `packages/3d-renderer/src/layers/ColorField.tsx:49-51` — `falloffExponent = 2.5` (config
  `nebula.falloff_exponent: 3.5`), `baseIntensity = 0.5` (config `nebula.base_intensity: 0.3`);
  `LatentField.tsx:32-34` — `size = 0.15` (config `rendering.latent_star_size: 0.14`). All are dead fallbacks today
  (every caller passes `VALUES.*` explicitly), but they are a second, _wrong_ source of truth.
- **Why it matters:** the moment a future caller omits a prop, the layer renders with tuning that contradicts
  `spec/values.yaml` — a silent wrong-render that looks plausible. This is the policy-drift trap the project's
  "verify values in code, not policy" discipline exists to prevent.
- **Recommendation:** drop the numeric defaults (require the prop) or import them from `@cosimosi/config` so there is
  one source.
- **Suggested job split:** fold into the rendering cleanup job with R005.

##### R009 Layout-shaping force-sim constants are hardcoded instead of flowing through `values.yaml`

- **Priority:** P3
- **Area:** force-sim / config-seam
- **Evidence:** `packages/force-sim/src/simulation.ts:20-21` (`VELOCITY_DAMPING = 0.62`, `MIN_ALPHA = 0.02`),
  `barnes-hut.ts:3,5` (`BARNES_HUT_THETA = 0.72`, `SOFTENING = 0.5`), `forces.ts:76,99` and `seed.ts:40-147`
  (centroid/spring gain factors and seed-scatter radii as inline literals). The sibling scalars (`charge`,
  `linkDistance`, `centerStrength`, `repulsion`, `tickAlphaDecay`) correctly come from `VALUES.forceSim`.
- **Why it matters:** these shape the emergent layout (damping/convergence, repulsion fidelity, cluster scatter), so
  they are tuning, not implementation detail. `spec/tech/force-sim.md` and `values.yaml` pin **none** of them, so it
  is not a drift today — but re-tuning requires editing compiled logic in two packages, and any re-implementation
  must copy the exact literals to stay layout-identical. (`FRAME_RATE_NORMALIZER`, `MAX_FRAME_STEP`, `MIN_HALF_SIZE`
  are solver-internal and may stay in code.)
- **Recommendation:** move the layout-shaping coefficients into `spec/values.yaml` → `force_sim` and read them via
  `ForceSimValues`.
- **Suggested job split:** small config job (may fold with R008 as "close the Epic A config-seam gaps").

##### R010 Forward seams shipped without a consumer read as live behavior

- **Priority:** P3
- **Area:** backend / seam-without-consumer
- **Evidence:**
  - `internal/memory/effective.go:3-9` — `EffectiveStrength` returns `baseStrength`, `EffectiveBrightness` returns
    `1.0`; plus `Depress`/`EffectiveSynapseStrength` (`plasticity.go`) — none has a production caller (test-only).
  - `internal/memory/plasticity.go:13-14,42-46` — `SignalKindSharedNeuron`/`SignalKindTemporal` and their
    `values.yaml` initials (`synapse.initial_shared_neuron: 0.2`, `initial_temporal: 0.08`) are never used by the
    launch/link path — `LinkService` only calls `InitialStrength(SignalKindSameMemory)` and applies temporal
    proximity as a _bonus_, not an initial.
  - `internal/memory/launch.go:77` + `rpc/server.go:74-76` + `proto/.../memory.proto` — `LaunchResult.PastDated` is
    computed but not put on `LaunchStarsResponse`; the FE re-implements `isPastDated` against a possibly-stale client
    `universeTime`.
- **Why it matters:** these are defensible reservations for Epics C/D, but as shipped they mislead — a reader (or
  someone tuning `initial_shared_neuron`) sees exported functions/values/fields that govern nothing, and the
  monotonic-guard outcome is duplicated across three codebases instead of returned once. The launch is safe because
  it keys optimistic insert off returned ids (empty ⇒ nothing inserted).
- **Recommendation:** either wire the seams (return `past_dated` on the wire; make Link consume the shared-neuron/
  temporal initials) or annotate them as explicit forward reservations and drop the unused `values.yaml` entries
  until their consumer lands.
- **Suggested job split:** small backend job, or defer to the epic that first needs each seam.

##### R011 Optimistic launch flickers: the eager refetch can overwrite the just-inserted star

- **Priority:** P3
- **Area:** frontend / async (both apps)
- **Evidence:** `widgets/writing-flow/ui/WritingFlowSheet.tsx` (web ~110-118 / mobile ~105-113) calls
  `insertLaunchedMemories(...)` then immediately `queryClient.invalidateQueries({ queryKey: GetUniverse })`;
  `use-universe.ts` unconditionally `setMemories(universe?.memories ?? [])` on the refetch.
- **Why it matters:** if the encode worker hasn't indexed the new memory when the eager refetch resolves, the
  returned set excludes the optimistic star and overwrites the store — the star appears, vanishes, then reappears on
  a later read. The "surfaces on next read" pattern is intended, but firing `invalidateQueries` _immediately_ after
  the insert makes the flicker likely rather than deferred. (Related symptom of the R002 hand-copied forks: web uses
  `void queryClient.invalidateQueries(...)` while mobile uses `.catch(() => undefined)` for the same call.)
- **Recommendation:** merge optimistic memories into the refetched set (don't clobber), or defer/omit the eager
  invalidation and let the next natural read reconcile.
- **Suggested job split:** fold into the R002 FE job (same files).

##### R012 Coverage gaps let core invariants regress silently

- **Priority:** P3
- **Area:** tests / masking
- **Evidence:**
  - The editable-surface invariant ([I3]: no strength/position/time control) is enforced only by a **DOM-shape**
    test — `apps/web/src/features/revise-split/ui/ReviseControls.test.tsx:39-41`
    (`not.toContain('type="range"'|'type="number"'|'type="date"')`, `toContain('<select')`). The mobile fork uses
    `Pressable` chips, so the test structurally cannot cover it and has no mobile counterpart.
  - `packages/force-sim` has no empty-graph / single-node fixture (the divide-by-zero edges: centroid of an empty
    set, first-launch universe). Code appears guarded, but nothing pins it.
  - `internal/memory/rpc` and `cmd/worker` have `[no test files]` (the handler mapping and the worker loop are
    untested).
  - (Mobile Epic A slices have zero tests — see R002.)
- **Why it matters:** a green suite that can't exercise the mobile fork or the empty universe is not evidence. Adding a
  numeric strength control to mobile `ReviseControls`, or breaking the empty-graph centroid guard, would ship green.
- **Recommendation:** add a platform-agnostic assertion for the editable-surface invariant (assert the rendered
  control set, not DOM tag strings); add empty/single-node force-sim fixtures; add a thin rpc mapping test.
- **Suggested job split:** test-hardening job (pairs with R002).

##### R013 Minor divergences, dead affordances, and defensive-but-wrong branches

- **Priority:** P3
- **Area:** hygiene / cross-platform divergence
- **Evidence:**
  - `entities/nebula/ui/NebulaNotice.tsx` — web imports `m` from `../../../shared/i18n`, mobile from
    `@cosimosi/i18n` directly (every sibling routes through the app's `shared/i18n` barrel); inconsistent.
  - `pages/universe/ui/UniverseHomePage.tsx:46-52` — web renders inert Settings/Explore `<Button>`s ("placeholders —
    no handlers wired"); mobile omits them → dead affordances + a real parity gap.
  - `features/awaken-neuron/ui/AwakenNeuron.tsx:14` — `AWAKEN_CAPACITY = 32` is a hardcoded pool _ceiling_ (a
    count/limit, the class the project generates, cf. `latent_star_count_mobile: 300`); a launch birthing >32 neurons
    silently overflows.
  - `packages/3d-renderer/src/canvas/UniverseCanvas.native.tsx:75-78` — cleanup calls `unmountComponentAtNode` but
    never disposes the async-created `WebGPURenderer`; StrictMode/prop-change re-init may leak the device (native,
    sanctioned fork — PLAUSIBLE).
  - `internal/ai/anthropic/client.go:62-64` — `if maxTokens <= 0 { maxTokens = 1 }` is unreachable (metering always
    overwrites `MaxOutputTokens`) and, if reached, mints an always-truncating 1-token request instead of failing
    loudly.
- **Why it matters:** individually small, collectively the drift/dead-code residue of hand-copied forks and forward
  scaffolding; each is a cheap correctness or consistency fix.
- **Recommendation:** unify the `NebulaNotice` import; remove or wire the placeholder buttons (both apps agree);
  source `AWAKEN_CAPACITY` from config or document the ceiling; dispose the native renderer; make the anthropic
  branch error rather than clamp.
- **Suggested job split:** hygiene cleanup job.

##### R014 `.node-version` pins a Node the gate never ran under, and only the engines floor is enforced

- **Priority:** P3
- **Area:** readiness / toolchain parity
- **Evidence:** `.node-version` = `22.22.1`; the local runtime that ran every gate here is `v25.2.1`.
  `scripts/check-node-version.mjs` enforces only the `engines.node` floor (`>=22.13`), which both satisfy — nothing
  enforces the pin. CI uses `.node-version` via `actions/setup-node`, so CI runs under 22.x while local dev can run
  under 25.x.
- **Why it matters:** a Node-major gap between local and CI means a suite can pass locally under 25 and behave
  differently under 22.22.1 (or vice-versa). Low risk here (both are green), but it is real toolchain skew and the pin
  is not enforced.
- **Recommendation:** either enforce the `.node-version` pin locally (a `check:node` that compares against the pin,
  not just the floor) or document that any `>=22.13` is acceptable and drop the exact pin.
- **Suggested job split:** trivial; fold into the R006/R007 gate job.

#### Cross-Cutting Themes

1. **The write vertical was copied sideways, not promoted down (R002, R011, R012, R013).** _Root cause:_ the
   writing-flow/awaken/star-channel work skipped the §3.5 promote-on-reuse step that its own precedent
   (`packages/universe/universe-navigation.machine.ts`) established. Consequences cascade: forks drift (import source,
   `void`/`.catch`), mobile ships untested, and the refetch-clobber bug lives in two places.
2. **The async substrate lacks fencing (R001, R003).** _Root cause:_ a time-only lease with no ownership token and no
   attempts-on-claim, plus a provider retry hint that never reaches the scheduler. Latent pre-deployment, structural
   for every worker-driven epic to come.
3. **Config-seam and gate guards drifted from where the code actually lives (R006, R007, R008, R009, R014).** _Root
   cause:_ guards/umbrellas written for the Foundation weren't extended as Epic A added a Go backend, a renderer
   package, and new tuning — so a package goes untypechecked, Go comments go unlinted, and layout tuning + renderer
   defaults live as literals that can silently contradict `values.yaml`.
4. **Forward seams shipped ahead of consumers (R010, R013).** _Root cause:_ Epic A laid scaffolding for Epics C/D
   (effective values, shared-neuron/temporal initials, `past_dated`, awaken ceiling) that currently governs nothing
   but reads as live behavior.

#### Questions / Tradeoffs

- **`[E7a]`/`[W5]` acceptance-criteria tags in comments** — deliberate "requirement anchor" convention, or a
  `code-comments.md` violation? They appear in 61 FE files and even in generated proto. Decide a policy before R007
  cleans them (keep invariant tags like `[I2]`, drop plan/job/section refs?).
- **R001 severity vs. deployment status.** No real providers/load yet, so today's impact is low. Fix now (cheap) or
  defer to the "wire real AI providers" milestone (expensive retrofit on a live queue)? Recommended: now.
- **R010 forward seams.** Keep them as documented reservations, or strip until their epic lands? The unused
  `values.yaml` entries (`initial_shared_neuron`, `initial_temporal`) are the sharpest case — they invite mis-tuning.

#### Verification Notes

- **PASSED (executed locally):** `pnpm lint` (all sub-lints incl. fsd-layout, persistence, raw-strings, comments,
  observability), `pnpm typecheck` (16 packages), `pnpm test` — the Go suites ran against a real Postgres via
  `docker compose` (`internal/memory/pg` 3.0 s, `platform/jobqueue` 3.8 s, `persistenceprobe/pg` 4.6 s — not
  skipped), `pnpm --filter @cosimosi/3d-renderer typecheck` (clean by hand — confirms R006 isn't currently masking a
  live error). Green baseline.
- **Enforcement probes:** confirmed `check-persistence-isolation` walks `db/queries` recursively and `lint-raw-strings`
  - `lint-fsd-layout` scan both apps — Epic A paths _are_ covered there. The gaps are R006 (typecheck umbrella) and
    R007 (comment lint scope+patterns).
- **Invariants confirmed by inspection:** no stored coordinates ([I5]); synapses neuron-only with canonical ordering
  ([I4]/[I6]); every product table/query user-scoped; golden-parity fixtures shared/asserted-identical (TS↔Go drift
  fails the build); nebula "mirror" notice + all 13 mood labels are i18n'd (en+ko), not hardcoded.
- **REFUTED candidates (checked, do not re-raise):**
  - _Golden-parity drift (emotion/plasticity):_ refuted — TS reads the shared Go fixture directly and asserts
    byte-identity; formulas match line-for-line (clamp order, saturating curve, mood tables).
  - _Positions stored / valence in layout ([I3]/[I5]):_ refuted — no coordinate columns/fields; valence feeds only
    color; the sim graph carries only connectivity + strength.
  - _Per-user isolation holes:_ refuted — all memory queries scoped by `user_id`; `ON CONFLICT … WHERE
table.user_id = EXCLUDED.user_id` blocks cross-user id hijack; the only unscoped query is the global
    `ClaimDueJob`, whose handler runs under `ContextWithUserID(job.user_id)`.
  - _PersistEncoded half-commit:_ refuted — Diary+memories+neurons+activations+link+enqueue run in one tx; the async
    embed/semanticize is picked up only post-commit; terminal writes idempotent.
  - _Optimistic launch with no rollback:_ refuted — `insertLaunchedMemories` runs only in the success `.then()`;
    failure returns the machine to `reviewing` with nothing inserted (tested).
  - _Per-frame allocations / render-phase store writes / missing `needsUpdate` / stale instances in the renderer:_
    refuted — scratch objects reused, `count`/`setDrawRange` bound draws, `needsUpdate` set on every write, store
    writes are in `useEffect` not `useFrame`. The one real leak is R005.
  - _Provider abstraction leaks / unimplemented slots panic / cost cap never trips / schema-forcing is a stub:_
    refuted — vendor errors normalized at the port, unimplemented providers return `ErrProviderNotImplemented` at
    startup, the meter trips before incrementing, structured output maps to the real SDK API (all tested).
  - _Attempts off-by-one / infinite retry on cost-limit:_ refuted — `MaxAttempts` reached exactly; cost-limit
    reschedules 24 h out without burning an attempt, by design.
  - _Mood-palette hex not in `values.yaml`:_ refuted as a finding — color is FE-render-only, valence-free, a
    swappable seam with a completeness assert; `values.yaml` deliberately excludes theme CSS.

#### Candidate Jobs

1. **Job-queue lease fencing + AI retry correctness (R001, R003, R004).** Add a lease/generation column, guard the
   terminal transitions, bump attempts on claim, reconcile lease vs backoff; honor `RetryAfter`; fail-fast on a named
   provider with an empty key.
2. **Promote Epic A's write vertical to `packages/` (R002, R011, R012-mobile).** Move the writing-flow machine +
   pure `model`/`api`/`lib` + non-forking R3F UI into shared packages (tests move with them); fix the
   optimistic-refetch clobber once; leave only true `*.native` primitives forked.
3. **Extend the gates + clean the comment/config drift (R006, R007, R008, R009, R014).** Wire `typecheck:3d-renderer`;
   extend `lint-comment-history` to Go + the `plan/job/R0NN/§` patterns and clean the existing violations; source
   renderer default props and layout-shaping force-sim constants from `values.yaml`; enforce (or drop) the node pin.
4. **Rendering & backend-seam hygiene (R005, R010, R013).** Dispose orphaned instance buffers; resolve the forward
   seams (`past_dated` on the wire, shared-neuron/temporal initials, or documented reservations); unify the
   `NebulaNotice` import, wire/remove the placeholder HUD buttons, source/dispose the remaining edge cases.
5. **Test hardening (R012).** Platform-agnostic editable-surface invariant test; empty/single-node force-sim
   fixtures; rpc mapping test.
