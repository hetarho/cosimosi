---
gusta-kind: review
---
# REVIEW backdrop-mood-colors-260815
> st:converted@260815 | scope:all | at:0f57e6d5 | base:ARCH@1

## summary
- Jobs 136-145, backdrop rebuild and mood colors audit — legacy code review 13 (2026-08-15); 19 findings, 15 adopted into tasks, 4 closed without a task ([x])
- Fn = legacy R0nn (F1 = R001); the full report is kept verbatim under notes

## findings
- F1 [o] P2 `packages/universe-render`: A stage rise teleports the settled gist body DOWN to the sim z before easing up — and the test pins the bug →T146
- F2 [x] P2 `apps/api/internal/store` · `proto/cosimosi/store/v1`: Full-state Decorate + widened kind set: a stale client's save silently deletes the three new selections ← declined in the review: compat window accepted at current user count (Questions #5); resolve before the ornament kind set widens again
- F3 [x] P3 `packages/3d-renderer` backdrop catalogue: Purchasable backdrop pairs exceed the documented triangle ceiling ~3.9× — a documented decision that predates the store selling the combination ← declined in the review: deferred until real VOC arrives, then re-measure on target hardware (Questions #3)
- F4 [o] P2 `apps/web` (mobile shares the shape): A failed mood-color save is invisible: the danger Alert renders on the card behind the still-open dialog's scrim →T147
- F5 [o] P2 `apps/web` demo page: Demo recall beat: the star panel is freely dismissible mid-beat and nothing re-opens it →T147
- F6 [o] P3 `packages/universe`: `universe-view-store` is missing from the scope-change reset registry →T151
- F7 [o] P3 repo-root/app-root config files, `packages/3d-renderer`, `apps/api`: Job/review numbers landed in code comments — precisely where the comment-history guard cannot see →T150
- F8 [x] P2 web↔mobile parity, stardust: ~~The Twinkle detail sheet and the charge affordance are web-only~~ — REFUTED on adjudication ← declined in the review: refuted — plan 67 records the web-only sheet as intended mobile scope
- F9 [o] P3 web↔mobile parity, star-detail: star-meta hints (ⓘ explanations) are web-only; no doc records the mobile omission as intent →T148
- F10 [o] P3 `spec/values.yaml` seam discipline: Config-seam ambiguity: two subsystems seam one knob and hardcode its siblings, with no SSOT ruling either way →T149
- F11 [o] P3 web↔mobile parity, test coverage: Fork-owns-its-own-test violations: the mobile mood-colors fork (3 components) and two new native primitives ship untested →T148
- F12 [o] P2 `scripts/probe-demo-isolation.mjs` (and siblings), gate reliability: Gate self-collision: isolation probes write into lint-scanned source paths, so concurrent gate runs fail each other →T152
- F13 [o] P3 `packages/universe`, `packages/memory`: P3 cluster — universe-store hygiene →T151
- F14 [o] P3 `apps/api`: P3 cluster — backend seams and tests →T151
- F15 [o] P3 `apps/web`: P3 cluster — web surface polish →T147
- F16 [o] P3 web↔mobile parity, a11y: P3 cluster — accessibility parity on the new mood-colors and view-toggle surfaces →T148
- F17 [o] P3 `packages/universe-render`: P3 cluster — renderer lifecycle niggles →T146
- F18 [o] P3 `packages/ui`, `apps/web`: P3 — one breakpoint, four load-bearing copies; sheet-gesture constants coupled by comment →T149
- F19 [x] P3 process: P3 — process: a self-admittedly non-building wip commit was pushed to main ← declined in the review: process note only; no code residue

## notes
- legacy report, verbatim (headings demoted):

### Code Review 13: Jobs 136-145, backdrop rebuild and mood colors audit

> Read-only code-quality and architecture review. This report records refactor
> opportunities only; implementation belongs in `spec/jobs/`. Write it in English.

#### Scope

Everything merged since code review 12 was written: `git diff 4a1e6a6d..a0e385d1` (38 commits,
2026-08-04 → 2026-08-15; ~598 files, +26.7k/−6k lines excluding `pnpm-lock.yaml`). Hand-written
source only — generated code (`apps/api/internal/gen`, `apps/api/db/gen`, `*.pb.go`, `*.sql.go`,
`values_gen.go`) is excluded except where hand-written code disagrees with what generation implies.
The working tree was clean at review time; there were no uncommitted changes to fold in.

Major work in range:

- **Jobs 136–145** (archived this range): canvas-host lifecycle, refetch cascade damping, unified
  canvas hosts, renderer stack bump, star geometry budget, per-frame efficiency, rendering config
  seam, diary-archive virtualization, React Compiler adoption, one-transforming-gist-star.
- **Backdrop rebuild** (`packages/3d-renderer`, `packages/universe-render`): motes + two
  catalogues, size choice, design benches, `SpotlightDim`, `StarPreview`, `use-universe-scene`.
- **Mood colors / palette customization** (API `mood_color`, migrations 00027–00028, web+mobile
  `change-mood-colors`), **gist body** (proto + `view_semantic`), **store ornament kinds**.
- **Web surface work**: route restructure (root as the way in), demo page rework (wip), diary
  reader/archive, my-page, sheet/menu/obscured-text UI primitives.
- Two `wip:` commits landed on `main` (`7729748d` demo page, `a4996b9a` pinned/free universe view).

#### Grounding

- Branch/worktree: `main` at `a0e385d1`, clean working tree.
- Commands: `pnpm check` (full gate: lint, typecheck, test, build:web, build:blog, vet:api,
  build:api, check:gen) — executed twice; first run collided with a concurrent session's
  `pnpm test` probe files (see Verification Notes), rerun after that session finished.
- Docs consulted: `spec/ARCHITECTURE.md` §2 (domain-first Go), §3 (FSD, §3.2 state policy, §3.3
  rendering, §3.4 projection seam, §3.5 mobile), §4 (config seam, derived state, invariants);
  `spec/ubiquitous-language.md`; `spec/principle/code-comments.md`; `spec/values.yaml` diff in
  range; `spec/code-review/12.*` (previous findings, to avoid re-raising REFUTED items).
- Constraints: read-only; no code changes; findings cite `file:line` in the reviewed tree.

#### Architecture Baseline

Rules this report judges against:

- **§2** — domain-first Go: composition root → context behavior → domain; proto/sql stay behind
  the anti-corruption boundary; per-user isolation in every query.
- **§3.2** — control state in XState, data in Zustand/Query/refs; never drive 60 fps from React
  state; per-frame loops read machines via `getSnapshot()`.
- **§3.3** — force-sim is a pure `tick(dt)` in a Web Worker; renderer only reads coords;
  instancing/batching first; R3F 9 + `WebGPURenderer` + TSL.
- **§3.4/§3.5** — visual vocabulary only in rendering layers; `packages/*` platform-pure; a
  `*.native` fork only where the platform genuinely differs, and a fork owns its own test;
  platform-pure glue duplicated across apps is promoted on reuse.
- **§4** — tuning scalars live in `spec/values.yaml` → `pnpm gen:values`, never hardcoded;
  derived state computed at read time, not stored; per-user persistence isolation is guarded.
- `spec/principle/code-comments.md` — no plan/job/review numbers in code comments.

#### Findings

No P1. Five P2s (a runtime-visual contract violation whose test pins the bug, a wire-compat
data-revert window, two UX dead-ends, and a gate-reliability issue) and a P3 tail. An
adjudication pass challenged every finding after the report was first filled (see Verification
Notes → Adjudication); this section reflects the post-adjudication verdicts — one finding was
refuted outright (R008), several were downgraded from the original P2 call, and individual
evidence items shown wrong were struck in place.

##### R001 A stage rise teleports the settled gist body DOWN to the sim z before easing up — and the test pins the bug

- Priority: P2 | Verdict: CONFIRMED
- Area: `packages/universe-render`
- Evidence: `reconcileGistRiseState` re-arms `{ start: null, startZ: 0 }` for BOTH a first
  appearance and a stage deepening (`GistStarLayer.tsx:141-143` — `const rose = !isNew &&
instance.stage > previousStage … state.seen.set(instance.nodeId, { start: null, startZ: 0 })`).
  On the next frame `mapGistInstancePosition` seeds the ease origin from the sim buffer:
  `entry.startZ = buffer[offset + 2] ?? 0` (`GistStarLayer.tsx:191`). For a first appearance
  that is right; for a 1→2 deepening the body was settled at the previous stage's neocortex
  band z (`gistCoordinate` always ≥ `neocortexZMin`, `packages/memory-logic/src/semanticization.ts:54`),
  so on the rise frame it snaps down across the whole band gap and re-rises. The file's own
  contract says the opposite: "A stage rise moves that one body upward on a one-way ease
  ([I10] — the rise never reverses)" (`GistStarLayer.tsx:219`). The test conforms to the bug:
  `GistStarLayer.test.tsx:138-140` asserts `out` = `[10, 11, 12]` where `12` is the SIM z,
  under the comment "The ease starts from where the body actually is" — where the body
  actually was is the stage-1 band z (`16`).
- Why it matters: the one-transforming-gist-star centrepiece (change 11 / job 145) visibly
  reverses its signature move exactly when it should shine — a deepening plays as a fall
  through the BandFog onto the episodic star, then a rise. The green test canonicalizes it.
- Recommendation: on a `rose` re-arm, seed `startZ` from the previous stage's band z
  (derivable from the prior `stageSeen` value via the same projection) or the last drawn z;
  fix the test to assert the band-z origin.
- Suggested job split: single small job, renderer-only.

##### R002 Full-state Decorate + widened kind set: a stale client's save silently deletes the three new selections

- Priority: P2 | Verdict: CONFIRMED
- Area: `apps/api/internal/store` · `proto/cosimosi/store/v1`
- Evidence: `DecorateRequest` fields 3–5 (`gist_shader_ornament_id`, `mote_ornament_id`,
  `mote_field_ornament_id`, `store.proto:97-99`) are plain `string`, and the save is
  deliberately "a full-state write, not a patch" (`decorate.go:26-28`); `resolveRequest`
  turns an empty id into "this kind's free default" and `applySelection` deletes the row.
  The wire cannot distinguish "client predates these kinds" from "client chose the default".
- Why it matters: during any deploy window (stale cached web bundle, unshipped mobile build)
  every Decorate from an old client reverts the user's saved gist-shader/mote/mote-field
  selections to defaults — silently, and it even feeds `ornament_kind_decorated:*`
  achievement counters for the "changes". Ownership survives, so no money is lost.
- Recommendation: make the three new fields `optional` with absence = keep, or refuse a
  request whose field-count generation lags the kind set. Decide before the kind set widens
  again.
- DECIDED (2026-08-15, Questions #5): accepted for now — no job. The exposure window is
  negligible at current user count. Standing obligation: any job that widens the ornament
  kind set again must resolve this first.

##### R003 Purchasable backdrop pairs exceed the documented triangle ceiling ~3.9× — a documented decision that predates the store selling the combination

- Priority: P3 | Verdict: CONFIRMED arithmetic, DOWNGRADED on adjudication (documented decision,
  not an undetected defect)
- Area: `packages/3d-renderer` backdrop catalogue
- Evidence: `BACKDROP_TRIANGLE_CEILING = 128_000` (`backdrop-cost.ts:23`) is gated only for the
  default pair (`backdrop-catalogue.test.ts:164-173`), and `spec/tech/rendering.md:150` states
  that scope explicitly: the ceiling "is checked against the pair an undecorated universe
  wears … The design bench combines the two freely and **reports** the number instead". So the
  scoping is SSOT-recorded intent, not a missed gate. What remains true: motes and fields are
  independently purchasable (`mote_price: 200`, `mote_field_price: 300`), so `orb` (80 tris) ×
  `milky-way`/`packed` (density 2.4 → 6,240 motes at web count) is a wearable production state
  at ~499,200 fixed triangles (~192,000 on mobile), and the SSOT's own rationale — orb "belongs
  to the fields that place few motes" (`rendering.md`) — is enforced by nothing. No performance
  measurement of that combination exists either way.
- Why it matters: the decision was written when free combination was a bench-only concern; the
  store has since made it a user state. Whether ~4× the documented budget is acceptable (adaptive
  DPR absorbing it) or needs a pairing rule is a product/perf decision, not a code defect.
- Recommendation: decide (Questions #3): measure the worst pair on target hardware, then either
  bless the current scope in `rendering.md` with the measured number, or add the pairing rule the
  SSOT's own rationale implies.
- DECIDED (2026-08-15, Questions #3): deferred — re-measure after real VOC arrives; no job now.

##### R004 A failed mood-color save is invisible: the danger Alert renders on the card behind the still-open dialog's scrim

- Priority: P2 | Verdict: CONFIRMED
- Area: `apps/web` (mobile shares the shape)
- Evidence: `MoodColorsTab.tsx:70` — `{editor.error ? <Alert variant="danger">…` sits on the
  tab card; the comment above the save (`:35-36`) says "A failed write leaves the dialog
  open: the failure notice is on this card" — i.e. behind `Dialog`'s scrim
  (`packages/ui/src/primitives/dialog.tsx:61` `bg-overlay`). `MoodColorDialog.tsx` has no
  failure branch at all (its only `Alert`, line 159, is the "too close" warning). On failure
  the optimistic sky colour rolls back behind the dialog while the draft keeps the failed
  colour — with no visible explanation of either. Only the `role="alert"` announcement
  reaches screen-reader users.
- Why it matters: a sighted user sees the save spinner stop and nothing else; the documented
  interaction model ("the save is what the person needs to reach next") is unreachable
  because the notice pointing at it is occluded.
- Recommendation: surface the failure inside the dialog (an Alert above the actions), or
  close the dialog on failure and let the card notice stand. Port the same decision to the
  mobile fork (which uses a bare `<Text accessibilityRole="alert">`, see R016).
- Suggested job split: fold into the mood-colors UX job with R016's picker items.

##### R005 Demo recall beat: the star panel is freely dismissible mid-beat and nothing re-opens it

- Priority: P2 | Verdict: CONFIRMED
- Area: `apps/web` demo page
- Evidence: the auto-open effect is a deliberate one-shot — `if (phaseKey !== 'recall' ||
recallMemoryId) return; setSelectedMemoryId((current) => current ?? tutorialRecallMemoryId)`
  (`DemoPage.tsx:452-455`) — and closing the panel changes none of its deps, so it never
  re-fires. `DemoStarPanel.tsx:68` renders `<Dialog open onClose={onClose} …>` with a
  dismiss affordance. Contrast `DemoDecorationSheet`'s `canClose` doc: a tutorial-staged
  surface "stays inert until the step's own work is done, exactly as the writing sheet's
  dismiss does".
- Why it matters: a visitor who dismisses during the recall beat is left with a caption over
  a fully-dimmed sky; the `recall-action` anchor unmounts so the guide ring measures
  nothing. Recovery exists (re-tapping the one target star in a dimmed sky) but is
  undiscoverable. The same commit states the rule this surface breaks.
- Recommendation: either make the recall panel non-dismissible during the beat (parity with
  the writing/decoration sheets) or re-arm the auto-open when the panel closes with the
  beat's work undone.
- Suggested job split: small demo-page job.

##### R006 `universe-view-store` is missing from the scope-change reset registry

- Priority: P3 | Verdict: CONFIRMED behavior, DOWNGRADED on adjudication (pure view preference,
  not user data — whether it should survive an account switch is a UX ruling, Questions #6)
- Area: `packages/universe`
- Evidence: `user-state-reset.ts:29-46` clears every user-owned singleton including the
  spotlight (`useSpotlightStore.getState().clear()`, line 38, added this range) under the
  contract "Keep new read mirrors and cross-route channels registered here so account
  changes cannot carry one user's state into another user's subtree" — but
  `useUniverseViewStore` (born in the same range, `universe-view-store.ts:27`) is reset
  nowhere.
- Why it matters: account A flips to `free`, logs out; account B arrives in `free`,
  contradicting `UNIVERSE_DEFAULT_VIEW_MODE`'s own doc ("the flat view is what a person
  should arrive in"). Pure preference, no data leak — but it violates the registry
  invariant the file exists to hold, and the asymmetry with the spotlight store is stated
  nowhere as intent.
- Recommendation: add `useUniverseViewStore.getState().choose(UNIVERSE_DEFAULT_VIEW_MODE)`
  to `resetUniverseUserState` (one line + registry test if one exists).
- DECIDED (2026-08-15, Questions #6): the OPPOSITE of the recommendation — pinned/free is a
  device preference and survives account switches. The job is documentation: state the intent
  in `universe-view-store.ts` and narrow the reset registry's contract wording so it stops
  claiming every user-visible store.
- Suggested job split: fold into the universe-store cleanup job (R013).

##### R007 Job/review numbers landed in code comments — precisely where the comment-history guard cannot see

- Priority: P3 | Verdict: CONFIRMED (narrowed on adjudication: test-file examples struck — the
  guard exempts `.test.*` deliberately, `lint-comment-history.mjs:17-19`, and a `describe`
  title is a string, not a comment)
- Area: repo-root/app-root config files, `packages/3d-renderer`, `apps/api`
- Evidence: the principle (`spec/principle/code-comments.md`) bans change/ticket numbers,
  and the guard even has the exact pattern `/\bjob[-\s]?\d/i` (`scripts/lint-comment-history.mjs:49`)
  — but its scan roots are `['apps/web/src', 'apps/mobile/src', 'apps/api', 'packages',
'proto', 'scripts']` (line 16). Violations landed exactly outside them:
  `apps/web/vite.config.ts:37` ("Job 144 measured it"), `eslint.config.packages.mjs:57`
  ("job 133's baseline was 25"), `:67` ("(job 136)"). Inside the scanned tree, forms the
  patterns don't cover also landed: `packages/3d-renderer/src/layers/adaptive-dpr.ts:6`
  ("(code-review/12, Questions)"), plus diff-narration comments the guard's tight patterns
  miss (`apps/api/internal/memory/view_semantic.go:20` "It no longer covers a stage range",
  `apps/api/internal/store/catalog.go:77` "stayed two when the kinds went from two to five",
  `apps/web/eslint.config.js:71-72` "not this job's work").
- Why it matters: documented-but-unenforced in exactly the places contributors write process
  notes (build/lint config). The full gate is green while the principle is violated, so it
  will keep happening.
- Recommendation: reword the comments (the rationale is worth keeping; only the numbers are
  history), widen the guard's roots to app-root and repo-root config files, and add
  `code-review`/`R\d{3}` patterns.
- Suggested job split: one hygiene job (comments + guard).
- Cross-reference: review 14 R006 found the same gate gap independently with additional material
  this entry does not repeat — the matcher lacks `change NN` ticket forms (live hits:
  `apps/api/internal/ai/{voyage/client.go,models.go}`, `apps/api/internal/admin/ports.go`,
  `packages/demo/src/pick.ts`) and `apps/web/steiger.config.js` carries nine plan-NN comments.
  One job should take the union of both lists.

##### R008 ~~The Twinkle detail sheet and the charge affordance are web-only~~ — REFUTED on adjudication

- Priority: — | Verdict: REFUTED (documented as-built intent, not drift)
- Area: web↔mobile parity, stardust
- Original claim: web gained `widgets/stardust/ui/TwinkleDetailSheet.tsx` (balance detail +
  `ChargeTwinkleAction` + earn guide) and replaced `EarnGuideSheet`; mobile's
  `StardustOverlay.tsx` still opens the old sheet and has no `charge-twinkle` slice — filed as
  a parity gap.
- Why refuted: `spec/plan/67.twinkle-relabel-and-ledger-ui.md` records the divergence as
  intent — the as-built amendment is explicitly scoped "On **web**, the guide is no longer a
  surface of its own …" and states "Mobile still ships the dialog form described below.
  [policy/ux/stardust] owns the current rule" (`67.…md:249`). A plan-recorded platform split is
  §3.5-legitimate reduced mobile scope, not accrued drift. What survives is only the observation
  that the same-named `TwinkleBalanceHud` carries two prop contracts (web `onOpenDetail` vs
  mobile `action?: ReactNode`) — worth converging opportunistically, not a finding on its own.
- Kept here (rather than deleted) so the candidate is not re-raised by a later review.

##### R009 star-meta hints (ⓘ explanations) are web-only; no doc records the mobile omission as intent

- Priority: P3 | Verdict: CONFIRMED gap, DOWNGRADED on adjudication (the native-tooltip comment
  is guidance for screens that use a press tip, not a porting mandate; unlike R008 there is
  also no plan/policy line recording the omission — so this is an undecided scope question,
  Questions #7, not a violation)
- Area: web↔mobile parity, star-detail
- Evidence: web `MetaBlock.tsx:26` takes `hint?: string` and attaches press-tooltips to all
  four readings (`hint={m.star_meta_hint_emotion()}` …); mobile `MetaBlock.tsx:16` has no
  `hint` at all (grep: zero hits). The native tooltip fork updated in the same range says
  what native screens should do instead: "`press` says a tip is the CONTENT rather than a
  name — … so a screen with one keeps its explanation in the layout on native"
  (`packages/ui/src/primitives/tooltip.native.tsx:12-14`) — mobile neither shows a tooltip
  nor keeps the explanation in the layout. The `star_meta_hint_*` keys live in shared i18n,
  so there is no porting barrier.
- Why it matters: readings like `0.87` and decay-stage words are exactly the values a phone
  user cannot decode unaided; the explanation was written, translated, and then dropped on
  one platform.
- Recommendation: render the hints inline (native instruction's shape) or via press-tooltip on
  mobile — or record the omission as intent the way plan 67 did for stardust; add the mobile
  test if ported.
- DECIDED (2026-08-15, Questions #7): port to mobile, inline, with the fork test.
- Suggested job split: mobile-parity job.

##### R010 Config-seam ambiguity: two subsystems seam one knob and hardcode its siblings, with no SSOT ruling either way

- Priority: P3 | Verdict: NARROWED on adjudication — two of the original four clusters were
  struck: `BACKDROP_TRIANGLE_CEILING` is named as a code constant by `spec/tech/rendering.md:150`
  (SSOT-blessed), and the `SKY_SPHERE_RADIUS`/`UNIVERSE_CANVAS_FAR` chain is deliberately
  code-level with its own drift test (`backdrop-scale.test.ts` walks the chain). The two
  remaining clusters have no SSOT line blessing them (grep of `spec/tech/rendering.md` and
  `spec/policy/ux/universe-view.md` for spotlight/awaken tuning: zero hits), so they are open
  seam questions, not policy violations.
- Area: `spec/values.yaml` seam discipline
- Evidence:
  - Awaken flare: `awaken_capacity: 32` is seamed (`spec/values.yaml:197`) while the same
    pool hardcodes `AWAKEN_DURATION_S = 1.1`, `AWAKEN_PEAK_SIZE = 0.9`,
    `AWAKEN_MAX_STEP_S = 0.05` (`packages/universe-render/src/awaken-flare-pool.ts:7-10`).
  - Spotlight: `SPOTLIGHT_HOLD_SECONDS = 4.5` (`packages/universe/src/spotlight-store.ts:49`)
    is the identical knob-class (a hold-then-advance dwell) and magnitude as the seamed
    `caption_dwell_ms: 4500` (`spec/values.yaml:707`); `SPOTLIGHT_FADE_LAMBDA`/`SCENE_DIM`/
    `STAR_LIFT` ride along as exported public API.
- Why it matters: within one subsystem, half the knobs are tuned in `spec/values.yaml` and half
  in code — the next tuner edits one side and misses the twin. The repo's documented exception
  (single-surface presentation constants, `camera-rig.ts:1-3`) _could_ cover these, but nothing
  says so; the ruling is the missing piece (Questions #1).
- Recommendation: rule once (Questions #1), then either route the two clusters through
  values.yaml or add the blessing comment/SSOT line that makes them deliberate.
- DECIDED (2026-08-15, Questions #1): route through `spec/values.yaml` — awaken and spotlight
  clusters, and the sheet-gesture thresholds with them; update the SSOT lines the decision
  supersedes.
- Suggested job split: one config-seam job with R018.

##### R011 Fork-owns-its-own-test violations: the mobile mood-colors fork (3 components) and two new native primitives ship untested

- Priority: P3 | Verdict: CONFIRMED core, NARROWED on adjudication (the §3.5 violation stands
  for the forks that reimplement behavior; the broader every-twin-must-test-both-sides
  expectation has no rule behind it and was dropped)
- Area: web↔mobile parity, test coverage
- Evidence: `apps/mobile/src/features/change-mood-colors/ui/` contains
  `MoodColorDialog.tsx`, `MoodColorPicker.tsx`, `MoodColorsTab.tsx` and zero test files,
  while web's `MoodColorsTab.test.tsx` pins seven behaviors (safe-save one-press,
  risky-colour confirm gate, …); mobile's confirm gate is a separate inline implementation
  (`onPress={() => (risks.length > 0 ? setConfirming(true) : onSave(draft.color))}`) —
  currently equivalent to web's `commit()`, with no net to catch the next divergence.
  `packages/ui`'s new native forks `menu.native.tsx` and `obscured-text.native.tsx` have no
  test either — `primitives.test.tsx` imports only the web forks.
- Why it matters: §3.5's rule ("a fork owns its own test") exists precisely for forks that
  reimplement shared behavior; the mood-colors confirm gate is the textbook case — a
  money-adjacent safety gate implemented twice, tested once.
- Recommendation: add the mobile fork tests (confirm gate, save failure, picker) and native
  primitive tests.
- Suggested job split: mobile-parity job with R016, or a dedicated test job.

##### R012 Gate self-collision: isolation probes write into lint-scanned source paths, so concurrent gate runs fail each other

- Priority: P2 | Verdict: CONFIRMED (observed live during this review)
- Area: `scripts/probe-demo-isolation.mjs` (and siblings), gate reliability
- Evidence: this review's first `pnpm check` failed at `lint:web` on
  `src/pages/demo/.probe-JcCB4l/probe-3.ts:1:10 warning eslint(no-unused-vars)` … — probe
  files written by a _concurrent session's_ `pnpm test:guards` into `apps/web/src/pages/demo/`,
  which this session's `oxlint --deny-warnings` swept up. The probe dir was gone by the time
  the failure was inspected (the probe cleans up after itself); the rerun passed untouched.
- Why it matters: any two overlapping gate invocations (two sessions, or a husky pre-commit
  racing a manual `pnpm check`) can fail spuriously with no code at fault; red gates that
  self-heal train people to rerun-until-green.
- Recommendation: write probe files outside the lint-scanned tree (e.g. a temp dir with a
  path-mapped tsconfig), or have the probe hold a lockfile the linters respect, or exclude
  `**/.probe-*/**` in oxlint/eslint configs (cheapest; the probes' own ESLint invocations
  can still target the files explicitly).
- Suggested job split: small tooling job.
- Cross-reference: review 14 R005 is the fuller treatment of the same defect (it inventories all
  five probe families that write into scanned roots and observed the collision from the other
  side — its lint was broken by this session's fixtures). Implement from 14 R005; this entry is
  the live repro record.

##### R013 P3 cluster — universe-store hygiene

- Priority: P3 | Verdict: CONFIRMED (each item quote-verified)
- Area: `packages/universe`, `packages/memory`
- Evidence:
  - `diary-store.ts:31` — `if (fresh.length === 0 && diaries.length === 0) return state`:
    since `fresh ⊆ diaries`, the first clause is dead; an all-duplicate `add` still churns
    `byId` identity, against the content-identical-write principle `entity-collection.ts`
    establishes.
  - `use-diary-archive.ts:53-57` — owner `setAll` replaces the whole store, erasing a
    non-mirror `add`'s contribution (open day-modal, `DiaryReaderBlock.tsx:144`) until the
    narrow query's identity changes; settle-order dependent union break.
  - `use-diary-archive.ts:36-41` — `enabled: false` with default `mirror: true` still runs
    the effect and `setAll([])`s the shared mirror; both current callers pass `mirror:false`,
    so latent footgun only.
  - `packages/memory/src/diary.ts:177` + `index.ts:26` — `isDateRangeUsable` is a dead
    export (repo-wide usage zero after this range removed the date draft UI).
  - `entity-collection.ts:10-11` — comment says the check "walks the store's own `ids`
    order rather than the incoming array's"; the loop walks the incoming array. Behavior
    equivalent, comment wrong.
- Recommendation: one-line fixes + delete the dead export; add the R006 reset line here.
- Suggested job split: one small universe-cleanup job (with R006).

##### R014 P3 cluster — backend seams and tests

- Priority: P3 | Verdict: CONFIRMED/PLAUSIBLE as noted
- Area: `apps/api`
- Evidence:
  - PLAUSIBLE (deploy-window): `viewSemanticFingerprint` dropped the stage from the hash
    (`paid_actions.go:97-99`); a pre-deploy receipt retried post-deploy mismatches →
    `ErrOperationConflict` after payment (retry mints a new id → second charge). One-time
    window; worth a deploy note or receipt sweep. (A second claimed edge — an old receipt
    decoding into the new `ViewSemanticResult` with a wrong `reached_stage` — was struck on
    adjudication: `replayReceipt` compares `RequestFingerprint` before handing bytes to
    decode, `paid_actions.go:77-78`, and an old stage-hashed fingerprint never matches, so
    that path is unreachable.)
  - CONFIRMED: `db/queries/memory/diaries.sql:30-49` (and `84-103`) — the min/max
    memory-count correlated subquery is byte-identical ×4 (min/max × Asc/Desc); no
    `_test.go` exercises `MinMemories`/`MaxMemories` against Postgres (only domain
    validation, `diaries_test.go:253-270`).
  - CONFIRMED: `catalog_test.go:116` — `TestExactlyTwoAchievementRowsOnePerKind` now
    overstates its own body ("at most one in any kind").
  - CONFIRMED: the mood-claim protocol in `account/pg/store_integration_test.go:379` is
    enforced by comment only; a shared claimed-moods registry would make it structural.
- Suggested job split: fold into a BE tidy job with R002 or keep as P3 backlog.

##### R015 P3 cluster — web surface polish

- Priority: P3 | Verdict: CONFIRMED (quote-verified by the sweep)
- Area: `apps/web`
- Evidence:
  - `MoodColorPicker.tsx:65-67` — hue slider `max={359}` with `value={Math.round(value.h)}`:
    a stored 359.5–360 rounds past max (controlled input disagrees with state by a step).
  - ~~POPULAR preset React-key collision~~ — struck on adjudication: `moodColorPresets`
    dedupes colours before building the list (`if (popular.some((preset) => preset.color ===
stat.color)) continue`, `packages/emotion/src/mood-color-preset.ts:58-60`), so two
    POPULAR presets can never share a colour.
  - `RANDOM_SWATCH` (13-stop conic gradient) duplicated verbatim between
    `MoodColorDialog.tsx:246` and `ChooseMoodColors.tsx` — both product surfaces, ordinary
    drift-prone duplication (not the demo-twin case).
  - `public/robots.txt:14,25` — `Disallow: /login` justified as "a login form is not a
    search result" while `/` now renders that same form and stays `Allow`ed (mitigated by
    canonical → `/about`; the rationale contradicts itself).
  - `widgets/empty-sky/config/illustration.ts:39` — `EMPTY_SKY_WEIGHTS` typed
    `Readonly<Record<string, number>>`; a typo'd mood key silently falls to `?? 1` instead
    of failing typecheck. (`EMPTY_SKY_RATE = 2.5` was raised alongside it and struck on
    adjudication — a single-surface presentation constant under the repo's documented
    exception.)
  - `TwinkleBalanceHud` claims `aria-haspopup="dialog"` even when the optional
    `onOpenDetail` is absent (latent; the one composer passes it).
- Suggested job split: one web-polish job (can absorb R004).

##### R016 P3 cluster — accessibility parity on the new mood-colors and view-toggle surfaces

- Priority: P3 | Verdict: CONFIRMED
- Area: web↔mobile parity, a11y
- Evidence:
  - `UniverseViewToggle`: web puts the visible state word in the accessible name
    (`aria-pressed` + `<VisuallyHidden>{action}`) citing WCAG 2.5.3
    (`apps/web/…/UniverseViewToggle.tsx:51-66`); the mobile fork names the button by the
    _action_ only, with the state word as a sibling `<Text>` outside the name
    (`apps/mobile/…/UniverseViewToggle.tsx:21-31`) — reproducing on Voice Access exactly the
    2.5.3 problem web documents; `variant="outlined"` also contradicts web's stated
    "a bordered chip reads as a hole cut in the universe".
  - Mobile `MoodColorPicker`: chroma 0 (achromatic) is unreachable
    (`(ceiling * (index + 1)) / CHROMA_SWATCHES` — min is ceiling/8; web slider `min={0}`),
    and all 32 swatches share one accessibility name
    (`accessibilityLabel={m.palette_preset_label()}`). (The 8-vs-12 step granularity and the
    `outlined` border variance were adjudicated acceptable mobile visual scope — the
    reachable-value gap and the identical names are the defects.)
  - Mobile mood-colors surfaces bypass the existing native `Alert` primitive
    (`packages/ui/src/index.native.ts:132`) for bare `<View accessibilityRole="alert">` /
    `<Text accessibilityRole="alert">` (assertive where web is polite, unstyled where web
    is `variant="warning"/"danger"`).
  - Both platforms: preset buttons' `aria-label={m.palette_preset_label()}` shadows the
    visible title, so every preset has the same name (shared defect, parity intact).
- Suggested job split: same mobile-parity job as R009/R011.

##### R017 P3 cluster — renderer lifecycle niggles

- Priority: P3 | Verdict: CONFIRMED (SpotlightDim) / PLAUSIBLE (AwakenNeuron — see note)
- Area: `packages/universe-render`
- Evidence:
  - PLAUSIBLE: `AwakenNeuron.tsx:83-93` — when the latent field runs short, `pickAwakenSeeds`
    returns fewer picks than the batch, yet `registry.claim(batch)` claims all — unflared ids
    are permanently claimed, contradicting the neighbouring comment "an id is claimed only
    once handled"; conversely `picks.length === 0` returns early leaving ids to retry
    resolve+pick on every dep change. Adjudication note: claiming the whole batch may be a
    deliberate stop against an endless retry loop over an exhausted field — but then the
    comment is wrong, so at minimum the comment and the behavior must be reconciled.
  - `SpotlightDim.tsx:43` — `useEffect(() => () => useSpotlightStore.getState().clear(), [])`
    under web's `<StrictMode>`: the dev mount→cleanup→remount cycle clears the diary-armed
    spotlight before the first frame, so the feature never shows in dev (prod unaffected).
- Suggested job split: fold into a renderer tidy job (with R001).

##### R018 P3 — one breakpoint, four load-bearing copies; sheet-gesture constants coupled by comment

- Priority: P3 | Verdict: CONFIRMED
- Area: `packages/ui`, `apps/web`
- Evidence: Tailwind's `md` (48rem/768px) exists as `SHEET_VIEWPORT = '(width < 48rem)'`
  (`packages/ui/src/lib/sheet-shape.ts:7`, "Keep the three in step"), `WIDE_MIN_WIDTH_PX = 768`
  (`apps/web/src/widgets/sequence-guide/ui/SequenceGuide.tsx:38`), and the `md:` classes in
  `dialog.tsx`/`sheet.tsx` — four copies held together by comments. Likewise
  `TALLEST = 0.7` (`use-sheet-resize.ts`) duplicates `max-h-[70dvh]` (`sheet.tsx:62`) and
  `SETTLE_MS = 200` must match the base.css leave animation ("Must match…" comment in two
  files).
- Why it matters: a drift breaks gesture-vs-shape agreement invisibly; no test walks the
  chain (unlike `backdrop-scale.test.ts`, which shows the repo's own better pattern).
- Recommendation: derive the three from one exported constant (and consider a chain test);
  the values.yaml question is in Questions below.
- Suggested job split: small ui job.

##### R019 P3 — process: a self-admittedly non-building wip commit was pushed to main

- Priority: P3 | Verdict: CONFIRMED
- Area: process
- Evidence: `a4996b9a`'s own message: "Committed as-is to get off the machine — the
  pre-commit gate is skipped and the tree does not build". CI runs on push to `main`
  (`ci.yml`), so that push was a red main by construction and is a bisect landmine. Current
  tree residue: none — both wip commits' surfaces are finished and wired (verified:
  `DemoPage.tsx:26-30,494-530`, mobile `pin-universe-view`, `MoodColorDialog`; no TODO/
  commented-out survivors; all message keys exist).
- Recommendation: none needed in code; the convention worth writing down is "wip escapes go
  on a branch" (the repo rule already prefers no new branches _unless_ needed — this is the
  case that needs one).

#### Cross-Cutting Themes

1. **Guards drift from where the code lives.** The comment-history guard scans everything
   except the config files where process comments actually land (R007); the backdrop budget's
   documented scope predates the store selling combinations past it (R003); the reset
   registry gained one new store but not the other born in the same range (R006); the
   mood-claim protocol lives in a comment (R014). The pattern from review 01/02 — documented
   ≠ enforced — recurs at smaller scale: each rule has a guard, but the guard's domain
   lagged the code's.
2. **Web-first delivery accrues one-directional parity debt — and only sometimes writes it
   down.** The stardust split turned out to be plan-recorded intent (R008, refuted), but the
   hints (R009), fork tests (R011), a11y naming and reachable-value ranges (R016), and sheet
   gestures (touch gestures shipped to the pointer platform first) landed web-first with no
   marker saying whether the mobile half is pending or out of scope. The fix is less "port
   everything" than "record the line the way plan 67 did".
3. **A green test can canonicalize a bug.** R001's rise-origin assertion pins the sim z
   under a comment claiming the opposite; the fake-conforms failure mode review 02 flagged
   is alive.
4. **Deploy-window semantics are nobody's checklist item.** R002 (full-state write vs stale
   clients) and R014's fingerprint change are both correct end-state designs whose
   _transition_ silently loses or mislabels user data; neither job doc mentions the window.
5. **The config seam is respected in aggregate, ambiguous in the particulars.** The range
   moved ~20 knobs INTO values.yaml correctly (adaptive DPR, star-field counts, prices), yet
   two subsystems seam one knob and hardcode its siblings with no ruling either way (R010) —
   and the sheet-gesture hooks pose the same open question (R018, Questions #1).

#### Questions / Tradeoffs

All seven questions were decided by the product owner on 2026-08-15; the decisions below are
the binding input for the refactor jobs cut from this report.

1. **Sheet-gesture thresholds + R010's spotlight/awaken constants** — DECIDED: route them
   through `spec/values.yaml` → `pnpm gen:values`. The job must also update the SSOT lines
   that made this ambiguous (`design-system.md:80`'s interaction-geometry note, and the
   `packages/ui` no-config-dependency stance, which this decision supersedes for generated
   values).
2. **`[64]`-style plan anchors in comments** — DECIDED: remove them. Comment↔spec tracing
   will be reintroduced later by a different mechanism; until then plan-document anchors are
   banned like other ticket numbers (fold the removals and the guard pattern into the R007
   job).
3. **R003's shape (backdrop budget)** — DEFERRED: re-measure later, after real VOC arrives;
   deprioritized for now. No job; the finding stays recorded so the measurement has a
   starting point.
4. **Mobile chroma granularity** — RESOLVED by adjudication: 8-vs-12 steps and the border
   variance are accepted mobile visual scope. The chroma-0 reachability gap and the identical
   accessibility names remain defects (R016).
5. **Decorate compat window (R002)** — DECIDED: accept the window for now (user count makes
   the exposure negligible). MUST be revisited before the ornament kind set widens again;
   the finding stays P2-recorded so the next widening job inherits it.
6. **View-mode persistence across account switch (R006)** — DECIDED: it is a device
   preference and SHOULD survive account switches. The job is documentation, not a reset:
   write the intent next to the store and narrow `user-state-reset.ts`'s contract wording so
   the registry no longer claims every store.
7. **star-meta hints on mobile (R009)** — DECIDED: port the explanations to mobile (inline,
   per the native tooltip's own guidance), with the fork test.

#### Verification Notes

- **Toolchain**: Node 25.2.1 against `engines >=22.13` — satisfies; `.node-version` pins
  22.22.1 for CI and `scripts/check-node-version.mjs` explicitly blesses any local
  `>=22.13`, so the local/CI split is designed, not drift. pnpm 10.26.0. Go gates ran via
  the docker toolchain.
- **Full gate**: `pnpm check` — **PASSED** end to end (lint incl. all sub-lints and probes,
  typecheck ×26, test ×26 incl. `test:guards` and dockerized `test:api` with migrations,
  build:web, build:blog, vet:api, build:api, check:gen "generated outputs are fresh").
  A first run **FAILED spuriously** at `lint:web` on a concurrent session's
  `src/pages/demo/.probe-JcCB4l/*` files — filed as R012; the rerun after that session
  finished passed with zero failures.
- **CI parity**: **FULL, by construction** — `ci.yml` runs exactly
  `pnpm install --frozen-lockfile && pnpm check`; every root gate is inside `check`; Go
  pinned 1.26 matching `go.mod`. Scripts outside `check` (`build:site`, `db:*`) are
  deploy/dev conveniences, not gates. REFUTED en route: "Go integration tests silently skip
  in CI" — `go-check.mjs` runs `db:migrate` (docker postgres, `--wait`) and injects
  `COSIMOSI_TEST_DATABASE_URL` before `test`, so they run for real.
- **Notable REFUTED candidates** (checked, disproved, recorded so they aren't re-raised):
  - _BE_: 00028 down-migration drops the wrong CHECK (auto-names verified distinct);
    00027 backfill vs NOT NULL (metadata-only fast default, ties documented);
    ornament-kind drift across DDL/Go/proto/counters/testdata (all five agree; tests walk
    `AllOrnamentKinds()`); quote-vs-execute gist price drift (single `viewableGistStage`
    derivation, charge only gets cheaper); mood_color increment race resetting
    `first_counted_at` (upsert never touches it; advisory lock held); `Share *float64 →
float64` as accidental (deliberate, seam-threaded); seed-script LTD sign (self-consistent);
    the two api-test fixes as masking (**both fixed the test environment, not bent a test** —
    the purge test keeps its load-bearing properties; the withdrawal fixture correctly stops
    erasing another package's ownerless aggregate row).
  - _Renderer_: SpotlightDim snap-eats-first-step (first 60fps step ≈ 0.044 ≫ 0.001 band);
    StarField rebuild blank/stacked frame (hidden until fill; all `args` are fill deps);
    sim-bridge StrictMode dispose-then-reuse (stop(true) clears, equivalence bail permits
    rebuild); instance-attribute GPU buffer leak (`existing?.dispose()`); frame-gate version
    collision (keyed on buffer identity); per-frame allocations in new loops (none — scratch
    objects throughout); `freeAwakenSlot` −1 (batch pre-clamped).
  - _Universe_: sim-bridge stale-worker races (`spawned !== worker` guard); events before
    init (synchronous start, `pump` no-ops); error-then-same-graph unbuildable (worker null
    check); epsilon hardcoding (`VALUES.rendering.coordinatePublicationEpsilon`); gist node
    id format change leaving parsers (zero persisted `"gist:"` literals; proto `reserved 2`);
    launch-stars optimistic insert without rollback (insert happens only after response);
    render-phase store writes (the one render-phase set is React's sanctioned local-state
    adjust pattern); ornament i18n key drift (all 32 keys in en+ko; names ↔ registries ↔
    defaults all agree).
  - _Web_: root-move redirect loop / unauthenticated flash (loginReturnTarget rejects
    door paths; hold-state never renders the form); diary/me search param crashes (parsers
    drop junk, tests pin it); design benches or perf HUD in prod (notFound guard +
    lazyRouteComponent; devDependency + `import.meta.env.DEV`); demo importing past the
    isolation probe (all imports on the probe's permitted list); raw strings (none; all new
    copy through `m.*()`); FSD violations (none; the empty-sky extraction correctly extended
    the landing transport-ban closure).
  - _Parity_: mood-colors confirm-gate logic drift (behaviorally equivalent today — R011 is
    about the missing net); sheet flows and spend displays (logic identical, close guards
    verbatim); sim-worker-spawner (model citizen: both forks own tests); i18n index changes
    (identical both sides); UniverseCanvasWidget gaps (platform tuning + diagnostics-gated
    HUD, deliberate).
  - _Hygiene/UL_: MOTE/GIST_SHADER in DB/proto as vocabulary leakage (UL §1.1 sanctions the
    five-kind surface set explicitly); values.yaml keys without consumers (every new key has
    a real consumer; `popular_preset_count` client-side by design); removed keys dangling
    (zero references).
- **Adjudication (post-fill challenge pass).** Every finding was re-challenged against the
  SSOTs after the report was first filled; this section records what changed so the original
  calls aren't re-raised. REFUTED: R008 (plan 67:249 records "Mobile still ships the dialog
  form" — as-built intent, not drift); R015's POPULAR key collision (`mood-color-preset.ts:58-60`
  dedupes colours); R014's stale-receipt-decode edge (`replayReceipt` compares fingerprints
  before decoding, `paid_actions.go:77-78`); R015's `EMPTY_SKY_RATE` (documented
  presentation-constant exception). DOWNGRADED P2→P3: R003 (`rendering.md:150` documents the
  default-pair scope — the residue is a decision, Questions #3), R006 (view preference, not
  user data — Questions #6), R007 (hygiene, no runtime harm; test-file examples struck — the
  guard exempts tests deliberately and `describe` titles are strings, not comments), R009
  (no doc records the omission either way — Questions #7), R010 (two of four clusters struck:
  the ceiling is SSOT-named and the scale chain has its own drift test; the remaining two are
  open seam questions), R011 (violation narrowed to forks that reimplement behavior; web tab
  test count corrected 8→7). CHALLENGED AND UPHELD: R001, R002, R004, R005, R012 (P2), R013,
  R016 (minus granularity/border variance), R017 (AwakenNeuron re-marked PLAUSIBLE — the
  batch-claim may be a deliberate retry stop, but then its comment is wrong), R018, R019. The
  original intro's "Eleven P2s" also miscounted its own metadata (twelve); the corrected
  count after adjudication is five.

#### Candidate Jobs

Cut into jobs on 2026-08-15, after the Questions decisions (see 00.overview refactor board):

1. **[job 146](../jobs/archive/146.gist-rise-origin-and-renderer-lifecycle-.md)** — R001 + R017:
   gist rise origin fix, SpotlightDim StrictMode safety, AwakenNeuron claim/comment
   reconciliation.
2. **[job 147](../jobs/archive/147.mood-colors-failure-surface,-demo-recall.md)** — R004 + R005 +
   R015: failure surface inside the dialog, demo recall beat gating, web polish.
3. **[job 148](../jobs/archive/148.mobile-parity-star-meta-hints,-fork-test.md)** — R009 + R011 +
   R016: star-meta hints port (Questions #7: A), fork tests, a11y naming, picker floor.
4. **[job 149](../jobs/archive/149.config-seam-consolidation-and-breakpoint.md)** — R010 + R018
   (Questions #1: values.yaml): awaken/spotlight/sheet thresholds through the seam,
   breakpoint single-sourcing + chain test.
5. **[job 150](../jobs/archive/150.comment-hygiene-and-guard-widening.md)** — R007 ∪ review 14
   R006 + Questions #2 (anchors removed): comment rewrites + guard widening.
6. **[job 151](../jobs/archive/151.universe-store-and-backend-tidy.md)** — R006 (Questions #6:
   device preference, document) + R013 + R014's confirmed items.
7. **Probe isolation** — R012: implemented from review 14 R005's fuller inventory as
   [job 152](../jobs/archive/152.probe-hermeticity-for-concurrent-gates.md).

Not jobbed by decision: R002 (accepted until the kind set widens — standing obligation),
R003 (deferred pending VOC + measurement), R008 (refuted), R019 (process note only).
