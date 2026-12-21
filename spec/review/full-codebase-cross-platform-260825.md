---
gusta-kind: review
---
# REVIEW full-codebase-cross-platform-260825
> st:converted@260825 | scope:all | at:f3124702 | base:ARCH@1

## summary
- Full codebase runtime, gate, and cross-platform audit — legacy code review 15 (2026-08-25); 10 findings, 10 adopted into tasks
- Fn = legacy R0nn (F1 = R001); the full report is kept verbatim under notes

## findings
- F1 [o] P2 error taxonomy, admin console, SSOT registry drift: A too-broad admin search tells the operator they hit an allowance →T159
- F2 [o] P2 memory encode use-case, LLM cost, error accuracy: The encode pre-flight budget admits diaries no legal split can fit →T160
- F3 [o] P2 job queue, worker safety, operability: The worker's hard loop-breaker is disabled for the three kinds that most need it, and the log claims otherwise →T161
- F4 [o] P2 universe rendering, gist stage lifecycle, [C6a]/[I10]: A stale lower-stage read drops a risen gist body downward →T162
- F5 [o] P2 CI parity, deploy safety: CI never runs the production frontend build, so the script written to catch a deploy-breaking bug is dead →T163
- F6 [o] P2 mobile test coverage, web↔mobile parity, seam without consumer: The mobile shared-client probe is never executed by any gate →T163
- F7 [o] P3 FSD enforcement, guard scope drift: The app-layer segment contract is enforced against files but not directories →T163
- F8 [o] P3 web↔mobile parity, promote-on-reuse: The `shared/model` i18n-of-XState seam drifted between web and mobile →T164
- F9 [o] P3 guard scope, observability boundary: The observability boundary guard skips the composition root and the blog, and has no negative probe →T163
- F10 [o] P3 developer environment, gate preflight: A stale `node_modules` fails the gate with a type error that names neither cause nor cure →T163

## notes
- legacy report, verbatim (headings demoted):

### Code Review 15: Full codebase runtime, gate, and cross-platform audit

> Read-only code-quality and architecture review. This report records refactor
> opportunities only; implementation belongs in `spec/jobs/`. Write it in English.

#### Scope

The full active repository at `main` / `66f65a52`: the Go API and worker, web, mobile, blog, shared
packages, SQL and migrations, build/codegen scripts, CI and deploy workflows, and the executable
architecture guards. Generated output (`apps/api/internal/gen`, `apps/api/db/gen`, generated
Paraglide/config/theme files), vendored native project scaffolding, and build artifacts were
excluded except where hand-written code or a gate disagreed with their contracts.

This is a repository-wide snapshot, weighted toward the 19 commits since review 14's baseline
(`a0e385d1..HEAD`, 260 hand-written source files changed) because that range is the least reviewed.
Reviews 01–14 and the jobs they produced (146–158) were read first to avoid re-raising fixed
findings. Two of review 14's own fixes were re-examined as shipped rather than trusted: the Supabase
directory search (14-R001 → commit `170c8073`) and the worker cleanup cadence (14-R00x → commit
`0dfd2daf`). The first is now correct and is recorded as REFUTED below; the second introduced R003.

#### Grounding

- Branch/worktree: `main` at `66f65a52`, tree clean at start and at finish (`git status --porcelain`
  empty both times). This report is the only file this review created. No product, test, config,
  generated, spec, or CI code was modified and no commit was created.
- Commands: toolchain/version checks (`node -v`, `pnpm -v`, `.node-version`); repository, import and
  web↔mobile path inventories; `git log`/`git show` over `a0e385d1..HEAD`; a standalone Go program
  reproducing `estimateOutputTokens` to bound R002; and the exact root `pnpm check` twice — once in
  the environment as found, once after repairing it (see Verification Notes).
- Docs consulted: `spec/concept.md` §9–12 (invariants [I1]–[I11] + the guardrail table),
  `spec/ARCHITECTURE.md` §2 (domain-first Go), §3–3.5 (FSD, rendering, shared packages and mobile),
  §4 (cross-cutting patterns); `spec/policy/platform/errors.md` §2 (the authoritative reason
  registry); `spec/plan/59.error-taxonomy-and-handling.md`; `spec/values.yaml` (`ai.*`, `worker.*`,
  `encode.*`, `admin.*`); `spec/tech/{state-machine,rendering,config-values,ai-worker}.md`;
  `spec/principle/code-comments.md`; `DEPLOY.md` §2 and `wrangler.jsonc`; `.github/workflows/*`.
- Constraints: read-only audit. One environment repair was necessary to run the gate at all
  (`pnpm install --frozen-lockfile`); it touches `node_modules` only and left the tracked tree clean.

#### Architecture Baseline

- **Backend, domain-first Go.** Composition root → context behavior → domain, dependencies inward
  only. proto types and sqlc rows are infrastructure mapped at `rpc/` and `pg/` adapters; ports are
  declared by the consumer. `platform/` carries no business meaning. Cross-context reads go through
  published behavior, never another context's tables.
- **Frontend, six-layer FSD** applied identically by web and mobile: `app → pages → widgets →
features → entities → shared`, one-way, same-layer cross-import only via `entities/A/@x/B`. `app`
  and `shared` are non-sliced but **segmented, never flat** — `app` into
  `providers`/`routes`|`navigation`/`model`/`styles`, with only `App.tsx`·`main.tsx`·`index.css` at
  the root. Pure cross-app code lives in `packages/` from the start, not extracted later.
- **web↔mobile parity.** Everything under `model`/`api` and all of `packages/` is shared verbatim; a
  `*.native` sibling exists only where a primitive genuinely differs, and a fork owns its own test.
- **Control state in XState, data in Zustand/Query, per-frame data in refs.** Render code may not
  write an external store.
- **Config is build-time and generated.** Tuning scalars flow `values.yaml` → `pnpm gen:values` →
  TS/Go constants; deployment settings use the ops configuration seam. Neither lives as an
  unexplained code literal.
- **Gates fail loudly, and a gate's scope is part of the rule.** A claimed executable rule needs both
  a scanner and a negative probe that proves an offender actually fails. Documented-but-unenforced,
  or a guard whose allowlist has drifted from where files live, is a defect in the rule.
- **The constitution** ([I1]–[I11]) is judged at behavior boundaries, not inferred from green tests.
  Relevant here: [I1] the system never deletes, [I2] the source Diary is never rewritten, [I5]
  position is emergent and never stored, [I10] time and stage rises move one way only, and [C6a]
  a semantic stage is one-way.

#### Findings

##### R001 A too-broad admin search tells the operator they hit an allowance

> This finding understated the drift. The gate it recommends found **10 reasons unregistered somewhere**
> on this same tree, not one — see the Outcome section and
> [job 159](../jobs/archive/159.admin-search-reason-copy-and-reason-regi.md).

- Priority: P2
- Area: error taxonomy, admin console, SSOT registry drift
- Evidence:
  - The backend emits the reason: `reasonUserSearchTooBroad = "ADMIN_USER_SEARCH_TOO_BROAD"`
    (`apps/api/internal/admin/rpc/reasons.go:18`), mapped as
    `apperr.Domain(connect.CodeResourceExhausted, reasonUserSearchTooBroad, err, nil)`
    (`apps/api/internal/admin/rpc/server.go:350-351`). The chain from the provider is correct:
    `ErrSearchScanTruncated` (`apps/api/internal/platform/supabase/directory.go:243-248`) is
    translated to `admin.ErrUserSearchTooBroad` at the composition root
    (`apps/api/cmd/api/admin.go:107-111`).
  - The FE reason registry does not contain it. `ERROR_REASONS` lists fourteen `admin*` reasons
    (`packages/errors/src/core.ts:19-32`) — `adminForbidden` through `adminSecretboxDisabled` — and
    `ADMIN_USER_SEARCH_TOO_BROAD` is absent.
  - `reasonMessage()` therefore has no case for it (`packages/errors/src/presentation.ts:40-95`), so
    `presentAppError` falls through to `codeMessage(Code.ResourceExhausted)`
    (`presentation.ts:22`, `111-112`) → `m.error_resource_exhausted()` →
    `"현재 한도에서는 이 작업을 마칠 수 없어요."` (`packages/i18n/messages/ko.json:444`) /
    `"That action cannot be completed with the current allowance."` (`en.json:444`).
  - The authoritative registry is also unupdated: `spec/policy/platform/errors.md` §2 tabulates every
    admin reason (lines 72-77) without this one, while the same file's rule reads "Adding a canonical
    domain error requires a unique reason, an existing/coherent Connect code, mapping coverage, and
    this registry update."
  - The repo already diagnosed this exact trap for a different reason and fixed it — the comment
    above the encode case reads "The coarse resource-exhausted line said '한도', which sent the writer
    looking for a limit that was never reached" (`presentation.ts:50-51`). The admin path now
    reproduces the bug that comment describes.
- Why it matters: the search failed because the prefix was too rare to resolve within
  `admin.search_scan_max_accounts` (5000), which the operator fixes by typing a _longer_ prefix. The
  copy instead tells them they are out of allowance, which is not true and suggests waiting or
  raising a quota. The whole point of adding a distinct reason was to say something the coarse code
  cannot, and none of that reaches the console. Plan 59 permits unmapped reasons to fall back, so no
  gate fails — the omission is invisible.
- Recommendation: add `adminUserSearchTooBroad` to `ERROR_REASONS`, give it a `reasonMessage()` case
  with copy that names the remedy ("narrow the search"), add the `ko`/`en` message keys, and add the
  row to `spec/policy/platform/errors.md` §2 marked `reason copy`. Consider making the drift
  mechanical rather than remembered: a gate that parses the `reasonX = "..."` constants out of each
  `internal/*/rpc/reasons.go` and asserts every one appears in both `ERROR_REASONS` and the policy
  table would have caught this and would catch the next one.
- Suggested job split: one job — the reason plumbing plus copy plus the registry row, with the
  reason-parity gate as its second half.

##### R002 The encode pre-flight budget admits diaries no legal split can fit

- Priority: P2
- Area: memory encode use-case, LLM cost, error accuracy
- Evidence:
  - `bodyWithinOutputBudget` estimates the body against a split of exactly one memory carrying
    nothing but the body: `estimateOutputTokens(ExtractResult{Memories: []ExtractedMemory{{SourceText: body}}})`
    (`apps/api/internal/memory/encode.go:318`). That shape has no name, no mood and no neurons.
  - Every admissible split has all three. `min_memories_accepted: 1` and `min_semantic_neurons: 1`
    (`spec/values.yaml:410,416`) make one memory with a name, a mood and one semantic neuron the
    floor; `validateSplitStructure` rejects a blank name or an unknown mood outright
    (`encode.go:233-241`), and `hasRequiredSemanticNeurons` enforces the neuron
    (`encode.go:337-345`).
  - `estimateOutputTokens` charges that structure real tokens — 52 ASCII characters plus the mood per
    memory and 22 plus the type per neuron (`encode.go:357`, `365`) — none of which the pre-flight
    check models.
  - Reproduced against the shipped estimator with `max_output_tokens: 6000`
    (`spec/values.yaml:426`): the guard admits a Korean body of up to **5983 runes**; that same body
    as the **minimal** admissible split (1 memory, 1 name, 1 mood, 1 semantic neuron) estimates
    **6024** — already over — and as an ordinary 5-memory split estimates **6295**, over by 295. The
    trap band for the 5-memory shape is bodies of **5690–5983 runes**.
  - Inside that band `repairableViolation` returns `ViolationOutputTooLarge` (`encode.go:292-294`),
    which is not a soft nudge, so the loop spends all of `max_revise_retries: 3`
    (`spec/values.yaml:419`) on real `ReviseSplit` calls (`encode.go:211-223`) and returns
    `&EncodeRetryExhausted{Kind: ViolationOutputTooLarge}`.
  - That is the outcome the guard was written to prevent. Its own docstring: "The writer is told
    before a single LLM call, instead of after the repair budget burns down on a violation no
    re-prompt can fix (a shorter split would break coverage)" (`encode.go:31-33`), and the check is
    documented as using "the same token model the output guard uses, so the two cannot drift apart"
    (`encode.go:315-316`) — the token model is shared, but the _shape_ it is applied to is not.
  - The repair instruction for this violation asks for "shorter memory names and keep only the
    essential neurons" (`encode.go:293`), which cannot recover ~300 tokens from a body of 5983 runes.
    The re-prompt is unanswerable by construction.
- Why it matters: a writer with a long-but-legal diary pays three billed LLM calls and a long wait,
  then gets `MEMORY_ENCODE_RETRY_EXHAUSTED` — which `presentation.ts:52-53` renders as the split not
  coming together — instead of `MEMORY_ENCODE_BODY_TOO_LONG`, which would tell them to shorten the
  entry. They have no way to learn what to change, and every retry costs again.
- Recommendation: estimate the pre-flight check against the worst admissible split rather than a bare
  single memory — `max_memories` entries, each with `min_semantic_neurons` neurons, a mood, and a
  named allowance for the name/neuron-name budget — or subtract that as an explicit reserved-overhead
  value in `values.yaml`. Either way the two estimates must be provably ordered, so add a test that
  asserts the largest body the in-guard admits still fits as a worst-case split, and a test for a
  body just inside the band returning `ErrEncodeBodyTooLong` rather than retry-exhausted.
- Suggested job split: one job with R003 (both are backend correctness in the encode/worker path) or
  standalone; the reserved-overhead value belongs in `values.yaml` with its reasoning.

##### R003 The worker's hard loop-breaker is disabled for the three kinds that most need it, and the log claims otherwise

- Priority: P2
- Area: job queue, worker safety, operability
- Evidence:
  - `maintenanceQueue.Fail` converts any `Fail` for a retried-indefinitely kind into an
    attempts-resetting retry: `return q.JobQueue.Retry(ctx, job, 0, q.now().Add(delay))`
    (`apps/api/internal/memory/worker.go:190-199`). The kinds are `retention_sweep`,
    `withdrawal_sweep` and `achievement_settle` (`apps/api/internal/memory/types.go:55-57`).
  - The runner calls `queue.Fail` from **three** places, and `maintenanceQueue` cannot tell them
    apart — it sees only `Fail(ctx, job, nextAttempts)`:
    1. the policy dead-letter it means to override, after `max_attempts`
       (`apps/api/internal/platform/jobqueue/runner.go:200-206`);
    2. the **hard claim ceiling** (`runner.go:134-144`);
    3. an **unhandled kind** (`runner.go:146-157`).
  - The claim ceiling is the queue's only defence against a job that kills its worker before it can
    record a failure. Its own comment: "Dead-letter a job that has been re-claimed past the hard
    claim ceiling without ever finishing — the signature of a handler that kills its worker (panic
    that escapes, OOM, SIGKILL) every run, which would otherwise loop forever since a killed worker
    never records a failure" (`runner.go:130-133`). `values.yaml` calls it the "Hard loop-breaker …
    Set well above job_max_attempts so ordinary transient retries never trip it"
    (`spec/values.yaml:308-311`, `job_max_claims: 20`).
  - A panic is already recovered into an ordinary failure (`runner.go:182-189`), so the ceiling exists
    precisely for the unrecoverable cases — and for those three kinds it now does nothing: the
    "dead-letter" is rewritten into `Retry(job, 0, now+60s)` (`job_backoff_base_ms: 60000`,
    `spec/values.yaml:303`), so the job returns to the head of the queue a minute later, forever.
  - The runner then logs a dead-letter that did not happen:
    `r.logf("job %s dead-lettered after %d claims", ...)` runs unconditionally after the `Fail` call
    succeeds (`runner.go:142`).
  - Same shape for an unhandled kind: `r.logf("job %s failed: unhandled kind %q", ...)`
    (`runner.go:156`) after a `Fail` that was converted into a retry.
- Why it matters: `withdrawal_sweep` is the job that deletes a withdrawn account's data. If one such
  job is permanently poisoned — a row shape that OOMs the worker, a migration mid-flight — the worker
  is killed, re-claims it, and is killed again on a 60-second cycle with no ceiling, and every other
  user's embed/semanticize work behind it starves. The operator's one signal that this was contained
  is a log line that says "dead-lettered", so the containment is believed to have happened. The
  never-dead-letter policy is right for these kinds; extending it over the _safety_ transitions is
  what makes it unsafe.
- Recommendation: give the queue port a way to distinguish the transitions, so the override applies
  only to the policy dead-letter — e.g. a distinct `DeadLetter(ctx, job, reason)` the runner calls
  for the ceiling and the unhandled kind, with `Fail` keeping today's attempts-exhausted meaning, and
  `maintenanceQueue` overriding only `Fail`. Then make the log line follow what the queue actually
  did rather than what the runner intended. For the retried-indefinitely kinds a ceiling breach
  should still stop the loop and alert loudly (park the job, or back off geometrically to a long
  ceiling) rather than reschedule at the base backoff. Add a test that a claim-ceiling breach on
  `withdrawal_sweep` does not return the job to `pending`.
- Suggested job split: one job — the queue-port transition split, the `maintenanceQueue` narrowing,
  and the log/text correction belong together.

##### R004 A stale lower-stage read drops a risen gist body downward

- Priority: P2
- Area: universe rendering, gist stage lifecycle, [C6a]/[I10]
- Evidence:
  - `reconcileGistRiseState` guards the _animation_ against a stale read: the seen stage is kept
    monotonic with `Math.max(previousStage, instance.stage)`
    (`packages/universe-render/src/GistStarLayer.tsx:138-141`) and a non-rise `continue`s
    (`GistStarLayer.tsx:145-147`). The comment states the intent: "The seen stage never goes down: a
    stage is one-way ([C6a]), so a lower stage here is a stale read racing a fresh one. Recording it
    would replay the rise when the fresh read returns" (`GistStarLayer.tsx:136-137`).
  - The _position_ is not guarded. `mapGistInstancePosition` composes the lift from the snapshot's
    instance, not from `stageSeen`: for a settled body `out[2] = liveZ + instance.zOffset`
    (`GistStarLayer.tsx:198-200`), and mid-rise it eases toward the same `instance.zOffset`
    (`GistStarLayer.tsx:216`).
  - `instance.zOffset` is derived from the snapshot's own possibly-stale stage:
    `zOffset: gistStageOffset(risen)` where `risen` is that read's `semanticStage`
    (`packages/universe/src/gist-star-channels.ts:74-91`).
  - Trace: a body settled at stage 2 has `seen[nodeId] === SETTLED` and `stageSeen[nodeId] === 2`. A
    refetch returns stage 1. Reconcile sets `stageSeen` to `max(2,1) = 2` and `continue`s, so `seen`
    keeps `SETTLED`; `byInstance` is rebuilt as `SETTLED` (`GistStarLayer.tsx:168-170`); the mapper
    takes the `entry === SETTLED` branch and writes `liveZ + gistZOffset(1)`. The body jumps from
    stage 2's lift to stage 1's, with no ease, until a fresh read arrives.
  - `softness` regresses the same way — it is also computed from the stale `risen`
    (`gist-star-channels.ts:95`), so the body briefly renders a shallower stage's look.
  - No test covers a lower-stage read. The suite's nearest case is
    `it('does not rise a body whose stage did not move, however often it is reconciled')`
    (`packages/universe-render/src/GistStarLayer.test.tsx:164`), which exercises an _equal_ stage. The
    `Math.max` guard added for the stale case is itself untested.
- Why it matters: [C6a] and [I10] make a stage rise one-way, and this is a visible downward move of
  the one body the whole layer exists to lift. The guard's author anticipated the stale read and
  stopped the replay, so the remaining half reads as covered. It is also the cheap half to get wrong:
  `stageSeen` already holds the authoritative monotonic stage, and the renderer simply does not
  consult it.
- Recommendation: make `stageSeen` the authority for what is rendered, not only for what animates —
  resolve the effective stage as `max(stageSeen, instance.stage)` and derive both the lift and the
  softness from that, so a stale snapshot cannot lower a body. Add tests for a lower-stage read after
  a settled rise (position and softness must not regress) and for one arriving mid-rise.
- Suggested job split: one job with the renderer-lifecycle fix and its two tests; keep it separate
  from the backend findings.

##### R005 CI never runs the production frontend build, so the script written to catch a deploy-breaking bug is dead

- Priority: P2
- Area: CI parity, deploy safety
- Evidence:
  - The production frontend build is `pnpm build:site` — `"build:site": "pnpm build:blog && pnpm
build:web && node scripts/stage-blog.mjs"` (`package.json:119`). `DEPLOY.md:38` names it as the
    single build command, and `wrangler.jsonc:6` records it as the dashboard build command.
  - CI runs only `pnpm check` (`.github/workflows/ci.yml`, final step). `check` contains
    `pnpm build:web && pnpm build:blog` (`package.json:120`) — **the opposite order**, and no
    `stage-blog` step at all. `grep` for `stage-blog`/`build:site` across `.github/` returns nothing.
  - `stage-blog.mjs` exists specifically because that ordering is dangerous, and says so: "Vite
    empties `outDir` when it builds, so a copy staged before the web build is silently deleted and
    the deploy goes out with `/blog/**` missing — a production 404 that nothing in the build output
    complains about. Hence the two assertions below: this refuses to run before the web build, and
    refuses to succeed if the staged tree does not actually contain a page and its assets afterwards.
    The ordering bug becomes a build error" (`scripts/stage-blog.mjs:4-8`).
  - Those two assertions (`scripts/stage-blog.mjs:23-30`) never execute in CI. `deploy-backend.yml`
    covers only the Go API — there is no frontend deploy workflow, so the Cloudflare Pages build is
    the first and only place `build:site` runs.
- Why it matters: the repo turned a silent production 404 into a build error and then left that build
  error out of CI. A regression in `stage-blog.mjs`, in the blog's output path, or in the ordering
  passes `pnpm check` green and fails at the Cloudflare build — or worse, succeeds there and ships
  `/blog/**` missing. §4's "a gate's scope is part of the rule" is exactly this case: the guard
  exists, and nothing runs it.
- Recommendation: have CI build the site the way production does. Either replace `check`'s two build
  steps with `pnpm build:site`, or add a `build:site` step after `check` in `ci.yml`. Prefer the
  former so one command is the only build path and the orders cannot diverge again. While there,
  reconcile `check`'s `build:web && build:blog` order with `build:site`'s.
- Suggested job split: one job with R006 and R007 — all three are gate/CI coverage holes.

##### R006 The mobile shared-client probe is never executed by any gate

- Priority: P2
- Area: mobile test coverage, web↔mobile parity, seam without consumer
- Evidence:
  - `apps/mobile/src/app/providers/api-client.probe.ts` exports two probes,
    `probeSharedPlatformClientImport` (the `@cosimosi/api-client` facade round-trip) and
    `probeSharedClientCacheFacade` (a `@cosimosi/client-cache` `fetchQuery`).
  - Nothing references the file. `grep -rn 'api-client.probe' apps/mobile` over `.ts/.tsx/.js/.json`
    returns no hits.
  - No test runner picks it up. `apps/mobile/jest.config.js` spreads `@react-native/jest-preset` and
    overrides `testTimeout`, `setupFiles`, `setupFilesAfterEach`, `transform`,
    `transformIgnorePatterns` and `moduleNameMapper` — it sets no `testMatch`/`testRegex`, and the
    preset defines neither (verified: both `undefined`). Jest's defaults therefore apply
    (`**/__tests__/**/*.[jt]s?(x)` and `**/?(*.)+(spec|test).[jt]s?(x)`), and a `.probe.ts` suffix
    matches neither.
  - The web counterpart is a real, running test: `apps/web/src/app/providers/api-client.test.ts`
    (`describe('web api-client import probe')`) asserts
    `response.requestId === 'web-import-probe'` under vitest, and vitest picks up `*.test.ts`.
  - So mobile has strictly less coverage than web on the shared transport seam, and additionally the
    client-cache half of the probe has no web equivalent at all — that intent is exercised nowhere.
    The file still typechecks (it is under `src`), which is what makes it look wired.
- Why it matters: this probe's whole value is proving the shared `packages/*` transport and cache
  facades actually resolve and run under Metro/RN module resolution — the failure mode §3.5 warns
  about, and the one a web-only test cannot catch. It has been silently inert. §4's "gates fail
  loudly" and §3.5's "a fork owns its own test" both point the other way.
- Recommendation: rename it to `api-client.test.ts` and give it real assertions (mirroring the web
  test, plus one for the client-cache path), so the default `testMatch` runs it. Then close the class
  of bug rather than the instance: no other `*.probe.ts` should exist under a runner that ignores it
  — either add `.probe.ts` to the mobile `testMatch` deliberately, or add a small guard asserting
  every file under `apps/*/src` matching `*.probe.*` is reachable by that app's runner.
- Suggested job split: with R005 and R007 as one gate-coverage job.

##### R007 The app-layer segment contract is enforced against files but not directories

- Priority: P3
- Area: FSD enforcement, guard scope drift
- Evidence:
  - `ARCHITECTURE.md` §3.1 states the app layer is "SEGMENTED, never flat", names the closed set
    (`providers` / `routes`|`navigation` / `model` / `styles`, with only `App.tsx`·`main.tsx`·
    `index.css` at the root), and asserts the enforcement: "This app-layer contract — the rule
    `steiger` and `eslint-plugin-boundaries` do **not** cover — is enforced by `pnpm lint:fsd:layout`
    (`scripts/lint-fsd-layout.mjs`), so a provider dropped flat in `app/` fails the gate, not just
    review."
  - The gate only inspects **files**: the guard is
    `if (!entry.isDirectory() && CODE_EXT.test(entry.name) && !APP_ROOT_ALLOW.has(entry.name))`
    (`scripts/lint-fsd-layout.mjs:158`). A directory at the app root is skipped by the
    `!entry.isDirectory()` term, so an unknown _segment_ is never checked — even though the failure
    message the gate prints enumerates the closed set: "Move it into a segment (app/providers ·
    app/routes|navigation · app/model · app/styles)" (`lint-fsd-layout.mjs:160-162`).
  - The segments are read and printed but not validated: the main block collects directory names and
    only `note()`s them — `note(\`${app}/src/app segments: ${segments.join(', ')}\`)`
(`lint-fsd-layout.mjs:231-235`).
  - A live offender passes today: `apps/mobile/src/app/diagnostics/` (`DiagnosticsScreen.tsx`,
    `index.ts`) is not one of the four documented segments, and `pnpm lint:fsd:layout` reports
    `ok('app layout, mobile pages placement, and cross-app pure-module ownership are valid')` in the
    green gate run.
- Why it matters: an entire unknown segment is a larger violation than the single loose file the gate
  does catch, and it is the shape that actually occurs — nobody drops one file at `app/`'s root, they
  add a folder. The documentation claims coverage the scanner does not provide, which is the specific
  drift §4 calls out ("a claimed executable architecture rule must have both a scanner and a negative
  probe").
- Recommendation: validate app-root directories against the same closed set the error message
  already names, and extend `scripts/lint-fsd-layout.test.mjs` with a negative case planting an
  unknown segment. Then decide `app/diagnostics/` on the merits — it looks like a `pages` slice or an
  `app/providers` concern; whichever it is, move it or amend §3.1 to admit the segment explicitly.
- Suggested job split: with R005 and R006 as one gate-coverage job; the `app/diagnostics/` placement
  decision may need a quick call before the gate can go green.

##### R008 The `shared/model` i18n-of-XState seam drifted between web and mobile

- Priority: P3
- Area: web↔mobile parity, promote-on-reuse
- Evidence:
  - Both apps carry `src/shared/model/xstate-react.ts`, a pure re-export barrel over
    `@cosimosi/state-machine/react` and the only file in either app importing it
    (`grep` for `@cosimosi/state-machine/react` hits exactly these two files).
  - The export sets differ. Web exports four —
    `export { shallowEqual, useActorRef, useMachine, useSelector }`
    (`apps/web/src/shared/model/xstate-react.ts:17`) — mobile exports five, adding
    `createActorContext` (`apps/mobile/src/shared/model/xstate-react.ts:20-25`).
  - The selection guidance also drifted in a way that misleads. Web documents the R3F pattern for
    `useActorRef`: "Use this in R3F components and read `actor.getSnapshot()` inside `useFrame` (see
    spec/tech/state-machine.md §R3F pattern)". Mobile replaced it with "Use this for non-UI
    subscriptions (gesture handlers, native modules) and read `actor.getSnapshot()` imperatively" —
    dropping the R3F guidance on the platform that also runs R3F, since §3.5 puts the
    `react-native-webgpu` renderer in scope, not deferred.
  - Only mobile has a consumer: `AppShellActor = createActorContext(appShellMachine)`
    (`apps/mobile/src/app/providers/machine-actors-provider.tsx:12`). Web has no `app/model/` segment
    at all — `find apps/web/src/app -type f` shows `providers/`, `routes/`, `styles/` and
    `App.tsx`/`App.test.tsx`, with no app-shell machine — while mobile has
    `app/model/app-shell.machine.ts` and its test.
  - The drift is what evades the gate. `lint:fsd:layout` compares "normalized-equivalent same-relative
    pure modules" (§3.1); because the two files are _not_ equivalent, no pair forms and nothing fires.
- Why it matters: §3.5 says everything under `model` is shared verbatim, and §3.1 says both apps
  follow the app-layer segmentation identically. Two hand-maintained copies of the same seam have
  begun to disagree about both their API surface and their guidance, and the guidance half now points
  mobile developers away from the pattern their renderer needs. Whether web _should_ have an
  app-shell machine (or whether its router legitimately is that state) is a real design question this
  drift has been quietly answering by omission.
- Recommendation: converge the two files — same export set, same guidance, R3F pattern documented on
  both since both render R3F — or promote the seam into `packages/state-machine` and have each app
  re-export it unchanged, which removes the copy. Separately, decide and record whether web's
  app-shell control state belongs in an `app/model` machine like mobile's or is deliberately the
  router; §3.2 makes that a control-state question, so it deserves an answer rather than a gap.
- Suggested job split: one small parity job; the web app-shell-machine question may warrant a change
  doc rather than a refactor job if the answer is "web should have one".

##### R009 The observability boundary guard skips the composition root and the blog, and has no negative probe

- Priority: P3
- Area: guard scope, observability boundary
- Evidence:
  - `scripts/check-observability-boundaries.mjs` scans exactly four roots: `apps/web/src`,
    `apps/mobile/src`, `packages`, and `apps/api/internal` (`checks` array, lines 9-43).
  - `apps/api/cmd` is not scanned. That is the composition root — `cmd/api` and `cmd/worker` — and
    the one place a direct `github.com/getsentry/sentry-go` import would be most natural to add,
    since §2.4 says "The composition root sees everything". The rule it would break is that the SDK
    lives only at `apps/api/internal/platform/observability/sentry.go`, which is what the `internal`
    check's allowlist encodes (line 41).
  - `apps/blog` is not scanned at all, and neither is `scripts`. The blog is a shipped build target
    (`build:blog` is in `check`, and it ships under `/blog/**` per R005).
  - No live violation exists today: `grep -rn 'sentry\|posthog'` over `apps/api/cmd`, `apps/blog/src`
    and `scripts` returns only this scanner's own literals, and `apps/blog/package.json` declares
    neither SDK. The gap is latent.
  - Unlike every other guard in the gate, this one has no negative probe. What it has is a liveness
    anchor: three allowlisted files must still contain the forbidden specifier, or the gate fails
    (lines 49-70). That proves the _detector_ works on real content; it never proves a violation in a
    non-allowlisted file actually fails, so allowlist over-breadth is the untested half.
- Why it matters: §4 requires a scanner _and_ a probe proving an offender fails, and `spec/plan/02`
  and `10` treat the observability import boundary as enforced. Two of the four claims are softer
  than they read: the boundary is unenforced in the composition root, and the guard's own correctness
  rests on an anchor rather than a probe.
- Recommendation: add `apps/api/cmd` to the scanned roots (allowlisting nothing — the composition
  root should inject the platform adapter, not import the SDK) and add `apps/blog/src` with an empty
  allowlist so the rule holds if the blog ever gains telemetry. Add a negative probe in the style of
  `probe-packages-lint.mjs`, planting a forbidden import in a non-allowlisted path inside a hermetic
  `.probe-ws-*` workspace and asserting the guard reports it.
- Suggested job split: with R005/R006/R007 as part of the gate-coverage job, or standalone if that
  job grows too large.

##### R010 A stale `node_modules` fails the gate with a type error that names neither cause nor cure

- Priority: P3
- Area: developer environment, gate preflight
- Evidence:
  - On this machine, at a clean `main`, `pnpm check` failed:
    `src/lib/sheet-geometry.ts(1,24): error TS2307: Cannot find module '@cosimosi/config' or its
corresponding type declarations.` → `@cosimosi/ui typecheck` exit 2 → `pnpm check` exit 2.
  - Nothing was wrong with the repo. `packages/ui/package.json` declares
    `"@cosimosi/config": "workspace:*"` under `dependencies`, and `pnpm-lock.yaml`'s `packages/ui`
    importer records it resolved as `version: link:../config`. The dependency was added in commit
    `fda1b6f8` (which introduced `packages/ui/src/lib/sheet-geometry.ts`); the local
    `packages/ui/node_modules/@cosimosi/` directory simply did not exist yet.
  - `pnpm install --frozen-lockfile` created the link in 5s and the full gate then passed (exit 0)
    with no tracked-file change. CI is unaffected: `ci.yml` runs
    `pnpm install --frozen-lockfile` before `pnpm check`.
  - The repo already has a preflight for the neighbouring class of drift —
    `check:node` (`scripts/check-node-version.mjs`) is the first step of both `lint` and `check`, and
    it validates the runtime against `engines.node` _and_ cross-checks `.node-version` against that
    floor. There is no equivalent for "your installed tree predates a dependency change".
- Why it matters: the symptom points at the wrong thing entirely — a TS2307 on a correctly declared
  workspace dependency reads as a broken `tsconfig`, a broken `exports` map, or a missing `types`
  field, and `packages/ui/tsconfig.json` has enough real complexity (`paths` aliasing, a three-way
  `types` array) to make that plausible. This cost real time in this audit before the lockfile
  confirmed the repo was fine, and it is the first thing a new contributor will hit after any pull
  that adds a workspace dependency.
- Recommendation: extend the `check:node` preflight into a general environment check that also
  verifies the installed tree matches the lockfile — cheapest form is `pnpm install --frozen-lockfile
--dry-run` (or comparing each importer's declared workspace links against what exists on disk) with
  a failure message that says "run `pnpm install`". Keep it in the same first position so it fires
  before any linter or compiler produces a misleading error.
- Suggested job split: small standalone job, or fold into the gate-coverage job as its preflight half.

#### Cross-Cutting Themes

- **A guard was written, and then not run.** R005 (CI never invokes `stage-blog.mjs`), R006 (no runner
  matches `*.probe.ts`), R007 (the segment set is checked against files, not directories) and R009
  (no negative probe; the composition root unscanned) are all the same root cause, and it is the one
  §4 names: "a gate's scope is part of the rule". In each case the _rule_ is written down and the
  _scanner_ exists; what is missing is the wiring that makes an offender fail. This repo's probe
  infrastructure (`probe-workspace.mjs` and the hermetic `.probe-ws-*` pattern) is genuinely good —
  strong enough that its absence in a given gate is easy to miss, because every neighbouring gate has
  one.
- **A guard that models the wrong shape.** R002 is not a missing check but a check applied to a shape
  the domain cannot produce: the pre-flight budget models a split with no name, no mood and no
  neurons, while the domain guarantees all three. The comment claiming the two estimates "cannot
  drift apart" is true of the token model and false of the shape it is applied to — the kind of
  divergence that survives review precisely because a shared helper looks like a shared contract.
- **A one-way invariant enforced on the event but not on the state.** R004 keeps `stageSeen`
  monotonic and then renders from the stale snapshot anyway; R003 makes "never dead-letter" true of
  the policy transition and accidentally true of the two safety transitions as well. Both are partial
  implementations of a correct rule, and in both the code holding the right answer is already in
  scope at the point of the bug — `stageSeen` in one, the transition's identity in the other.
- **The last mile of the error taxonomy is manual.** R001's reason exists, is mapped to a coherent
  Connect code, is unit-tested backend-side, and still says the wrong thing to the operator, because
  three artefacts a human must remember (`ERROR_REASONS`, `reasonMessage`, the policy §2 table) went
  unupdated. Plan 59's deliberate "unmapped reasons fall back" makes the omission silent by design,
  so nothing but a parity gate will catch the next one.
- **Two hand-maintained copies drift where the gate compares for equality.** R008's seam evades
  `lint:fsd:layout` _because_ it diverged — a comparison predicated on normalized equivalence cannot
  see a pair that stopped being equivalent. Any future promote-on-reuse rule wants a
  same-path/different-content signal, not only a same-content one.

#### Questions / Tradeoffs

- **R003's containment policy for the retried-indefinitely kinds.** "Never dead-letter" and "always
  break a kill-loop" genuinely conflict for `withdrawal_sweep`: dead-lettering strands a legal
  deletion obligation, and retrying forever starves the queue. The recommendation above parks and
  alerts rather than dropping, but which of park / long-geometric-backoff / operator-visible quarantine
  is right is a product-and-ops call, and it decides the shape of the queue-port change.
- **R002's reserved overhead.** Sizing the pre-flight against the _worst_ admissible split
  (5 memories × the neuron budget) will refuse some diaries that a 2-memory split would have fit,
  which trades a rare wasted-retry failure for a slightly lower hard ceiling. The alternative — a
  fixed reserved-overhead value — is looser but keeps the ceiling near today's. Both need
  `max_output_tokens` to stay under `ai.per_call_token_cap`, so whichever is chosen belongs in
  `values.yaml` with the reasoning, not in code.
- **R008's web app-shell machine.** Whether web is _missing_ an `app/model` machine or whether its
  router legitimately is its shell control state is a §3.2 design question, not a refactor. If the
  answer is "web should have one", that is a change doc rather than a finding fix.
- **R007's `app/diagnostics/` placement.** Tightening the gate makes this directory fail, so the
  placement decision (a `pages` slice? an `app/providers` concern? an admitted fifth segment?) has to
  land before or with the gate change.
- **R001's parity gate scope.** A gate asserting every `rpc/reasons.go` constant appears in
  `ERROR_REASONS` would have caught this, but plan 59 deliberately does _not_ require FE copy for
  every reason (§Non-goals, line 75). The gate should therefore assert _registry_ membership
  (`ERROR_REASONS` + the policy table) and leave `reasonMessage` copy optional — otherwise it will
  fight a documented non-goal.

#### Verification Notes

**Toolchain parity — PASSED.** Node `v24.18.0` against `engines.node: ">=22.13"` — satisfied.
`pnpm 10.26.0` matches `packageManager: pnpm@10.26.0` exactly. An executable pin exists
(`.node-version` = `22.22.1`) and `scripts/check-node-version.mjs` deliberately treats it as a CI
reproducibility pin rather than a local hard floor, cross-checking only that the pin is not _below_
`engines`; the local runtime being above both is therefore correct, not drift. `.tool-versions` and
`mise.toml` are absent, which is fine given `.node-version` is what `actions/setup-node` consumes via
`node-version-file`.

**Full gate — FAILED as found, PASSED after an environment repair.** Reported honestly because the
distinction matters:

- Run 1, environment as found: `pnpm check` → **exit 2**, failing at `typecheck:ui` with
  `src/lib/sheet-geometry.ts(1,24): error TS2307: Cannot find module '@cosimosi/config'`. Everything
  before it passed, and the builds, `vet:api`, `build:api` and `check:gen` never ran.
- Diagnosis: **not a repo defect.** `packages/ui/package.json` declares the dependency and
  `pnpm-lock.yaml` records it resolved (`link:../config`); the local `packages/ui/node_modules` had
  not been re-installed since commit `fda1b6f8` added it. CI is unaffected because `ci.yml` runs
  `pnpm install --frozen-lockfile` first. Filed as R010 for the misleading symptom only.
- Run 2, after `pnpm install --frozen-lockfile` (5s, `node_modules` only): `pnpm check` → **exit 0**.

Every stage of run 2 was confirmed to have actually executed, not skipped:
`check:node`, `format:check`, `lint:web`, `lint:mobile`, `lint:packages` (+ probe), `lint:fsd:layout`,
`lint:api`, `lint:observability`, `lint:language`, `lint:raw-strings`, `lint:style-escapes`,
`lint:persistence`, `lint:spec`, `lint:comments`, `lint:public-copy`, `typecheck` (all 25 projects),
`test:values`, `test:guards`, every package suite, `test:web`, `test:mobile`, `test:api`,
`build:web`, `build:blog`, `vet:api`, `build:api`, `check:gen` — all green. The tree was clean before
and after (`git status --porcelain` empty).

**CI parity — one hole, filed as R005.** `ci.yml` runs exactly `pnpm check`, so every gate in the
root script has a CI counterpart, including the package suites, the mobile smoke test, and all the
negative probes (which ride `test:guards`). The Go toolchain is pinned (`setup-go@v5`, `1.26`) to
match `apps/api/go.mod` rather than the runner's ambient Go. The gap is on the other side: `pnpm
build:site` — the command `DEPLOY.md` §2 and `wrangler.jsonc` both name as the production build — is
in no workflow, so `scripts/stage-blog.mjs` and its two deliberate assertions never run in CI, and
`check` builds web and blog in the opposite order from the real build.

**Enforcement vs documentation — three gaps, filed as R007, R009 and (partly) R006.** Verified
present and probed: FSD boundaries + the `@x` seam (web and mobile each with their own probe, since
the configs are different mechanisms), the packages lint, the mobile i18n seam, persistence
isolation, raw strings, comments, style escapes, ubiquitous language, demo and sequence isolation,
public copy, spec hygiene, and probe hermeticity itself. The per-user isolation gate is genuinely
semantic, not token-presence — it requires an owned `user_id` column and conjunctive equality links,
fails closed on unsupported SQL, and names its global platform scans one by one. Gaps: the app-layer
segment set is enforced against files but not directories (R007); the observability guard has a
liveness anchor but no negative probe and skips `apps/api/cmd` and `apps/blog` (R009); and
`*.probe.ts` under `apps/mobile` matches no runner (R006).

**REFUTED candidates** — recorded so they are not raised again:

1. _The arrival camera fights the pinned tilt ceiling._ `UNIVERSE_ARRIVAL_CAMERA_POSITION = [0, -80,
42]` sits at ~27.7° elevation, above `pinnedTiltUp` (20°) and unequal to
   `pinnedOpeningElevation` (12°), which looked like a snap on arrival. It is deliberate and
   documented: on the opening frame `readPinnedOffset` clamps the incoming pose into the envelope and
   then `if (instant) memory.home.elevation = openingElevation`
   (`packages/3d-renderer/src/layers/NavigationRig.tsx:406`) replaces the elevation outright, with the
   reason given above it — "the clamp alone would seat the view against the TOP of the allowance with
   nothing left to rise into, and dead level would put the eye in the lens's mid-plane where its depth
   collapses to a line" (`NavigationRig.tsx:401-404`). The constant's azimuth and radius are honoured;
   only its elevation is intentionally overridden. Its docstring's "~90 world units out … risen ~28°"
   also checks out arithmetically (`√(80²+42²) ≈ 90.4`, `atan(42/80) ≈ 27.7°`).
2. _A platform sentinel crossing a consumer-owned port._ `supabase.ErrSearchScanTruncated` reaching
   `admin` looked like an anti-corruption breach. It is translated at the composition root —
   `adminAccountDirectory.ListUsers` wraps it as `admin.ErrUserSearchTooBroad`
   (`apps/api/cmd/api/admin.go:107-111`) with the placement reasoning stated inline ("Only this
   adapter knows both vocabularies, so the translation lives here") — which is exactly where §2.4 puts
   it. `admin/ports.go` stays free of platform types. The _presentation_ of that reason is R001; the
   layering is correct.
3. _Review 14-R001, the Supabase search, is genuinely fixed._ The adapter now reconstructs the search
   stream across provider pages with a stable offset, uses prefix (not contains) matching via
   `accountHasPrefix`, peeks one lookahead match so `hasMore` describes the search stream rather than
   a raw page, and peeks the next provider page on an exactly-full unfiltered page so a phantom
   continuation is not advertised (`apps/api/internal/platform/supabase/directory.go:183-250`). The
   scan bound is checked after the short-page exit and on `>` rather than `>=`, so a directory whose
   last full page lands exactly on the bound still resolves.
4. _The encode repair loop can spin._ Traced all four paths through `repairUntilValid`
   (`apps/api/internal/memory/encode.go:188-225`). It terminates: the soft nudge draws on its own
   counter, an accepted under-count sets `countUnderAccepted` which `repairableViolation` then
   suppresses (so the `continue` cannot re-enter the same branch), a count below
   `min_memories_accepted` is classified as a hard violation and so can never spend the nudge budget,
   and every hard violation is bounded by `max_revise_retries`. The bug in this file is R002, not the
   loop.
5. _The new dev bulk seed violates [I1]._ `scripts/seed-dev-universe-bulk.sql` issues `DELETE` against
   product tables, but every statement is scoped to `user_id = 'dev-user'` **and** its own `devz-` id
   namespace, it refuses to run without the curated seed, and it is a dev fixture teardown rather than
   product behavior. It is not sqlc input, so its exclusion from the persistence gate's product scope
   is correct rather than a scope hole.

**PLAUSIBLE, not filed.** `NewJobRunner` returns `ErrDuplicateJobHandler` for a duplicate extra
handler kind but silently `continue`s past an empty kind or a `nil` handler
(`apps/api/internal/memory/worker.go:101-112`), so a composition root that wires a real kind to a nil
handler gets a worker that silently never processes it. The asymmetry is real and cuts against §4's
"gates fail loudly", but no caller does this today and the lenient branch may be deliberate (a
conditionally-enabled handler map). Worth a sentence in whichever job touches `worker.go` for R003,
not a finding of its own. Related, and equally minor: in `reportDomainFailure`
(`apps/api/internal/platform/interceptors.go`) the documented "degrades to the base attributes"
fallback covers the _metadata_ keys, but a `MustAttributes(base)` rejection would abort the whole
function through the deferred `recover()` and report nothing at all — fail-safe, but silently.

#### Outcome — what was built, and where the findings moved

Cut into jobs on 2026-08-25 and built the same day, except job 164 — held one day for a quiet tree and built 2026-08-26. The findings below are the audit as
taken at `66f65a52`; where implementation changed a number or relocated a fix, the job doc is
authoritative and the difference is named here.

1. **[job 159](../jobs/archive/159.admin-search-reason-copy-and-reason-regi.md)** — R001. ✅ done.
   **R001 understated the drift.** It names one unregistered reason; once the parity gate existed it
   reported **13 problems across 10 reasons** on this same tree — four missing from `ERROR_REASONS`
   (`ADMIN_USER_SEARCH_TOO_BROAD`, `ADMIN_MODEL_LISTING_UNAVAILABLE`, `ACCOUNT_MOOD_COLOR_INVALID`,
   `TWINKLE_LEDGER_CURSOR_INVALID`) and nine missing from the policy §2 table, the extra six being
   `MEMORY_*` reasons registered FE-side only. All ten are now registered on both sides; only the search
   refusal earned new copy.
2. **[job 160](../jobs/archive/160.encode-pre-flight-budget-measures-an-adm.md)** — R002 + Questions #2.
   ✅ done. **R002's numbers are historical.** Its "5983 runes" and "5690–5983 trap band" were measured
   against a modelled 5-memory split with generous names; the shipped guard prices the _unavoidable_
   structural floor, so the ceiling moved 5983 → **5871** (112 runes, not ~300). The recommendation's
   "worst admissible split" also proved unbounded above — neuron count and name length have no cap — so
   only the floor is reserved, and the surplus stays the re-prompt's job.
3. **[job 161](../jobs/archive/161.worker-safety-dead-letters-survive-the-r.md)** — R003 + Questions #1
   - the PLAUSIBLE nil-handler note. ✅ done. Questions #1 resolved with **no new state and no new
     tuning value**: `status = 'failed'` already keeps the row and is operator-visible, so only the
     _transition_ was missing. Left as an open decision: `CountDeadLetteredJobs` requires
     `attempts >= max_attempts`, so a claim-ceiling stop never counts as dead-lettered.
4. **[job 162](../jobs/archive/162.stale-reads-cannot-lower-a-risen-gist-bo.md)** — R004. ✅ done, but
   **not where this report proposed.** R004's recommendation (route the lift and softness through the
   renderer's `stageSeen`) is not implementable: softness rides an instance attribute uploaded by a
   _child_ layout effect that runs before the parent reconcile, and feeding the floor in during render
   trips `react-hooks/refs`. The one-way rule went into the episodic read-model store instead, which
   fixes every stage-derived channel at once.
5. **[job 163](../jobs/archive/163.gate-and-ci-coverage-holes.md)** — R005 · R006 · R007 · R009 · R010.
   ✅ done. `pnpm check` now builds via `build:site`; the app-segment set is enforced against
   directories; the mobile probe is a running test and a new gate closes that class; the observability
   boundary gained `apps/api/cmd`, `apps/blog/src` and a negative probe; the preflight detects a stale
   install. R007's live offender (`app/diagnostics/`) moved to `app/navigation/screens` on the
   `BootScreen` precedent rather than to `pages`, because it reads `app/providers`.
6. **[job 164](../jobs/archive/164.web-and-mobile-shared-model-seam-converg.md)** — R008 + Questions #3.
   ✅ done (2026-08-26; a 48-file sweep could not land beside a concurrent session's edits). T001
   resolved as _promote_: converging the copies makes `lint:fsd:layout` reject them as byte-identical
   pure modules, so the rule itself picks it, and option (a) exists only while the drift does — R008
   restated. Both apps' `shared/model/` is deleted, the selection guidance (including the R3F rule
   mobile had lost) lives once in `packages/state-machine/src/react.ts`, and 48 importers point at
   `@cosimosi/state-machine/react` and `@cosimosi/errors/react`.
   **Two of its questions resolved opposite to the recommendation here.** Web is not missing an
   app-shell machine — mobile's is a reserved seam with no reader (nothing sends `READY`, nothing
   selects from it) while web's shell lifecycle is the router's auth gate, so no change doc was needed.
   And the `pages/design` barrel difference was a `lib` segment leak with no consumer, not a preference
   to reconcile.

Still open from the PLAUSIBLE pair recorded in the Verification Notes: `reportDomainFailure`'s documented "degrades to
the base attributes" fallback covers the metadata keys only — a `MustAttributes(base)` rejection aborts the whole
function through its deferred `recover()` and reports nothing. Fail-safe but silent. The pair's other half (the
nil-handler asymmetry) rode job 161; this half was deliberately not jobbed.

The process record for the batch — the `--no-verify` commits, and every follow-up observed but not jobbed, each with a
resumption trigger — is in [00.overview](../plan/00.overview.md) §Observed, not jobbed.

#### Candidate Jobs

> Kept as written for the record. Items 1–6 below are what was proposed; the Outcome section above is
> what shipped, and it names every place the two differ.

1. **Admin search error reaches the operator, plus a reason-parity gate.** Fix R001: register
   `ADMIN_USER_SEARCH_TOO_BROAD` in `packages/errors` (`ERROR_REASONS` + a `reasonMessage` case), add
   the `ko`/`en` copy naming the remedy, add the row to `spec/policy/platform/errors.md` §2, and add a
   gate asserting every `internal/*/rpc/reasons.go` constant appears in `ERROR_REASONS` and the policy
   table (registry membership only, so it does not fight plan 59's copy non-goal).
2. **Encode pre-flight budget measures a split that can exist.** Fix R002: estimate
   `bodyWithinOutputBudget` against the worst admissible split shape (or an explicit reserved-overhead
   value in `values.yaml`), with tests pinning that the largest admitted body still fits and that a
   body just inside today's trap band returns `ErrEncodeBodyTooLong` rather than retry-exhausted.
3. **The worker's safety dead-letters survive the never-dead-letter policy.** Fix R003: split the
   queue port's policy dead-letter from the claim-ceiling and unhandled-kind transitions, narrow
   `maintenanceQueue`'s override to the former, make the runner's log line report what the queue did,
   and decide the containment behaviour for a ceiling breach on `withdrawal_sweep`. Optionally fold in
   the nil-handler asymmetry noted above.
4. **A stale read cannot lower a risen gist.** Fix R004: resolve the effective stage as
   `max(stageSeen, instance.stage)` and derive both the z lift and the softness from it, with tests
   for a lower-stage read arriving after a settled rise and mid-rise.
5. **Gate and CI coverage holes.** Fix R005 (CI builds the site the way production does, via
   `build:site`), R006 (the mobile shared-client probe becomes a running test, plus a guard that no
   `*.probe.*` is unreachable by its runner), R007 (the app-segment closed set is enforced against
   directories, with a negative probe — and `app/diagnostics/` is placed or admitted), R009
   (observability guard gains `apps/api/cmd` and `apps/blog/src` plus a negative probe), and R010 (the
   preflight also verifies the installed tree matches the lockfile).
6. **web↔mobile `shared/model` seam converges.** Fix R008: one export set and one set of guidance
   across both apps — or promote the seam into `packages/state-machine` — and separately record whether
   web's app-shell control state belongs in an `app/model` machine like mobile's or is deliberately the
   router (likely a change doc rather than a refactor).
