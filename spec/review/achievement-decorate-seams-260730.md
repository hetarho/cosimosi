---
gusta-kind: review
---
# REVIEW achievement-decorate-seams-260730
> st:converted@260730 | scope:all | at:439628a9 | base:ARCH@1

## summary
- Jobs 94-115 achievement, decorate and shared-seam audit — legacy code review 10 (2026-07-30); 7 findings, 7 adopted into tasks
- Fn = legacy R0nn (F1 = R001); the full report is kept verbatim under notes

## findings
- F1 [o] P1 backend `achievement` claim lifecycle + both apps' achievement list: A post-commit payout failure strands an achievement reward permanently, with no recovery surface →T122
- F2 [o] P2 `packages/ui` toast queue + both apps' achievement notice host: `SESSION_SCOPED_TOAST_OWNERS` has no consumer, and the SSOT it claims to be is contradicted by two duplicated literals →T123
- F3 [o] P2 FSD promote-on-reuse + `scripts/lint-fsd-layout.mjs` coverage: `AchievementNoticeHost.tsx` is byte-identical in both apps, and the FSD gate structurally cannot see it →T123
- F4 [o] P2 `apps/api/internal/achievement/rpc` test coverage: The achievement RPC handler is the only context adapter with no test, and it owns two total-by-convention mappings →T125
- F5 [o] P3 backend `achievement` catalog / composition root: The catalog's reward-XOR invariant is test-only, while its sibling invariant is boot-enforced →T122
- F6 [o] P3 `scripts/lint-comment-history.mjs` scope vs `spec/principle/code-comments.md`: `lint:comments` cannot see `proto/`, and the transport SSOT carries seven plan-number comments →T124
- F7 [o] P3 backend `store` ↔ `achievement` counter reporting: An achievement-granted ornament never reports `ornament_owned`, so the reach counter lags the table →T126

## notes
- legacy report, verbatim (headings demoted):

### Code Review 10: Jobs 94-115 achievement, decorate and shared-seam audit

> Read-only code-quality and architecture review. This report records refactor
> opportunities only; implementation belongs in `spec/jobs/`. Write it in English.

#### Scope

Read-only audit of the hand-written source in `git diff 89fb5bdd..HEAD` — everything after review 09's
baseline, i.e. jobs 94–115 (680 hand-written files across 48 commits):

- the refactor batch that closed review 09 (jobs 94–99: job-queue test isolation, locale reactivity,
  invite fail-closed, withdrawal retention, cross-app parity, gate scope);
- the twinkle economy redefinition (jobs 100–102): the two twinkle kinds, purchase-vs-recall spend
  separation, and the ledger page;
- the diary surfaces (jobs 105–107): search/filter, list completion, and the calendar month view
  (`packages/universe/src/diary-calendar.ts` and both apps' `features/diary-calendar`);
- the palette work (jobs 108–109 + change 07): per-mood emotion-color onboarding and the retirement
  of the named-palette registry;
- the ornament/decorate epic (jobs 110–112): the in-code ornament catalog, `store.Decorate`, and the
  decoration panel on both platforms;
- **the achievement epic (jobs 113–115)** — the primary focus, as the newest and least-reviewed code:
  `apps/api/internal/achievement/**` (catalog, counters, record, claim, purge, pg, rpc), migration
  `00025`, `db/queries/achievement/achievement.sql`, the composition root's four cross-context edges
  (`apps/api/cmd/api/achievement.go`), `proto/cosimosi/achievement/v1/achievement.proto`, the new
  `packages/achievement` package, the shared `packages/ui` toast-queue + Progress primitives, and both
  apps' `features/achievement-list` / `features/achievement-notice`;
- the gate scripts touched by the batch (`scripts/check-persistence-isolation.mjs`,
  `scripts/lint-fsd-layout.mjs`, `scripts/lint-comment-history.mjs`) and `apps/web/steiger.config.js`.

Excluded: generated output (`internal/gen`, `db/gen`, `_pb.ts`, `values.gen.*`, Paraglide `src/gen/`),
native `ios/`·`android/` scaffolding, deletions, `pnpm-lock.yaml`, and `spec/**` prose. This report
changes no runtime code and proposes no schema change.

#### Grounding

- Branch/worktree: `main` at `f5f4ea35`, clean working tree at report start.
- Commands (full detail in **Verification Notes**):
  - `node -v` / `pnpm -v` → v24.18.0 / 10.26.0 against `engines.node >=22.13` and `.node-version` 22.22.1.
  - `pnpm check` — **FAIL (exit 2)** on the first run, then **PASS (exit 0)** after
    `pnpm install --frozen-lockfile`. The first failure was a stale local `node_modules`, not a repo
    defect — see Verification Notes.
  - `diff`/`cmp` sweeps of every same-relative `apps/web/src` ↔ `apps/mobile/src` file pair.
- Docs consulted: `spec/ARCHITECTURE.md` §1–§5 (esp. §2.3–2.9, §3.1–3.5, §4), `spec/concept.md` §9–10
  ([I1]–[I11] + the guardrail table), `spec/ubiquitous-language.md`, `spec/values.yaml`,
  `spec/principle/code-comments.md` (via `scripts/lint-comment-history.mjs`), `spec/code-review/09`.
- Constraints: read-only. No code, schema, or spec file was modified.

#### Architecture Baseline

The rules judgment was measured against:

- **Backend domain-first Go (§2.3–2.4).** Context packages own behavior; `pg`/`rpc` are adapters that
  map row↔domain and proto↔domain; ports are consumer-declared; `cmd/` is the only place that sees
  every concrete. Cross-context integration goes through published behavior, never another context's
  tables (§2.3).
- **Forbidden patterns (§2.9).** No business logic in the RPC handler (#7); no computed relationship as
  source of truth (#3); no proto/sqlc types inward (#4); no implementation-side interfaces (#6).
- **Derived, not stored (§4).** Anything computable from stored facts is computed at read time.
- **Config is generated (§4).** Tuning scalars flow `spec/values.yaml` → `pnpm gen:values`, never as
  code consts.
- **Per-user isolation (§4).** Every product table carries `user_id`; every statement is conjunctively
  scoped; enforced semantically by `pnpm lint:persistence`.
- **FSD + promote-on-reuse (§3.1, §3.5).** Six layers, one-way imports. "If two slices need the same
  thing it promotes **down** a layer — never copied sideways." Pure cross-app code lives in
  `packages/`; a `*.native.tsx` sibling exists only where a primitive genuinely differs.
- **Gates fail loudly (§4).** No warning suppression, no force-exit; every documented rule needs an
  executable guard _and_ a probe proving a violation fails.
- **The constitution.** `[I1]` (the system never deletes; only the user's own withdrawal),
  `[I11]` (customization cannot touch the meaning layer), and the guardrail table's ban on giving
  emergent structures a type or table.

The achievement epic holds up unusually well against this baseline: the catalog is code rather than a
table ([I1]/§2.9 #3), progress is derived at read time, the context imports neither the economy nor the
ornament catalog (both arrive as consumer-owned ports closed at the composition root), the service is
deliberately given **no clock** so a streak condition is unexpressible, and boot-time reconciliation
refuses to start on producer/catalog counter-key drift. The findings below are mostly at the seams
around it, not in its core.

#### Findings

##### R001 A post-commit payout failure strands an achievement reward permanently, with no recovery surface

- Priority: **P1**
- Area: backend `achievement` claim lifecycle + both apps' achievement list
- Evidence:
  - `apps/api/internal/achievement/claim.go:36-78` — `ClaimAchievement` commits `claimed_at` inside
    `InAchievementTx`, then calls `s.payReward(...)` **after** the commit.
  - `apps/api/internal/achievement/claim.go:114-133` — `payReward` returns
    `ErrRewardUnavailable` if either leg fails; nothing rolls back the stamp.
  - The design intends this to self-heal. `claim.go:27-31`: _"That leaves exactly one intermediate
    state — claimed but uncredited, after a crash — and it is RECOVERABLE rather than lost: a repeat
    claim falls through as a replay and pays through the same dedup keys."_ Echoed at
    `apps/api/internal/achievement/errors.go:57-60` and `rpc/reasons.go:11-13`.
  - But the read cannot express the intermediate state:
    `apps/api/internal/achievement/service.go:85` sets `entry.Claimed = record.ClaimedAt != nil` —
    claimed-and-paid and claimed-and-unpaid are the same wire value.
  - So the client hides the affordance: `packages/achievement/src/progress.ts:18-21`
    (`if (entry.claimed) return 'claimed'`) and
    `apps/web/src/features/achievement-list/ui/AchievementRow.tsx:41-48` — the `Button` renders only
    for `state === 'claimable'`. Same on mobile (`apps/mobile/.../AchievementRow.tsx`).
  - The one thing holding the recovery window open is a **stale client cache**.
    `apps/web/src/features/achievement-list/ui/AchievementList.tsx:80-88` deliberately does _not_
    invalidate on the payout refusal: _"Every other refusal — including the payout one, where the claim
    IS recorded — leaves the row as it is so the button stays pressable and the replay can heal it."_
  - That window is closed by any of **twelve** other call sites. `useInvalidateAchievements()` is
    called from `StardustOverlay.tsx:59`, `DeletionFlowSheet.tsx:105`, `DecorationPanelSheet.tsx:71`,
    `GistViewSheet.tsx:84`, `RecallFlowSheet.tsx:182`, `DiaryReaderBlock.tsx:215` — on **both**
    platforms. One refetch answers `claimed: true`, the button is gone for good.
  - No server-side reconciliation exists: `grep -rni "unpaid\|reconcile.*claim" apps/api --include='*.go'`
    returns nothing, `apps/api/cmd/worker/main.go` registers only the withdrawal purge leg
    (`main.go:73`), and the admin context has no achievement surface at all
    (`grep -rn achievement apps/api/internal/admin proto/cosimosi/admin` → empty).
- Why it matters: a single transient failure of `twinkle.EarnAchievementReward` or
  `store.GrantOwnership` — a pooler blip, a deploy restart between the commit and the payout — silently
  and permanently destroys a user's reward. Both the capstone ornaments (`star_500`,
  `shared_neuron_8`) and every tier-3 stardust payout (400 twinkle) are exposed. The user is told
  "받음"; the operator has no query that finds the gap; the code's own stated guarantee is unreachable.
  This is the one finding in the batch where the documented invariant and the shipped behavior
  disagree about something the user can lose.
- Recommendation: make the unpaid state representable and reachable, rather than relying on cache
  staleness. Cheapest correct shape: since `claim_id` is already the dedup key both legs carry, add a
  `paid_at TIMESTAMPTZ` (or a `reward_settled BOOLEAN`) to `achievement_progress`, stamp it in
  `payReward`'s success path, and surface `claimed && !paid` as a distinct `ClaimState` (`'unpaid'`)
  whose affordance is "받기 다시 시도". Add a worker sweep over `claimed_at IS NOT NULL AND paid_at IS
NULL` so recovery does not depend on the user pressing again at all — the legs are already idempotent
  on the claim id, so the sweep needs no new dedup reasoning. Failing that, at minimum keep the row
  `claimable` server-side until the payout lands.
- Suggested job split: one job — "achievement claim settlement is durable and recoverable" — covering
  the migration, `payReward`, the proto field, `progress.ts`, both `AchievementRow`s, and the worker
  sweep. R005 belongs with it.

##### R002 `SESSION_SCOPED_TOAST_OWNERS` has no consumer, and the SSOT it claims to be is contradicted by two duplicated literals

- Priority: **P2**
- Area: `packages/ui` toast queue + both apps' achievement notice host
- Evidence:
  - `packages/ui/src/toast-queue.ts:60-65` declares the constant with an explicit SSOT rationale:
    _"The owners whose entries belong to one signed-in session. Named here rather than in either app so
    the session boundary and the pushing surface cannot disagree about the tag — and so adding a
    session-scoped toast is one edit in one place."_
  - It is re-exported from `packages/ui/src/index.ts:10` and `packages/ui/src/index.native.ts:19`.
  - It has **zero consumers**. `grep -rn "SESSION_SCOPED_TOAST_OWNERS" apps packages` matches only the
    declaration and the two barrels.
  - The tag it is supposed to own is instead a private literal, duplicated per app:
    `apps/web/src/features/achievement-notice/ui/AchievementNoticeHost.tsx:56` and
    `apps/mobile/src/features/achievement-notice/ui/AchievementNoticeHost.tsx:56` both declare
    `const NOTICE_OWNER = 'achievement-notice'`.
  - There is also no "session boundary" consumer of the kind the comment describes: the host does its
    own per-`userId` drop (`AchievementNoticeHost.tsx:44-49`), so the constant's stated purpose is
    served by nobody.
- Why it matters: three copies of one magic string with a comment asserting there is one. The next
  session-scoped toast owner will be added to whichever copy the author happens to find, and the
  drop-on-scope-change will silently miss it — the exact failure the constant was written to prevent.
  A comment that contradicts the code is worse than no comment (`spec/principle/code-comments.md`).
- Recommendation: pick one direction and make it true. Either (a) delete
  `SESSION_SCOPED_TOAST_OWNERS` and let each host own its tag — then fix the comment; or (b) preferred,
  give it the consumer it describes: export the owner tag as a named constant from `packages/ui`
  (`ACHIEVEMENT_NOTICE_TOAST_OWNER`), have both hosts import it, and move the scope-change drop into
  the session boundary iterating `SESSION_SCOPED_TOAST_OWNERS` — which also removes the duplicated
  `userId`-watching effect from both hosts. (b) composes with R003.
- Suggested job split: one job with R003 — "the achievement notice host is one shared seam".

##### R003 `AchievementNoticeHost.tsx` is byte-identical in both apps, and the FSD gate structurally cannot see it

- Priority: **P2**
- Area: FSD promote-on-reuse + `scripts/lint-fsd-layout.mjs` coverage
- Evidence:
  - `cmp apps/web/src/features/achievement-notice/ui/AchievementNoticeHost.tsx
apps/mobile/src/features/achievement-notice/ui/AchievementNoticeHost.tsx` → **identical** (56 lines).
    `features/achievement-notice/index.ts` is identical too.
  - The file is platform-pure: it renders nothing (`return null`, line 52), touches no DOM and no RN
    element, and its only app-relative import is `../../../shared/i18n/index.ts`.
  - The duplication is 40 lines of real logic, not a barrel: the `pushNotice` shape, the
    `formatNotice` resolver, and the subtle `lastUserId` ref effect whose comment
    (lines 42-43) explains a development-mode double-effect hazard — reasoning that now has to be
    maintained in two places.
  - `packages/achievement/src/react/unlock-notice.ts:8-11` states the intended shape and names this
    exact risk: _"Both apps' hosts are a short shell over this … the body was duplicated
    byte-for-byte at first, which is exactly the drift the promote-on-reuse rule prevents (an edit had
    to be written twice, and the next one would eventually be written once)."_ The extraction stopped
    one layer short.
  - The R4 guard cannot catch it. `scripts/lint-fsd-layout.mjs:29-30`:
    `PURE_MODULE_SEGMENT = /(^|\/)(api|model|lib|config|shared)(\/|$)|(^|\/)app\/(providers|model)(\/|$)/`
    — a path under `features/<slice>/ui/` matches no arm, so `lint-fsd-layout.mjs:135-155` skips the
    pair before hashing it. `pnpm lint:fsd:layout` passes.
- Why it matters: ARCHITECTURE §3.1 says duplication "promotes **down** a layer — never copied
  sideways", and §3.5 restricts a native sibling to primitives that "genuinely differ". This one does
  not differ at all. The gate that exists to enforce exactly this reports success, so the rule is
  documented-but-unenforced for the whole `ui` segment — and `ui` is where a platform-pure hook shell
  most plausibly lands.
- Recommendation: promote the body into `packages/achievement/src/react/unlock-notice.ts` as
  `useAchievementNotice({ push, dropByOwner, userId, formatNotice })`, leaving each app a genuine
  shell that only resolves `m.achievement_notice` and the toast queue. Then widen R4: a file under a
  `ui` segment that contains no platform import (no `react-native`, no JSX intrinsic beyond none, no
  DOM global) is a pure module for R4's purposes. Add a probe fixture so the widened rule is proven to
  fail, per §4's "enforced, not hoped".
- Suggested job split: one job with R002. The R4 widening can also absorb R006's guard-scope fix.

##### R004 The achievement RPC handler is the only context adapter with no test, and it owns two total-by-convention mappings

- Priority: **P2**
- Area: `apps/api/internal/achievement/rpc` test coverage
- Evidence:
  - `ls apps/api/internal/*/rpc/*_test.go` → `account`, `admin` (×2), `memory`, `store`, `twinkle`.
    `apps/api/internal/achievement/rpc/` contains only `reasons.go` and `server.go`.
  - Confirmed by the gate's own output: `pnpm test:api` reports
    `? github.com/cosimosi/api/internal/achievement/rpc [no test files]`.
  - What is untested:
    - `rpc/server.go:103-126` `protoAxis` — a 9-arm switch that is total only by convention, with
      `default:` falling through to `ACHIEVEMENT_AXIS_UNSPECIFIED`. A tenth axis added to
      `catalog.go:24-33` without a proto arm serializes silently as UNSPECIFIED; the FE groups by the
      wire value (`packages/achievement/src/achievement.ts:45-59`, deliberately response-driven), so
      the rows render under an unresolvable heading rather than failing.
    - `rpc/server.go:131-144` `domainError` — the error→reason classification, including the
      `ErrRewardUnavailable → CodeUnavailable/reasonRewardUnavailable` arm that R001's entire recovery
      story depends on, and which the FE branches on at `AchievementList.tsx:83-88`.
    - `rpc/server.go:51-54` the RFC3339 `achievedAt` formatting and its zero-time empty-string case.
  - A wire-type asymmetry also sits unexercised here: `rpc/server.go:60` maps the same quantity as
    `int32(entry.Reward.Twinkle())` while `rpc/server.go:89` maps it as `int64(result.TwinkleAmount)`,
    which is why `packages/achievement/src/achievement.ts:30` reads `rewardTwinkle` directly but
    `react/claim.ts:30` must wrap `grantedTwinkle` in `Number()`.
- Why it matters: this is the anti-corruption boundary (§2.4) for the newest context, and the batch's
  most consequential error path runs through it. Every sibling context treats its handler as
  test-worthy; this one is the exception, and a green `pnpm check` proves nothing about it. Note the
  epic _is_ otherwise well covered — `catalog_test.go`, `counters_test.go`, `record_test.go`,
  `claim_test.go`, `service_test.go`, plus a real-DB `pg/store_integration_test.go` and
  `cmd/api/achievement_integration_test.go` — which makes the handler gap look like an oversight
  rather than a decision.
- Recommendation: add `apps/api/internal/achievement/rpc/server_test.go` in the shape of
  `store/rpc/server_test.go`: assert `protoAxis` is total over `achievement.Catalog()`'s axes (so a new
  axis fails the test rather than degrading the wire), table-test `domainError` over all five
  sentinels, and cover the blank-id and zero-`AchievedAt` cases. Settle `rewardTwinkle` on one wire
  width while the proto is still young.
- Suggested job split: one job — "achievement transport adapter coverage and wire-type consistency".

##### R005 The catalog's reward-XOR invariant is test-only, while its sibling invariant is boot-enforced

- Priority: **P3**
- Area: backend `achievement` catalog / composition root
- Evidence:
  - `apps/api/internal/achievement/types.go:31-33` states the invariant and names its owner: _"Reward
    is one leg, exactly: a stardust tier, or an ornament id — never both, never neither (the catalog
    self-test's invariant)."_
  - It is checked only in `apps/api/internal/achievement/catalog_test.go:48-53`.
  - The adjacent invariant is enforced at boot instead:
    `apps/api/cmd/api/achievement.go:135-152` `reconcileAchievementRewardOrnaments` already iterates
    `achievement.Catalog()` and refuses to start when a reward names an ornament the store catalog does
    not publish as achievement-only.
  - The consequence of a neither-leg row is not a benign no-op: `Reward.Twinkle()`
    (`types.go:41-52`) returns `0` for `RewardTierNone`, `payReward` (`claim.go:128-129`) passes it to
    `EarnAchievementReward`, and `apps/api/internal/twinkle/service.go:436-438` rejects
    `amount <= 0` with `ErrGrantAmountInvalid` → wrapped as `ErrRewardUnavailable`. Every user who
    claims that row lands in R001's stranded state, deterministically.
- Why it matters: two invariants of equal weight over the same table, enforced at two different
  strengths. The test does run in CI, so this is defense-in-depth rather than a live defect — but the
  boot guard is already looping over the same rows, so closing it is ~4 lines, and the failure mode it
  prevents is silent permanent value loss rather than a crash.
- Recommendation: move (or mirror) the XOR check into `reconcileAchievementRewardOrnaments`, renaming
  it to something like `reconcileAchievementRewards`, so a malformed catalog row fails the boot the way
  an unpublished ornament id already does. Keep the unit test.
- Suggested job split: fold into R001's job — same file, same failure mode.

##### R006 `lint:comments` cannot see `proto/`, and the transport SSOT carries seven plan-number comments

- Priority: **P3**
- Area: `scripts/lint-comment-history.mjs` scope vs `spec/principle/code-comments.md`
- Evidence:
  - `scripts/lint-comment-history.mjs:45` forbids `/\bplan[-\s]?\d/i` as process narration.
  - Its scope excludes proto twice over: `SRC_GLOBS = ['apps/web/src', 'apps/mobile/src', 'apps/api',
'packages', 'scripts']` (line 13) does not include `proto/`, and
    `CODE_EXT = /\.(go|[mc]?[jt]sx?|sql)$/` (line 17) does not match `.proto`.
  - `grep -rniE '\b(plan|job) ?[0-9]+' proto --include='*.proto'` → 7 hits, all in
    `proto/cosimosi/memory/v1/memory.proto`: lines 5, 6, 20, 23, 138, 146, 256 (e.g. line 5,
    _"MemoryService owns the encode write contract (plan 20: SplitDiary / ReviseSplit / LaunchStars)"_).
  - They propagate into generated code that the guard deliberately exempts
    (`SKIP_FILE` at line 15 covers `_gen.go`/`.pb.go`/`_connect.go`), so the narration reaches
    `internal/gen/.../memory.pb.go:553` and `packages/api-client/src/gen/.../memory_pb.ts:232`
    while remaining invisible to the gate. The achievement, store, twinkle, account and admin protos
    are clean, so this is inherited from earlier batches — but nothing stops the next proto edit from
    adding more.
  - `pnpm lint:comments` passes on the current tree.
- Why it matters: `proto/` is the single transport contract (§2.7) shared by the Go server and both TS
  clients — the highest-leverage comment surface in the repo, and the only source root the timeless-
  comment rule is documented for but not enforced on. The exemption for generated files is correct;
  the gap is that their _source_ is unguarded, so the rule has no executable owner anywhere along the
  chain.
- Recommendation: add `proto` to `SRC_GLOBS` and `.proto` to `CODE_EXT` (the `//` marker in `COMMENT`
  already matches proto comments), clean the seven lines in `memory.proto` to state the contract
  without the plan number, and regenerate. Keep the change tight — the guard's own header warns a false
  positive breaks all of `pnpm lint`.
- Suggested job split: one hygiene job with R003's guard widening — both are `scripts/*` gate-scope
  edits plus a small cleanup.

##### R007 An achievement-granted ornament never reports `ornament_owned`, so the reach counter lags the table

- Priority: **P3**
- Area: backend `store` ↔ `achievement` counter reporting
- Evidence:
  - `apps/api/internal/store/service.go:143-167` `GrantOwnership` is the shared entry point for both
    ownership legs (its own comment, line 135: _"Both legs land here — the purchase and the achievement
    reward"_). It inserts the ownership row and reports **no** achievement counter.
  - The only `ornament_owned` producer is the decorate path:
    `apps/api/internal/store/decorate.go:345` reports it as
    `len(ownedIDs)+len(acquired)`, and only when `len(changedKinds) > 0`
    (`decorate.go:339-341`).
  - So claiming `star_500` or `shared_neuron_8` — the two ornament capstones
    (`apps/api/internal/achievement/catalog.go:83,107`) — grows ownership without moving the counter
    that `ornament_3` / `ornament_8` / `ornament_15` (`catalog.go:118-120`) read.
- Why it matters: bounded and self-healing rather than wrong — `ornament_owned` is a **reach** counter
  (`counters.go:131`), so the next decoration save that changes something reports the true total and
  `GREATEST` catches up. But a user who claims a capstone and then never re-decorates sits below the
  ownership tier they have actually reached, and the delay is invisible. `decorate.go:326-331` already
  documents an accepted one-save lag for concurrent saves; this second, longer-lived lag is not
  documented anywhere.
- Recommendation: decide and record which it is. Either report `ornament_owned` from the grant path
  (it would need the ownership count, so likely a small read inside `GrantOwnership`'s transaction), or
  state the lag explicitly next to `decorate.go`'s existing note so the next reader does not treat it
  as a bug. Prefer the former: the counter is a high-water mark, so an extra report can only ever be
  correct or a no-op.
- Suggested job split: small backend job, groupable with R005 under "achievement counter and reward
  edge cases".

#### Cross-Cutting Themes

- **The comment is the specification, and it has started to outrun the code.** This batch's comments
  are unusually good — they carry the _why_, name the alternatives rejected, and cite invariants. That
  makes them load-bearing, and three findings are cases where the prose asserts a property the code
  does not have: the recoverable-claim guarantee with no client that can trigger it (R001), the
  single-source owner tag that is duplicated twice (R002), and the "short shell over the package" host
  that is a byte-identical fork (R003). The root cause is not carelessness — it is that a comment
  describing an _intended end state_ was written while the last extraction step was still pending, and
  nothing executable notices the difference.
- **Guard scope drifted behind where files actually live.** Two guards pass because their path/segment
  filters no longer reach the code the rule is about: R4's `PURE_MODULE_SEGMENT` misses
  `features/*/ui` (R003), and the comment lint's `SRC_GLOBS`/`CODE_EXT` miss `proto/` (R006). Both were
  correct when written. Neither is wrong about _what_ to forbid — only about _where_ to look. Worth a
  standing habit: when a new file kind or segment starts holding pure/SSOT content, re-read the guard
  that claims to cover it.
- **Cross-context payout is transactionally honest but operationally incomplete.** The decision to pay
  rewards _after_ the claim commits is right (§2.3 — achievement must not own twinkle's or store's
  tables), and both legs are genuinely idempotent on the claim id. What is missing is the other half
  of that trade: an at-least-once design needs a retry driver. R001 and R005 are the same hole seen
  from two angles, and R007 is the mirror image — a cross-context _report_ that no path drives.
- **Enforcement asymmetry between siblings.** Equal-weight invariants get unequal strength: the
  ornament-publication check runs at boot while the reward-XOR check is a unit test (R005); five
  contexts test their RPC adapter and one does not (R004). Both are cheap to level up precisely because
  the stronger mechanism already exists next door.

#### Questions / Tradeoffs

- **R001's shape.** A `paid_at` column is the honest fix but touches the migration chain and the proto.
  A cheaper variant — keep the row `claimable` until the payout lands — needs no schema change, but
  makes `claimed_at` no longer mean "the user pressed the button", which the double-payout guard
  (`achievement.sql:63-68`) currently relies on. Worth deciding before the job, not during it.
- **Does the worker sweep need a cap?** An unpaid-claim sweep that retries a permanently-failing leg
  (e.g. a catalog row whose ornament was unpublished) would retry forever. The boot reconciliation
  (`achievement.go:135-152`) makes that specific case unreachable, so a plain unbounded sweep may be
  acceptable — but it deserves an explicit note rather than silence.
- **R003's promotion and the i18n seam.** The host's only genuinely app-local dependency is
  `shared/i18n`. Promoting the body means the shared hook takes `formatNotice` (already its shape) plus
  `dropByOwner` and `userId`. That is four injected params for a ~15-line shell — acceptable, but if it
  grows further the honest answer may be a shared `packages/achievement/react` host that takes a copy
  resolver, matching how `packages/errors/src/react-toast.tsx` already handles the same tension.
- **Is `SESSION_SCOPED_TOAST_OWNERS` worth keeping at all?** With exactly one session-scoped owner, (a)
  delete-and-fix-the-comment is defensible and smaller. It only earns its keep at the second owner.
- **`rewardTwinkle` as int32 vs int64.** Harmless today (max 400, per `values.yaml:463`). Changing it
  is a proto edit and a regen; leaving it is a permanent small inconsistency at the boundary. Cheap
  now, never cheaper.

#### Verification Notes

**What ran.**

| Gate                             | Result            | Notes                                                     |
| -------------------------------- | ----------------- | --------------------------------------------------------- |
| `node -v` / `pnpm -v`            | **PASS**          | v24.18.0 / 10.26.0 vs `engines.node >=22.13`              |
| `pnpm check` (run 1)             | **FAIL — exit 2** | stale local `node_modules`; not a repo defect — see below |
| `pnpm install --frozen-lockfile` | **PASS**          |                                                           |
| `pnpm check` (run 2)             | **PASS — exit 0** | full gate green on the clean tree at `f5f4ea35`           |

Run 2 covered every stage: `check:node`, `format:check`, `lint:web` (oxlint + steiger + boundaries +
boundary probe), `lint:mobile`, `lint:fsd:layout`, `lint:api`, `lint:observability`, `lint:language`,
`lint:raw-strings`, `lint:style-escapes`, `lint:persistence`, `lint:spec`, `lint:comments`, all 23
`typecheck:*`, all 24 `test:*`, `build:web`, `build:blog`, `vet:api`, `build:api`, `check:gen`.

**The run-1 failure, honestly.** `typecheck:auth` failed with
`src/user-state-reset.ts(2,37): error TS2307: Cannot find module '@cosimosi/store'`. This was a **local
environment defect, not a finding**: `packages/auth/package.json` declares
`"@cosimosi/store": "workspace:*"` and `pnpm-lock.yaml:469-490` records
`version: link:../store`, but `packages/auth/node_modules/@cosimosi/` held no `store` symlink because
the tree had not been re-installed since the dep was added. CI runs
`pnpm install --frozen-lockfile` before `pnpm check` (`.github/workflows/ci.yml`), so CI was never
affected. Recorded here because the first `pnpm check` of any review is worthless until the install is
known-fresh.

**CI parity — checked, and it holds.** `.github/workflows/ci.yml` runs exactly `pnpm check`, so every
local gate has a CI counterpart by construction; the Go toolchain is pinned to 1.26 and Node comes from
`.node-version`. No gate is CI-only or local-only.

**Integration tests genuinely execute — a candidate I expected to confirm and could not.** All 15
`*_integration_test.go` files call `t.Skip` when `COSIMOSI_TEST_DATABASE_URL`/`DATABASE_URL` is unset
(e.g. `apps/api/internal/achievement/pg/store_integration_test.go:255-262`), and `ci.yml` declares no
`services: postgres` — which reads like a hole where all SQL correctness silently skips. It is not.
`scripts/go-check.mjs:83-85` runs `pnpm db:migrate` before the test plan, `scripts/db.mjs:52` runs
`docker compose up -d --wait postgres` itself, and `go-check.mjs:108-110` injects the URL. Run 2's log
confirms it end to end: `goose: successfully migrated database to version: 25`, then
`✓ api test passed`. Migration `00025` and the achievement SQL were exercised against a real Postgres.

**Guard probes.** The self-verifying gates all reported their probes green in run 2:
`lint:raw-strings:probe`, `lint:comments:probe`, `lint:style-escapes:probe`, `lint:language:probe`
(visual/edge/synonyms), `probe-web-boundary.mjs`, `probe-mobile-boundary.mjs`, and
`check-persistence-isolation.test.mjs` + `lint-fsd-layout.test.mjs`. R003 and R006 are _scope_ gaps in
otherwise-working guards, not broken guards.

**REFUTED candidates** (raised, checked, dismissed — recorded so they are not re-raised):

- _Node version drift between local (24.18.0) and the CI pin (22.22.1)._ Deliberate and documented.
  `scripts/check-node-version.mjs:22-25` states the pin is "a reproducibility pin, not a local hard
  requirement", and the gate actively checks the pin has not fallen below `engines` (lines 33-35). An
  executable pin exists. Not a finding.
- _Integration tests skip in CI for want of a Postgres service._ Refuted above — `db:migrate`
  self-provisions.
- _`RequireCounterMode` / `RequireCatalogID` / `RequireForwardDelta` / `RequireReachLevel` are
  seams without consumers_ (the comment at `types.go:96-99` claims "every write path … asks these
  functions"). All four have production callers in `apps/api/internal/achievement/pg/store.go:184,187,
208,211,257,281`, and `KnownCounterKey` at `store.go:88`. The comment is accurate.
- _`ClaimAchievement` treats "row exists, unclaimed" as an already-claimed replay_
  (`claim.go:64-67` checks `record != nil` without inspecting `ClaimedAt`). Unreachable:
  `ClaimAchievementReward` (`achievement.sql:63-68`) carries `AND claimed_at IS NULL`, so an existing
  row with a null `claimed_at` would have been updated and returned `claimed = true`. Zero rows plus a
  present row implies already-claimed. Sound as written.
- _Timezone shift in the diary calendar._ Explicitly designed against.
  `packages/universe/src/diary-calendar.ts:8-11` bans `new Date(iso)` by rule, and every step is
  integer `(y, m, d)` arithmetic — own leap rule (line 42-45), Sakamoto weekday (line 50-62),
  lexicographic date comparison (line 153-158). `resolveCalendarMonth` reads only
  `getFullYear`/`getMonth`, which are local by definition.
- _`shiftMonth`'s negative-modulo bug_ (`diary-calendar.ts:64-68`: `(zeroBased % 12) + 1` yields month
  0 for negative input). Unreachable — `zeroBased = year * 12 + (month - 1) + delta` is ≥ 12 for any
  year ≥ 1, and `parseMonth` (line 71) requires `\d{4}`.
- _Hardcoded tuning in the achievement epic._ Clean. All six scalars flow through the config seam:
  `spec/values.yaml:454-477` → `values_gen.go:258-263` (`AchievementRewardTier1/2/3`,
  `RecoveryDecayStageMin`, `ClaimToastMs`, `UnlockNoticeMax`), consumed at `types.go:43-48` and
  `unlock-notice.ts:35`. No numeric literal that should be a value.
- _`achievement_progress` needs the `UNIQUE (user_id, claim_id)` constraint to be doing work._ It is
  redundant with the PK today (`claim_id` is derived as the achievement id, `claim.go:48`), but
  `00025_achievement_progress.sql:29-32` documents it as deliberate defence for the ledger's dedup
  identity. Not a defect.
- _`AchievementNoticeHost` / `AchievementList` mounted on only one platform._ Both mounted:
  `apps/web/src/app/routes/route-screens.tsx:69` and
  `apps/mobile/src/app/navigation/NavigationRoot.tsx:214`; the list at `MePage.tsx:19` (web) and
  `MePage.tsx:23` (mobile). Full parity.
- _The 47 byte-identical `index.ts` barrels across web/mobile._ Structurally required per-app public
  APIs (`export { X } from './ui/X.tsx'`), not duplicated logic. R4's exclusion of them is correct;
  R003 is specifically about the one file with a real body.
- _`Progress` primitive divergence between platforms._ Compared side by side
  (`packages/ui/src/primitives/progress.tsx` vs `progress.native.tsx`): identical clamping, identical
  ratio, and `accessibilityValue` deliberately mirrors the web's `aria-value*` triple. Correct fork.

#### Candidate Jobs

1. **Achievement claim settlement is durable and recoverable** — make the claimed-but-unpaid state
   representable (`paid_at` or equivalent), surface it as its own `ClaimState` with a retry affordance
   on both platforms, add the worker reconciliation sweep over unsettled claims, and lift the catalog's
   reward-XOR invariant into the boot guard beside `reconcileAchievementRewardOrnaments`. (R001, R005)
2. **The achievement notice host is one shared seam** — promote the duplicated host body into
   `packages/achievement`, give `SESSION_SCOPED_TOAST_OWNERS` the consumer its comment describes (or
   delete it and correct the comment), and remove the duplicated `NOTICE_OWNER` literals. (R002, R003)
3. **Widen the two guards that no longer reach their subject** — teach `lint-fsd-layout.mjs`'s R4 to
   treat a platform-import-free file under a `ui` segment as a pure module, add `proto/` + `.proto` to
   `lint-comment-history.mjs`, clean the seven plan-number comments in `memory.proto`, and add probe
   fixtures so both widened rules are proven to fail. (R003, R006)
4. **Achievement transport adapter coverage and wire-type consistency** — add
   `internal/achievement/rpc/server_test.go` (axis mapping total over the catalog, `domainError` table
   test, blank id, zero `AchievedAt`) and settle `rewardTwinkle` on one wire width. (R004)
5. **Achievement counter reporting edge cases** — report `ornament_owned` from `GrantOwnership`, or
   document the lag next to `decorate.go`'s existing concurrency note. (R007)
