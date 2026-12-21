---
gusta-kind: ideation
---
# IDEATION user-flow
> st:ready@261221 | stage:3 | One user flow, from the door to the inner sky, that matches every current SSOT decision and leaves no dead end.


## vision
- The owner asked to design the user flow from the current SSOT. The journey is spread over some twenty domains, and PROD `## flow` is a five-line summary that has drifted: it still charges for recall, sums a recall cost in the archive, picks a gist star from outside and asks only a nickname at signup.
- Goal: one consolidated flow for every actor and page. Each step is backed by a decision, a stale line follows the newest decision it contradicts, and every step a diarist can reach has a way out.
- The owner is tidying the planning content after a break. First step: a full view of the current flow (`## shape` J0–J7 and the cross-cutting rules), then decide what to fix.

## explored
- [o] Read the SSOT in four slices: entry and account (ACCT AUTH ONB MKT DEMO SOCIAL), writing and the universe (WRITE ENC TIME VIS CONSOL MOOD), recall and the economy (RECALL FORGET DIARY TWINK DEL), the shell and operations (DECOR ACH ERR UI CLIENT ADMIN). About 40 conflicts, 60 gaps and 40 stale lines came out. The working notes stay local in `.tmp/sketch/user-flow/notes/`.
- [o] The draft journeys J0–J7 in `## shape` follow the newer decision wherever two disagree. Recall is free reconstruction (RECALL-1, TWINK-4); stored-text restoration and the gist view are paid (RECALL-34, RECALL-8); the universe is one volume around the self (PROD-10 r6, CONSOL-21–25).
- [o] Stale wording that only repeats an older design (paid recall, two z layers, `PaletteBootstrap`, glass, the walkthrough names) is corrected in stage 4 without a question.
- [o] Drop whole-diary recall: the archive only jumps the camera to a diary's stars, and recall happens per star ← the owner's choice; matches DIARY-3/21/22, TWINK-4 and the shipped code. DIARY-1/11/19/28, PROD-6, TIME-18 and the DIARY flow lose the paid door.
- [x] Keep whole-diary recall as a free batch recall ← new work for little gain; filling each star's lost runs in one pass has no shape.
- [o] Withdrawal restore: signing in within the 30-day window shows the deletion date and a restore action backed by `RestoreAccount`, instead of the refused arm ← the owner's choice; settles ACCT-25 [?].
- [x] Drop the restore promise, or restore by an operator ← the promise is already shipped copy, and no contact channel to an operator exists.
- [o] Sign-in stays as is: web Google only while `CREDENTIAL_ENTRY_ENABLED` is off, mobile Google and password. Password reset becomes a PROD-16 deferred item and PROD-14 follows the as-is wording ← the owner's choice.
- [x] Ship password reset now, or hide password everywhere ← auth work outside this flow; hiding it would strand accounts that signed up with a password.
- [o] Scope: tidy the SSOT first. The owner reviewed the current flow, then gave the changes below and delegated the rest to the recommendations. Stages 2 and 3 are skipped.
- [o] Recall stays free reconstruction: a faded memory regains its light when the diarist fills the lost runs ← the owner confirmed the as-is rule.
- [o] Reading the original diary costs Twinkle (`ViewDiary`, flat `twinkle.diary_view_cost` 10, `SMALL` first). The archive list, conditions, search, calendar and the jump to a diary's stars stay free; cards show memory names instead of a body preview; search returns no excerpt ← the owner's change. Price, per-view charging and the card content are recommendations the owner can adjust.
- [o] 변천사 shows when and how a memory changed, never text ← it gave away the created passage, the gist texts and the rewrites that the paid reads sell. Export stays free as the diarist's own data.
- [x] Keep 변천사 and the archive original free as the record ← the owner chose a paid original.
- [o] 원문 되살리기 stays, offered only when the memory has a lost run; it alone clears the forgetting offset.
- [o] Inner sky: the crossing flies straight to the gist glow from the current pose; inside, movement has inertia and the eye floats at rest; a click selects a star; the universe chrome stays and only the inner-sky control changes from entering to leaving; controls use the product icon set instead of text glyphs ← the owner's five points.
- [o] A launch from inside the inner sky returns outside before its acceleration; a panel opened inside pauses flight input ← recommended, needed once the chrome works inside.
- [o] Gap bundle: confirm before discarding a written draft; an inline notice when a launch skips unwritten dates; the universe chrome listed in UI; star detail links to its gist; the deletion restore list covers the whole 30-day window on any device ← recommended, accepted by the owner.
- [o] The diary date defaults to and is capped at the profile zone's today ← recommended; removes the billed-then-refused future date.
- [?] (on hold) Redesign of the journey: directions 1 single surface, 2 daily ritual, 3 three places, 4 write first. Not wanted now.
- [?] Backlog found in the review and not decided: the sky colour (PROD-3 recalled emotions vs the fixed `galaxy` painting, VIS-38/39/55); the invite token dropped on mobile at the nickname step (AUTH-19 vs ACCT-34); the invite reward line past the cap (ACCT-38 vs ACCT-20); skip hidden on three mobile tour steps (ONB-4 vs ONB-25); a decoration shortfall with no path to earning (TWINK-34 vs DECOR-22); the failed-read state of the achievement list (ACH-32 vs UI-58); no offline handling; no notice for the signup bonus, invite credits or the `SMALL` refill; letting go cannot add a candidate the AI missed and leaves the words readable; no undo in the universe after a delete; ideation one-universe is still open although CONSOL-21–26 decide the inner sky.

## shape
- J0 visitor (web, signed out): `/` door → Google sign-in | side doors `/demo` and `/about` | `/blog/`. `/about` plays four acts (choose → born → linked → recalled) and ends on demo or signup. `/demo` plays ten gated beats on fixtures and ends on signup; nothing carries over (DEMO-7).
- J1 signup: `/signup` (or `/invite/$token` → token held → `/signup`) → Google | email and password → confirmation mail → profile gate: nickname (2–24, not unique) → first colour screen (13 moods, skippable) → `/universe`: the unlit latent web and the welcome line → the tour, nine steps, skip on every step, no clock, no Twinkle (ACCT-30–34, ONB-3/4/16/18).
- J2 write and launch: `일기 쓰기` Dialog → date (default today) and body → `별 쪼개기` (AI, daily cap, free) → review names, moods and passages; merge, split, natural-language revise → `별 띄우기`. Branches: first diary creates the clock at its date; a date on or after the clock moves it to that date, plays the acceleration, wakes latent stars and pays +100 `GENERAL`; a date before the clock saves the `Diary` alone; a future date is refused (TIME-1/9/13, WRITE-9, TWINK-3).
- J3 look and recall: tap a star → detail, free (mood, brightness, written date, strength, state, the eroded text) → 회고하기, free: consent if the clock lags today → fill the lost runs → differs: reconsolidate | same: reinforce → result → acceleration. Menu: 원문 되살리기 (paid 15–40 by fade depth, `SMALL` first; consent → quote → spend), 변천사, 원본 일기 (`/diary`), 놓아주기, 이 별의 일기 지우기.
- J4 gist: time passes → a gist stage publishes → one glow at the centre → press the glow → shrink to 1/100 into the inner sky → look around → select a gist star → quote → `ViewSemantic` (paid 10/7/4/3, never moves the clock) → read → close at the same heading → leave to the prior outside view (CONSOL-21–25, RECALL-8). Inner-sky navigation details stay with ideation one-universe.
- J5 archive `/diary`: list, keyword, filters, calendar (free, no clock) → open an entry → the original, a paid read (`ViewDiary`) | see this diary's stars (camera jump, free) → recall per star in J3.
- J6 decorate and achieve: the decoration panel over the universe → catalog → live preview → atomic save, `GENERAL` only. Achievements are reached by real writes → toast (max 2) → `/me` achievements → claim → reveal.
- J7 `/me` and account: profile (nickname, language, time zone, invite link, tour replay, sign-out, withdraw), mood colours, stardust ledger, achievements, export. Withdrawal → 30 days → sweep.
- operator: `/admin` typed by hand → admin check → users, provider keys, AI models, usage, jobs; never content.
- clock: a launch moves it to the diary date without consent; recall and restoration move it to today with consent; nothing else moves it.
- Twinkle: earn +100 per launched diary, achievements, +500 signup bonus, +500 each invite side (cap 10), `SMALL` 100 daily refill; spend on restoration, the gist view and decoration.
- v1: the as-is flow reconciled plus the gaps that strand a diarist / not: offline support, new social features, payment.

## views
- -

## prototype
- -

## domains
- [o] UL: `ViewDiary`, the `DIARY_VIEW` spend kind, the `view_diary` ledger reason and `ListReleases` →UL
- [o] PROD: the page map, scope and the flow rewritten to the current journeys →PROD
- [o] DIARY: the paid original read, cards without a body preview and whole-diary recall dropped →DIARY
- [o] RECALL: 변천사 without text, restoration offered only for a blurred memory and star detail's gist action →RECALL
- [o] FORGET: the forgetting offset is cleared only by paid restoration →FORGET
- [o] TWINK: the paid retrievals and their price keys →TWINK
- [o] TIME: what moves the clock and the skipped-dates notice →TIME
- [o] WRITE: the draft guard, the date default and cap, the skipped-dates notice →WRITE
- [o] ERR: the paid read's refusals and the restore refusals →ERR
- [o] CLIENT: the mobile design gate and the reader machine's owner →CLIENT
- [o] ACH: stale paid-recall wording aligned to what is built →ACH
- [o] MEM: the `view_diary` receipt with no body and no graph lock →MEM
- [o] CONSOL: the straight crossing, inertia and float, click selection and the chrome inside →CONSOL
- [o] VIS: the latent web as one volume and the chrome pass over either frame →VIS
- [o] UI: the universe chrome list and the inner-sky icons →UI
- [o] ACCT: the withdrawal restore screen →ACCT
- [o] AUTH: sign-in as built and the profile gate's restore arm →AUTH
- [o] ONB: stale wording aligned →ONB
- [o] MKT: stale wording aligned →MKT
- [o] DEMO: the demo keeps an unlocked body on its own type →DEMO
- [o] DECOR: the preview applies inside the inner sky →DECOR
- [o] DEL: the restore list covers the whole window from a server read →DEL
- [o] ADMIN: stale transition wording aligned →ADMIN
- [o] MOOD: the first colour screen's name →MOOD
## open
- Is any redesign of the journey still wanted after the tidy-up?
- Which backlog items in `## explored` should be decided next?
