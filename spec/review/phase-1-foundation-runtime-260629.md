---
gusta-kind: review
---
# REVIEW phase-1-foundation-runtime-260629
> st:converted@260629 | scope:all | at:837072ad | base:ARCH@1

## summary
- Phase 1 Foundation Runtime and Gate Audit — legacy code review 2 (2026-06-29); 26 findings, 18 adopted into tasks, 8 closed without a task ([x])
- Fn = legacy R0nn (F1 = R001); the full report is kept verbatim under notes

## findings
- F1 [o] P2 Auth provider lifecycle (web): The owned auth facade is created in a render-phase initializer and never disposed (StrictMode orphan) →T016
- F2 [o] P2 Backend per-user isolation guard (the R004 deliverable): The persistence-isolation migration guard fails open on tables with trailing options →T016
- F3 [o] P2 Quality gates / FSD enforcement (web): The web FSD boundary probe is dead code — no gate or CI ever runs it →T016
- F4 [o] P2 Codegen / quality gates: `gen:values` emits gofmt-dirty Go for any group mixing a scalar with an array/map (latent gate deadlock) →T016
- F5 [o] P2 Design-system accessibility / cross-platform parity: Native Toast hardcodes `accessibilityRole="alert"` for every variant, diverging from web's per-variant roles →T016
- F6 [x] P3 Observability lifecycle (mobile): The mobile observability vendor adapter is not disposed on unmount ← declined in the review: dormant until mobile telemetry vendors are wired (still unwired)
- F7 [x] P3 Observability / cross-platform lifecycle: Web observability vendor lifecycle diverges from mobile (one-shot, never disposed) — by design but undocumented ← declined in the review: one-shot init is intentional (build-time env config, singleton SDKs); the comment was optional
- F8 [x] P3 Observability lifecycle (mobile): The mobile vendor-config effect has dormant ordering footguns ← declined in the review: dormant until mobile telemetry vendors are wired (still unwired)
- F9 [o] P3 Auth test seam / comment hygiene: `FakeAuthAdapter`'s comment claims it "mirrors" the real adapter, which it does not →T016
- F10 [o] P3 Auth React seam: Dead `?? initialSessionSnapshot` operand in the auth `getServerSnapshot` →T016
- F11 [x] P3 Cross-platform consistency / FSD: Auth hook re-export surface drifts between web and mobile ← declined in the review: cosmetic, no runtime impact; align opportunistically
- F12 [o] P3 Backend per-user isolation guard: The persistence-isolation query guard mis-splits dollar-quoted bodies (false-fail) →T016
- F13 [o] P3 Quality gates / convention: The observability boundary guard reads `process.cwd()` instead of the shared `repoRoot` helper →T016
- F14 [o] P3 Backend hygiene: Go parameter `values` shadows the imported `values` package →T016
- F15 [x] P3 Backend config seam: The JWKS miss-refresh interval is not injectable like its sibling cache TTL ← declined in the review: both values already flow from values.yaml; defer until the seam is needed
- F16 [o] P3 Backend scaffolding / persistence: The persistence-probe / `UserScope` Go stack remains inert (the R018 deferral is still open) →T016
- F17 [o] P3 State-machine test / comment hygiene: The context-rule test comment overstates the compile-time guard →T016
- F18 [x] P3 Client-cache public API surface: `assertClientCacheData` is exported with no external consumer ← declined in the review: plan 06 facade surface for tests and future composition; revisit when a slice writes the cache directly
- F19 [o] P3 Client-cache clarity: `mergeDefaultOptions` has a dead `base.mutations` branch and a redundant spread →T016
- F20 [o] P3 Comment hygiene (`spec/principle/code-comments.md`): Acceptance-criteria IDs survive in test `describe` strings and a couple of comments →T016
- F21 [x] P3 Design-system config seam / cross-platform parity: The native skeleton pulse duration is off the token seam and diverges from web ← declined in the review: a design-system tuning decision (a new duration token), not a one-off defect
- F22 [o] P3 Design-system guard coverage: The contrast guard omits shipped text/surface pairs →T016
- F23 [o] P3 Design-system seam reach (mobile app layer): Mobile screens hardcode spacing/typography instead of a token bridge →T038
- F24 [o] P3 Web app-shell hygiene: The `/test` route is unguarded and the test fakes are co-located in the production page barrel →T019
- F25 [o] P3 i18n seam / cross-platform: The i18n negotiation precedence drifts between web and mobile →T093
- F26 [x] P3 Naming hygiene: A roadmap phase is baked into a public symbol name ← declined in the review: cosmetic; a temporary-harness-internal identifier

## notes
- legacy report, verbatim (headings demoted):

### Code Review 02: Phase 1 Foundation Runtime and Gate Audit

> Read-only code-quality and architecture review. This report records refactor
> opportunities only; implementation belongs in `spec/jobs/`. Write it in English.

#### Scope

A full, fresh read-only sweep of the **completed Phase 1 platform foundation** — re-reviewed from scratch after
code-review 01's 23 findings were resolved by jobs 14 and 15. Two passes, merged:

1. **Readiness / process pass** — the gates were _executed_, not just read: toolchain parity, the full `pnpm check`
   surface (lint, typecheck, tests incl. Docker/Postgres + mobile Jest, builds, generated-freshness), CI parity, and
   enforcement-vs-documentation for every executable guard.
2. **Runtime-correctness pass** — a multi-angle adversarial sweep over the hand-written Phase 1 source
   (`apps/api/internal`, `apps/web/src`, `apps/mobile/src`, `packages/*/src`, `scripts/*.mjs`, `proto/*`), then an
   independent verification pass that stamped every candidate CONFIRMED / PLAUSIBLE / REFUTED with a quoted line. The
   MVP deletion (71k lines), generated code, and native scaffolding are out of scope.

Because review 01's findings were resolved by a single large refactor (commit `afa5314`, ~2.2k lines: the auth/session
rewrite **and** the promote-to-packages relocation), this review weighs that refactor heavily — its job was both to
confirm the 23 fixes landed correctly and to hunt regressions the relocation introduced.

This report does not implement fixes.

#### Grounding

- Branch/worktree: `develop` at `492676e`; `main` is the merge-base `2bef6c0` (Phase 1 = the 26-commit delta). Worktree
  was clean apart from the untracked `spec/PRD.md` and this report.
- Commands (Pass A — all executed):
  - `pnpm install --frozen-lockfile` (PASS — lockfile in sync; see Verification Notes for why this was necessary)
  - `pnpm lint` (PASS), `pnpm typecheck` (PASS), `pnpm test` (PASS, incl. `test:api` Docker/Postgres migration +
    `test:mobile` Jest), `pnpm build:web` / `build:blog` (PASS), `pnpm vet:api` / `build:api` (PASS), `pnpm check:gen`
    (PASS) ⇒ `pnpm check` is **green**.
  - `node -v` (`v25.2.1`), `pnpm -v` (`10.26.0`); `.node-version` = `22.22.1`; `engines.node` = `>=22.13`.
- Pass B method: seven independent finder agents (each applying the ten lenses below) over the hand-written source,
  producing 32 raw candidates; de-duplicated to 29; each then put through an **adversarial verification pass** (one
  skeptic per candidate, re-tracing the cited code, instructed to refute). Result: 19 CONFIRMED, 9 PLAUSIBLE, 1
  REFUTED. Only CONFIRMED/PLAUSIBLE findings are recorded; the REFUTED candidate and the re-verified review-01 fixes
  are in Verification Notes.
- Docs consulted: `spec/plan/00.overview.md`, `spec/ARCHITECTURE.md` (§2.9 forbidden patterns, §3.1 FSD layering, §3.2
  control-state policy, §3.5 promote-on-reuse + mobile, §4 cross-cutting), `spec/concept.md` §9–§10 (laws +
  must-not-implement), `spec/principle/code-comments.md`, `spec/principle/timeless-documents.md`, `spec/values.yaml`,
  `spec/tech/{observability-and-flags,i18n,state-machine,config-values,test-harness,design-system}.md`,
  `spec/code-review/01.phase-1-critical-readiness-audit.md`, and the resolving jobs (archive `14`, `15`).
- Constraints: Phase 1 holds seams + platform guardrails, not product/business logic. Findings must be evidence-backed
  and scoped to implementation jobs, not fixed here. The constitution is owned by `concept.md` §9–10 and
  `ARCHITECTURE.md` §4 (used as the active invariant source).

#### Architecture Baseline

- `spec/` is the SSOT: concept owns the laws + neuroscience guardrails, ubiquitous-language owns the names,
  ARCHITECTURE owns placement/dependency rules, `00.overview` owns the roadmap.
- **Frontend FSD, identical for web and mobile** (`ARCHITECTURE.md` §3.1): six one-way layers
  `app → pages → widgets → features → entities → shared`; same-layer cross-import forbidden except the `entities` `@x`
  public API; one `index.ts` per slice; enforced by `steiger` + `eslint-plugin-boundaries`.
- **Promote-on-reuse** (§3.5): platform-pure glue lives in `packages/*` (auth/observability/client-cache/state-machine/
  i18n/config/api-client); each app keeps only its genuinely platform-specific wiring. `*.native.tsx` siblings exist
  only where a primitive truly differs.
- **Control-state in XState, data in stores** (§3.2): machine context carries ids/control metadata only; collections/
  buffers live in Query/Zustand/refs; per-frame reads via `getSnapshot()`, never React state.
- **Backend domain-first Go** (§2): sqlc rows and proto types are infra, mapped at the edge; interfaces declared
  consumer-side; thin RPC handlers; **per-user isolation uniform** — every persisted row carries `user_id` and every
  query is scoped via an interceptor-injected context value (§4); the root lint gate scans migrations/queries for it.
- **Config is build-time and generated** (§4): tuning scalars flow `values.yaml` → `pnpm gen:values` → TS/Go consts;
  never hardcoded.
- **Seams are linted**: observability vendor imports only at the platform boundary; raw user-facing strings go through
  the i18n seam; comments and docs are timeless (no process/history/ticket numbers).

#### Findings

> 19 CONFIRMED + 9 PLAUSIBLE, none higher than P2. The gate is green and every review-01 finding re-verified as
> resolved, so the remaining work is latent guard holes, a dev-only lifecycle drift, small cross-platform divergences,
> and hygiene — not live correctness or security bugs.

##### Disposition — fix vs. defer

Each finding is cross-checked against its owning plan and marked **fix** (a confirmed defect) or **defer** (an
intentional future seam working as designed, or a cosmetic/design decision). Only the **fix** set is scheduled into a
refactor job; the **defer** set is recorded so it is not re-raised, and is revisited at the named trigger.

**Fix — confirmed defects:** R001, R002, R003, R004, R005 (P2); R009, R010, R012, R013, R014, R017, R019, R020, R022 (P3).

**Defer — intentional future seams / decisions** (no job):

- **R016** — the persistence probe / `UserScope` is [plan 05](../plan/05.data-persistence.md)'s non-product
  boundary-pinning example, built so future product tables are safe to add; revisit with the first product aggregate
  (together with R002).
- **R018** — `assertClientCacheData` is part of the cache facade that [plan 06](../plan/06.client-data-cache.md) exposes
  for "tests and future provider composition"; revisit when a feature slice writes the cache directly.
- **R024** — [plan 12](../plan/12.test-harness.md) states `/test` "may exist in production builds while harmless" and
  that gating is a later deployment concern; the fakes tree-shake out of `dist`. Revisit at deployment hardening.
- **R025** — the web persisted-locale slot is a forward-looking seam for a future language switcher; neither platform
  ships one yet. Add the matching mobile native seam when a switcher lands.
- **R007** — [plan 10](../plan/10.observability-and-flags.md) mandates StrictMode-stable providers; web config is
  build-time-static and the vendor SDKs are singletons, so one-shot init with no dispose is intentional (a clarifying
  comment is the only optional follow-up).
- **R006, R008** — plan 10's mobile vendor path (injected DSN / PostHog client) is not wired in production yet; these
  only bite once it is. Revisit when mobile telemetry vendors are wired.
- **R015** — the JWKS miss-refresh interval is a per-instance tuning/test seam; both values already flow from
  `values.yaml`. Defer until the seam is needed.
- **R011** — the auth re-export barrel asymmetry is cosmetic (no runtime impact); align opportunistically.
- **R021, R023** — the skeleton pulse duration and mobile screen spacing are design-system tuning/convention decisions
  (a new duration token / a `@cosimosi/ui` bridge re-export), not one-off defects.
- **R026** — `PHASE_ONE_TEST_CAPABILITIES` is a temporary-harness-internal identifier; cosmetic.

##### R001 The owned auth facade is created in a render-phase initializer and never disposed (StrictMode orphan)

- Priority: P2
- Area: Auth provider lifecycle (web)
- Evidence:
  - `packages/auth/src/react.ts:15` — `const [ownedFacade] = useState<AuthFacade | null>(() => (facade ? null : (createFacade?.() ?? null)))`.
  - `createAuthFacade` has body side effects: it starts an XState actor (`facade.ts:30`) and registers a live Supabase
    `onAuthStateChange` subscription + autorefresh client; the only teardown is `dispose()` / `adapterUnsubscribe`.
  - `AuthProvider` has **no `useEffect` cleanup** calling `facade.dispose()`; a repo-wide grep finds `dispose()` invoked
    only from tests/fakes, never from a production component. Web mounts under `<StrictMode>` (`apps/web/src/main.tsx:7`)
    and passes no facade, so the owned branch runs.
- Why it matters:
  - Creating a stateful resource inside a `useState` lazy initializer is the impure-initializer anti-pattern: React's
    dev StrictMode double-invokes the initializer, so a **second facade is created and discarded with a live, orphaned
    actor + subscription + refresh timer** — and on unmount the retained facade is never torn down either. This is
    code-review 01's R013 lifecycle class resurfacing in the promoted seam, in the security-critical auth path.
- Recommendation:
  - Create-and-dispose the owned facade in a `useEffect` (or hold it in a ref and dispose it in the effect cleanup), so
    the StrictMode-orphaned facade and the unmounted facade are both torn down. Make `dispose()` idempotent.
- Suggested job split: part of a provider-lifecycle job (with R006, R007, R008).

##### R002 The persistence-isolation migration guard fails open on tables with trailing options

- Priority: P2
- Area: Backend per-user isolation guard (the R004 deliverable)
- Evidence:
  - `scripts/check-persistence-isolation.mjs:17` — the migration scan is
    `/\bCREATE\s+TABLE\s+…\(([\s\S]*?)\)\s*;/gi`, anchoring the table body's closing paren on `)\s*;`.
  - A statement such as `CREATE TABLE x ( id uuid PRIMARY KEY ) TABLESPACE fast;` (closing paren followed by
    ` TABLESPACE fast;`, not `\s*;`) **matches nothing**, so the table is silently skipped and its missing `user_id`
    is never flagged. Trailing options (`TABLESPACE`, `INHERITS`, `USING …`) evade the guard.
- Why it matters:
  - Per-user isolation is the product's first privacy boundary, and this is the executable guard that is supposed to
    enforce it. It fails _open_: a future product table can omit `user_id` and still pass. Latent today (migrations
    contain only `CREATE EXTENSION`), but it must be airtight before the first product table lands.
- Recommendation:
  - Match the full statement rather than anchoring the body on `)\s*;` (e.g. allow `[^;]*;` after the closing paren),
    or split into statements and test each `CREATE TABLE`. Add a probe asserting an unscoped table with trailing
    options fails.
- Suggested job split: part of a guard-hardening job (with R003, R004, R012, R013).

##### R003 The web FSD boundary probe is dead code — no gate or CI ever runs it

- Priority: P2
- Area: Quality gates / FSD enforcement (web)
- Evidence:
  - `apps/web/package.json:10` — `"lint": "pnpm run lint:ox && pnpm run lint:fsd && pnpm run lint:boundaries"` (no probe).
  - `apps/web/package.json:14` — `"lint:boundaries:probe": "node ../../scripts/probe-web-boundary.mjs"` is referenced
    _nowhere else_ in the repo.
  - Mobile, by contrast, runs its probe: `apps/mobile/package.json:8` — `"lint": "eslint . && pnpm run lint:boundaries:probe"`.
  - CI (`ci.yml:20` `pnpm check`) → root `lint:web` → web `lint` chains ox/fsd/boundaries but never the probe.
- Why it matters:
  - `probe-web-boundary.mjs` is the negative control that proves the FSD rule actually rejects a forbidden
    `entities → pages` import (code-review 01's R003 intent). On web it is disconnected: disabling or misconfiguring
    `boundaries/dependencies` in `apps/web/eslint.config.js` would still pass green. The real eslint rule does run, so
    boundaries are enforced today — but the guard-of-the-guard is theater on web.
- Recommendation:
  - Add `&& pnpm run lint:boundaries:probe` to web's `lint` script, mirroring mobile.
- Suggested job split: part of the guard-hardening job (with R002, R004, R012, R013).

##### R004 `gen:values` emits gofmt-dirty Go for any group mixing a scalar with an array/map (latent gate deadlock)

- Priority: P2
- Area: Codegen / quality gates
- Evidence:
  - `scripts/gen-values.mjs:235` — `return parts.join('\n')` joins the generated Go `const (…)` block and `var (…)`
    block with a single newline.
  - `gofmt` inserts a blank line on a `const`→`var` declaration-kind change, so a group that produces both blocks is
    gofmt-dirty: `pnpm check:gen` (regenerate + byte-diff) demands the blank-line-free output, while `pnpm lint:api`
    (`gofmt -l`) demands the blank line — **the two gates become mutually unsatisfiable**.
  - Latent: the live `values.yaml` has no group mixing a scalar with an array/map. `scripts/gen-values.test.mjs:25-54`
    exercises a mixed shape but never runs gofmt, giving false confidence.
- Why it matters:
  - The first time anyone adds a numeric array or scalar map alongside a scalar in an existing group, two green gates
    deadlock and the build cannot pass — a confusing failure far from its cause.
- Recommendation:
  - Separate Go declaration blocks with a blank line (join with `\n\n` on a declaration-kind change, or run the
    rendered Go through `gofmt` before writing), and add a gofmt assertion to `gen-values.test.mjs`.
- Suggested job split: part of the guard-hardening job (with R002, R003, R012, R013).

##### R005 Native Toast hardcodes `accessibilityRole="alert"` for every variant, diverging from web's per-variant roles

- Priority: P2
- Area: Design-system accessibility / cross-platform parity
- Evidence:
  - `packages/ui/src/primitives/toast.native.tsx:30` — `accessibilityRole="alert"` (static, all variants).
  - Web `packages/ui/src/primitives/toast.tsx:8-13` —
    `const ROLE: Record<ToastVariant, 'status' | 'alert'> = { info: 'status', success: 'status', warning: 'alert', danger: 'alert' }`,
    and `primitives/types.ts` promises the two platforms stay API-compatible.
  - The per-variant `accessibilityLiveRegion`/`aria-live` value _is_ computed correctly on both; only the role is static
    on native. Only the web `danger` path is tested (`primitives.test.tsx:151`); no native toast test exists.
- Why it matters:
  - The RN `alert` role carries assertive/announce-on-appear semantics (most pronounced on Android TalkBack), so an
    `info`/`success` toast interrupts the screen reader on native while it is polite on web — an a11y-contract drift in
    a shared primitive that claims parity.
- Recommendation:
  - Derive `accessibilityRole` from a per-variant map mirroring web's `ROLE` (status for info/success, alert for
    warning/danger), and add a native toast test.
- Suggested job split: part of a cross-platform-parity job (with R011, R021, R025).

##### R006 The mobile observability vendor adapter is not disposed on unmount

- Priority: P3
- Area: Observability lifecycle (mobile)
- Evidence:
  - `apps/mobile/src/app/providers/observability-provider.tsx:65-67` — the effect cleanup only sets `cancelled = true`.
  - The sole `dispose()` (which runs `Sentry.close()` + `posthog.optOut()`/`reset()`, lines 153-155) is at line 58,
    inside `replaceVendorAdapter`, gated by the config-change early-return at line 54 — so it never fires on unmount.
- Why it matters:
  - Code-review 01's R012 added dispose-on-reinit but not dispose-on-unmount. Production exposure is essentially nil
    (the provider is the app root, `MobileAppProviders.tsx:62`), so the practical leak is limited to dev fast-refresh /
    host-test remounts re-initializing Sentry without closing the prior client.
- Recommendation:
  - Dispose the live binding in the cleanup too: `return () => { cancelled = true; void vendorBinding.current?.dispose(); vendorBinding.current = null }`.
- Suggested job split: part of the provider-lifecycle job (with R001, R007, R008).

##### R007 Web observability vendor lifecycle diverges from mobile (one-shot, never disposed) — by design but undocumented

- Priority: P3
- Area: Observability / cross-platform lifecycle
- Evidence:
  - `apps/web/src/app/observability-provider.tsx:28` — `const vendorStarted = useRef(false)` gates a one-time init with
    no dispose, diff, or reinit, whereas mobile (`observability-provider.tsx:58`) has a full diff+dispose+reinit keyed
    on props.
- Why it matters:
  - Both consume the same promoted `createObservabilityRuntime` seam, but their vendor lifecycles disagree. The
    asymmetry is defensible — web reads config from build-time-static `import.meta.env` (no runtime config to react to)
    and Sentry/PostHog `init` are non-re-runnable module singletons — but it is undocumented drift that a future reader
    will mistake for an oversight.
- Recommendation:
  - Add a short comment on `WebObservabilityProvider` recording the intentional asymmetry (env-static config +
    non-re-runnable singletons ⇒ one-shot init, no dispose), rather than porting mobile's lifecycle.
- Suggested job split: part of the provider-lifecycle job (with R001, R006).

##### R008 The mobile vendor-config effect has dormant ordering footguns

- Priority: P3
- Area: Observability lifecycle (mobile)
- Evidence (all in `apps/mobile/src/app/providers/observability-provider.tsx`):
  - `:55` — `vendorConfig.current = nextConfig` is recorded _before_ `replaceVendorAdapter` awaits and possibly bails at
    the `if (cancelled) return` (`:59`); a cancelled first run leaves a phantom config so an equal-prop remount
    short-circuits (`:164`) and the vendor is never installed.
  - `:58, :61-62` — `vendorBinding.current` is reassigned only _after_ the `await dispose()`, so a rapid `A→B→A`
    flip-flop can dispose binding A twice (`Sentry.close()`/`posthog.reset()` are not idempotent).
  - `:164` — the equality treats a `release`-only change (and `posthog` _by object identity_) as a full reinit trigger.
- Why it matters:
  - All three are real mechanisms but fully dormant: there is no `<StrictMode>` in `apps/mobile`, and the only
    production mount passes `facade` so the vendor branch (`:51` `if (facade || !runtime) return`) is unreachable; only
    the unit test exercises it. They become live if telemetry props are ever wired.
- Recommendation:
  - Record `vendorConfig.current` only after a successful install; capture the binding into a local before the await
    (or null it before disposing); drop `release` from the reinit equality and compare `posthog` by a stable key.
- Suggested job split: part of the provider-lifecycle job (with R001, R006, R007).

##### R009 `FakeAuthAdapter`'s comment claims it "mirrors" the real adapter, which it does not

- Priority: P3
- Area: Auth test seam / comment hygiene
- Evidence:
  - `packages/auth/src/fake-adapter.ts:77` — `// Mirror real adapter behavior: an expired session exposes no token until …`,
    but the fake's `getAccessToken` returns `null` on expiry while the real `supabase-adapter.ts:70-73` force-refreshes
    and returns a fresh token (the R008 fix).
- Why it matters:
  - The comment is factually false and could mislead a future author into thinking the fake exercises the refresh
    contract. (The masking risk is limited: the real refresh path is directly tested in `supabase-adapter.test.ts:21-52`,
    and the facade merely delegates `getAccessToken`, so no facade test asserts behavior production lacks.)
- Recommendation:
  - Reword the comment to state the fake intentionally omits the inline-refresh and returns `null` on expiry.
- Suggested job split: part of a hygiene/cleanup job.

##### R010 Dead `?? initialSessionSnapshot` operand in the auth `getServerSnapshot`

- Priority: P3
- Area: Auth React seam
- Evidence:
  - `packages/auth/src/react.ts:29` — `useSyncExternalStore(facade.subscribe, () => facade.snapshot, () => facade.snapshot ?? initialSessionSnapshot)`.
  - `AuthFacade.snapshot` is typed `readonly snapshot: SessionSnapshot` (`auth-adapter.ts:63`) and the only impl
    (`facade.ts:73-74`) returns `actor.getSnapshot().context`, always defined (actor started at `facade.ts:30`; context
    defaults to `initialSessionSnapshot`). The `?? initialSessionSnapshot` operand is statically and dynamically
    unreachable.
- Why it matters:
  - It reads as defensive cover for a null case that cannot occur, misleading readers about the snapshot's nullability.
- Recommendation:
  - Drop the dead operand (reuse the same getter for `getServerSnapshot`).
- Suggested job split: part of a hygiene/cleanup job.

##### R011 Auth hook re-export surface drifts between web and mobile

- Priority: P3
- Area: Cross-platform consistency / FSD
- Evidence:
  - `apps/web/src/shared/auth/index.ts:1` — `export { AuthContext, useAuthFacade, useSessionSnapshot } from '@cosimosi/auth/react'`
    (a dedicated `shared/auth` barrel consumed by several web modules).
  - `apps/mobile/src/app/providers/auth-provider.tsx:51` — `export { useAuthFacade, useSessionSnapshot }` co-located in
    the provider module, with no `shared/auth` barrel and omitting `AuthContext`.
- Why it matters:
  - Same `@cosimosi/auth/react` seam, structurally divergent consumption path — undercutting the point of promoting the
    shared seam (`ARCHITECTURE.md` §3.5). No runtime impact; the re-exported `AuthContext` is in fact unused on both.
- Recommendation:
  - Give mobile a parallel `src/shared/auth/index.ts` barrel (or drop the unused `AuthContext` from web's) so the
    consumption path is identical.
- Suggested job split: part of a cross-platform-parity job (with R005, R021, R025).

##### R012 The persistence-isolation query guard mis-splits dollar-quoted bodies (false-fail)

- Priority: P3
- Area: Backend per-user isolation guard
- Evidence:
  - `scripts/check-persistence-isolation.mjs:32` — `for (const statement of source.split(';'))`, with no
    dollar-quote/string awareness; line 34 requires every fragment to contain `user_id`.
  - A non-platform query file with a plpgsql function/trigger (`… AS $$ BEGIN …; … END; $$ …`) shatters on inner
    semicolons, so each fragment spuriously fails.
- Why it matters:
  - Unlike R002 this fails _closed_ (a noisy false-fail, not a bypass), but it makes the guard unusable for any future
    query file containing a function/trigger. Dormant today (only the allow-listed `platform/` query exists).
- Recommendation:
  - Use a dollar-quote/string-aware tokenizer, or enforce `user_id` per `-- name:` sqlc block rather than per
    `;`-fragment.
- Suggested job split: part of the guard-hardening job (with R002, R003, R004, R013).

##### R013 The observability boundary guard reads `process.cwd()` instead of the shared `repoRoot` helper

- Priority: P3
- Area: Quality gates / convention
- Evidence:
  - `scripts/check-observability-boundaries.mjs:4` — `const root = process.cwd()`; the probe loop (`:43`) `readFileSync`s
    hardcoded paths and throws an uncaught `ENOENT` when run from a subdirectory. It is the only `check-*.mjs` that does
    not import `repoRoot` / `section` / `ok` / `fail` from `scripts/lib.mjs`.
- Why it matters:
  - It fails _closed_ (never silently passes a forbidden import) and the canonical `pnpm lint:observability` runs from
    the package root, so impact is brittleness + convention drift only — but it diverges from every sibling guard and
    crashes opaquely if a probe file is renamed/moved.
- Recommendation:
  - Import `{ repoRoot, section, ok, fail }` from `./lib.mjs`, use `repoRoot`, and wrap the probe reads so a missing
    boundary file reports a clear violation.
- Suggested job split: part of the guard-hardening job (with R002, R003, R004, R012).

##### R014 Go parameter `values` shadows the imported `values` package

- Priority: P3
- Area: Backend hygiene
- Evidence:
  - `apps/api/internal/platform/supabase_auth.go:304` — `func firstNonEmpty(values ...string) string {` shadows the
    package `values` imported at line 17 (used at lines 24-25 as `values.SupabaseAuthJwksCacheTtlMs`). It compiles only
    because the 7-line body never references the package.
- Why it matters:
  - A future edit that tries to use a `values.*` constant inside the helper gets a confusing shadow error.
- Recommendation:
  - Rename the parameter (e.g. `candidates ...string`).
- Suggested job split: part of a hygiene/cleanup job.

##### R015 The JWKS miss-refresh interval is not injectable like its sibling cache TTL

- Priority: P3
- Area: Backend config seam
- Evidence:
  - `apps/api/internal/platform/supabase_auth.go:248` — `v.nextMissRefresh = now.Add(defaultSupabaseJWKSMissRefreshInterval)`
    is reachable only via the package-level const, while `JWKSCacheTTL` is a `SupabaseJWTVerifierOptions` field
    (overridable/testable). Both genuinely originate from `spec/values.yaml` (R021 is fixed), so this is an
    injectability asymmetry, not a drift.
- Why it matters:
  - One tuning knob can be overridden per instance (and in tests), its sibling cannot — minor inconsistency in the
    config seam.
- Recommendation:
  - Add a `MissRefreshInterval` field to `SupabaseJWTVerifierOptions` (defaulting to the const) for parity.
- Suggested job split: part of a hygiene/cleanup job, or fold into the persistence decision (R016).

##### R016 The persistence-probe / `UserScope` Go stack remains inert (the R018 deferral is still open)

- Priority: P3
- Area: Backend scaffolding / persistence
- Evidence:
  - `apps/api/cmd/api/main.go:33` opens no DB pool; a non-test grep shows `internal/platform/db`, `db/gen`,
    `persistenceprobe.NewService`, `pg.NewStore`, `platform.NewUserScope`, `UserScopeFromContext`, and `PingDatabase`
    have **zero** production callers.
- Why it matters:
  - The entire repository-boundary stack that models the `user_id`-scoping discipline is never exercised at runtime.
    This is code-review 01's R018, which job 15 (T011) consciously kept as the worked example for the future R004
    guard — a documented deferral, not a regression. It is noted here only because it intersects R002: the guard
    (R002) and the discipline it enforces (R016) should be hardened/wired together.
- Recommendation:
  - Either wire `UserScope` into a live smoke path now (so R002's guard has a real consumer to validate against) or
    keep it deferred with the existing note. A decision, not necessarily code.
- Suggested job split: decide alongside the guard-hardening job (R002).

##### R017 The context-rule test comment overstates the compile-time guard

- Priority: P3
- Area: State-machine test / comment hygiene
- Evidence:
  - `packages/state-machine/src/context-rule.test.ts:53` — `// adding a Float32Array / collection / transport object would fail tsc here.`
    The `it()` body (lines 54-69) constructs only valid snapshots and asserts `.status`; there is no `@ts-expect-error`
    or negative type test. The real enforcement is the closed `AsyncCommandSnapshot`/`PanelSnapshot` interfaces, which
    trip `tsc` only when a _new required field_ is added — an optional or widened field (the actual "smuggle data in"
    vector) compiles fine.
- Why it matters:
  - The comment promises a compile-time guard the test does not exercise, which will mislead a future author into
    trusting it.
- Recommendation:
  - Add real negative type tests (`@ts-expect-error` on a `Float32Array`/extra field), or soften the comment to what is
    actually guaranteed.
- Suggested job split: part of a hygiene/cleanup job.

##### R018 `assertClientCacheData` is exported with no external consumer

- Priority: P3
- Area: Client-cache public API surface
- Evidence:
  - `packages/client-cache/src/index.ts:37` — `export { assertClientCacheData } …`; a repo-wide grep finds no importer
    outside the package (only internal `optimistic.ts:82`, `test-helpers.ts:55`, and the package test).
- Why it matters:
  - Dormant-but-defensible public surface (a guard plausibly reserved for future direct-cache-write slices), the same
    family as review 01's R018 cleanup. Not a defect; reviewers must reconcile an export nothing exercises.
- Recommendation:
  - Drop the public re-export until a feature slice needs it, or mark it as intentional future API with a one-line note.
- Suggested job split: part of a hygiene/cleanup job.

##### R019 `mergeDefaultOptions` has a dead `base.mutations` branch and a redundant spread

- Priority: P3
- Area: Client-cache clarity
- Evidence:
  - `packages/client-cache/src/defaults.ts:44` — `const mutations = overrides.mutations || base.mutations ? { ...base.mutations, ...overrides.mutations } : undefined`.
    `createClientCacheDefaultOptions` only ever sets `queries`, so `base.mutations` is structurally always `undefined`
    (dead operand + dead spread); the `...overrides` spread on line 47 of `queries`/`mutations` is re-overwritten by the
    explicit keys below.
- Why it matters:
  - Output is correct; the dead branches obscure the deep-merge intent.
- Recommendation:
  - Simplify to `const mutations = overrides.mutations ? { ...overrides.mutations } : undefined` and drop the redundant
    spread.
- Suggested job split: part of a hygiene/cleanup job.

##### R020 Acceptance-criteria IDs survive in test `describe` strings and a couple of comments

- Priority: P3
- Area: Comment hygiene (`spec/principle/code-comments.md`)
- Evidence:
  - `packages/ui/src/tokens.test.ts:30` `describe('one token source (A1)', …)` and `:24` `'(A5)'`;
    `packages/ui/src/theme/theme.test.ts:7` `'(A7)'`; `packages/ui/src/guards.test.ts:24` `'(A2/A4/A7)'`;
    `packages/ui/src/primitives/skeleton.tsx:14` comment `'(A6)'`; `apps/mobile/src/app/App.test.tsx:43` `// A7:`.
  - `A1`–`A7` are acceptance-criteria IDs from the design-system / app-shell job specs — exactly the "ticket numbers"
    the principle forbids. Code-review 01's R023 cleaned source comments but did not reach test files.
- Why it matters:
  - The tags read correctly only to someone with the plan's AC list open; they go stale as the spec moves on.
- Recommendation:
  - Strip the `(A#)` / `A#:` tags, keeping the descriptive prose (`describe('one token source')`).
- Suggested job split: part of a hygiene/cleanup job.

##### R021 The native skeleton pulse duration is off the token seam and diverges from web

- Priority: P3
- Area: Design-system config seam / cross-platform parity
- Evidence:
  - `packages/ui/src/primitives/skeleton.native.tsx:28` — `Animated.timing(opacity, { … duration: 700, … })` (a
    700+700ms round trip) hardcodes a value present in no token, while web uses Tailwind `animate-pulse` (~2s,
    `skeleton.tsx:18`). `tokens.ts` declares only transition durations (120/200/320ms) and `native-styles.ts` bridges
    color/radius/spacing/fontSize but has no duration bridge.
- Why it matters:
  - The shimmer cadence differs across platforms and the value cannot be tuned from the single token source. Cosmetic,
    but off the config-as-build-time seam.
- Recommendation:
  - Add a skeleton-pulse duration token bridged through `native-styles.ts` and referenced by both platforms.
- Suggested job split: part of a cross-platform-parity job (with R005, R011, R025).

##### R022 The contrast guard omits shipped text/surface pairs

- Priority: P3
- Area: Design-system guard coverage
- Evidence:
  - `packages/ui/src/tokens.test.ts:12-22` `TEXT_PAIRS` has no `text-subtle` pair and no `[text-muted, surface-raised]`,
    yet `badge.tsx:7` renders `bg-surface-raised text-text-muted` and `text-field.tsx:9`/`text-area.tsx:9` render
    `placeholder:text-text-subtle`. The uncovered ratios (8.32/6.97/5.74/7.63) all clear AA today, so this is a coverage
    gap, not a live regression.
- Why it matters:
  - The `tokens.ts` "text pairs are contrast-checked" guarantee does not actually cover combinations the primitives
    ship; a future token tweak could regress an unguarded pair silently.
- Recommendation:
  - Add `[text-muted, surface-raised]`, `[text-subtle, surface]`, `[text-subtle, surface-raised]` to `TEXT_PAIRS`.
- Suggested job split: part of a cross-platform-parity / design-system job.

##### R023 Mobile screens hardcode spacing/typography instead of a token bridge

- Priority: P3
- Area: Design-system seam reach (mobile app layer)
- Evidence:
  - `apps/mobile/src/app/diagnostics/DiagnosticsScreen.tsx:115` `content: { gap: 12, padding: 24 }` (and `:117`
    `fontSize: 22`, `:118` `lineHeight: 20`, `:123` `marginTop: 8`) duplicate token values (`space[6]=24`,
    `space[3]=12`, `space[2]=8`; `fontSize:22` matches no token). This is a **repo-wide app-layer convention** —
    `native-styles.ts`'s `space`/`fontSize` bridge is _not_ re-exported from the `@cosimosi/ui` index, so app screens
    can't reach it; sibling screens (e.g. `ShellHomeScreen.tsx:33-34`) do the same.
- Why it matters:
  - Spacing/type live off the single token source on the mobile app layer. Minor and consistent (not a one-off
    deviation), but it means a token change doesn't propagate to screens.
- Recommendation:
  - Either re-export `space`/`fontSize` from the `@cosimosi/ui` index and migrate the mobile screens, or consciously
    accept the app-layer numeric convention. Do not single out `DiagnosticsScreen`.
- Suggested job split: a design-system decision; fold into the parity job if pursued.

##### R024 The `/test` route is unguarded and the test fakes are co-located in the production page barrel

- Priority: P3
- Area: Web app-shell hygiene
- Evidence:
  - `apps/web/src/app/App.tsx:34` — `const route = normalizeRoutePath(routePath) === '/test' ? 'test' : 'showcase'`,
    with no `import.meta.env.DEV`/flag guard, so the `/test` page ships in the production bundle.
  - `apps/web/src/pages/test/index.ts:2` re-exports `createTestHarnessFakes` from the **same barrel** that production
    `App.tsx:10` imports `TestPage` from; mobile instead keeps fakes in `shared/testing/` (consumed only by
    `App.test.tsx`).
- Why it matters:
  - The headline risk — fakes shipping in production — is **refuted**: a fresh `pnpm build` shows 0 occurrences of
    `FakeAuthAdapter`/`createTestHarnessFakes` in `dist` (Vite/Rolldown tree-shakes them, since only `App.test.tsx`
    consumes them). What remains is hygiene: an unguarded diagnostic route and a barrel that co-locates test fakes with
    production exports (a drift from mobile's layout).
- Recommendation:
  - Gate the `/test` route behind `import.meta.env.DEV`, and move `createTestHarnessFakes` to a test-only module
    mirroring mobile's `shared/testing/`.
- Suggested job split: part of a hygiene/cleanup job.

##### R025 The i18n negotiation precedence drifts between web and mobile

- Priority: P3
- Area: i18n seam / cross-platform
- Evidence:
  - Web `apps/web/src/app/i18n-config.ts:19` — `resolveLocale([stored, ...languages])` (precedence
    stored → browser → default; `WEB_LOCALE_STORAGE_KEY = 'cosimosi.locale'`, comment "a future language switcher writes
    here").
  - Mobile `apps/mobile/src/app/providers/i18n-provider.tsx:21` — `setActiveLocale(override ?? resolveLocale([deviceLocale ?? readDeviceLocale()]))`;
    no persisted-choice slot.
- Why it matters:
  - A user's explicit language choice would persist on web but not mobile. Zero behavioral impact today (nothing writes
    the storage key and neither platform has a switcher), so it is a latent forward-looking divergence in shell glue.
- Recommendation:
  - When a language switcher lands, add a matching persisted-locale native seam to the mobile precedence chain; until
    then, treat the web storage slot as a documented forward-looking seam.
- Suggested job split: part of a cross-platform-parity job (with R005, R011, R021), or defer with R025 noted.

##### R026 A roadmap phase is baked into a public symbol name

- Priority: P3
- Area: Naming hygiene
- Evidence:
  - `apps/web/src/pages/test/lib/platform-panels.ts:13` — `export const PHASE_ONE_TEST_CAPABILITIES = [ … ]`
    (re-exported `pages/test/index.ts:3`, consumed `TestPage.tsx:15,26`).
- Why it matters:
  - "Phase One" is roadmap/process metadata leaking into an API identifier; it will read wrong once the project is past
    Phase 1 (the timeless-document spirit). It is a code identifier, not a comment, so outside the literal letter of
    `code-comments.md` — hence weak.
- Recommendation:
  - Rename to describe the capability set itself (e.g. `BASELINE_TEST_CAPABILITIES` / `PLATFORM_TEST_CAPABILITIES`).
- Suggested job split: part of a hygiene/cleanup job.

#### Cross-Cutting Themes

- **Phase 1 is genuinely healthy post-resolution.** The full `pnpm check` gate is green, CI now runs `pnpm check`
  directly (review 01's R002 resolved), and all 23 review-01 findings independently re-verified as resolved. There is
  **no P1 and no live correctness or security bug** — the auth/session cluster (R006–R009 in review 01) is correctly
  fixed and was the densest risk last time. The remaining findings are latent, dev-only, or hygiene.
- **Lifecycle/dispose of app-lifetime singletons is the one place the promote-to-packages refactor left ragged edges**
  (R001, R006, R007, R008): the owned auth facade is created in a render-phase initializer and never disposed (a
  StrictMode dev orphan — review 01's R013 family resurfacing in the promoted seam); mobile observability doesn't
  dispose on unmount; and web vs mobile observability disagree on lifecycle. The fix is altitude, not patches: settle
  **one** "create-once + dispose-on-unmount (idempotent)" contract and apply it across the shared provider seams.
- **Guard integrity is the highest-leverage cluster** (R002, R003, R004, R012, R013). Several executable guards are
  green but not actually load-bearing: the web FSD boundary probe never runs (R003), the persistence migration guard
  fails _open_ on trailing table options (R002), the `gen:values` output can deadlock `check:gen` against `gofmt`
  (R004), the persistence query guard false-fails on dollar-quoted bodies (R012), and the observability guard is
  cwd-brittle (R013). **R002 is the one to fix before Phase 2 persistence** — it is the per-user isolation boundary and
  it currently fails open.
- **Small cross-platform divergences persist after promote-on-reuse** (R005, R007, R011, R021, R025): the platform-pure
  logic is shared, but thin app-layer surfaces — toast a11y role, auth re-export barrel, skeleton timing, observability
  lifecycle, i18n precedence — have each drifted slightly. None is a bug today; each is a seam where the two platforms
  will drift further unless converged or consciously documented.
- **Comment / naming hygiene residue** (R009, R010, R014, R017, R019, R020, R024, R026): review 01's R023 cleaned
  source comments but missed test files; plus a false "mirror" comment, an overstated guard comment, dead operands/
  branches, a Go shadow, an unguarded `/test` route, and a phase-named symbol. A cheap single sweep.

#### Questions / Tradeoffs

- **Provider lifecycle contract.** Should app-lifetime singletons (auth facade, observability runtime, query client)
  uniformly follow "create-once + dispose-on-unmount (idempotent)", or is "create-once, never dispose" acceptable for
  some? The seams currently disagree (R001 vs R006/R007). Pick one and apply it; decide whether `dispose()` must be
  idempotent for StrictMode.
- **Persistence guard hardening (R002/R012).** Regex patch, a small SQL-aware tokenizer, or migration metadata? A
  statement-/paren-aware approach is more robust than anchoring on `)\s*;`. Worth doing before the first product table —
  and possibly alongside wiring `UserScope` into a live smoke path (R016) so the guard has a real consumer.
- **Web observability lifecycle (R007).** Document the intentional asymmetry, or lift a shared vendor-binding contract
  into `packages/observability`? Given web config is build-time-static and the vendor SDKs are non-re-runnable
  singletons, documenting is likely the cheaper correct call.
- **`/test` route (R024).** Gate behind `import.meta.env.DEV` and move fakes out of the prod barrel — or accept shipping
  the diagnostic page since the fakes already tree-shake out?
- **Mobile token-bridge reach (R023).** Re-export `space`/`fontSize` from `@cosimosi/ui` and migrate all mobile screens,
  or accept the existing app-layer numeric convention? This is a broad consistency call, not a `DiagnosticsScreen`
  one-off.
- **Local Node vs the pin.** `check:node` enforces only the `engines` floor (`>=22.13`); the `.node-version` pin
  (`22.22.1`, honored by CI) is advisory locally, so a developer can run a different major (this review ran Node 25).
  Gates passed on Node 25, so this is informational — but worth deciding whether local runs should match CI's pin.

#### Verification Notes

- **Toolchain parity.** Node `v25.2.1` (≥ `engines.node >=22.13` ✓), pnpm `10.26.0`; `.node-version` pins `22.22.1` and
  CI uses `node-version-file: .node-version`. `scripts/check-node-version.mjs` enforces the `>=22.13` floor correctly.
- **Full gate — GREEN.** After a fresh install: `pnpm lint`, `pnpm typecheck`, `pnpm test` (incl. `test:api` Docker/
  Postgres migration + `test:mobile` Jest), `pnpm build:web`, `pnpm build:blog`, `pnpm vet:api`, `pnpm build:api`, and
  `pnpm check:gen` all **PASS** ⇒ `pnpm check` is green. (`check:gen` regenerated with no diff — committed generated
  outputs are fresh.)
- **Why a fresh install was needed (not a finding, recorded for honesty).** The first gate run was **red**: `typecheck`,
  `build:web`, and `test:auth` failed with `TS2307 Cannot find module '@cosimosi/config' / '@cosimosi/auth' /
'@cosimosi/observability'`. Root cause was a **stale local `node_modules`** — the last install predated commit
  `afa5314`, which added the cross-package deps (`auth → @cosimosi/config`, `client-cache → @cosimosi/auth` +
  `@cosimosi/observability`). `pnpm install --frozen-lockfile` (exactly what CI runs) succeeded — proving the lockfile
  is in sync and the deps are correctly declared — and every gate then passed. So the committed state is green and CI
  is unaffected. The only durable takeaway is a minor DX gap: `pnpm check` has no install-freshness step, so pulling a
  deps-changing commit and running `check` without reinstalling produces a confusing `TS2307` cascade.
- **CI parity — RESOLVED.** `.github/workflows/ci.yml` runs `pnpm install --frozen-lockfile` then `pnpm check`, so CI
  mirrors the root logical gate exactly (review 01's R002).
- **Enforcement guards exist and are wired** into `pnpm lint`: observability boundary (with positive _and_ negative
  probes), persistence isolation, the web + mobile FSD boundary probes, raw-strings, and ubiquitous-language — though
  R002/R003/R012/R013 record holes in several of them.
- **Pass B method.** Seven finder agents (auth lifecycle · observability+flags · client-cache/transport/state-machine ·
  i18n+design-system · Go API · gate-scripts/codegen/proto · web↔mobile app-shell), each applying ten lenses
  (async/lifecycle races; degraded/partial-config branches; seam-without-consumer & masking tests; cross-platform
  divergence; rebuild/MVP residue; config-seam drift; hot-path efficiency; convention/hygiene; latent footguns). 32 raw
  candidates → 29 after de-duplication → an adversarial verification pass (one skeptic per candidate, instructed to
  refute, re-tracing the cited code): **19 CONFIRMED, 9 PLAUSIBLE, 1 REFUTED**. Static analysis only — the verifiers
  read and reasoned about the code; they did not execute the affected paths.
- **REFUTED candidate** (recorded so it is not re-raised):
  - _Auth `signOut` rollback rewinds `epoch` backward → monotonicity hazard._ Refuted: `facade.ts:109` `epoch =
previousEpoch` runs only inside the `operationEpoch === epoch` guard — a transactional rollback restoring epoch +
    `locallySignedOut` + `suppressAdapterRefresh` + snapshot together. No later `++epoch` can be spuriously matched by a
    stale callback (the only holder was the completed signOut), and `bootstrapEpoch` (0) can't be re-hit because a
    signed-in state requires `epoch ≥ 1`.
- **Review-01 fixes re-verified as resolved** (so they are not re-raised): R006–R008 (sign-out-during-bootstrap, signOut
  rollback, refresh-on-expiry — confirmed in `facade.ts`/`supabase-adapter.ts` + tests); R009 (partial Supabase config
  degrades, only `Fatalf` on a genuine malformed URL); R010/R011/R015/R016 (mobile flag override seam; memory-adapter
  key symmetry; consent bypass for kill-switch/operational flags; env-name collision detection); R012 (mobile
  dispose-on-reinit — the residual gaps are R006/R008 here); R014 (i18n effect-only write); R017 (glue promoted to
  `packages/*/{react.ts,runtime.ts,provider.ts}`, consumed by both apps); R019 (denylist holds only credential keys);
  R020 (`O(1)` flag lookup, module-scoped `MediaQueryList`); R021 (JWKS timing from `values.yaml`); R022 (failure-safe
  teardown); R023 (plan/phase comments removed from source — residue only in tests, see R020 above).
- **Other candidates checked and refuted by the finders:** JWT algorithm confusion (no `none`; HS only when a secret is
  set; `WithValidMethods` rejects RS→HS); interceptor ordering (PanicRecovery → RequestID → StructuredError → Logging →
  Auth; request_id preserved on panic via header fallback; `user_id` injected before handlers read it); JWKS refresh
  concurrency (coalesced under mutex, ctx-aware, race-free); CORS header slices (fresh literals, no aliasing); server
  shutdown (graceful, no goroutine leak); RPC cache-policy interceptor (`NO_SIDE_EFFECTS` mapping correct; `ping` is
  GET); the `async-command`/`panel` machines (attempt monotonic, late RESOLVE discarded); optimistic clone/restore
  (deep-clone fallback, rebuild-then-set). `S2`'s "test fakes ship in production" thesis was refuted (Vite tree-shakes
  them to 0 in `dist`); only the hygiene residue (R024) remains.

#### Candidate Jobs

One refactor job covers the **fix** set (the **defer** set above is intentional future seams / decisions and is not
scheduled). Suggested checklist clusters:

1. **Guard integrity** (R002, R003, R004, R012, R013): close the persistence migration guard's fail-open and the query
   guard's dollar-quote false-fail; wire the web FSD boundary probe into the gate; fix the `gen:values` const/var
   `gofmt` deadlock and add a gofmt assertion to its test; move the observability boundary guard onto
   `lib.mjs`/`repoRoot`. (R002 must land before the first product table.)
2. **Auth provider lifecycle** (R001, R010): create-and-dispose the owned auth facade in an effect so the
   StrictMode-orphaned and unmounted facades are torn down; drop the dead `getServerSnapshot` operand.
3. **Design-system a11y & guard coverage** (R005, R022): per-variant native Toast `accessibilityRole` map + a native
   test; add the missing `text-muted`/`text-subtle` contrast pairs.
4. **Comment & dead-code hygiene** (R009, R014, R017, R019, R020): fix the false `FakeAuth` "mirror" comment; rename the
   Go `values` shadow parameter; correct the overstated context-rule comment; drop the dead `mergeDefaultOptions`
   branch; strip the acceptance-criteria tags from test `describe` strings and comments.
