---
gusta-kind: review
---
# REVIEW phase-1-critical-readiness-260629
> st:converted@260629 | scope:all | at:afa53145 | base:ARCH@1

## summary
- Phase 1 Critical Readiness Audit — legacy code review 1 (2026-06-29); 23 findings, 23 adopted into tasks
- Fn = legacy R0nn (F1 = R001); the full report is kept verbatim under notes

## findings
- F1 [o] P1 Quality gates / observability boundary: Phase 1 lint is currently red because the observability boundary allowlist is stale →T015
- F2 [o] P1 CI / quality gates / shared packages: CI does not run the same logical gate surface as the root Phase 1 check →T015
- F3 [o] P2 Mobile frontend architecture: Mobile FSD boundaries are documented but not enforced locally →T015
- F4 [o] P1 Backend persistence / privacy boundary: The per-user persistence contract is not automated before first product tables →T015
- F5 [o] P2 Developer environment / reproducible gates: The local Node toolchain requirement is documented but not executable enough →T015
- F6 [o] P1 Auth session lifecycle: Sign-out during bootstrap is dropped, re-authenticating a session the user signed out of →T014
- F7 [o] P1 Auth session lifecycle: signOut() optimistically clears local state before awaiting the adapter, with no rollback on failure →T014
- F8 [o] P1 Auth adapter / transport: getAccessToken() returns null on expiry without forcing a refresh, sending unauthenticated RPCs →T014
- F9 [o] P1 Backend startup / auth configuration: Partial Supabase configuration crashes the API at boot instead of degrading to auth-disabled →T014
- F10 [o] P2 Mobile observability / feature flags: The mobile diagnostics surface has no enable path and is dead on real device builds →T014
- F11 [o] P2 Observability / feature-flag test seam: Feature-flag memory adapter stores under a different key than it reads, silently dropping overrides →T014
- F12 [o] P2 Mobile observability lifecycle: Mobile vendor effect re-initializes Sentry on prop change without closing the prior client →T014
- F13 [o] P2 Web provider lifecycle: Web auth and observability providers permanently dispose under StrictMode remount (dev), diverging from mobile →T015
- F14 [o] P2 i18n seam (web): The web i18n provider writes the global locale store during render →T014
- F15 [o] P2 Observability / feature flags: Consent gating returns the registry default for all remote flags, disabling future kill-switches for consent-denied users →T014
- F16 [o] P3 Observability / feature flags: Feature-flag env-override names collide across keys differing only by separator →T014
- F17 [o] P2 Cross-platform architecture / `packages/` ownership: Provider glue is duplicated across web and mobile and is already drifting →T015
- F18 [o] P3 Dead code / API surface: Unreferenced platform scaffolding ships without a consumer →T015
- F19 [o] P3 Observability / client-cache guardrails: Telemetry/cache denylists still enumerate deleted MVP domain fields →T015
- F20 [o] P3 Performance (shared `packages/`): Minor hot-path inefficiencies in shared helpers →T015
- F21 [o] P3 Backend auth / config-as-build-time: JWKS cache timing is hardcoded instead of flowing through the values.yaml seam →T015
- F22 [o] P3 Test hygiene: Test teardown runs in the test body instead of failure-safe cleanup →T015
- F23 [o] P3 Conventions (`spec/principle/code-comments.md`): Code comments record plan/ticket numbers and phase labels, violating the comment principle →T015

## notes
- legacy report, verbatim (headings demoted):

### Code Review 01: Phase 1 Critical Readiness Audit

> Read-only code-quality and architecture review. This report records refactor
> opportunities only; implementation belongs in `spec/jobs/`. Write it in English.

#### Scope

Read-only audit of the completed Phase 1 platform foundation before Phase 2 business logic starts.

This report now covers **two passes**, merged:

1. **Readiness/process pass** (R001–R005): repo quality gates, CI parity, frontend boundary enforcement,
   persistence-isolation automation, and toolchain reproducibility.
2. **Runtime-correctness pass** (R006+): a multi-angle finder + verification sweep over `git diff main...HEAD`
   (the hand-written Phase 1 source in `apps/api/internal`, `packages/*/src`, `apps/web/src`, `apps/mobile/src`;
   generated code, native scaffolding, and the retired-MVP deletions excluded). Findings target auth/session
   lifecycle, observability/feature-flag wiring, provider lifecycle under React StrictMode, the i18n seam, plus
   cross-platform duplication, dead code, and comment-convention drift.

The review focused on critical readiness risks in:

- repo quality gates and CI parity;
- web/mobile frontend boundaries;
- shared `packages/*` test/type surfaces where future pure domain logic will land;
- API auth, per-user isolation, and persistence seams;
- observability, i18n, cache/transport, state-machine, and generated-code guardrails;
- auth/session correctness and provider lifecycle across web and mobile;
- web↔mobile code duplication and SSOT/comment conventions.

This report does not implement fixes.

#### Grounding

- Branch/worktree: `develop` at `e4ae2ae`; worktree was clean before this report was created.
- Commands:
  - `rg --files spec apps packages proto .`
  - `pnpm lint` (failed at `lint:observability`; see R001)
  - `pnpm lint:observability` (failed; see R001)
  - `pnpm typecheck` (blocked by local Node 18 at the Astro/blog step; see Verification Notes)
  - `pnpm test:mobile` (passed)
  - `pnpm test:api` (passed, including Docker/Postgres migration)
  - `pnpm test:auth`, `pnpm test:client-cache`, `pnpm test:state-machine`, `pnpm test:observability`
    (blocked by local Node 18 before Vitest startup)
  - `node -v && pnpm -v` (`v18.19.1`, `10.26.0`)
- Docs consulted:
  - `spec/plan/00.overview.md`
  - `spec/ARCHITECTURE.md`
  - `spec/concept.md`
  - `spec/ubiquitous-language.md`
  - `spec/plan/02.quality-gates.md`
  - `spec/plan/04.auth-session.md`
  - `spec/plan/05.data-persistence.md`
  - `spec/plan/13.mobile-app-shell.md`
  - `spec/tech/state-machine.md`
  - `spec/tech/test-harness.md`
  - `spec/tech/i18n.md`
  - `spec/tech/observability-and-flags.md`
- Constraints:
  - Phase 1 should contain seams and platform guardrails, not product/business logic.
  - Findings must be evidence-backed and scoped to implementation jobs, not fixed in this report.
  - The current `00.overview` references the constitution through owning docs rather than a literal "8 invariants"
    section; this audit used `concept.md` sections 9-10 and `ARCHITECTURE.md` section 4 as the active invariant source.
- Runtime-correctness pass (R006+) method:
  - Diff under review: `git diff main...HEAD` on `develop @ e4ae2ae`, scoped to hand-written source only.
  - Ten independent finder angles (line-by-line, removed-behavior, cross-file caller/callee, language pitfalls,
    wrapper/auth correctness, reuse, simplification, efficiency, altitude, conventions), then a fresh gap sweep.
  - Every correctness candidate was put through a verification pass that returned CONFIRMED / PLAUSIBLE / REFUTED
    with a quoted line; only CONFIRMED/PLAUSIBLE findings are recorded below. Refuted candidates and the docs they
    were checked against are listed in Verification Notes.
  - Additional docs consulted: `spec/principle/code-comments.md`, `spec/principle/timeless-documents.md`,
    `spec/tech/config-values.md`.

#### Architecture Baseline

- `spec/` is the SSOT: concept owns product laws and neuroscience guardrails, ubiquitous language owns names, and
  architecture owns placement/dependency rules (`spec/plan/00.overview.md`).
- Frontend is FSD for both web and mobile: six one-way layers, same-layer cross-imports forbidden except the `@x`
  entity public API, and the rule is expected to be enforced by Steiger plus `eslint-plugin-boundaries`
  (`spec/ARCHITECTURE.md:264-273`, `spec/ARCHITECTURE.md:375-386`).
- Shared `packages/*` are the pure cross-app core. Future domain mirrors, deterministic domain logic, cache helpers,
  state machines, i18n, config values, and transport clients will be consumed by both apps.
- Backend is domain-first Go: transport/proto and sqlc rows stay at the edge, behavior owns ports, persistence adapters
  sit under context-specific `pg` packages, and RPC handlers stay thin.
- Per-user isolation is uniform, not feature-by-feature: every persisted row carries user id and every query is scoped
  through an interceptor-injected context value (`spec/ARCHITECTURE.md:406-408`).
- State-machine context carries ids/control metadata only; data stays in Query/Zustand/refs and per-frame rendering
  never flows through React state (`spec/tech/state-machine.md`).
- UI copy goes through the i18n seam and raw user-facing strings are linted (`spec/tech/i18n.md`).
- Observability vendor SDK imports are allowed only at app/platform boundaries and guarded by
  `scripts/check-observability-boundaries.mjs` (`spec/tech/observability-and-flags.md:20-29`).

#### Findings

##### R001 Phase 1 lint is currently red because the observability boundary allowlist is stale

- Priority: P1
- Area: Quality gates / observability boundary
- Status: RESOLVED by job 15
- Evidence:
  - Root lint includes `lint:observability` (`package.json:32-38`).
  - The guard allows the mobile vendor boundary only at `apps/mobile/src/app/observability-provider.tsx`
    (`scripts/check-observability-boundaries.mjs:13-18`).
  - The as-built tech doc also records that old mobile path (`spec/tech/observability-and-flags.md:16-25`).
  - The actual mobile vendor adapter moved under the provider folder and legitimately imports Sentry there:
    `apps/mobile/src/app/providers/observability-provider.tsx:1-4`.
  - `pnpm lint` and `pnpm lint:observability` both fail with:
    `apps/mobile/src/app/providers/observability-provider.tsx: direct @sentry/react-native import is only allowed at the platform/app observability boundary`.
- Why it matters:
  - The main Phase 1 merge gate is not green. That makes every later business-logic branch inherit a known failing
    guard, so new failures will be harder to separate from baseline noise.
  - The failure is not catching a real forbidden feature import; it is path drift between the implementation, the guard,
    and the tech SSOT.
- Recommendation:
  - Update the observability boundary SSOT and guard allowlist to the actual app-provider path, or move the file back
    to the documented boundary. Add a small probe/test for the mobile allowed path so future provider reorganizations
    fail with a targeted message.
- Suggested job split:
  - One small refactor job: reconcile the observability provider path across `spec/tech`, the guard script, and tests,
    then prove `pnpm lint:observability` and root `pnpm lint` pass.

##### R002 CI does not run the same logical gate surface as the root Phase 1 check

- Priority: P1
- Area: CI / quality gates / shared packages
- Status: RESOLVED by job 15
- Evidence:
  - The root full gate composes lint, all package/app typechecks, all package/app tests, web/blog/api builds, API vet,
    API build, and generated freshness (`package.json:32-67`).
  - Root tests include values, `api-client`, `auth`, `client-cache`, `observability`, `state-machine`, `i18n`, `ui`,
    web, mobile, and API (`package.json:52-63`).
  - CI runs web lint/typecheck/test/build (`.github/workflows/ci.yml:20-23`), mobile lint/typecheck only
    (`.github/workflows/ci.yml:35-36`), blog typecheck/build (`.github/workflows/ci.yml:48-49`), API checks
    (`.github/workflows/ci.yml:62-65`), codegen (`.github/workflows/ci.yml:77`), and language lint only
    (`.github/workflows/ci.yml:89`).
  - CI does not run the mobile Jest smoke test even though `apps/mobile/package.json:8-10` exposes it and plan 13 wires
    the smoke test into `pnpm test:mobile` (`spec/plan/13.mobile-app-shell.md:164-166`,
    `spec/plan/13.mobile-app-shell.md:181-182`).
  - CI does not run root-only `lint:observability` or `lint:raw-strings` (`package.json:36-39`), nor the shared package
    test/typecheck matrix from the root scripts.
- Why it matters:
  - Phase 2 pure domain logic is expected to land in `packages/*`. A PR can currently pass CI while breaking package
    tests that are part of `pnpm check` locally.
  - Mobile provider regressions can also pass CI because `test:mobile` is absent from the mobile job.
  - The repo has two definitions of readiness: local `pnpm check` and the narrower GitHub workflow.
- Recommendation:
  - Make CI mirror the root logical gate. Either run `pnpm check` as the authoritative job, or split jobs while still
    covering every root script: shared package typechecks/tests, mobile test, raw-string lint, observability lint,
    language lint, generated freshness, API vet/build/test, and app builds.
- Suggested job split:
  - One CI hardening job: add a reusable gate matrix or explicit CI jobs so a clean CI run means the same thing as
    `pnpm check`.

##### R003 Mobile FSD boundaries are documented but not enforced locally

- Priority: P2
- Area: Mobile frontend architecture
- Status: RESOLVED by job 15
- Evidence:
  - Architecture says FSD applies identically to web and mobile (`spec/ARCHITECTURE.md:264-266`) and the web/mobile
    shape uses the same slice/layer names (`spec/ARCHITECTURE.md:375-386`).
  - The FSD one-way import rule is expected to be enforced by Steiger plus `eslint-plugin-boundaries`
    (`spec/ARCHITECTURE.md:270-273`).
  - Web lint runs `lint:fsd`, `lint:boundaries`, and a boundary probe (`apps/web/package.json:10-14`), with boundary
    rules in `apps/web/eslint.config.js:47-59`.
  - Mobile lint is only `eslint .` (`apps/mobile/package.json:8-10`), and the mobile ESLint config only extends the
    React Native preset (`apps/mobile/.eslintrc.js:1-4`).
- Why it matters:
  - Once mobile slices start appearing, an `entities -> pages`, `features -> app`, or same-layer cross-import can pass
    local root lint. Because feature UI is deferred, this drift may accumulate quietly until Phase 4.
  - Web has an executable FSD safety net, but mobile currently relies on convention.
- Recommendation:
  - Add a mobile FSD/boundaries gate that matches the web rule set where applicable, plus a mobile probe that proves a
    forbidden import fails. If Steiger cannot model the RN skeleton cleanly yet, at least add `eslint-plugin-boundaries`
    for layer direction and public API rules.
- Suggested job split:
  - One mobile architecture-gate job: introduce mobile FSD lint/probe and wire it into root lint and CI.

##### R004 The per-user persistence contract is not automated before first product tables

- Priority: P1
- Area: Backend persistence / privacy boundary
- Status: RESOLVED by job 15
- Evidence:
  - Architecture requires every persisted row to carry user id and every query to be scoped by it
    (`spec/ARCHITECTURE.md:406-408`).
  - The data-persistence plan says product tables need `user_id`, persistence methods require `platform.UserScope`,
    and cross-user queries are disallowed by default (`spec/plan/05.data-persistence.md:113-123`).
  - The helper exists and fails without an authenticated request context (`apps/api/internal/platform/user_scope.go:19-24`).
  - The probe service demonstrates a consumer-owned store interface that requires `platform.UserScope`
    (`apps/api/internal/persistenceprobe/service.go:12-14`), and the pg probe rejects an empty scope
    (`apps/api/internal/persistenceprobe/pg/store.go:25-28`).
  - The current database footprint is intentionally only the platform extension and a `SELECT 1` probe
    (`apps/api/db/migrations/00001_platform_extensions.sql:1-5`,
    `apps/api/db/queries/platform/persistence_probe.sql:1-2`); there is no SQL/migration gate that will reject a future
    product table without `user_id` or a future query that omits a user predicate.
- Why it matters:
  - This is the first real privacy/security boundary the product will need. The current helper is good API shape, but
    the first business migration can still add unscoped tables or queries unless review catches it manually.
  - RLS is explicitly deferred, so the app-level convention needs a stronger guard before product data exists.
- Recommendation:
  - Before the first product table, add an executable persistence isolation guard or test harness: product migrations
    must declare `user_id` unless explicitly platform-owned, sqlc query fixtures should prove user-scoped predicates,
    and repository adapter tests should require `platform.UserScope`.
- Suggested job split:
  - One backend privacy-gate job: add SQL/repository isolation checks and a template test for the first product
    context.

##### R005 The local Node toolchain requirement is documented but not executable enough

- Priority: P2
- Area: Developer environment / reproducible gates
- Status: RESOLVED by job 15
- Evidence:
  - Root requires Node `>=22.13` (`package.json:80-81`), mobile requires Node `>= 22.11.0`
    (`apps/mobile/package.json:56-58`), and README lists Node `>=22.13` (`README.md:26`).
  - CI uses `actions/setup-node` with `node-version: 22` (`.github/workflows/ci.yml:15-18`,
    `.github/workflows/ci.yml:30-33`, `.github/workflows/ci.yml:42-46`, `.github/workflows/ci.yml:71-75`,
    `.github/workflows/ci.yml:83-87`).
  - No `.nvmrc`, `.node-version`, `.tool-versions`, or `mise.toml` was present in the repo root; a local `node -v`
    returned `v18.19.1`.
  - Under Node 18, `pnpm typecheck` reaches the blog/Astro step and fails because Astro requires `>=22.12.0`; Vitest
    package tests fail before startup because `node:util.styleText` is unavailable.
- Why it matters:
  - Phase 1's promise is reproducible local and CI checks. Today, a developer can run the documented gate under an
    unsupported Node and get noisy tool failures rather than a fast, clear toolchain failure.
- Recommendation:
  - Add an executable toolchain pin (`.node-version` or `mise.toml`) and optionally fail fast in setup/check scripts
    when `process.versions.node` is below the declared engine.
- Suggested job split:
  - One DX hardening job: pin Node 22.13+ for local shells and make root scripts fail before running partial gates on
    unsupported runtimes.

##### R006 Sign-out during bootstrap is dropped, re-authenticating a session the user signed out of

- Priority: P1 (security / data isolation)
- Area: Auth session lifecycle
- Status: RESOLVED by job 14
- Evidence:
  - `packages/auth/src/facade.ts:33` — the adapter `onChange` handler begins with
    `if (disposed || !bootstrapped) return`, so every adapter event during the bootstrap window is discarded before
    the `signedOut` case (`facade.ts:36-37`) can run `epoch += 1`.
  - `bootstrapEpoch` is captured at `facade.ts:55` and `shouldApply()` (`facade.ts:57`) is
    `!disposed && bootstrapEpoch === epoch`. A dropped `SIGNED_OUT` never bumps `epoch`, so `shouldApply()` stays
    true when `adapter.bootstrap()` (`facade.ts:144`) resolves with the stored authenticated session.
  - `BOOTSTRAP_DONE` (`facade.ts:145-150`) then drives the machine to `authenticated` (`hasUser` guard,
    `session-machine.ts:72,83`). `locallySignedOut` is also never set, so the `getAccessToken` guard
    (`facade.ts:113`) does not compensate.
- Why it matters:
  - A `SIGNED_OUT` (cross-tab sign-out, server-side revocation, or expiry) that lands while the very first
    `bootstrap()` is in flight is silently lost, and the user is returned to an authenticated state they explicitly
    left. This is the product's first real privacy/isolation boundary.
- Recommendation:
  - During bootstrap, do not blanket-drop adapter events: at minimum advance `epoch` (and set `locallySignedOut`) for
    `signedOut`/`expired` so the resolving bootstrap fails `shouldApply()`, or queue the terminal event and apply it
    after `BOOTSTRAP_DONE`.
- Suggested job split:
  - One auth-correctness job covering R006–R008 in `packages/auth` with regression tests for the bootstrap/sign-out
    race, sign-out failure, and stale-token windows.

##### R007 signOut() optimistically clears local state before awaiting the adapter, with no rollback on failure

- Priority: P1
- Area: Auth session lifecycle
- Status: RESOLVED by job 14
- Evidence:
  - `packages/auth/src/facade.ts:88-94` — `epoch += 1`, `locallySignedOut = true`, `suppressAdapterRefresh = true`,
    and `actor.send({ type: 'SIGN_OUT' })` (machine → `signedOut`, `getAccessToken` → null) all run before
    `await adapter.signOut()` (`facade.ts:93`). There is no `try/catch` and no rollback.
- Why it matters:
  - If `adapter.signOut()` rejects (network/Supabase error), the awaited call throws to the caller while the local UI
    already reports signed-out and the Supabase session may still be live — local state and adapter state diverge with
    no recovery path until the next bootstrap.
- Recommendation:
  - Wrap the adapter call so a rejection restores the prior session state (or retries), and surface the error without
    leaving the machine in a falsely-terminal state.

##### R008 getAccessToken() returns null on expiry without forcing a refresh, sending unauthenticated RPCs

- Priority: P1
- Area: Auth adapter / transport
- Status: RESOLVED by job 14
- Evidence:
  - `packages/auth/src/supabase-adapter.ts:58-62` — `getAccessToken()` calls `client.auth.getSession()` only (never
    `refreshSession()`), then returns null when `toAuthSession()` rejects the session because
    `expiresAt <= Date.now()` (`supabase-adapter.ts:97-101`).
  - A live refresh path exists but is unused here: `refresh()` calls `refreshSession()` (`supabase-adapter.ts:53-57`).
  - The port contract promises the opposite: `auth-adapter.ts:52` documents "refreshing first if the adapter deems it
    stale".
- Why it matters:
  - In the window after `expires_at` but before supabase-js auto-refresh fires, the Connect interceptor receives null
    and the RPC goes out unauthenticated → spurious `Unauthenticated` for a call that should have refreshed first.
- Recommendation:
  - Attempt a refresh when the cached session is expired/near-expiry before returning null, honoring the documented
    adapter contract.

##### R009 Partial Supabase configuration crashes the API at boot instead of degrading to auth-disabled

- Priority: P1
- Area: Backend startup / auth configuration
- Status: RESOLVED by job 14
- Evidence:
  - `apps/api/internal/platform/supabase_auth.go:108` — the degraded-mode early return only fires when
    `supabaseURL == "" && jwtSecret == ""`. With `SUPABASE_JWT_SECRET` set but `SUPABASE_PROJECT_URL`/`SUPABASE_URL`
    unset, the `&&` is false, so it proceeds to `NewSupabaseJWTVerifier` with an empty URL, which returns
    `ErrSupabaseAuthNotConfigured` (`supabase_auth.go:63-64`).
  - `apps/api/cmd/api/main.go:77-78` — `authHandlerOptions` calls `logger.Fatalf` on that error (`os.Exit(1)`),
    rather than taking the intended `!ok` auth-disabled path.
- Why it matters:
  - A common misconfiguration (secret without URL, e.g. local HS256 dev) takes the whole API down at boot instead of
    starting with auth disabled and logging "not configured".
- Recommendation:
  - Treat "any required Supabase field missing" as the unconfigured/degraded case (return `ok=false`, no error), or
    validate the trio together and emit a single clear non-fatal log.

##### R010 The mobile diagnostics surface has no enable path and is dead on real device builds

- Priority: P2
- Area: Mobile observability / feature flags
- Status: RESOLVED by job 14
- Evidence:
  - `apps/mobile/src/app/providers/observability-provider.tsx:89-92` builds the facade with `platformFeatureFlags`
    directly — no `withOverrides(readFeatureFlagOverrides(...))` (web does this at `observability-provider.tsx:83-85`).
    Mobile's only `withOverrides` call is in test fakes (`apps/mobile/src/shared/testing/fakes.ts:43`).
  - The facade gates remote flags behind `consent === 'granted'` (`facade.ts:140`), default `denied` (`facade.ts:58`).
  - `platform.diagnosticsSurface` (`runtime-config.ts:29`) defaults to false (`flags.ts:57-64`) and gates the button
    (`ShellHomeScreen.tsx:17`) and screen (`DiagnosticsScreen.tsx:28,44`).
- Why it matters:
  - On device, the only way to enable diagnostics is remote PostHog returning true _and_ consent granted — there is no
    build-time/env seam — so a shipped surface is effectively unreachable for QA/dev.
- Recommendation:
  - Give mobile the same override seam web has (an env/runtime override layer feeding `withOverrides`), or document
    diagnostics as remote-only by design.

##### R011 Feature-flag memory adapter stores under a different key than it reads, silently dropping overrides

- Priority: P2
- Area: Observability / feature-flag test seam
- Status: RESOLVED by job 14
- Evidence:
  - `packages/observability/src/memory-adapter.ts:68` reads via `featureFlags.get(definition.remoteKey ?? definition.key)`,
    but `memory-adapter.ts:71` writes via `featureFlags.set(key, value)` using the raw argument.
  - The public API takes the natural key (`facade.ts:43`). Setting `'platform.diagnosticsSurface'` stores under that
    string, while reads resolve via the `remoteKey` (`'platform-diagnostics-surface'`) → miss → registry default.
  - The only passing test (`observability.test.ts:89`) happens to pass the `remoteKey` literal, masking the asymmetry.
- Why it matters:
  - Any test/dev tooling that sets a flag by its natural key gets a silent no-op, which will hide real wiring bugs and
    produce misleading green tests as the flag set grows.
- Recommendation:
  - Make set/get use the same key resolution (resolve through the definition on both sides), and update the test to
    set by the natural key.

##### R012 Mobile vendor effect re-initializes Sentry on prop change without closing the prior client

- Priority: P2
- Area: Mobile observability lifecycle
- Status: RESOLVED by job 14
- Evidence:
  - `apps/mobile/src/app/providers/observability-provider.tsx:51` re-runs when `sentryDsn`/`release`/`posthog` change;
    the guard `sameMobileVendorTelemetryOptions` (`:175-180`) only short-circuits when all three are unchanged.
  - On change it calls `setVendorAdapter(createMobileVendorTelemetryAdapter(...))` (`:95-98`) which runs `Sentry.init`
    again (`:108-115`). There is no `Sentry.close()` anywhere in the codebase, and the old PostHog opt-in/opt-out is
    never reverted.
- Why it matters:
  - A runtime change to `release`/`dsn`/`posthog` leaves the prior Sentry client live → duplicate exception/event
    delivery and a leaked SDK instance, plus stale consent on the old client.
- Recommendation:
  - Close/dispose the previous vendor client before re-init, or make vendor configuration immutable for the provider's
    lifetime.

##### R013 Web auth and observability providers permanently dispose under StrictMode remount (dev), diverging from mobile

- Priority: P2 (dev-only behavior; signals a lifecycle anti-pattern)
- Area: Web provider lifecycle
- Status: RESOLVED by job 15
- Evidence:
  - `apps/web/src/app/auth-provider.tsx:19-28` — owned facade is `useMemo([facade])` and disposed in an unmount
    effect. `main.tsx:7` wraps `<App/>` in `<StrictMode>` and the entrypoint passes no `facade`, so the owned branch
    runs. StrictMode's dev mount→cleanup→mount disposes the facade, then reuses the same (now-disposed) memo →
    `getAccessToken()` null, `subscribe()` no-op.
  - `apps/web/src/app/observability-provider.tsx:28,48-52` — the runtime is held in `useRef` (survives remount) and the
    unmount effect disposes `runtimeRef.current.facade`; it is never recreated, so `capture*`/`track` early-return for
    the rest of the dev session.
  - Mobile avoids both by using `useState` and not disposing on unmount.
- Why it matters:
  - In dev, auth and telemetry silently die after the first StrictMode cycle, which is both a DX hazard and evidence
    that the web providers' ownership/dispose model is wrong rather than a one-off bug.
- Recommendation:
  - Adopt the mobile pattern on web (create-once via `useState`, drop dispose-on-unmount for app-lifetime singletons),
    or make `dispose()` idempotent-and-revivable. Fix both providers together as one lifecycle change (altitude).

##### R014 The web i18n provider writes the global locale store during render

- Priority: P2
- Area: i18n seam (web)
- Status: RESOLVED by job 14
- Evidence:
  - `apps/web/src/app/i18n-provider.tsx:14-17` calls `setActiveLocale(override)` in the component body, which
    synchronously notifies `useSyncExternalStore` subscribers (`locale.ts:52-53`; `useActiveLocale` at
    `apps/web/src/shared/i18n/index.ts:15`) mid-render.
  - The mount effect (`i18n-provider.tsx:21-32`) already applies the override, so the render-body write is redundant.
  - The adjacent comment (`i18n-provider.tsx:19-20`) claims negotiation runs "in an effect rather than during render",
    contradicting the code. Mobile does this only in an effect (`apps/mobile/src/app/providers/i18n-provider.tsx:20-22`).
- Why it matters:
  - Render-phase external-store mutation can warn/tear under concurrent/Strict rendering, and the misleading comment
    will mislead future edits.
- Recommendation:
  - Delete the render-body write; rely on the effect. Keep the comment truthful.

##### R015 Consent gating returns the registry default for all remote flags, disabling future kill-switches for consent-denied users

- Priority: P2 (latent)
- Area: Observability / feature flags
- Status: RESOLVED by job 14
- Evidence:
  - `packages/observability/src/facade.ts:140` — `if (snapshot.consent !== 'granted') return flagRegistry.resolve(key)`
    returns the local default without consulting any adapter; consent defaults to `denied` (`facade.ts:58`). Adapter
    values are read only in the `consent === 'granted'` branch.
  - The only defined flag today is `operational` (`flags.ts:57-64`), so no kill-switch is affected yet.
- Why it matters:
  - The moment a `kill-switch`-kind flag is added, it will silently not fire for the (default) consent-denied
    population — exactly the users a kill switch most needs to reach.
- Recommendation:
  - Let kill-switch/operational flags bypass consent gating (consent should gate analytics identity/events, not safety
    flags), while keeping experiment flags consent-gated.

##### R016 Feature-flag env-override names collide across keys differing only by separator

- Priority: P3 (latent)
- Area: Observability / feature flags
- Status: RESOLVED by job 14
- Evidence:
  - `packages/observability/src/flags.ts:76` derives the env var via `replace(/[^a-zA-Z0-9]/g, '_').toUpperCase()`, so
    `a.b`, `a_b`, and `a-b` all map to the same `COSIMOSI_FLAG_A_B`. No collision check exists in
    `readFeatureFlagOverrides` (`flags.ts:69-84`) or `defineFeatureFlagRegistry` (`flags.ts:22-53`).
- Why it matters:
  - As the flag set grows, two keys can share an env override and toggle together — including a future kill-switch.
- Recommendation:
  - Detect duplicate derived env names at registry-definition time (fail fast), or use a reversible encoding.

##### R017 Provider glue is duplicated across web and mobile and is already drifting

- Priority: P2
- Area: Cross-platform architecture / `packages/*` ownership
- Status: RESOLVED by job 15
- Evidence:
  - Near-verbatim copies across `apps/web/src/app/observability-provider.tsx` ↔
    `apps/mobile/src/app/providers/observability-provider.tsx` (delegated telemetry adapter, runtime factory, session
    bridge, `captureContext`/`stringProperty`/`toSentryLevel`); `query-provider.tsx` ↔ mobile `query-provider.tsx`
    (transport assembly, owned-QueryClient lifecycle, cache-scope reset); the Auth React layer
    (`apps/web/src/shared/auth/index.ts` ↔ mobile `auth-provider.tsx`); the `xstate-react` seam
    (`apps/web/src/shared/model/xstate-react.ts` ↔ mobile); `useActiveLocale`
    (`apps/web/src/shared/i18n/index.ts` ↔ mobile `shared/i18n/index.ts`); and fakes
    (`apps/web/src/pages/test/lib/fakes.ts` ↔ `apps/mobile/src/shared/testing/fakes.ts`).
  - Already drifting: `getServerSnapshot` differs (web returns `facade.snapshot`, mobile returns
    `initialSessionSnapshot`); the flag-override env path exists only on web; `createActorContext` is exported only by
    mobile's `xstate-react` seam.
- Why it matters:
  - `ARCHITECTURE.md` §3.5 calls for promote-on-reuse; platform-agnostic glue belongs in
    `@cosimosi/{observability,client-cache,auth,state-machine,i18n}`. As two copies, every fix must be mirrored and the
    copies are demonstrably diverging — the exact failure the shared-core rule exists to prevent.
- Recommendation:
  - Promote the platform-pure glue into the owning packages (e.g. an observability `createRuntime`/session bridge, a
    client-cache provider helper, a `@cosimosi/auth` React layer, a `@cosimosi/state-machine/react` seam, a
    `@cosimosi/i18n` `useActiveLocale`), leaving each app only its genuinely platform-specific vendor wiring.
- Suggested job split:
  - One promote-to-packages refactor job, sequenced so each extraction reconciles the existing web/mobile drift.

##### R018 Unreferenced platform scaffolding ships without a consumer

- Priority: P3
- Area: Dead code / API surface
- Status: RESOLVED by job 15
- Evidence:
  - `apps/api/internal/persistenceprobe/service.go:16` (+ `pg/store.go`, `doc.go`) and `platform.UserScope`
    (`user_scope.go:19-24`) have no non-test production caller; `main.go` opens no DB pool and never wires the probe.
  - `packages/auth/src/auth-interceptor.ts:13` — `createAuthInterceptor` is a pure pass-through to
    `createApiAuthInterceptor`, exported from the barrel but unused (providers use `createApiTransport`).
  - `apps/mobile/src/app/providers/auth-provider.tsx:20` declares/threads an `adapter` prop no caller passes (web has
    none).
  - `apps/web/src/app/query-provider.tsx:35` (and mobile `:43`) — the third operand of `resolvedQueryClient`
    (`?? createClientCacheQueryClient()`) is unreachable given the guard immediately above it.
- Why it matters:
  - Reviewers must reconcile abstractions that nothing exercises; the probe/`UserScope` in particular intersects R004
    (the persistence-isolation guard) — they should be resolved together rather than carried as inert scaffolding.
- Recommendation:
  - Either exercise the probe/`UserScope` via a smoke path (and build R004's guard on it) or consciously defer them
    with a note; drop the pass-through interceptor, the unused `adapter` prop, and the dead operand.

##### R019 Telemetry/cache denylists still enumerate deleted MVP domain fields

- Priority: P3
- Area: Observability / client-cache guardrails
- Status: RESOLVED by job 15
- Evidence:
  - `packages/observability/src/safe-properties.ts:5` lists ~27 MVP domain field names (e.g. `diaryText`,
    `generatedMemoryContent`, `rawEmbedding`) that no current Phase 1 type produces.
  - `packages/client-cache/src/render-state.ts:1` blocks `coordinatesBuffer`/`derivedBrightness`/`frameCoordinates` —
    deleted MVP star-field buffers.
- Why it matters:
  - These denylists guard against fields no type can emit, so they are speculative config tied to a domain that no
    longer exists, and will confuse readers reconciling them against the current model.
- Recommendation:
  - Keep the generic secret/ArrayBuffer guards; re-introduce domain-specific keys with the feature that introduces
    those fields.

##### R020 Minor hot-path inefficiencies in shared helpers

- Priority: P3
- Area: Performance (shared `packages/*`)
- Status: RESOLVED by job 15
- Evidence:
  - `packages/observability/src/facade.ts:138` resolves flags with an O(n) `definitions.find(...)` although
    `defineFeatureFlagRegistry` already builds an O(1) `definitionMap` (`flags.ts`).
  - `packages/ui/src/a11y/use-reduced-motion.ts:14` allocates a fresh `MediaQueryList` via `window.matchMedia(QUERY)`
    on every `getSnapshot` call (called per render). (No infinite-render risk — it returns a boolean.)
- Why it matters:
  - Negligible today, but both are in shared code that every feature will call; cheap to fix now.
- Recommendation:
  - Expose `getDefinition(key)` backed by the existing map; create the `MediaQueryList` once at module scope (SSR-guarded).

##### R021 JWKS cache timing is hardcoded instead of flowing through the values.yaml seam

- Priority: P3
- Area: Backend auth / config-as-build-time
- Status: RESOLVED by job 15
- Evidence:
  - `apps/api/internal/platform/supabase_auth.go:23` — JWKS cache TTL (10 min) and miss-refresh interval (1 min) are
    Go consts. `ARCHITECTURE.md` §4 and plan 11 route numeric tuning through `spec/values.yaml` → `pnpm gen:values`
    (client-cache timings already live there).
- Why it matters:
  - Tuning these requires editing and recompiling Go rather than changing one number in the single config source — the
    drift the values seam exists to prevent.
- Recommendation:
  - Add a `supabase_auth` group to `values.yaml` and read the generated values, or document the exemption in
    `spec/tech/config-values.md` if these are deliberately code-owned.

##### R022 Test teardown runs in the test body instead of failure-safe cleanup

- Priority: P3
- Area: Test hygiene
- Status: RESOLVED by job 15
- Evidence:
  - `apps/web/src/app/query-provider.test.ts:53` disposes the auth facade / observability / queryClient at the end of
    the test body (no `afterEach`/`try-finally`). `createAuthFacade` starts a long-lived XState actor and adapter
    subscription (`facade.ts:24,30,32`).
  - If the assertion at `query-provider.test.ts:52` throws, cleanup is skipped and the actor/subscription leak into the
    worker.
- Why it matters:
  - Leaked actors/subscriptions can cross-contaminate later tests in the same worker, producing flakes that are hard to
    attribute.
- Recommendation:
  - Move disposal into `afterEach`/`try-finally` so it runs on assertion failure.

##### R023 Code comments record plan/ticket numbers and phase labels, violating the comment principle

- Priority: P3
- Area: Conventions (`spec/principle/code-comments.md`)
- Status: RESOLVED by job 15
- Evidence:
  - `spec/principle/code-comments.md` rule: "Never record process or history — no … change/ticket numbers, dated
    notes … Git history and the spec own that." Violations (plan/AC numbers and "Phase 1" labels in code):
    `apps/mobile/src/app/providers/machine-actors-provider.tsx:7`,
    `apps/mobile/src/shared/native/secure-token-storage.ts:8`, `apps/mobile/src/app/navigation/routes.ts:5`,
    `packages/state-machine/src/index.ts:9`, `packages/ui/src/theme/theme-store.ts:8`,
    `apps/web/src/app/i18n-config.ts:16`, `packages/ui/src/base.css:7`, `packages/ui/src/primitives/types.ts:12`.
- Why it matters:
  - The comments go stale and break the timeless-document principle; a reader months later needs no plan-number
    backstory to understand the code.
- Recommendation:
  - Rephrase each to state the timeless rationale (what/why) and drop the `plan/NN`/`Phase 1` references.

#### Cross-Cutting Themes

- The Phase 1 code is mostly seam-oriented and intentionally light on business logic, but several seams are only
  documented or locally wired, not enforced uniformly across local and CI gates.
- The highest-risk drift is between SSOT docs/scripts and as-built paths (`observability-provider`), then between local
  `pnpm check` and CI coverage.
- The backend auth and API tests are stronger than the SQL isolation automation. The `UserScope` shape is good; the
  first product table/query needs an executable guard (R004), and the probe/`UserScope` it would build on is currently
  unwired (R018).
- **Auth/session lifecycle is the densest cluster of real correctness risk** (R006–R009): a sign-out lost during
  bootstrap, no rollback on sign-out failure, and an expired-token window that skips refresh — all in the seam every
  later feature depends on.
- **Web and mobile providers diverge where they should be one implementation** (R013, R017): the same glue is copied,
  the copies already differ, and the two platforms have made opposite (and partly wrong) lifecycle choices. Promoting
  the platform-pure glue into `packages/*` fixes the duplication and the StrictMode lifecycle bug at the right altitude.
- **Feature-flag plumbing has three latent footguns** (R010, R011, R015, R016): a key-resolution asymmetry, a
  consent gate that will swallow kill-switches, an env-name collision, and a mobile surface with no enable path — none
  user-visible yet, all cheap to fix before the flag set grows.

#### Questions / Tradeoffs

- Should CI run a single root `pnpm check`, or should it stay split for speed with an explicit matrix that exactly
  mirrors the root scripts?
- Should mobile adopt the same Steiger setup as web immediately, or start with `eslint-plugin-boundaries` only until
  product slices exist?
- For persistence isolation, should the first guard be SQL text lint, migration metadata, repository test templates, or
  a stricter app-layer interface pattern? A small combination is likely better than one broad regex.
- Should Node be pinned to the exact minimum (`22.13.x`) or the current active Node 22 LTS patch in a tool-version file?
- For provider lifetime objects (auth facade, observability runtime), is the intended model "create once, never
  dispose for app lifetime" (the mobile choice) or "owned + disposed"? The two apps currently disagree (R013); one
  contract should win and move into the shared package.
- Should consent gate _all_ remote flags, or only analytics/experiment flags while safety (kill-switch/operational)
  flags bypass it (R015)? This decision also shapes the mobile override seam (R010).
- Is the persistence probe / `UserScope` (R018) meant to stay as a pinned convention until the first product table, or
  should it be exercised by a smoke path now so R004's isolation guard has something to build on?

#### Verification Notes

- `git status --short` was clean before the report was scaffolded.
- `pnpm lint`: FAIL. Web lint, mobile lint, and API fmt ran before root lint failed at `lint:observability` due R001.
- `pnpm lint:observability`: FAIL for the stale mobile provider allowlist described in R001.
- `pnpm typecheck`: BLOCKED by local Node `v18.19.1`; earlier TypeScript steps reached web/mobile, then blog/Astro
  rejected Node 18.
- `pnpm test:mobile`: PASS. Jest ran 2 suites / 4 tests, including the app-shell smoke test.
- `pnpm test:api`: PASS. `scripts/go-check.mjs test` applied the platform migration in Docker/Postgres and `go test`
  passed for API packages.
- `pnpm test:auth`, `pnpm test:client-cache`, `pnpm test:state-machine`, `pnpm test:observability`: BLOCKED by local
  Node `v18.19.1`; Vitest/Rolldown failed before startup because `node:util.styleText` is unavailable.
- Full `pnpm check` was not run because root lint is already red and the local Node runtime is below the declared repo
  engine.
- Runtime-correctness pass (R006+) is static + verification-based (read + reason over the diff and enclosing
  functions); it did not execute the affected code paths. Each recorded finding quotes the triggering line(s).
- Candidates raised but **REFUTED** during verification (recorded so they are not re-raised):
  - Panic-recovery losing the request id (interceptor order): refuted — `requestIDMiddleware` runs at the HTTP layer
    before any Connect interceptor and injects the canonical id into the header
    (`apps/api/internal/platform/handler.go`, `interceptors.go`).
  - CORS `append` aliasing a shared backing array: refuted — `connectcors.AllowedHeaders()/ExposedHeaders()` return
    fresh composite literals (`cap == len`), so `append` always reallocates.
  - `facade.getAccessToken()` returning a stale token from machine context: refuted — the machine context holds no
    token; the facade delegates live to the adapter (`packages/auth/src/facade.ts`). The real stale-token risk is the
    adapter (R008).
  - `use-reduced-motion` causing an infinite re-render: refuted — `getSnapshot` returns a boolean, not a fresh object
    (`packages/ui/src/a11y/use-reduced-motion.ts`); only the minor per-call allocation remains (R020).

#### Candidate Jobs

1. Repair the observability boundary guard and tech doc path drift so root `pnpm lint` is green again.
2. Make GitHub CI cover the same logical gate surface as root `pnpm check`, including shared package tests/typechecks
   and the mobile smoke test.
3. Add mobile FSD boundary enforcement and a deliberate forbidden-import probe.
4. Add a backend persistence isolation guard for product migrations, sqlc queries, and repository adapter tests before
   the first business table lands (resolve together with R018's unwired probe/`UserScope`).
5. Add an executable Node 22.13+ toolchain pin and fail-fast runtime check for local gates.
6. **Auth/session correctness** (R006–R008): fix the bootstrap/sign-out race, add rollback on sign-out failure, and
   refresh expired tokens in the adapter — with regression tests for each window.
7. **Backend startup hardening** (R009): treat partial Supabase config as degraded (non-fatal) rather than a boot
   crash.
8. **Promote duplicated provider glue into `packages/*`** (R013, R017): extract the platform-pure observability /
   client-cache / auth-React / xstate-react / i18n glue, reconciling the existing web↔mobile drift, and adopt one
   correct provider lifecycle (fixing the StrictMode dispose bug).
9. **Feature-flag plumbing fixes** (R010, R011, R015, R016): align set/get key resolution, add a mobile override seam,
   let safety flags bypass consent gating, and detect env-name collisions at definition time.
10. **Web i18n render purity** (R014): drop the render-phase store write and correct the comment.
11. **Cleanup sweep** (R018–R022): remove dead scaffolding/exports/operands, prune MVP-era denylists, apply the O(1)
    flag lookup and module-scope `MediaQueryList`, move JWKS timing into `values.yaml`, and make test teardown
    failure-safe.
12. **Comment-convention pass** (R023): rephrase the plan/ticket/phase-number comments to timeless rationale.
