# IDEATION user-flow
> st:open@261221 | stage:0 | One user flow, from the door to the inner sky, that matches every current SSOT decision and leaves no dead end.

## vision
- The owner asked to design the user flow from the current SSOT. The journey is spread over some twenty domains, and PROD `## flow` is a five-line summary that has drifted: it still charges for recall, sums a recall cost in the archive, picks a gist star from outside and asks only a nickname at signup.
- Goal: one consolidated flow for every actor and page. Each step is backed by a decision, a stale line follows the newest decision it contradicts, and every step a diarist can reach has a way out.

## explored
- [o] Read the SSOT in four slices: entry and account (ACCT AUTH ONB MKT DEMO SOCIAL), writing and the universe (WRITE ENC TIME VIS CONSOL MOOD), recall and the economy (RECALL FORGET DIARY TWINK DEL), the shell and operations (DECOR ACH ERR UI CLIENT ADMIN). About 40 conflicts, 60 gaps and 40 stale lines came out. The working notes stay local in `.tmp/sketch/user-flow/notes/`.
- [o] The draft journeys J0–J7 in `## shape` follow the newer decision wherever two disagree. Recall is free reconstruction (RECALL-1, TWINK-4); stored-text restoration and the gist view are paid (RECALL-34, RECALL-8); the universe is one volume around the self (PROD-10 r6, CONSOL-21–25).
- [o] Stale wording that only repeats an older design (paid recall, two z layers, `PaletteBootstrap`, glass, the walkthrough names) is corrected in stage 4 without a question.
- [?] Whole-diary recall: drop it, so the archive only jumps to a diary's stars and recall happens per star (the shipped code already does this; DIARY-3/21/22, TWINK-4), or keep it as a free batch recall with one consent. DIARY-1/11/19/28, PROD-6, TIME-18 and the DIARY flow still describe a paid door.
- [?] Withdrawal restore: ACCT-10/24/40 promise a 30-day restorable window, but ACCT-25 [?] leaves no path for the user or an operator. Sensitive (data deletion).
- [?] Free 변천사 vs paid restoration: 변천사 shows every past text for free (RECALL-10/26, DIARY-13), which a user can copy into recall blanks, while RECALL-34 and FORGET-18 sell restoration. Recommendation: keep 변천사 and the archive original free as the record (PROD-11) and define restoration as re-imprinting the stored text into the star.
- [?] Web sign-in: PROD-14 and ACCT-5/31 promise email and password, ACCT-30 makes web Google-only while `CREDENTIAL_ENTRY_ENABLED` is off, and no password recovery exists. Sensitive (auth).

## shape
- J0 visitor (web, signed out): `/` door → Google sign-in | side doors `/demo` and `/about` | `/blog/`. `/about` plays four acts (choose → born → linked → recalled) and ends on demo or signup. `/demo` plays ten gated beats on fixtures and ends on signup; nothing carries over (DEMO-7).
- J1 signup: `/signup` (or `/invite/$token` → token held → `/signup`) → Google | email and password → confirmation mail → profile gate: nickname (2–24, not unique) → first colour screen (13 moods, skippable) → `/universe`: the unlit latent web and the welcome line → the tour, nine steps, skip on every step, no clock, no Twinkle (ACCT-30–34, ONB-3/4/16/18).
- J2 write and launch: `일기 쓰기` Dialog → date (default today) and body → `별 쪼개기` (AI, daily cap, free) → review names, moods and passages; merge, split, natural-language revise → `별 띄우기`. Branches: first diary creates the clock at its date; a date on or after the clock moves it to that date, plays the acceleration, wakes latent stars and pays +100 `GENERAL`; a date before the clock saves the `Diary` alone; a future date is refused (TIME-1/9/13, WRITE-9, TWINK-3).
- J3 look and recall: tap a star → detail, free (mood, brightness, written date, strength, state, the eroded text) → 회고하기, free: consent if the clock lags today → fill the lost runs → differs: reconsolidate | same: reinforce → result → acceleration. Menu: 원문 되살리기 (paid 15–40 by fade depth, `SMALL` first; consent → quote → spend), 변천사, 원본 일기 (`/diary`), 놓아주기, 이 별의 일기 지우기.
- J4 gist: time passes → a gist stage publishes → one glow at the centre → press the glow → shrink to 1/100 into the inner sky → look around → select a gist star → quote → `ViewSemantic` (paid 10/7/4/3, never moves the clock) → read → close at the same heading → leave to the prior outside view (CONSOL-21–25, RECALL-8). Inner-sky navigation details stay with ideation one-universe.
- J5 archive `/diary`: list, keyword, filters, calendar (free, no clock) → the original, verbatim → see this diary's stars (camera jump, free) → recall per star in J3.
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
- [o] PROD: rewrite `## flow` as J0–J7; PROD-6 signup row; PROD-14 two z layers
- [o] DIARY: the archive exits and the paid-door lines, by the whole-diary recall answer
- [?] ACCT: withdrawal restore; web sign-in and recovery; signup order wording
- [?] RECALL FORGET TWINK TIME: restoration semantics, the stale spend lines, TIME-18 trigger, the launch clock jump
- [?] WRITE UI VIS: close-with-text guard, the universe chrome list, star detail ↔ gist link
- [o] stale only: ACH-5/10, ERR-12/18, CLIENT-9, MEM-20, UL-12/13/25, VIS-7/8/15, ACCT-30/32, DECOR-1/14, MKT-6/24/30, ONB-3/18

## open
- Scope: reconcile the as-is flow and fill the stranding gaps, reconcile only, or redesign the journey?
- Whole-diary recall: drop, or keep as a free batch recall?
- Withdrawal restore: self-restore on sign-in within 30 days, no restore at all, or operator restore?
- Web sign-in: Google only and drop the password promise, or ship password sign-in with recovery?
- Gap bundle, recommended: confirm before closing a written draft; one notice when a launch jumps the clock past unwritten dates; list the universe chrome in UI; link star detail to its gist; keep the deletion restore list for the 30-day window instead of one session.
- Visualization: a journey map per actor, a screen-state map, or both?
