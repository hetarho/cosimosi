---
gusta-kind: review
---
# REVIEW admin-errors-oauth-runtime-260724
> st:converted@260724 | scope:all | at:47a889c0 | base:ARCH@1

## summary
- Batch 75-78 admin console, error taxonomy, and Google OAuth runtime audit — legacy code review 6 (2026-07-24); 20 findings, 20 adopted into tasks
- Fn = legacy R0nn (F1 = R001); the full report is kept verbatim under notes

## findings
- F1 [o] P2 `internal/admin` runtime config / `internal/ai` factory: `ClearProviderKey` can hard-fail the entire AI pipeline until an operator intervenes →T079
- F2 [o] P2 test coverage / CI parity — `internal/admin/pg`, `internal/ai/runtime.go`: Admin persistence + runtime-config seam have zero automated coverage that runs in CI →T080
- F3 [o] P2 `internal/admin` domain / contract drift: `GrantStardust` money-path idempotency is enforced only by client convention; `ErrGrantIDRequired` is dead code →T080
- F4 [o] P2 `internal/admin` authorization / contract: `RevokeAdmin` does not refuse a seed admin identified by email →T080
- F5 [o] P2 `apps/web/features/admin-` (FE degraded branch): Admin dashboards render zeros/empty on a read failure — an outage looks like a healthy empty queue →T081
- F6 [o] P2 `apps/web/features/admin-ai-config` (seam-without-consumer + i18n): Admin UI bypasses the plan-59 error seam and renders raw, untranslated `cause.message` →T081
- F7 [o] P2 `apps/web` auth (redirect round-trip, degraded path): Web Google-OAuth denial/failure surfaces no error on the login page (AC5 gap) →T082
- F8 [o] P2 `platform/apperr` test integrity: The unmapped-cause→`Internal` boundary test is a substring proxy, not a behavioral proof →T083
- F9 [o] P3 `apps/web/features/admin-users`: Admin mutations swallow all errors silently →T081
- F10 [o] P3 promote-on-reuse (`apps/{web,mobile}/src/shared/model/error-toast.ts`): `error-toast` context + hook duplicated verbatim across web and mobile →T084
- F11 [o] P3 convention (`spec/principle/code-comments.md`) + lint gap: Forbidden ticket/task numbers in backend comments →T084
- F12 [o] P3 i18n seam (`apps/web/features/admin-ai-config`): Raw untranslated operator strings in the AI-config surface slip past `lint:raw-strings` →T081
- F13 [o] P3 `platform/apperr` defense-in-depth: `COSIMOSI_ERROR_DETAIL=verbose` has no code-level production hard-gate; the proto comment overstates the guarantee →T083
- F14 [o] P3 hygiene: Dead helpers `boolStr` / `deref` in `internal/admin` →T084
- F15 [o] P3 test integrity (`internal/admin`): The service-level key-masking test proves almost nothing →T080
- F16 [o] P3 web↔mobile parity: Login `method` default diverges web ↔ mobile (opposite implicit choice) →T082
- F17 [o] P3 CI reproducibility (`.github/workflows/ci.yml`): CI has no pinned Go toolchain, unlike the Node pin →T084
- F18 [o] P3 SSOT doc drift: Plan 58 AC4 still references `baseURL`, stale after change03 made the endpoint adapter-owned →T084
- F19 [o] P3 `packages/auth` + app auth providers (lifecycle, seam): OAuth / auth-seam lifecycle hygiene (bundle) →T082
- F20 [o] P3 `internal/ai/runtime.go` lifecycle + ops: Prior AI adapter not disposed on rebuild; api/worker encryption-key drift hard-fails →T079

## notes
- legacy report, verbatim (headings demoted):

### Code Review 06: Batch 75-78 admin console, error taxonomy, and Google OAuth runtime audit

> Read-only code-quality and architecture review. This report records refactor
> opportunities only; implementation belongs in `spec/jobs/`. Write it in English.

#### Scope

Committed work after `9eaccdb` (job39 3D background) through `4930607` (HEAD) on `main`: 13 commits, 254 changed
files, ~16,378 insertions. This is the first unreviewed batch since review 05 (plans 35-53); review 05's own
remediation shipped as jobs 65-74 and is excluded here. The range implements four units:

- **job75 / change02** — Google OAuth sign-in on web + mobile (`packages/auth`, both `auth-provider`/`LoginPage`,
  mobile deep-link `linking.ts`).
- **plan58 / job76** — the web-only `/admin` console + runtime AI-provider config (`internal/admin`,
  `internal/ai/runtime.go`, `platform/secretbox`, `admin.v1` proto, `apps/web/features/admin-*`).
- **change03 / job77** — provider endpoint is adapter-owned (drop `base_url` from the config seam).
- **plan59 / job78** — structured error taxonomy (`platform/apperr`, `platform.v1.ErrorInfo`, per-context
  `rpc/reasons.go`, FE `packages/errors`, error-provider + toast on both apps).

Review target was hand-written product + test code. Generated proto/sqlc/i18n-messages/values, `pnpm-lock.yaml`, and
deletions were excluded as primary targets, but their generated edges were checked where they determine runtime
behavior. Working tree was clean apart from a no-op stat-dirty `deploy-backend.yml` index entry (identical to HEAD).

#### Grounding

- Branch/worktree: `main`, no worktree; no product code changed by this review.
- Commands: full gate executed — `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build:web`/`build:blog`,
  `pnpm vet:api`/`build:api`, `node scripts/check-generated.mjs`, `node scripts/check-node-version.mjs`. See
  **Verification Notes**.
- Docs consulted: `spec/policy/platform/errors.md`, `spec/policy/ops/admin.md`, `spec/tech/admin-console.md`,
  `spec/tech/observability-and-flags.md`, `spec/tech/i18n.md`, `spec/plan/{58,59}`, `spec/plan/{04,28,53}` (modified),
  `spec/changes/archive/{02,03}`, `spec/ARCHITECTURE.md` §2/§3, `spec/principle/code-comments.md`.
- Constraints: read-only; no code modified; no commit.

#### Architecture Baseline

Rules used for judgment:

- **Backend domain-first Go / CC8** (`ARCHITECTURE.md` §2): each bounded context imports no other context's
  internals; only `<ctx>/pg` imports `dbgen`; cross-context access is through consumer-owned ports bound at
  `cmd/api`; the proto/sql layer is an anti-corruption boundary.
- **Error contract** (`policy/platform/errors.md`): expected domain refusals keep a safe message + canonical Connect
  code + one `ErrorInfo{reason,domain,request_id,metadata}`; unexpected failures are rebuilt at the outer boundary as
  masked `Internal`; every failed RPC carries a non-empty `request_id`; `debug_detail` is the only diagnostic
  exception, gated by `COSIMOSI_ERROR_DETAIL=verbose`, fail-closed, never rendered by the FE.
- **Admin policy** (`policy/ops/admin.md`): env-seed ∪ DB-promoted authorization, seed admins undemotable;
  metadata-only privacy [I2]; capped/append-only/audited grants [I1][I3]; per-provider keys write-only across the RPC
  boundary; DB→env→keyless-mock resolution; web-only surface (parity waived).
- **FSD on the FE** (`ARCHITECTURE.md` §3): shared logic in `packages/*`, app-layer wiring in `apps/web` with
  `apps/mobile` parity (waived for `/admin`); promote-on-reuse; all user-visible copy through the i18n seam.
- **SSOT seams**: numeric tuning flows through `spec/values.yaml` → `pnpm gen:values`; user-facing strings through
  `packages/i18n`; the constitution [I1]–[I11] via `00.overview` §3.

Overall the batch is well-built and the gate is green. The masking/write-only key boundary, the CC8 boundaries of
`internal/admin`, the unmapped-cause→`Internal` fall-through, `request_id` coverage, and the reason registry↔`errors.md`
table all hold up under adversarial checks (see the REFUTED list). The findings below are the exceptions.

#### Findings

##### R001 `ClearProviderKey` can hard-fail the entire AI pipeline until an operator intervenes

- Priority: **P2**
- Area: `internal/admin` runtime config / `internal/ai` factory
- Evidence: `apps/api/internal/admin/service.go:392` `ClearProviderKey` deletes a provider key with **no** check for a
  capability still selecting it. `apps/api/internal/ai/runtime.go:60-77` — when a DB selection exists
  (`found && provider != ""`) but `ReadProviderKey` returns not-found, `effective()` returns the DB `cfg` with an
  empty `APIKey` (it does **not** fall through to env). `apps/api/internal/ai/factory.go:167-171` then hard-errors:
  `return Adapters{}, fmt.Errorf("ai: LLM provider %q configured without an API key (%s)", …)`.
- Why it matters: an operator clearing a key that is still selected (a plausible console action, no guard) makes the
  next `current()` build fail for **every** memory port — Extractor/Semanticizer/Embedder/PredictionError/SealSuggester
  — in **both** `cmd/api` and `cmd/worker`. Because `current()` builds LLM before embedding, a cleared _LLM_ key also
  takes down embedding. Encode and embedding are down until the key is re-added or the selection cleared — a
  self-inflicted prod outage reachable without a redeploy, exactly the path the runtime seam was meant to make safe.
- Recommendation: either refuse `ClearProviderKey` (and a selection change) while a capability selects that provider,
  or have `effective()` treat "selected provider with missing key" as fall-through to env → keyless mock rather than
  returning a DB cfg with an empty key.
- Suggested job split: Job A (admin AI-config runtime safety).

##### R002 Admin persistence + runtime-config seam have zero automated coverage that runs in CI

- Priority: **P2**
- Area: test coverage / CI parity — `internal/admin/pg`, `internal/ai/runtime.go`
- Evidence: `internal/admin/pg/` contains only `store.go` — no `_test.go` (the go test run reports
  `? …/internal/admin/pg [no test files]`). `grep` finds no test referencing `ResolvingAdapters`,
  `NewResolvingAdapters`, `RuntimeConfigSource`, or `fingerprint` — `runtime.go` is entirely unexercised
  (`adapters_test.go` covers only the static factory/metering). Integration tests skip without a DB
  (`internal/twinkle/pg/store_integration_test.go:433` `t.Skip("set COSIMOSI_TEST_DATABASE_URL …")`), and `ci.yml`
  provisions **no** Postgres, so every DB-backed Go test skips in CI.
- Why it matters: the batch's two most behavior-defining pieces are unverified where it counts. The money/trust path
  (`admin_stardust_grants` + `admin_audit_log` written in one pgx tx, append-only, `ON CONFLICT DO NOTHING`) has no
  integration test at all; the DB→env→mock resolution, rebuild-on-fingerprint, key-rotation rebuild, and the missing-key
  degraded path (R001) are untested. A green CI here proves neither the transaction nor the seam works.
- Recommendation: add `internal/admin/pg` integration tests (grant tx atomicity + audit append-only + idempotent
  replay) and `runtime.go` unit tests (fingerprint change → rebuild, stable → cached reuse, key rotation → rebuild,
  cleared-key resolution). Decide explicitly whether CI should run a Postgres service (so these run in CI) or document
  that DB integration coverage is local-only.
- Suggested job split: Job B (admin integrity + coverage).

##### R003 `GrantStardust` money-path idempotency is enforced only by client convention; `ErrGrantIDRequired` is dead code

- Priority: **P2**
- Area: `internal/admin` domain / contract drift
- Evidence: `apps/api/internal/admin/service.go:276-279` — `grantID = strings.TrimSpace(grantID); if grantID == "" {
grantID = s.newID() }`. `EarnAdminGrant` dedups solely on the grant id, so an empty client id mints a fresh id and
  both the twinkle earn and the `admin_stardust_grants` insert happen again on retry → double credit. Meanwhile
  `ErrGrantIDRequired` is fully wired but never returned by the service: defined at
  `internal/admin/errors.go:24`, mapped at `internal/admin/rpc/reasons.go:8` (`ADMIN_GRANT_ID_REQUIRED`), handled at
  `internal/admin/rpc/server.go:314-315`, and asserted at `internal/admin/rpc/server_test.go:24`.
- Why it matters: AC7 and the proto comment promise end-to-end idempotency, but the server guarantee is upheld only
  because the web client always sends `crypto.randomUUID()` and disables the button while pending
  (`apps/web/src/features/admin-users/ui/UsersSection.tsx:126`, `:173`). Any non-web/direct-RPC caller (a script, a
  future mobile surface, a test) that omits the id double-credits on retry — on the one path that mints real balance.
  The wired-but-unreachable `ErrGrantIDRequired` is misleading dead code.
- Recommendation: return `ErrGrantIDRequired` on an empty id (server-side enforcement of the money-path contract);
  the FE already supplies one, so this only closes the direct-RPC hole and revives the dead error path.
- Suggested job split: Job B (admin integrity + coverage).

##### R004 `RevokeAdmin` does not refuse a seed admin identified by email

- Priority: **P2**
- Area: `internal/admin` authorization / contract
- Evidence: `apps/api/internal/admin/service.go:194` refuses only id-seeds: `if _, isSeed := s.seedIDs[target];
isSeed { return true, ErrSeedAdminUndemotable }`. But `ADMIN_USER_IDS` supports **email** seeds and `isSeedIdentity`
  (`service.go:252`) checks both `seedIDs` and `seedEmails`; `RevokeAdmin` consults only `seedIDs`.
- Why it matters: revoking a seed-by-email admin (by their UUID) is not refused — `store.Revoke` removes no row and the
  method returns `(false, nil)`, reporting `isAdmin:false` even though `IsAdmin` still resolves them as admin via the
  seed email. Policy rule 1 / AC3 ("seed admins are undemotable → refused") is silently unenforced for email seeds and
  the RPC response is misleading. Not privilege escalation (seed status is env-derived, so the user keeps admin), but a
  broken invariant + a lying response.
- Recommendation: in `RevokeAdmin`, resolve the target's email via the directory and refuse with
  `ErrSeedAdminUndemotable` when it matches a seed email, mirroring `isSeedIdentity`.
- Suggested job split: Job B (admin integrity + coverage).

##### R005 Admin dashboards render zeros/empty on a read failure — an outage looks like a healthy empty queue

- Priority: **P2**
- Area: `apps/web/features/admin-*` (FE degraded branch)
- Evidence: `apps/web/src/features/admin-jobs/ui/JobsSection.tsx:14` checks only `query.isPending`; on error `data` is
  undefined and `:19-23` render `data?.pending ?? 0n`, `… ?? 0n`, etc. Same shape in
  `apps/web/src/features/admin-usage/ui/UsageSection.tsx:14`. Only `ProviderKeysSection`
  (`admin-ai-config/ui/AiConfigSection.tsx:30-31`) handles `isError` (renders `m.admin_load_error()`).
- Why it matters: during an API/auth outage the operator's job-health board reads as an all-zero (`0n` pending / failed
  / dead-lettered) healthy empty queue — misleading exactly when an operator is diagnosing an incident. The
  `m.admin_load_error()` key already exists and is used elsewhere.
- Recommendation: add an `isError` branch to `JobsSection`, `UsageSection`, and the model-select surface, matching
  `ProviderKeysSection`.
- Suggested job split: Job C (admin console FE error UX).

##### R006 Admin UI bypasses the plan-59 error seam and renders raw, untranslated `cause.message`

- Priority: **P2**
- Area: `apps/web/features/admin-ai-config` (seam-without-consumer + i18n)
- Evidence: `apps/web/src/features/admin-ai-config/ui/AiConfigSection.tsx:67` and `:243`
  `.catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)))`, rendered raw at
  `:131` and `:253` (`{error ? <span className="text-sm text-danger">{error}</span> : null}`). The whole plan-59 FE
  seam (`presentAppError` / `useErrorToast` in `packages/errors` + `error-provider`) has **no** admin consumer.
- Why it matters: plan 59 built a shared parse → i18n → toast seam precisely so surfaces stop rendering raw
  ConnectError strings; the admin console re-introduces the pattern the plan retired, showing the code-prefixed English
  message untranslated. No `debug_detail` leak (ConnectError.message is the masked safe message), but it is an i18n +
  seam-consistency regression and undercuts AC11 ("all user-visible copy resolves through the i18n seam").
- Recommendation: route admin errors through `useErrorToast(err)` / `presentAppError`, not raw `cause.message`.
- Suggested job split: Job C (admin console FE error UX).

##### R007 Web Google-OAuth denial/failure surfaces no error on the login page (AC5 gap)

- Priority: **P2**
- Area: `apps/web` auth (redirect round-trip, degraded path)
- Evidence: `apps/web/src/app/providers/auth-provider.tsx:66` hard-codes the Google `redirectTo` to
  `window.location.origin + '/'`. A denied consent redirects back to `/` with `?error=…`;
  `detectSessionInUrl` establishes no session, `bootstrap()` → `getSession()` returns null, and the machine settles
  `signedOut` (not `failed`, no `error`). The gate routes to `/login`, which mounts fresh with `error === null` and
  `method` defaulting to `'password'` (`apps/web/src/pages/login/ui/LoginPage.tsx:19,73-77`). Mobile _does_ surface it
  (callback `error` → `completeOAuthSignIn` rejects → `SIGN_IN_FAILURE`).
- Why it matters: change02 AC5 requires a failed Google sign-in to be **retryable and surfaced on the login page**. The
  retryable half holds; the "surfaced" half is unmet on web — a user who denies consent (or hits an OAuth error) is
  bounced silently back to a pristine login form with no feedback.
- Recommendation: on the web return, detect `error`/`error_description` in the URL and drive the machine to `failed`
  (or seed the login page error) so `login_google_failed()` shows.
- Suggested job split: Job D (web OAuth failure surfacing + parity).

##### R008 The unmapped-cause→`Internal` boundary test is a substring proxy, not a behavioral proof

- Priority: **P2**
- Area: `platform/apperr` test integrity
- Evidence: `apps/api/internal/platform/apperr/boundary_audit_test.go:70`
  `if !strings.Contains(string(source), "return apperr.Internal(err)") {` — the test asserts only that the literal
  string exists in each `server.go`.
- Why it matters: the load-bearing invariant of plan 59 ("no more raw-error `default` that silently becomes internal")
  is guarded by a text-presence check. A refactor that bypasses the mapper, or makes the fallback line unreachable,
  keeps the test green while the invariant breaks. Tests passing is not proof — this one proves presence, not
  reachability. (The companion `connect.NewError(` audit at `:42` is genuinely effective, but is blind to
  `connect.NewWireError` and to an `apperr.Domain` call whose code/reason contradicts the registry.)
- Recommendation: add a behavioral test that drives an unmapped domain error through a real handler and asserts Connect
  `Internal` + reason `INTERNAL` + masked message; optionally assert reason↔code consistency against the registry.
- Suggested job split: Job E (error-taxonomy test + gate hardening).

##### R009 Admin mutations swallow all errors silently

- Priority: **P3**
- Area: `apps/web/features/admin-users`
- Evidence: `apps/web/src/features/admin-users/ui/UsersSection.tsx:38` — `runAction` does
  `action().then(refresh).catch(() => undefined)`. Grant / promote / revoke failures produce no toast and no inline
  error.
- Why it matters: an operator gets zero feedback that a promote or a (money-minting) grant failed; the list simply
  refetches unchanged.
- Recommendation: surface failures via `useErrorToast` (same seam as R006).
- Suggested job split: Job C (admin console FE error UX).

##### R010 `error-toast` context + hook duplicated verbatim across web and mobile

- Priority: **P3**
- Area: promote-on-reuse (`apps/{web,mobile}/src/shared/model/error-toast.ts`)
- Evidence: the two files differ by exactly one line — the dev-error string (`WebErrorProvider` vs
  `MobileErrorProvider`). `ErrorToastContext`, `ShowErrorToast`, and `useErrorToast` are platform-pure React glue (no
  DOM/native).
- Why it matters: promote-on-reuse says platform-pure glue used by both apps should live in `packages/*`. Two copies
  will drift.
- Recommendation: hoist the context + hook into `@cosimosi/errors` (or a shared react seam) and re-export; keep only
  the provider component forked (it hosts the platform toast).
- Suggested job split: Job F (cross-cutting hygiene).

##### R011 Forbidden ticket/task numbers in backend comments

- Priority: **P3**
- Area: convention (`spec/principle/code-comments.md`) + lint gap
- Evidence: `apps/api/internal/admin/ports.go:98` `// … when it builds a provider client (T010).`; acceptance-criteria
  tokens `A3`/`A4`/`A5`/`A6`/`A8`/`A9` recur in `internal/ai/{factory.go,metering.go,clients.go,extractor.go,
embedder.go}` and `admin/ports.go`. `pnpm lint:comments` passes despite them.
- Why it matters: `code-comments.md` forbids comments recording plan/ticket/phase numbers; these are exactly that. The
  comment-history lint does not catch the `T0xx`/`Ax` forms, so the guard is narrower than the rule it enforces.
- Recommendation: drop the `T0xx`/`Ax` tokens (keep the prose); extend `lint-comment-history.mjs` to flag them. (The
  `[I1]`/`[I2]` constitution anchors and `ARCHITECTURE §x.y` citations are allow-listed and fine.)
- Suggested job split: Job F (cross-cutting hygiene).

##### R012 Raw untranslated operator strings in the AI-config surface slip past `lint:raw-strings`

- Priority: **P3**
- Area: i18n seam (`apps/web/features/admin-ai-config`)
- Evidence: `apps/web/src/features/admin-ai-config/ui/AiConfigSection.tsx:199`
  `{m.admin_ai_source()}: {selection?.source ?? 'unset'}` — `'unset'` is a bare literal, and the server `source` enum
  (`db`/`env`/`empty`) is rendered raw. The raw-string linter targets JSX text nodes and user-facing attributes, so a
  `{'…'}` body expression escapes it.
- Why it matters: untranslated operator-facing copy, and AC11 ("`lint:raw-strings` passes" as proxy for "all copy
  through i18n") is satisfied while copy is still hardcoded — enforcement narrower than the documented rule.
- Recommendation: replace `'unset'` with a message key and map `source` through a small label helper.
- Suggested job split: Job C (admin console FE error UX) or Job F.

##### R013 `COSIMOSI_ERROR_DETAIL=verbose` has no code-level production hard-gate; the proto comment overstates the guarantee

- Priority: **P3**
- Area: `platform/apperr` defense-in-depth
- Evidence: `apps/api/internal/platform/apperr/error.go:126` `return os.Getenv(EnvErrorDetail) == DetailVerbose`.
  Parsing is correct and fails closed (only exact `"verbose"` enables it; proven by `TestExposeDetailFailsClosed`), but
  "non-production only" (errors.md:27; generated proto comment "only outside production") is enforced solely by the
  operator not setting the var. `error.go:124`'s comment and the proto comment both claim "only outside production,"
  which the code does not guarantee.
- Why it matters: if the var leaks into a prod environment, raw `err.Error()` (SQL / secrets / stack) is copied to
  `debug_detail` on the wire to every client. This mirrors the deliberate `COSIMOSI_DEV_AUTH` never-in-prod pattern, so
  it is consistent with convention — but it is a high-blast-radius env flag with a comment that overstates the
  protection.
- Recommendation: add a belt-and-suspenders guard that forces `ExposeDetail()` false when a production signal is
  present (e.g. `SENTRY_ENVIRONMENT=production`), and reword the comment to "when explicitly enabled via the env gate
  (intended for non-production)."
- Suggested job split: Job E (error-taxonomy test + gate hardening).

##### R014 Dead helpers `boolStr` / `deref` in `internal/admin`

- Priority: **P3**
- Area: hygiene
- Evidence: `apps/api/internal/admin/helpers.go:7` (`boolStr`) and `:9` (`deref`) are unreferenced across
  `internal/admin`; only `itoa` has a caller (`service.go:293`).
- Why it matters: dead code; small but it is scaffolding with no production caller.
- Recommendation: delete both.
- Suggested job split: Job F (cross-cutting hygiene).

##### R015 The service-level key-masking test proves almost nothing

- Priority: **P3**
- Area: test integrity (`internal/admin`)
- Evidence: `apps/api/internal/admin/service_test.go:275` asserts `if !info.KeySet || info.KeyHint == key`, but the
  `fakeCipher.Hint` returns a constant unrelated to the input, so `KeyHint == key` can never be true regardless of
  correctness. Real masking is proven only in `secretbox/box_test.go` (`Hint("abcdefgh") == "…efgh"`).
- Why it matters: this is a test that stays green independent of the behavior it purports to check (the
  fake-that-accidentally-conforms lens). The write-only boundary itself is genuinely sound (`ListProviderKeys` SQL
  never selects the ciphertext; no key-logging path found), so this is a weak-test note, not a leak.
- Recommendation: assert the hint _shape_ (masked/short) with the real `secretbox` cipher in at least one service/rpc
  test.
- Suggested job split: Job B (admin integrity + coverage).

##### R016 Login `method` default diverges web ↔ mobile (opposite implicit choice)

- Priority: **P3**
- Area: web↔mobile parity
- Evidence: web `apps/web/src/pages/login/ui/LoginPage.tsx:19`
  `useState<'password' | 'google'>('password')` vs mobile `apps/mobile/src/pages/login/ui/LoginPage.tsx:25`
  `useState<'password' | 'google' | null>(null)`.
- Why it matters: for an error present with no in-mount attempt (ambient/bootstrap failure), web shows the
  password-failure copy while mobile shows the Google-failure copy — same UI, drifted copy logic. Mobile's `null`
  ("unknown reads as Google") is the reasoned choice (documented for cold-start callback failure); web made the
  opposite one by omission.
- Recommendation: align on mobile's convention and mirror it on web.
- Suggested job split: Job D (web OAuth failure surfacing + parity).

##### R017 CI has no pinned Go toolchain, unlike the Node pin

- Priority: **P3**
- Area: CI reproducibility (`.github/workflows/ci.yml`)
- Evidence: `ci.yml` sets up only Node (`node-version-file: .node-version`) + pnpm, then runs `pnpm check`, which
  includes `lint:api`/`vet:api`/`test:api`/`build:api`. `scripts/go-check.mjs:47-48,88` prefers host `go` when present
  (else Docker `golang:1.26`), so on the CI runner the Go gates run under the ambient ubuntu Go (or a `go.mod`
  `toolchain` auto-download of 1.26), not a pinned version — whereas Node is pinned to 22.22.1.
- Why it matters: the backend gate's toolchain is implicit in CI; a runner Go bump could change behavior with no repo
  signal, and the pinned-1.26 path only applies when host Go is absent. Reproducibility gap relative to the deliberate
  Node pin.
- Recommendation: add `actions/setup-go` with a pinned version (matching `go.mod`) to the CI job, or force the Docker
  path in CI.
- Suggested job split: Job F (cross-cutting hygiene).

##### R018 Plan 58 AC4 still references `baseURL`, stale after change03 made the endpoint adapter-owned

- Priority: **P3**
- Area: SSOT doc drift
- Evidence: `spec/plan/58.admin-console.md:347` — "`GetAIConfig` returns provider/model/**baseURL** + `keySet` …".
  change03/job77 removed `base_url` from the config seam (`internal/ai/anthropic/client.go:49` uses the SDK default;
  `internal/ai/voyage/client.go:33` uses a package `endpoint` const; no `BaseURL` in `ProviderConfig`, the migration,
  or the proto).
- Why it matters: the plan (an SSOT doc) now describes a field the shipped RPC does not return — the kind of MVP/change
  residue that misleads the next reader.
- Recommendation: update plan 58 AC4 to drop `baseURL` and note the endpoint is adapter-owned per change03.
- Suggested job split: Job F (cross-cutting hygiene).

##### R019 OAuth / auth-seam lifecycle hygiene (bundle)

- Priority: **P3**
- Area: `packages/auth` + app auth providers (lifecycle, seam)
- Evidence & sub-items (each PLAUSIBLE, low impact):
  - **Return-path not preserved through Google**: `apps/web/src/app/providers/auth-provider.tsx:66` hard-codes
    `redirectTo` to origin root, so a password sign-in honors `?from=/settings` but Google always lands on `/`
    (asymmetry vs plan-53 return-path; may be intended per change02 AC1 but is undocumented).
  - **Mobile foreground-before-pending window**: `packages/auth/src/facade.ts:133` sets `externalOAuthPending = true`
    only _after_ `await adapter.signInWithGoogle()` resolves, and `cancelSignIn()` (`:176`) is gated on it; a fast
    browser-open + `AppState 'active'` before that continuation can leave the machine transiently `signingIn`
    (self-heals on next foreground; buttons `disabled={pending}`).
  - **Fake adapter accepts error callbacks as success**: `packages/auth/src/fake-adapter.ts:74-78` succeeds for any
    non-empty callback URL, whereas the real adapter (`supabase-adapter.ts:103-107`) parses `error`/`error_description`
    and rejects — an asymmetric fake that could let an error-callback test pass green (nothing masked today).
  - **`facade.dispose()` has no production caller**: `packages/auth/src/react.ts:24-34` wires no cleanup; only test
    fakes call `dispose()`. Benign for the app-lifetime singleton, but the `onAuthStateChange` subscription + XState
    actor leak on any real unmount (HMR/tests) — a plan-04 spec-vs-impl gap.
- Why it matters: none is a live production bug, but together they are the seam's rough edges; the `dispose()` one is a
  documented plan-04 promise with no caller.
- Recommendation: set `externalOAuthPending` synchronously before the await; mirror the real adapter's error parse in
  the fake (or document it as success-only); either wire `dispose()` in an `AuthProvider` cleanup or update plan 04 to
  state the root facade is deliberately never disposed; decide + document the Google return-path.
- Suggested job split: Job D (web OAuth failure surfacing + parity), or defer.

##### R020 Prior AI adapter not disposed on rebuild; api/worker encryption-key drift hard-fails

- Priority: **P3**
- Area: `internal/ai/runtime.go` lifecycle + ops
- Evidence: `apps/api/internal/ai/runtime.go:120-121` replaces `r.built` on a fingerprint change with no `Close` on the
  prior `*Adapters` (its `http.Client` / SDK client). Separately, if `LLM_KEY_ENCRYPTION_KEY` is unset/mismatched on
  the worker while keys were stored by the API, the worker's `Disabled`/wrong-key decrypter makes `effective()` error
  on every call.
- Why it matters: the dropped client's idle keep-alive connections linger until transport idle-timeout — a non-leak
  given rare rotations. The key-drift case fails loudly (job retries), not silently, but is a real ops footgun for a
  two-process deploy.
- Recommendation: no disposal change strictly required; document the shared `LLM_KEY_ENCRYPTION_KEY` requirement across
  `api`/`worker` (partly captured in memory already). Optionally close the prior adapter on rebuild.
- Suggested job split: Job A (admin AI-config runtime safety).

#### Cross-Cutting Themes

- **The novel seams are the least tested.** R001/R002/R003/R015 all trace to one root cause: the batch's two genuinely
  new mechanisms — the runtime DB→env→mock provider-config seam and the admin persistence/grant path — carry the
  thinnest automated coverage (zero for `runtime.go` and `admin/pg`), and the tests that exist lean on fakes that
  can't fail (R015) or client convention instead of server enforcement (R003). CI's missing Postgres (R002) means even
  the DB tests that exist don't run there.
- **A new shared FE error seam that its newest surface doesn't use.** Plan 59 built parse → i18n → toast; the plan-58
  admin console (landed in the same batch) renders raw `cause.message` (R006), swallows mutation errors (R009), shows
  zeros on failure (R005), and hardcodes copy (R012). The seam and its first non-adopter shipped together.
- **Guards narrower than the rules they're claimed to enforce.** `lint:raw-strings` passes over `{'unset'}` (R012),
  `lint:comments` passes over `T010`/`Ax` (R011), and the boundary audit checks string-presence not reachability
  (R008) / `COSIMOSI_ERROR_DETAIL` relies on operator discipline (R013). Documented-as-enforced, actually partial.
- **Web↔mobile drift on the shared auth surface.** Opposite `method` defaults (R016), duplicated error-toast glue
  (R010), and asymmetric OAuth failure surfacing (R007) — the two apps made independent choices on code that is meant
  to be parity-mirrored or promoted.

#### Questions / Tradeoffs

- **R001 fix direction** — refuse the destructive admin action (safer, but a valid "clear then reselect" workflow
  needs ordering) vs. fall through to env/mock on a missing key (more forgiving, but silently serves mock extractions
  under a provider the operator thinks is configured). The factory already fails-fast on this exact case by design
  (`factory.go:168-170`), so refusing at the admin boundary is more consistent with that stance.
- **R002 / R017 CI DB + Go** — is running a Postgres service (and pinned Go) in CI worth the runtime, or is DB
  integration coverage deliberately local-only? If local-only, that should be stated in the tech doc so a green CI is
  not mistaken for full coverage.
- **R003** — is the money-path idempotency contract meant to be server-enforced or client-supplied? The proto comment
  and AC7 read as server-guaranteed; the code trusts the client.
- **R007 / R019 return-path** — is "Google always returns to the universe root" intended (change02 AC1) or an
  oversight relative to plan-53's `from` contract? Decide and document either way.

#### Verification Notes

Full gate executed locally; every gate **PASSED**:

- `pnpm lint` (check:node · format:check · web · mobile · fsd:layout · api · observability · language · raw-strings ·
  persistence · spec · comments) — **PASS** (exit 0).
- `pnpm typecheck` (all 23 packages/apps) — **PASS** (exit 0).
- `pnpm test` (values · guards · all package/app vitest · `test:api` go test) — **PASS** (exit 0).
- `pnpm build:web`, `pnpm build:blog`, `pnpm vet:api`, `pnpm build:api` — **PASS** (exit 0).
- `node scripts/check-generated.mjs` — **PASS** (exit 0); generated proto/sqlc/messages/values are fresh.
- `node scripts/check-node-version.mjs` — **PASS**.

**Toolchain parity (honest caveat).** Local runtime is **Node v24.18.0**; `.node-version` pins **22.22.1** (what CI
installs). `check-node-version.mjs` deliberately treats `.node-version` as a CI reproducibility pin and accepts any
local Node ≥ the `engines` floor (`>=22.13`), so this is by-design — but my gate results were produced under Node 24,
one major version ahead of CI's 22, so a Node-22-vs-24 runtime divergence would not have been caught here. pnpm
10.26.0 matches `packageManager`.

**CI parity.** `ci.yml` runs the full aggregate `pnpm check`, so every local gate has a CI counterpart. Two holes:
(1) CI provisions no Postgres, so all Go DB integration tests **skip** in CI and `admin/pg` has none (R002);
(2) no pinned Go toolchain in CI (R017). `deploy-backend.yml` fires on backend paths (validated the compose config +
build only, since `DEPLOY_ENABLED` gates the push/rollout).

**Enforcement probes.** `lint:persistence` allowlist correctly extended for the four admin tables + `ai_provider_keys`
and the two `admin_stats` global queries (`scripts/check-persistence-isolation.mjs:15-43`) — the exemptions match the
sanctioned §4 cross-user surface. Guards confirmed narrower than their rules in R008/R011/R012/R013.

**Notable REFUTED candidates** (checked, not findings — recorded so they aren't re-raised):

- Outer boundary leaking message/metadata/stack on internal errors — REFUTED; `MaskedInternal` builds a fresh
  `Internal("internal server error")` with empty metadata (`error.go:50-60`), routed for every Internal/Unknown
  (`interceptors.go:104-120`), proven by `TestStructuredInternalErrorsAreStableAndReported`.
- `request_id` empty on a failed RPC — REFUTED; all three failure paths derive it via
  `requestIDFromContextOrRequest` → `NewID()` fallback (`interceptors.go:158-167`).
- Reason registry drift (unwired/dup/mismatched reason↔code) — REFUTED; all four contexts' reasons are wired,
  every `errors.md` row maps, `packages/errors` mirrors the identical set, codes spot-checked.
- CC8 cross-context boundary — REFUTED (clean); `internal/admin` imports only `platform`; `admin/pg` imports `dbgen`
  only; `internal/ai` imports no admin; ports are consumer-owned.
- Grant is a single cross-context transaction — REFUTED; it is an idempotent pairing (twinkle earn then admin tx,
  both dedup on the id) — decoupled and retry-safe _when a stable id is supplied_ (see R003).
- dev-auth bypass reachable in production — REFUTED; `DevMode` wired only from `truthy(COSIMOSI_DEV_AUTH)`
  (`cmd/api/admin.go`), correct-by-design.
- Plaintext key leak / logging — REFUTED; `GetAIConfig`/`ListProviderKeys` carry only `key_set` + masked hint; SQL
  selects `key_hint`, not ciphertext; `Disabled` cipher fail-closes writes.
- job77 `base_url` residue in the seam — REFUTED; removed everywhere (voyage endpoint const, anthropic SDK default,
  no `BaseURL` in config/migration/proto). (Doc-only residue in plan 58 → R018.)
- StrictMode double facade / double `onAuthStateChange` — REFUTED; facade created in a ref guard (`react.ts:29-30`),
  runs once. Mobile uses no StrictMode.
- Data race / half-init on adapter rebuild — REFUTED; `r.fp`/`r.built` guarded by `r.mu`; `NewAdapters` returns a
  complete set or leaves state unchanged on error.
- Comment plan/job-number hygiene in the auth + error files — REFUTED (clean); the `T0xx`/`Ax` tokens are confined to
  the `internal/ai`/`internal/admin` backend files (R011).

**Edge not filed as a finding:** transport-level failures rejected by the Connect framework _before_ the interceptor
chain (unknown-procedure 404, unsupported method) carry no `ErrorInfo`/`request_id` detail — only the HTTP
`X-Request-Id` header. Codec/decode errors do propagate through the chain and are covered.

#### Candidate Jobs

1. **Job A — admin AI-config runtime safety** (R001, R020): close the cleared/deselected-key hard-fail (guard the
   destructive action or fall through to env→mock), document the shared `LLM_KEY_ENCRYPTION_KEY` requirement across
   api/worker, optionally dispose the prior adapter on rebuild.
2. **Job B — admin integrity + coverage** (R002, R003, R004, R015): server-enforce the grant idempotency key
   (revive `ErrGrantIDRequired`), refuse seed-by-email revoke, add `internal/admin/pg` + `runtime.go` tests, strengthen
   the masking test, and decide CI Postgres provisioning.
3. **Job C — admin console FE error UX** (R005, R006, R009, R012): route all admin errors through the plan-59
   `useErrorToast`/`presentAppError` seam, add `isError` branches to every dashboard, surface mutation failures, and
   i18n the hardcoded copy.
4. **Job D — web OAuth failure surfacing + parity** (R007, R016, optionally R019): detect the OAuth error param on the
   web return and drive the machine to `failed`, align the login `method` default with mobile, and address the auth
   lifecycle nits.
5. **Job E — error-taxonomy test + gate hardening** (R008, R013): add a behavioral unmapped-cause→`Internal` test and
   a production hard-gate + comment fix for `COSIMOSI_ERROR_DETAIL`.
6. **Job F — cross-cutting hygiene** (R010, R011, R014, R017, R018): promote `error-toast` to `@cosimosi/errors`, strip
   the `T0xx`/`Ax` comment tokens (and tighten `lint:comments`), delete the dead admin helpers, pin Go in CI, and fix
   the plan-58 `baseURL` doc drift.
