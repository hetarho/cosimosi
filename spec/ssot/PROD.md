---
gusta-kind: ssot
gusta-parent: none
gusta-first: []
---
# PROD product
> r7 | Product goals, users, pages, memory lifecycle, flows, scope and exclusions

## decisions
- PROD-1 [o] cosimosi is a diary app. Scenes from each entry become stars in one living 3D "memory universe", a metaphor for the diarist's brain. Memory science inspires the rules but never serves as a product claim →=SCI-1
  - each star represents a neuron ensemble. Shared neurons link memories into constellations. A star's brightness, size, shape and position change with time, recall, connections and emotion
  - the rules: encoding →=ENC, linking →=LINK, recall →=RECALL, forgetting →=FORGET, consolidation →=CONSOL
  - the universe is never a map, model or simulation of anyone's brain. The product claims no therapeutic or efficacy effect →!INV-12 →=SCI-2
- PROD-2 [o] the product answers three diary problems
  | problem | answer |
  |---|---|
  | a blank page makes writing a chore | immediate visualization of every entry and nickname-only signup →=ACCT-6 |
  | diaries are never reread | linked memories brighten with recall and become dimmer and more abstract with neglect |
  | date and title lists make old entries hard to find | explore across time and place by meaning and context (shared neurons), not date. The chronological archive stays secondary →=DIARY-2 |
- PROD-3 [o] diarists watch their universe fill with stars from their entries, enjoy writing and see which emotions they revisit. The sky reflects recalled emotions, never the average of those written →=MOOD-5
  - deliver this core message through the landing page and demo, never as a sky overlay →=MKT-17 →=DEMO
- PROD-4 [o] for diarists recording and revisiting their lives. Science informs internal rules only. No neuroscience knowledge required →~MKT-2
- PROD-5 [o] actors
  | actor | kind | acts | owner |
  |---|---|---|---|
  | diarist | human, signed in | writes diaries, edits the split before launch, navigates the universe, recalls and views gists, reads and searches the archive, deletes and lets go, decorates, claims achievements, earns and spends Twinkle, invites friends | →=WRITE →=RECALL →=DIARY |
  | visitor | human, signed out | reads the landing and the blog, plays the frontend-only demo, follows the signup call; never touches a real universe and carries nothing over | →=MKT →=DEMO-7 |
  | invited friend | human | arrives through an invite link that binds itself at signup; receives no shared star while sharing is deferred | →=ACCT-8 |
  | operator | human, admin | the web-only admin console: account metadata, admin grants, Twinkle grants, AI provider keys and settings, AI usage, job health; never reads what a user wrote | →=ADMIN |
  | AI | system | proposes the split with names, moods, passages and neurons; embeds neurons; writes gist stage texts; judges whether a rewrite differs; suggests letting-go candidates; it proposes and the domain decides | →=AI →=ENC |
  | universe clock | system | moves only on a launch or a recall, and stored-text restoration syncs as a recall does; each advance drives forgetting and consolidation over the crossed interval | →=TIME |
  | background worker | system | drains the job queue: AI work, consolidation follow-ups, deletion and withdrawal sweeps, achievement settlement | →=AI |
  - no payment provider acts on the product →~PROD-16
- PROD-6 [o] page map
  | page | path | access | role | owner |
  |---|---|---|---|---|
  | door | `/`, `/login` | public | the way in: sign-in, with the demo and the landing as side doors; a signed-in visitor goes on to the universe | →=ACCT-30 →=AUTH |
  | signup | `/signup`, `/invite/$token` | public | the door in signup mode: a credential, then only a nickname at the profile gate, then the first colour screen; an invite link is captured, then signup opens | →=ACCT-31 →=ACCT-6 →=ACCT-8 |
  | landing | `/about` | public | what the product is: a hands-on experience ending in the demo and signup calls | →=MKT-15 |
  | blog | `/blog/` | public | the theory in depth, with papers and DOIs; static, same origin | →=MKT-5 |
  | demo | `/demo` | public | a frontend-only sandbox on fixed fixtures | →=DEMO-1 |
  | universe | `/universe` | signed in | the home and core surface: 3D navigation, star detail, writing, recall, the inner sky, the decoration panel, the time HUD | →=VIS-0 →=WRITE-1 →=UI-69 |
  | diary archive | `/diary` | signed in | secondary: the list, search, filters, calendar and the jump to a diary's stars are free; the original is a paid read | →=DIARY-2 →=DIARY-29 |
  | my page | `/me` | signed in | profile and account, mood colours, Twinkle, achievements, export | →=ACCT-9 |
  | admin console | `/admin` | operator | operations over metadata | →=ADMIN |
  - decoration is a panel over the universe, never a page →=DECOR-5
  - the onboarding tour runs over the real universe once when signup completes and is replayable from `/me` →=ONB-3
  - web only, by explicit waiver: the landing and the blog →=MKT-26, the demo →=DEMO, the admin console →=ADMIN; the mobile app carries sign-in, signup, the universe, the archive and `/me` under the parity rule →=ARCH
  - the spec names no domain name; the deployed origin is recorded in `DEPLOY.md` →=ARCH
  - dev-only diagnostics routes are not product pages; routing mechanics →=CLIENT
- PROD-7 [o] a new universe opens on an unlit web of dust with no memories. Stars arise only from writing diaries →=ACCT-2 →~VIS-7
- PROD-8 [o] a memory is a bundle, not a point: a `Neuron` (drawn as a cell-star) is one element of a memory (a meaning, a place or an entity) shared by many memories, and an `EpisodicMemory` (drawn as a star) is a sparse ensemble of neurons →=MEM
  - the star is the trace an experience leaves; the `Diary` is the record of the experience →!INV-2
  - the ensemble guardrail →=INV
- PROD-9 [o] memories connect only by sharing neurons: neurons that fire in one memory bind by synapses, two memories sharing a neuron are connected, and constellations emerge from that sharing and its synapse strength →!INV-4
  - time, context and topic never set position directly: closeness in time or context raises the chance of sharing neurons, which draws memories together →=LINK-7
  - similar emotions never group memories →!INV-3
- PROD-10 [o] the universe is one volume around the self: memories are born as stars in the hippocampal lens (concrete, fast), and each gist gathers into one light at the centre (gist, slow, stable); entering that light shrinks the viewer to 1/100 among the gist stars, so a risen memory exists as its star outside and its gist star inside →=CONSOL-5
  - relations around the self and gist depth are independent axes: a gist adds no second weight to the outside sky →~VIS-9
- PROD-11 [o] the record is kept and the memory lives: the `Diary` is preserved as written, while its memories brighten when recalled, fade and abstract when left, link with others, and sit nearer the centre the more connected they are →!INV-2 →~INV-7
  - memories change but never vanish: the system deletes nothing, and only the user's explicit deletion removes →!INV-1 →=DEL
  - reading the record back costs Twinkle; recalling from memory is free →=DIARY-29 →=RECALL-1
- PROD-12 [o] the life of a memory, each stage owned by its mechanism domain
  | stage | product fact | owner |
  |---|---|---|
  | birth | a diary splits at event boundaries into named, mood-tagged memories; a known element reuses its neuron, a new one wakes a latent star | →=ENC |
  | connection | co-fired neurons bind; memories sharing a neuron are linked; embedding similarity never links | →=LINK |
  | time | the clock is diary-driven: a launch or a recall moves it, viewing stops it, and forgetting and consolidation progress at the advance with no batch | →=TIME |
  | recall | viewing the meta and the forgotten text is free; recalling is free reconstruction: rewrite, and only a real difference changes the text and the shape | →=RECALL |
  | forgetting | an unrecalled memory dims and loses words, stops at a floor, costs more to restore from storage the deeper it fades, and recovers wholly on recall | →=FORGET |
  | sleep | while time advances, related memories replay, weak synapses downscale and gist versions rise into the neocortex | →=CONSOL |
- PROD-13 [o] the core loop is write, launch, let time pass, recall: what the user recalls grows, and the universe's colour follows it; spending elsewhere never blocks the day's recall →=TWINK-5
  - only looking changes nothing: no time passes and nothing fades →!INV-10
  - `SMALL` Twinkle refills daily for stored-text retrieval: restoration, the gist view and the original diary; `GENERAL` Twinkle comes from writing, achievements, invites and the signup bonus →=TWINK-3
- PROD-14 [o] the product in scope now
  | area | what the user gets | owner |
  |---|---|---|
  | account | Google sign-in, with email and password on mobile; a nickname-only profile, auto-detected time zone, invite links, `/me`, withdrawal with a 30-day restore, a signup bonus | →=ACCT →=AUTH |
  | writing | write with a diary date, split into scenes (usually 2–5, one for a single-scene day), review names, moods and passages, revise in natural language, launch | →=WRITE →=ENC |
  | universe | 3D navigation, star detail, the latent field, the nebula colour, the gist glow and the inner sky | →=VIS →=CONSOL-21 |
  | time | the diary-driven clock, the acceleration, sync consent | →=TIME |
  | linking | synapses from co-firing, sharing and temporal proximity | →=LINK |
  | recall | free recall with reconsolidation, paid stored-text restoration, the paid gist view | →=RECALL |
  | forgetting | dimming with word loss, the accessibility cost, whole recovery on recall | →=FORGET |
  | consolidation | replay, downscaling, the gist rise and its timer | →=CONSOL |
  | emotion | 13 moods, mood colour, the per-mood colour editor | →=MOOD |
  | deletion | full delete with a restore window, permanent letting go | →=DEL |
  | Twinkle | the single currency in two kinds, its ledger | →=TWINK |
  | archive | the list, keyword search, filters and a calendar, the paid original reader, provenance without text, export | →=DIARY |
  | decoration | the panel over the universe, the full catalog with live preview, an atomic save | →=DECOR |
  | achievements | naturally reached achievements with an explicit claim | →=ACH |
  | public funnel | the landing, the blog, the demo, the onboarding tour | →=MKT →=DEMO →=ONB |
  | operations | the admin console | →=ADMIN |
  - free palette editing is in scope now, not deferred: the per-mood colour editor offers presets and a free picker →=MOOD-16 →=DECOR-1
- PROD-15 [o] reserve a place for each deferred item in the shipped structure to avoid conflicts and future redesign
- PROD-16 [o] deferred items →!PROD-15
  | item | now | owner |
  |---|---|---|
  | social: sending a star to a friend, browsing a public universe | not offered; the friend invite is a separate, shipped growth path →=SOCIAL-4 | →~SOCIAL |
  | payment (store or PG) | none: the economy runs unmonetized, and the earn paths alone supply enough Twinkle | →=TWINK-3 |
  | cumulative interference over time | not built; the recall-time neighbour adjustment is | →=FORGET-8 |
  | consolidation choreography (replay visuals, the rise into the neocortex) | a reserved slot in the advance seam | →=VIS-8 |
  | semantic diary search | keyword search only | →=DIARY-9 |
  | password reset, and email-and-password sign-in on web | not offered: web signs in with Google only, and mobile keeps email and password with no recovery | →=ACCT-5 |
  | blog posts in more languages | not yet; a translation would be a separate post | →=MKT-5 |
  | in-session edit gestures beyond the shipped merge, split and natural-language revise | not built | →=WRITE-4 |
  | schema, a structure over many memories | no concept; constellations express it emergently | →=CONSOL-3 |
- PROD-17 [o] non-goals: real-time multi-user collaboration (no live subscription, co-presence or shared editing), a simulation of the brain →=SCI, and any therapeutic or clinical purpose →=DEL-7

## flow
- entry: `/` (signed in: universe | signed out: the door with Google sign-in | side doors: `/demo`, `/about`) → signup (credential → nickname; an invite link binds itself) → first colour screen → an empty universe with the latent web → onboarding tour (once)
- write: write (date, default the profile zone's today) → split (memories with name, mood and passage; edit | natural-language revise) → launch (first diary: the clock is born | dated on or after the clock: the clock moves to the diary date → acceleration → the star appears as a latent star wakes | dated before the clock: the diary is saved, no star | future: refused)
- look and recall: tap a star → detail (free: meta, forgotten text) → recall (free; clock behind today: consent | cancel) → fill the lost runs (differs: reconsolidate | same: reinforce) | restoration (Twinkle; consent → quote → the stored text) | original diary → the paid read in the archive
- gist: time passes → a gist publishes into the glow → press the glow or the inner-sky control → fly straight in at 1/100 → float among the gist stars → select one → gist view (Twinkle) → leave to the outside
- archive: list, search, filters, calendar (free, no time) → open an entry → read the original (Twinkle) | see its stars (free jump) → recall per star
- time: only looking → nothing changes; launch | recall | restoration → clock advance → forgetting and consolidation over the interval
- account: `/me` → withdraw (30 days) → sign in inside the window → restore | sign out

## chg
- r7 261221 PROD-6✎ signup asking only a nickname→credential, nickname and the colour screen, archive whole-diary recall→paid original and free jump ; PROD-11✎ PROD-13✎ PROD-14✎ free original→paid original read, two z layers→gist glow and inner sky, password sign-in everywhere→Google with mobile password ; PROD-16✎ password reset deferred+ ; PROD-5✎ restoration syncs the clock as a recall does ; flow rewritten to the current journeys
- r6 261218 PROD-10✎ two stores along z→one volume with the gist light at the centre and the inner sky entered at 1/100
- r5 261217 PROD-1✎ diary app with rules drawn from memory science→the diarist's brain pictured as one universe their diary scenes embroider as stars, science as inspiration only ; PROD-3✎ goal enjoy writing and see returning emotions→watch one's universe fill with diary scenes as stars, enjoyment and the emotion mirror following from it
- r4 261217 PROD-7✎ grey points→unlit web on first entry
- r3 261216 PROD-3✎ landing walkthrough→landing experience ; pages table landing row: walkthrough and lay theory→hands-on experience
- r2 261103 PROD-12✎ PROD-13✎ paid recall→free reconstruction and paid stored-text restoration
- r1 261102 initial
