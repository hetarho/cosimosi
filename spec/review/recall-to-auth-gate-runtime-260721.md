---
gusta-kind: review
---
# REVIEW recall-to-auth-gate-runtime-260721
> st:converted@260721 | scope:all | at:221e5d32 | base:ARCH@1

## summary
- Plans 35-53 runtime and architecture audit — legacy code review 5 (2026-07-21); 16 findings, 16 adopted into tasks
- Fn = legacy R0nn (F1 = R001); the full report is kept verbatim under notes

## findings
- F1 [o] P1 shared API transport / client-cache / plans 44, 46, 47: Five new read RPCs are rejected by the production cache-policy interceptor before network I/O →T065
- F2 [o] P1 backend / external trust boundary / Twinkle economy: Production Twinkle earn endpoints trust caller-created payments and nonexistent inviters →T066
- F3 [o] P1 backend / retention / privacy / async jobs: The 30-day hard-delete promise has no inactive-user trigger and leaves source text in job payloads forever →T067
- F4 [o] P1 backend / deletion graph integrity: Release/restore sealing is non-compositional and races every other graph writer →T068
- F5 [o] P1 backend / semanticization / async convergence: Consolidation can publish empty history, overwrite newer meaning, and double-downscale an interval →T069
- F6 [o] P1 web/mobile recall / read-model integration: Recall always renders “text unavailable” and discards the returned current text →T070
- F7 [o] P1 web/mobile paid recall and gist flows / state machines / economy idempotency: Dismissible paid requests and ambiguous retry paths can lose results and charge twice →T070
- F8 [o] P1 web/mobile time consent / server-client contract: Client-local “today” can bypass or spuriously require the UTC sync-consent gate →T070
- F9 [o] P1 web/mobile auth / Zustand lifetime / per-user isolation: Auth-scope changes clear Query only; global user data and action channels survive across accounts →T071
- F10 [o] P1 web/mobile palette preference lifecycle: Palette persistence is cross-session, rolls back to unsaved state, and misses the first-frame contract →T071
- F11 [o] P2 web/mobile provenance read UX: Provenance transport errors are rendered as an impossible empty history →T065
- F12 [o] P2 frontend/mobile architecture / FSD promote-on-reuse: Twenty pure web/mobile modules are copied sideways and mobile product pages live in app navigation →T072
- F13 [o] P2 shared 3D renderer / universe-render: Gist depth rendering contradicts its two-sided contract and mutates frame data during render →T073
- F14 [o] P3 emotion palette guardrail: The palette validator assigns red warmth to grayscale and can warn on a color with no hue →T071
- F15 [o] P2 quality gate / per-user isolation enforcement: The persistence isolation lint accepts a user_id reference or projection as if it were a predicate →T074
- F16 [o] P2 readiness / Jest / lint signal: Mobile tests and primary lints report lifecycle failures/warnings but still return success →T074

## notes
- legacy report, verbatim (headings demoted):

### Code Review 05: Plans 35-53 runtime and architecture audit

> Read-only code-quality and architecture review. This report records refactor
> opportunities only; implementation belongs in `spec/jobs/`. Write it in English.

#### Scope

Committed work after `7ddce15a314aa08ca0536ce840446a0783ff20f3`, through
`b36741c94cdfc8a3e6bc3a10f11f215500d6682f` on `develop`: 30 commits, 633 changed files,
42,830 insertions, and 1,241 deletions. The range implements plans 35-53 (star detail through
the auth/universe gate), plus the related CI, 3D, spec-scaffold, and overflow fixes.

The direct review target was hand-written product and test code. Generated proto/sqlc/messages/values,
native scaffolding, and deleted files were excluded as primary targets, but their contracts and generated
edges were checked where they determine runtime behavior. The working tree was clean when the scope was
captured; no product code was changed by this review.

#### Commit-Derived Review Checklist

The commit list was read first and converted into the following work-by-work todo list. Every item was then
reviewed through its runtime path, tests, owning plan, and architecture boundary.

- [x] **T01 — star detail and selection:** `9d36a91`, `66710a9`, `8291bcd`, `d17fc0a`.
- [x] **T02 — recall flow:** `03c22c9`.
- [x] **T03 — forgetting calculation and cost:** `efb8b65`, `f8b5d3a`.
- [x] **T04 — 3D inspection camera and native typing:** `6011a98`, `c1be0d2`.
- [x] **T05 — forgetting visuals and word-loss text:** `0fd501f`.
- [x] **T06 — semanticization, consolidation, and gist rendering:** `67d618a`, `baad046`,
      `c1f2298`, `5597fb3`.
- [x] **T07 — spec/job scaffolding and implementation jobs:** `ed8196d`, `903e15d`, `8937e7b`.
- [x] **T08 — Twinkle ledger, earn/spend, UI, and overflow:** `fa3287c`, `dc36f22`, `6846cd4`,
      `4a5eb29`.
- [x] **T09 — provenance, export, and diary reader:** `397a016`, `9d42ada`.
- [x] **T10 — deletion, release/restore, letting-go, and UI:** `a641d8a`, `a546994`, `4741d82`.
- [x] **T11 — palette and account settings:** `81d5335`, `b36741c`.
- [x] **T12 — auth gate and mobile-test fixes:** `01df282`, `a13fa43`, `b36741c`.

#### Grounding

- **Branch/worktree:** `develop`; base is the merge-base of the requested commit and HEAD; tracked working
  tree clean before and after the review.
- **Toolchain:** local Node `v24.18.0`, pnpm `10.26.0`; CI pins Node `22.22.1`; repository contract is
  Node `>=22.13` and `pnpm@10.26.0`.
- **Full gate:** after `pnpm install --frozen-lockfile`, `pnpm check` passed in 156.70 s. Its component runs
  passed: lint, all 19 typecheck targets, all 20 test targets, web/blog builds, Go vet/build, and generated
  freshness. The suite covered 603 JS/TS tests plus all Go package tests. `go test ./...` and
  `go test -race ./internal/memory ./internal/twinkle ./internal/account` also passed.
- **CI parity:** `.github/workflows/ci.yml` performs frozen install and `pnpm check`; all standard aggregate
  gates are reachable. Web/mobile FSD, layout, observability, and raw-string negative controls fired as
  expected. The persistence semantic negative control did not (R015).
- **Docs consulted:** `spec/ARCHITECTURE.md` (backend dependency rule, FSD, mobile parity, cross-cutting
  isolation/config), `spec/concept.md` §§9-10, `spec/tech/state-machine.md`, `spec/tech/i18n.md`,
  `spec/tech/observability.md`, `spec/tech/memory-persistence.md`, `spec/values.yaml`,
  `spec/principle/code-comments.md`, and owning plans 35-53.
- **Constraints:** read-only review; no implementation and no commit. Generated outputs were inspected only
  as contract evidence.

#### Architecture Baseline

- **Backend:** domain-first Go. Composition belongs in `cmd/api`; context use-cases and pure domain stay free
  of Connect/proto/sqlc/pgx; adapters point inward; every row/query is user-scoped; related graph writes use
  one per-user serialization boundary; external trust is behind fail-closed ports.
- **Frontend:** Feature-Sliced Design. Control state lives in XState, user/read data in Zustand or Query, and
  app composition remains thin. Pure code used by web and mobile is promoted to `packages/`, never copied
  sideways. Mobile mirrors the `pages` layer; `app/navigation` registers screens rather than owning product pages.
- **State and time:** server facts are authoritative, continuously changing presentation is derived at read,
  and universe time is monotonic. Sync-to-today uses the UTC-normalized server date and must be consented to
  before the mutating call.
- **Economy and deletion:** a paid action and its debit are atomic and retry-safe; external earns are verified;
  user-originated full deletion becomes a real hard delete after the configured grace period; append-only history
  must never be repaired by mutation.
- **Read policy:** every `NO_SIDE_EFFECTS` RPC has an explicit user/public cache policy, and enforcement is
  exhaustive rather than dependent on individual feature authors remembering a second registry.

The Go package placement, normal transaction atomicity, generated freshness, and standard CI aggregation are solid.
The findings below are the exceptions.

#### Findings

##### R001 Five new read RPCs are rejected by the production cache-policy interceptor before network I/O

- **Classification:** CONFIRMED
- **Priority:** P1
- **Area:** shared API transport / client-cache / plans 44, 46, 47
- **Evidence:** `packages/client-cache/src/provider.ts:42-48` installs
  `createClientCacheRpcPolicyInterceptor()` in the production transport, and
  `packages/client-cache/src/http-policy.ts:46-53` throws for any unregistered `NO_SIDE_EFFECTS` method. The
  composed registry at `http-policy.ts:68-73,100-120` contains Ping, GetUniverse, and GetPalettePreference only.
  However `proto/cosimosi/twinkle/v1/twinkle.proto:13-22` marks GetBalance and QuoteSpend `NO_SIDE_EFFECTS`, and
  `proto/cosimosi/memory/v1/memory.proto:38-52` does the same for GetProvenance, Export, and GetDiaries.
  `packages/client-cache/src/client-cache.test.ts:261-292` verifies only GetUniverse and explicitly pins the
  fail-loud behavior for an unregistered read; API-client tests use a router transport without the production
  interceptor.
- **Why it matters:** the balance HUD, every quote gate, provenance panel, and diary archive fail before making a
  request. Export is equally unusable to a direct consumer (it has no FE call site yet, so its breakage is latent).
  The full test suite remains green because no test enumerates all generated read descriptors through the real
  policy interceptor.
- **Recommendation:** register all five as `userScopedUnaryReadPolicy`, add a Twinkle registry to the aggregate, and
  add an exhaustive test that every generated `NO_SIDE_EFFECTS` method has exactly one compatible policy. Make that
  inventory fail when a proto read is added without its cache classification.
- **Suggested job split:** one shared transport/read-surface job with R011.

##### R002 Production Twinkle earn endpoints trust caller-created payments and nonexistent inviters

- **Classification:** CONFIRMED
- **Priority:** P1
- **Area:** backend / external trust boundary / Twinkle economy
- **Evidence:** the production composition root unconditionally binds `KeylessPaymentVerifier{}` and
  `DistinctSignup` at `apps/api/cmd/api/twinkle.go:29-40`. The verifier at
  `apps/api/internal/twinkle/defaults.go:17-36` accepts any non-empty caller receipt for the known pack and mints the
  configured amount without contacting a store; changing the string produces a new digest. `DistinctSignup` at
  `defaults.go:39-43` checks only non-empty, unequal IDs. `apps/api/internal/twinkle/service.go:248-289` treats the
  invite code as the inviter user ID and credits both scopes, while the ledger uniqueness is only
  `(user_id, dedup_key)`. The authenticated RPCs expose both operations at
  `internal/twinkle/rpc/server.go:66-91`. Plan 44 requires a real signup and says production grants no value without
  verified store receipt (`spec/plan/44.earn-spend-usecase.md:57-62,227-234,328-331`). Nuance: plan 44:229-231 does
  ship `DistinctSignup` as the sanctioned permissive Epic F invite default, so the invite half under-implements a
  documented tradeoff (even the promised "a real, distinct signup exists" is not checked), while the keyless payment
  binding contradicts the plan's production requirement outright.
- **Why it matters:** an authenticated caller can mint unlimited additional Twinkle by submitting arbitrary receipt
  strings, and can claim an invite against an arbitrary nonexistent ID to receive the invitee grant while creating a
  phantom inviter balance. The payment port also carries no verified purchaser/account binding, and receipt uniqueness
  is not global across users.
- **Recommendation:** disable/fail-close Charge until a configured production verifier exists; have verification bind
  the provider transaction, app/store account, and authenticated beneficiary; enforce global provider-transaction
  uniqueness. Replace raw user-ID invite codes with a trusted account-backed resolver and verify inviter existence plus
  invitee eligibility before the ledger transaction.
- **Suggested job split:** one security-focused Twinkle external-trust job.

##### R003 The 30-day hard-delete promise has no inactive-user trigger and leaves source text in job payloads forever

- **Classification:** CONFIRMED
- **Priority:** P1
- **Area:** backend / retention / privacy / async jobs
- **Evidence:** the only production call to `Service.Sweep` is the next Release invocation at
  `apps/api/internal/memory/release.go:53-69`; expired Restore returns `ErrRestoreWindowExpired` without sweeping at
  `release.go:145-156`. Plan 49 requires an operational maintenance-job or per-user-read trigger
  (`spec/plan/49.release-usecase.md:224-235`), and archived job 60 marked that choice complete
  (`spec/jobs/archive/60.release-usecase.md:94-103`). Framing correction (post-report verification): plan 49's
  as-built note (`:295-299`) and `spec/policy/domain/deletion-rules.md:56-58` later recorded the Release-start
  trigger and explicitly accepted "a user who never returns is not swept in v1" — so the retention gap is a
  documented v1 tradeoff rather than a silent violation; the implementing job must treat the fix as a deliberate
  policy change and retire both passages. Separately, `internal/memory/jobs.go:18-45` persists neuron text,
  memory name/current text, and kept stage text in JSON. The `jobs` table has no target FK or expiry
  (`db/migrations/00002_memory_aggregate_schema.sql:71-80`), `db/queries/memory/jobs.sql:1-54` has no delete, and the
  sweep list at `release.go:318-340` never touches jobs. A soft-deleted memory can still be sent to the LLM before
  `SetSemanticStages` finally refuses the write.
- **Why it matters:** a user who deletes once and then becomes inactive retains Diary bodies, memories, and provenance
  indefinitely. Even when a later action happens to sweep them, completed/failed/pending jobs keep copies of the text
  indefinitely and a pending worker may continue externally processing deleted content.
- **Recommendation:** enqueue a per-release retention job at `deleted_at + retentionWindow` so inactive users converge;
  make async payloads identity/revision-only and re-read live source at execution; cancel/redact target jobs on Release,
  purge them during Sweep, and apply a bounded terminal-job retention. Migrate or scrub existing payloads and test the
  no-further-activity and expired-Restore paths end to end.
- **Suggested job split:** one retention-execution and deletion-safe-payload job.

##### R004 Release/restore sealing is non-compositional and races every other graph writer

- **Classification:** CONFIRMED
- **Priority:** P1
- **Area:** backend / deletion graph integrity
- **Evidence:** `ClassifyNeurons` ignores every soft-deleted activation at
  `apps/api/internal/memory/deletion.go:58-84` (`if fact.MemoryDeleted ... continue`). With memories A and B sharing N:
  Release A keeps N; Release B now sees A as absent, seals N, and records N only in B's ledger; Restore A unseals only
  A's recorded neurons (`release.go:159-178`, `db/queries/memory/release.sql:46-89`). B's later sweep preserves N because
  A is live, but deletes B's ownership ledger, leaving A permanently linked to sealed N. No overlap/restore test exists.
  In addition, Launch and recall acquire the per-user graph lock (`launch.go:61-75`, `sync.go:49-55`) while
  `pg/release.go:15-37` opens an ordinary transaction and `ReleaseTx` has no lock seam
  (`release_ports.go:122-173`). Contribution weakening is an unlocked read followed by an absolute write
  (`db/queries/memory/deletion.sql:61-84`, `pg/release.go:345-384`).
- **Why it matters:** overlapping releases can make a restored live memory semantically incomplete forever. Concurrent
  launch may attach a new live memory to a neuron that Release then seals, and concurrent recall/consolidation strength
  changes can be silently overwritten by Release's stale absolute value.
- **Recommendation:** serialize every per-user graph mutation on the same advisory lock; use row locks or atomic delta
  SQL for strength changes. Model seal ownership/refcounts across live and restorable activations, or conservatively
  count retained soft-deleted memories and reclassify on Restore. Add A/B overlap plus release-vs-launch/recall/
  consolidation integration tests.
- **Suggested job split:** one release/restore graph-composition and serialization job.

##### R005 Consolidation can publish empty history, overwrite newer meaning, and double-downscale an interval

- **Classification:** CONFIRMED
- **Priority:** P1 (empty/stale semantic content); P2 facet for direct interval re-run
- **Area:** backend / semanticization / async convergence
- **Evidence:** `apps/api/internal/memory/consolidate.go:204-234` initializes `text := ""`, appends that immutable
  provenance row, and advances the stage even when the ladder text is absent; repair is enqueued only afterward at
  `consolidate.go:147-153`. `consolidate_test.go:648-649` documents the empty
  row as intended (the assertion at `:650-652` pins the stage advance, not the empty text), contradicting plan 41's
  “rather than materializing an empty stage” rule (`spec/plan/41.consolidation-usecase.md:268-271`) and plan 40's
  required pregenerated provenance text. Reconsolidation and repair jobs snapshot `CurrentText`/`KeptStages`
  (`recall.go:293-325`, `consolidate.go:252-277`), but the worker writes by `(user_id, memory_id)` only
  (`jobs.go:92-129`, `db/queries/memory/jobs.sql:48-54`). An older retried job can therefore overwrite a newer recall's
  stages; lease fencing protects only the terminal job-row update, not the side effect. Finally every invocation with
  `to > from` calls `downscaleSynapses` (`consolidate.go:127-171`) with no processed-interval marker, while the rerun test
  has no synapse fixture. Plan 41 AC10 explicitly says a rerun downscales nothing further (`:300-301`).
- **Why it matters:** append-only provenance can contain permanently blank variants, delayed old LLM work can revert a
  user's latest representation, and a replayed handler can repeatedly weaken the graph while tests remain green.
- **Recommendation:** do not materialize a stage/provenance row until its real text exists; finalize the pending rise once,
  in the text-completion transaction. Add a representation revision to job input and conditional writes; validate live
  source at execution and fence side effects, not only job completion. Persist an interval/version marker so downscale is
  exactly-once, and add delayed/out-of-order/lease-loss and repeated-interval tests.
- **Suggested job split:** one consolidation/semanticization convergence and version-fencing job.

##### R006 Recall always renders “text unavailable” and discards the returned current text

- **Classification:** CONFIRMED
- **Priority:** P1
- **Area:** web/mobile recall / read-model integration
- **Evidence:** web passes the literal `<CurrentMemoryText text={null} />` at
  `apps/web/src/widgets/recall-flow/ui/RecallFlowSheet.tsx:136-145`; mobile does the same at
  `apps/mobile/src/widgets/recall-flow/ui/RecallFlowSheet.tsx:127-136`. The component maps falsy input to the unavailable
  message (`features/current-memory-text/ui/CurrentMemoryText.tsx:8-12`), although the model already owns `currentText`
  (`packages/memory/src/episodic-memory.ts:30-32`) and the detail panel correctly calls `currentDecayText`
  (`apps/web/src/widgets/star-detail/ui/DetailPanel.tsx:118-124`). On success,
  `packages/universe/src/recall-star.ts:28-46` applies seed/count/time but explicitly omits `response.currentText`; the
  flow invalidates balance only. Tests contain different old/new text but assert only the other fields.
- **Why it matters:** the central prompt-to-remember required by plan 36 AC4 is never available. After a
  reconsolidation, the result sheet may show the new text while the detail model and cached provenance remain stale.
- **Recommendation:** resolve the target memory by ID, derive its faded prompt with `currentDecayText(memory,
universeTime)`, apply every returned authoritative representation field, and invalidate/refetch GetUniverse and the
  target provenance as needed. Assert real prompt and new current text in both surfaces.
- **Suggested job split:** fold into the paid recall lifecycle job with R007-R008.

##### R007 Dismissible paid requests and ambiguous retry paths can lose results and charge twice

- **Classification:** CONFIRMED
- **Priority:** P1
- **Area:** web/mobile paid recall and gist flows / state machines / economy idempotency
- **Evidence:** `packages/universe/src/recall-flow.machine.ts:52-59` accepts `CLOSE` while reconsolidating, contrary to
  the plan 36 state table (`spec/plan/36.recall-flow-ui.md:198-204`). The UI then clears target and draft
  (`RecallFlowSheet.tsx:79-84`) while the old async continuation still applies data and sends DONE
  (`:93-123`). Gist view starts its paid request at `GistViewSheet.tsx:36-52` but leaves the raw dialog close callback
  active at `:54-55`; shared Dialog always closes on Escape, backdrop, and X
  (`packages/ui/src/primitives/dialog.tsx:22,28,47-51`). Recall and gist catches route every error back to a payable retry,
  even when the server committed and only the response was lost. The paid proto requests contain no operation key
  (`proto/cosimosi/memory/v1/memory.proto:203-238`), and spend ledger rows set no dedup key
  (`apps/api/internal/twinkle/service.go:200-208`).
- **Why it matters:** a close/reopen or rapid submit can let an old completion mutate a new flow; a timeout after commit
  can be deliberately retried and debit/reinforce twice; a successful gist charge can yield no visible result.
- **Recommendation:** make in-flight paid states non-dismissible or durably recoverable, guard continuations with a
  session/attempt epoch, and distinguish known pre-commit refusals from ambiguous failures. Add client operation IDs and
  server action receipts/idempotency so a retry returns the original result without re-spending or reapplying recall.
- **Suggested job split:** one end-to-end paid recall/gist lifecycle job with R006-R008.

##### R008 Client-local “today” can bypass or spuriously require the UTC sync-consent gate

- **Classification:** CONFIRMED
- **Priority:** P1
- **Area:** web/mobile time consent / server-client contract
- **Evidence:** the authoritative recall sync advances to `utcDate(s.now())` at
  `apps/api/internal/memory/sync.go:49-74`, matching plan 30's UTC contract
  (`spec/plan/30.time-advance-usecase.md:47-50,151-155`). Web recall instead constructs local calendar today with
  `getFullYear/getMonth/getDate` and compares it at `RecallFlowSheet.tsx:28-33,67-69`; mobile does the same at
  `RecallFlowSheet.tsx:29-32,63`. Diary recall repeats the same local helper and comparison in web
  `DiaryReaderBlock.tsx:30-35,75-79` and mobile `DiaryReaderBlock.tsx:31-36,76-78`.
- **Why it matters:** west of UTC just after UTC midnight, the client may decide no consent is needed while the server
  advances a day. East of UTC before UTC midnight, the client may ask for consent when the server would not advance.
  Client clock skew adds the same class of mismatch.
- **Recommendation:** return server-authoritative `today`/`needs_sync` with the read model (or a dedicated free read) and
  drive both flows from it. At minimum share a UTC helper, but do not make a consent decision from an untrusted local
  wall clock when the mutation uses server time. Test UTC-12, UTC+14, and skew boundaries.
- **Suggested job split:** fold into the paid recall lifecycle job.

##### R009 Auth-scope changes clear Query only; global user data and action channels survive across accounts

- **Classification:** CONFIRMED
- **Priority:** P1
- **Area:** web/mobile auth / Zustand lifetime / per-user isolation
- **Evidence:** web and mobile query providers clear only their owned QueryClient on scope changes
  (`apps/web/src/app/providers/query-provider.tsx:43-55`, `apps/mobile/src/app/providers/query-provider.tsx:51-67`).
  Module-global stores retain memory text (`packages/universe/src/episodic-memory-store.ts:14-21`), neurons, synapses,
  clock, Diary bodies (`diary-store.ts:29-40`), balance (`twinkle-balance-store.ts:22-27`), released snapshots
  (`released-groups-store.ts:26-34`), and recall/diary/fly/charge targets. `useUniverse` clears only a subset later in a
  passive effect (`apps/web/src/widgets/universe-canvas/api/use-universe.ts:43-53`). The balance bridge writes only when
  new data exists, so its HUD can render the previous user's loaded amount; `/diary` can render previous release groups
  without mounting the universe first.
- **Why it matters:** after A signs out and B signs in, B can see A's memory/balance/deletion data for at least a frame
  and can inherit pending action targets. This violates the repository's central per-user isolation contract even though
  server queries themselves are scoped.
- **Recommendation:** install a session-scope reset registry directly below auth and reset every user-owned store and
  operation channel on user/anonymous epoch change before authenticated children commit. Prefer provider/factory-scoped
  stores where practical. Add A -> sign-out -> B integration tests for `/`, `/diary`, settings, balance, and pending flows.
- **Suggested job split:** one session-scoped client state job with R010 and R014.

##### R010 Palette persistence is cross-session, rolls back to unsaved state, and misses the first-frame contract

- **Classification:** CONFIRMED
- **Priority:** P1 for cross-user write; P2 for rollback/bootstrap facets
- **Area:** web/mobile palette preference lifecycle
- **Evidence:** both apps use a module-global promise queue (`apps/web/src/features/change-palette/api/change-palette.ts:11-33`;
  mobile is byte-identical) with no user/session epoch. The queued callback starts the RPC only after the preceding
  request settles, while the auth interceptor reads the live token at dispatch time
  (`packages/api-client/src/platform.ts:43-54`). Thus A's queued selection can execute under B's token. Two failed rapid
  selections also leave the second call rolling back to the first optimistic, never-confirmed ID (`change-palette.ts:23-45`).
  At boot, both palette providers launch an async query, apply in passive `useEffect`, and unconditionally render children
  (`apps/web/src/app/providers/palette-bootstrap.tsx:22-39`; mobile equivalent), contradicting plan 51 AC6's
  “before the first render” contract (`spec/plan/51.palette-customization.md:248-250`). `applyPalette` also stores the raw
  unknown ID while rendering the registry fallback.
- **Why it matters:** a delayed A mutation can overwrite B's server preference; failure can leave client and server on
  different palettes; every returning user can see the universe commit once in the default colors before recoloring.
- **Recommendation:** scope/cancel queues by session epoch, ignore stale completions, and track the last server-confirmed
  preference separately from optimistic intent. Resolve a canonical `{id,palette}` pair. Gate/preload a neutral shell
  until preference success/fallback is applied, then mount palette-dependent children. Test delayed A -> B transitions,
  consecutive failures, unknown IDs, and first commit color.
- **Suggested job split:** one auth-scoped palette/client-state job with R009 and R014.

##### R011 Provenance transport errors are rendered as an impossible empty history

- **Classification:** CONFIRMED
- **Priority:** P2
- **Area:** web/mobile provenance read UX
- **Evidence:** web `apps/web/src/widgets/star-detail/ui/DetailPanel.tsx:86-87,154-160` and its mobile counterpart discard
  query error/refetch and pass `data ?? []` plus loading only. `features/star-provenance/ui/ProvenanceList.tsx:27-32`
  renders the empty-state copy for an empty array. Plan 46 guarantees a synthesized created/original baseline even for a
  never-changed memory (`spec/plan/46.provenance-export.md:243-248`), so a successful empty history is not a legitimate
  state.
- **Why it matters:** once R001 is fixed, network/authorization/server failures still tell the user that no history
  exists, obscuring both recoverability and a broken invariant.
- **Recommendation:** model loading/error/success distinctly, surface a localized error and retry/reset action, and test
  that a rejected query never renders the empty-history state.
- **Suggested job split:** fold into the read-policy/read-surface job with R001.

##### R012 Twenty pure web/mobile modules are copied sideways and mobile product pages live in app navigation

- **Classification:** CONFIRMED
- **Priority:** P2
- **Area:** frontend/mobile architecture / FSD promote-on-reuse
- **Evidence:** a byte comparison found 20 identical non-barrel `api`/`model`/`lib`/`config` modules (615 lines in
  each app, 1,230 duplicated lines), including palette persistence, release/restore, diary archive/mapper, balance,
  quote/pending-spend, account session, deletion draft, and `use-universe`; for example both
  `apps/{web,mobile}/src/features/change-palette/api/change-palette.ts` are identical. Post-report verification
  found 10 further byte-identical pairs predating this review's range (plans 26-31; 269 lines per app — e.g.
  `features/confirm-time-sync/model/consent.ts`, `features/write-diary/model/draft-store.ts`,
  `shared/i18n/mood-label.ts`), bringing the repo-wide inventory to 30 pairs / 884 lines per app, plus three
  in-range pairs that differ only in header comments (`features/star-provenance/api/get-provenance.ts`,
  `features/star-provenance/model/provenance.ts`, `widgets/recall-flow/model/recall-draft-store.ts`). This contradicts
  `spec/ARCHITECTURE.md:316-318,392-409`, which requires pure shared code in `packages/`. Mobile full-page composition
  also lives in `app/navigation/screens/DiaryReaderScreen.tsx`, `SettingsScreen.tsx`, and `LoginScreen.tsx` (and
  `UniverseScreen.tsx` is a full universe-page composition), although the canonical mobile architecture and plan 13
  retain a mirrored `pages` layer. The layout lint checks loose app files and generic folders but not app-owned
  product screens.
- **Why it matters:** every runtime fix in these modules must be applied twice, tests exercise copies asymmetrically, and
  app/navigation has become a competing page layer. The three comment-only near-copies show drift has already begun,
  and a consolidation covering only the in-range 20 would leave 10 identical pairs colliding with any new duplicate
  gate.
- **Recommendation:** promote pure feature/domain logic and tests into appropriately owned shared packages, leave only
  real native primitives as forks, move full mobile screens to `pages/<slice>/ui`, and keep navigation as thin route
  registration. Strengthen duplicate/layout enforcement and reconcile plan 52's contrary “no pages dir” prose with the
  canonical architecture.
- **Suggested job split:** one cross-app FE consolidation and mobile-pages placement job.

##### R013 Gist depth rendering contradicts its two-sided contract and mutates frame data during render

- **Classification:** CONFIRMED
- **Priority:** P2 for missing haze; P3 for concurrent-render ref mutation
- **Area:** shared 3D renderer / universe-render
- **Evidence:** `packages/3d-renderer/src/layers/BandFog.tsx:5-11` promises visibility from above and below, but the
  material at `:41-51` never sets `side`; Three's material default is `FrontSide`, so horizontal circles disappear from
  below. Separately, `packages/universe-render/src/GistStarLayer.tsx:79-80` writes `instancesRef.current = instances`
  during render while the frame callback reads that ref at `:110-120`. The same file explains at `:83-87` why comparable
  rise-state mutation is deferred until commit.
- **Why it matters:** the gap cue can vanish during an allowed below-to-above fly-through. Under concurrent/aborted React
  rendering, the frame loop can observe new instance ordering while the committed mesh/channels still have the old count,
  producing transient position or selection mismatches.
- **Recommendation:** render fog double-sided (or paired opposite faces) and verify both camera directions. Publish one
  atomic committed instance snapshot in a layout/effect boundary and make channels/count/frame lookup consume it together;
  add renderer-level regression tests or deterministic scene assertions.
- **Suggested job split:** one gist depth-layer renderer correctness job.

##### R014 The palette validator assigns red warmth to grayscale and can warn on a color with no hue

- **Classification:** CONFIRMED
- **Priority:** P3
- **Area:** emotion palette guardrail
- **Evidence:** `packages/emotion/src/axis-consistency.ts:49-61` maps `delta === 0` to hue `0`, while
  `hueWarmth` at `:41-47` interprets 0 degrees as strongly warm. Its comment claims a desaturated color “never produces
  a warning on its own.” With FEAR valence `-0.82` and threshold `0.6`
  (`packages/config/src/values.gen.ts:58,64-66`), gray yields severity about `0.628` and is warned. Tests cover saturated
  inversion and neutral mood only (`axis-consistency.test.ts:17-49`).
- **Why it matters:** future valid grayscale/desaturated palettes can be rejected by a warn-only semantic guard for a hue
  they do not have.
- **Recommendation:** return neutral warmth for zero saturation or weight warmth by saturation, and add grayscale plus
  near-gray threshold tests.
- **Suggested job split:** a small facet of the palette/client-state job rather than a standalone job.

##### R015 The persistence isolation lint accepts a user_id reference or projection as if it were a predicate

- **Classification:** CONFIRMED
- **Priority:** P2
- **Area:** quality gate / per-user isolation enforcement
- **Evidence:** architecture says every product row and query is scoped and the root lint enforces it
  (`spec/ARCHITECTURE.md:424-426`). Yet `scripts/check-persistence-isolation.mjs:97-110` accepts any table body containing
  the token `user_id`, and `:114-125` accepts any whole statement containing the token while reporting that it checked a
  predicate. Tests at `scripts/check-persistence-isolation.test.mjs:42-67` cover only total omission. A safe temp probe
  containing `owner_id REFERENCES users(user_id)` and `SELECT user_id, body FROM leaked_records` returned
  `violations: []`. Archived job 16 explicitly deferred this heuristic until product tables landed
  (`spec/jobs/archive/16.phase-1-foundation-hardening-and-hygiene.md:193-198`); this range adds three migrations and 10
  new/changed product query files (13 files in total).
- **Why it matters:** current SQL passed a manual scope audit, so no live cross-user query was proven. The enforcement
  contract is nevertheless fail-open at the exact point where the product persistence surface expanded; a projection,
  FK reference, comment-stripped token, or unrelated join can mask a missing ownership predicate.
- **Recommendation:** make the checker statement-kind/alias aware, preferably with a SQL parser; verify a declared
  `user_id` column and a real mutation/read predicate tied to the owned table. Add negative controls for FK references,
  projections, unrelated aliases, CTEs, and multi-statement files.
- **Suggested job split:** one quality-gate hardening job with R016.

##### R016 Mobile tests and primary lints report lifecycle failures/warnings but still return success

- **Classification:** CONFIRMED
- **Priority:** P2 for mobile lifecycle gate; P3 for warning policy
- **Area:** readiness / Jest / lint signal
- **Evidence:** `CI=true pnpm test:mobile` returned 0 with 20 suites/59 tests but printed 32 unwrapped `act(...)`
  warnings and “A worker process has failed to exit gracefully and has been force exited.” The changed
  `apps/mobile/src/app/App.test.tsx:88-100` signs out outside `act`, and `:135-138` resets a global palette while mounted
  subscribers are still registered; `packages/emotion/src/palette.ts:73-83` synchronously notifies them. Diagnostic
  `jest --runInBand --detectOpenHandles` reported one failed suite and one open Timeout created downstream of the
  synchronous palette notification (stack `App.test.tsx:137 -> palette.ts:83`; `palette.ts` itself schedules no
  timer), then remained alive past 120 s. Separately, web oxlint and mobile ESLint run without zero-warning enforcement and the
  standard gate accepted six changed React export warnings plus one mobile `no-void` warning.
- **Why it matters:** `pnpm check` and CI are green while the mobile shell has leaked work, unowned external-store
  updates, and a flaky Diary wait. These are precisely the lifecycle problems auth/palette changes can introduce, so the
  smoke gate currently masks regressions instead of containing them.
- **Recommendation:** unmount/cleanup renders before resetting facades/stores, wrap external mutations in `act`, eliminate
  the open handle and flaky wait, and fail tests on unexpected console errors or leaked handles. Clean or explicitly
  waive existing lint warnings, then enforce zero warnings in the primary web/mobile lint commands.
- **Suggested job split:** one mobile-test lifecycle and enforcement-signal job with R015.

#### Cross-Cutting Themes

- **Second registries and global singletons are not session- or contract-complete.** Cache-policy entries, Zustand
  mirrors, and palette queues rely on feature authors remembering a separate lifetime/registry update.
- **Retry semantics stop at transaction atomicity.** Individual backend transactions are sound, but client operation
  idempotency and worker side-effect versioning are missing, so “commit succeeded, response/worker completion arrived
  late” is unsafe.
- **Deletion and restore need a graph-wide lifecycle model.** The row-level writes are scoped and transactional, but
  overlapping release ownership, inactive-user scheduling, and async payload retention were considered independently.
- **Green gates do not exercise the production composition.** Router transports bypass the cache interceptor, direct
  use-case tests bypass external trust configuration, and normal Jest hides open handles.
- **Web/mobile parity was implemented as copying.** That gives immediate visual parity but recreates the maintenance
  problem the package-sharing rule exists to prevent.

#### Questions / Tradeoffs

1. Should Charge remain entirely disabled until a real store adapter is configured, or should production startup fail?
   Either is safe; accepting keyless receipts on the public RPC is not.
2. Should sync consent consume a `server_today` field on GetUniverse/GetDiaries, or a dedicated free clock-status read?
   A client-local UTC helper is only a partial fix because device clock skew remains.
3. Should palette bootstrap block the whole authenticated tree or show a neutral shell while preference resolves? The
   plan fixes “chosen palette before universe first render,” not which loading treatment achieves it.
4. For deletion-safe jobs, can existing terminal payloads be redacted in place, or is a migration/purge required by the
   product's retention promise? The implementation job should make that decision explicit before schema work.

#### Verification Notes

##### Pass A command matrix

| Command                                                                 | Result               | Notes                                                                                  |
| ----------------------------------------------------------------------- | -------------------- | -------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`                                        | PASS (4.70 s)        | Restored a stale local workspace link; no tracked change.                              |
| `pnpm lint`                                                             | PASS (41.70 s)       | Seven warnings accepted; see R016.                                                     |
| `pnpm typecheck`                                                        | PASS (92.93 s)       | All 19 targets after frozen install. Initial pre-install failure was environmental.    |
| `pnpm test`                                                             | PASS (88.61 s)       | 603 JS/TS tests plus Go packages; degraded mobile signal in R016.                      |
| `pnpm build:web` / `build:blog`                                         | PASS                 | Web emitted a 2.59 MB chunk warning; not promoted alone.                               |
| `pnpm vet:api` / `build:api`                                            | PASS                 | Go vet and build clean.                                                                |
| `pnpm check:gen`                                                        | PASS (9.45 s)        | Values/messages/tokens/proto/sql fresh.                                                |
| `pnpm check`                                                            | PASS (156.70 s)      | CI-equivalent complete rerun.                                                          |
| `go test -race ./internal/memory ./internal/twinkle ./internal/account` | PASS                 | Targeted concurrency suites clean.                                                     |
| mobile `--runInBand --detectOpenHandles`                                | FAIL/HUNG diagnostic | 58/59, one Timeout; interrupted after >120 s.                                          |
| persistence semantic temp probe                                         | UNEXPECTED PASS      | Returned zero violations; confirms R015.                                               |
| inline `pnpm exec tsx` cache-policy probe                               | BLOCKED              | Repository has no `tsx` binary; source path and existing interceptor tests prove R001. |

##### Adversarial candidates that were checked and refuted

- **REFUTED — recall debit/action split:** `memory.Recall` runs sync, spend, compare, reinforce, rewrite, and provenance in
  one transaction; any returned error rolls the ledger back.
- **REFUTED — concurrent Twinkle overspend:** the ledger transaction plus guarded balance update and DB constraints reject
  a stale losing plan.
- **REFUTED — RecallCost float overflow:** `4a5eb29` clamps in float space before integer conversion.
- **REFUTED — GetUniverse torn snapshot:** the PG adapter uses a read-only repeatable-read transaction.
- **REFUTED — account RPC cross-user access:** authenticated scope is required and the preference store keys by user.
- **REFUTED — diary jump blindly retries ambiguous failures:** unlike recall/gist, it distinguishes pre-spend Connect
  codes and closes/invalidate on ambiguous failure (`DiaryReaderBlock.tsx:37-49,119-132`).
- **REFUTED — deletion loading can be closed normally:** its machine/UI suppress close during the mutation; the paid
  recall/gist paths in R007 do not.
- **REFUTED — QuoteSpend remains stale after balance change:** the service-wide Twinkle invalidation reaches both balance
  and open quote keys.
- **REFUTED — Export needs a new FE button in this range:** plan 46 owns the backend contract; consumer UX is explicitly
  later scope.
- **REFUTED — gist rise duration must be in values:** owning tech/spec treats the one-surface motion grammar as code.
- **REFUTED — palette mutation occurs during render:** the bootstrap writes in an effect; R010 is a first-commit ordering
  failure, not a render-phase mutation.
- **REFUTED — standard CI omits mobile, FSD, observability, raw strings, or generated freshness:** all are reachable from
  `pnpm check`; their negative controls fire. The unchanged standalone probe-script omission is out of this diff.
- **REFUTED — backend dependency leakage:** domain/use-case packages contain no proto/sqlc/pgx imports; placement follows
  the backend architecture gate.

##### Post-report verification (2026-07-21)

An independent adversarial re-verification checked every finding's cited file/line/behavior against the working tree
before the implementation jobs started. All 16 findings were confirmed; several were re-reproduced live (mobile suite:
exit 0 with exactly 32 `act(...)` warnings plus the worker force-exit; lint: exactly six web
`react(only-export-components)` warnings and one mobile `no-void`; persistence probes: both bypass payloads returned
zero violations; R014 gray/FEAR severity recomputed independently at 0.62816). Corrections applied in place: R002
invite-default nuance, R003 documented-tradeoff framing, R005 test-comment wording, R012 duplicate inventory (20
in-range + 10 pre-range pairs; comment-drift attributed to the three near-copies), R015 file count, R016 timeout
attribution. Job docs were corrected accordingly (65 glob, 66/67/68 migration placeholder width, 69 generated
filename, 71 pre-existing `packages/auth/src/react.ts`, 72 inventory widened to 30 pairs).

#### Candidate Jobs

1. **Restore and enforce user-scoped RPC read policy coverage** — R001, R011.
2. **Harden Twinkle earn trust boundaries** — R002.
3. **Make retention execution and async payloads deletion-safe** — R003.
4. **Make release/restore graph mutations compositional and serialized** — R004.
5. **Make consolidation and semanticization convergent and version-fenced** — R005.
6. **Complete recall read-model and paid-action lifecycle correctness** — R006, R007, R008.
7. **Auth-scope client state and palette persistence** — R009, R010, R014.
8. **Consolidate cross-app frontend core and restore mobile pages placement** — R012.
9. **Correct gist depth-layer renderer lifecycle** — R013.
10. **Harden persistence and mobile lifecycle gates** — R015, R016.
