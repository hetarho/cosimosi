---
gusta-kind: ssot
gusta-parent: none
gusta-first: []
---
# UI 2D UI design
> r10 | Web and mobile design principles, review, `@cosimosi/ui`, tokens, components, accessibility and the universe chrome list

## decisions
- UI-1 [o] 2D chrome supports reading and actions while keeping the universe visible
  - the scene stays visible: chrome floating over the universe is dust (a dark reading face bounded by gathered points →!UI-65), chrome carrying text the user must read is opaque; neither is a style choice
  - colour means something or is absent: a hue is a role or an emotion projected from the domain, never decoration
  - use motion for confirmation and the minimum effective emphasis
  - UI owns DOM and React Native chrome; bodies, sky and the emotion palette values →=VIS
- UI-2 [o] the design practice has four owners: criteria (UI-3–14), the review protocol (UI-15–22), the language's decisions (tokens, roles, materials) and the design-system mechanism
  - every criterion carries an evidence tier: research (empirical, never bends to preference), canon (decades of practitioner consensus, bends only with a stated reason), convention (current practice, bends knowingly)
  - a research criterion outranks a language decision: on conflict the language changes, through a review round; a convention bends to the language without ceremony
  - a review finding cites a criterion, never a taste
  - the criteria bind every composed 2D surface, product chrome and public pages alike
- UI-3 [o] build each screen around one clear focal point. Two equally prominent elements undermine hierarchy (canon)
  - one primary action per screen and at most two large elements per page. Concentrate emphasis in one place (Von Restorff, research)
  - three volumes or fewer per screen: about three text sizes and three contrast levels, out of the six type roles (canon) →~UI-39
  - weight and colour do most of the work, size alone is weak; de-emphasizing the secondary is hierarchy work too (convention) →=UI-41
  - squint test: the intended hierarchy must remain visible when details blur (canon)
  - type sizes come from a modular scale, never local judgement (canon); a marketing surface runs a larger, fluid display scale →!UI-40
- UI-4 [o] grouping follows the Gestalt principles (research): proximity, similarity, common region, continuity, closure, common fate
  - group with whitespace first and borders last. Too many enclosures create visual noise and false floors
  - keep gaps within groups visibly smaller than gaps between groups
  - style equivalent elements consistently and align them to a few shared edges (canon)
- UI-5 [o] judge the first screenful before reading it for low clutter, one focal point and a recognizable structure for its genre (research)
  - appeal is judged within about 50 ms and halos onto credibility; low-to-medium complexity and high prototypicality win, so novelty spends prototypicality →~UI-11
  - the first screenful carries the message and the primary action; headings carry their information in the first words, sections their point in the first sentence
  - the F-pattern is a symptom of missing hierarchy, not a layout →~UI-14
  - no false floors: a page that continues shows it (a cut-off element, a cue, a next heading rising into view)
  - five-second test (convention): after five seconds, a new visitor can identify the product and its audience. Move distracting poetic copy to the subhead
- UI-6 [o] Korean and Latin share one family but keep their own composition rules →~UI-37
  - Korean headlines and short display copy break at word boundaries: `word-break: keep-all`, `overflow-wrap: break-word` as the narrow-column escape, multi-line headings balanced (`text-wrap: balance`); long prose keeps syllable breaking (canon)
  - Korean measure is counted in Korean, about 35–45 characters against the Latin 50–75, since a Latin-tuned measure is a third too wide for Hangul (convention)
  - leading rises with the amount of text and falls with size: about 1.5 for body and long-form, 1.1–1.3 for headings (research)
- UI-7 [o] dark surfaces over a live scene are designed for their worst frame
  - contrast: WCAG 2.x AA is the conformance floor and the only claim (checked by the token gate →=UI-29); dark pairs are also designed with APCA (Lc 75+ body, Lc 60 other content text, Lc 45 headlines), never the reverse
  - the scene may be black, a text surface may not: text surfaces sit at `#121212`-class lightness and elevation is a lighter step ← white on black blooms, hardest on astigmatic readers
  - de-emphasized text on a tinted ground keeps its hue: hold OKLCH H, lower L and C (convention)
  - a text-bearing dust surface declares a contrast floor (a `depth`-class face at a minimum opacity) against the brightest state the scene behind it can reach, never a typical sky
  - every surface and control keeps a real border (transparent when the look demands), so `forced-colors: active` still draws an edge once dust, shadows and canvas drawing are stripped; the CSS form →=UI-65
- UI-8 [o] ask for one decision per step. Separate two questions into two steps (Hick, research)
  - complexity is conserved: what the system does not absorb, the user does (Tesler, canon)
  - chunk into grouped, labelled structure; "seven items" is not a cap (research)
  - remove every unnecessary element (canon)
- UI-9 [o] every action gives feedback in all its states (canon) →!UI-58
  - under 400 ms, or show why not: skeletons that hold the shape, progress that moves (Doherty, research)
  - hit areas: floor 24×24 CSS px (WCAG 2.5.8 AA), design target 44–48 px for primary controls; the hit area counts, not the drawing, on-scene targets included (research)
  - focus is designed, never suppressed: `:focus-visible`, never fully covered by sticky chrome or a toast (WCAG 2.4.11); the AAA appearance (≥2 px perimeter, 3:1 state change) is the design target, AA the claim
  - recognition over recall: the interface remembers so the user does not (canon)
  - exits are marked: every flow can be left without ceremony, and only destructive paths ask (canon)
- UI-10 [o] under `prefers-reduced-motion` stop camera travel, parallax and large transforms. Small local opacity changes may remain (research) →=UI-56
  - a surface that freezes entirely has removed meaning the preference never asked to lose
  - motion a gesture can start, redirect or cancel is a spring with velocity continuity; scheduled chrome motion uses the token duration and curve (convention)
  - a scroll-linked DOM effect ships inside `@supports (animation-timeline: scroll())`, and the page reads whole without it
- UI-11 [o] use familiar web conventions for chrome. Reserve novelty for the universe (Jakob's law, research)
  - keep navigation, forms, links and scrolling conventional on each platform
  - make controls visibly interactive (canon)
  - content is never styled like advertising nor placed where ads sit (banner blindness, research)
  - persuasion never deceives →=UI-12
- UI-12 [o] never use deceptive patterns (research, FTC, EU DSA Art. 25)
  - banned: fake urgency or scarcity, countdowns that reset, confirmshaming ("no, I prefer to lose my memories"), asymmetric exits (one click in, a maze out), preselected extras
  - the public-copy honesty rules are its copy-side twin →~MKT-14
- UI-13 [o] give long surfaces one designed peak and a composed ending, never uniform spectacle ← peak and end dominate recall, especially negative moments (Kahneman, research)
  - the exit moment is part of the design
  - emotional fit is audited at three levels, and a note names its level: visceral (the first frame), behavioural (the feel of use), reflective (what the product lets someone believe about themselves) (canon)
  - beauty buys tolerance and hides defects: a review scores hierarchy and legibility through the beauty, not as it (research)
- UI-14 [o] four folklore rules are never cited as law; only their true core counts
  | folklore | true core | false part |
  |---|---|---|
  | 60-30-10 colour rule | dominant, secondary, single accent, in that order | the literal percentages |
  | "7 items max" | chunk into groups | seven as a cap on menus |
  | Z-pattern layout formula | zigzag scanning exists on image-heavy pages | the hero → diagonal → CTA prescription |
  | "whitespace = +20% usability" | whitespace is the primary grouping tool | the 20% figure |
- UI-15 [o] a design review round is required for any change that alters what the product looks like; in doubt, the reviewer decides, not the implementer
  - required: a token value, a colour role or a theme; a primitive's visual style or a new primitive; the visual design of a composed screen or of the 3D scene; a state treatment (hover, focus, pressed, disabled, loading, empty, error)
  - not required: behaviour, copy, layout that follows an approved pattern, a refactor that provably changes no pixels
- UI-16 [o] a review reads a running surface, never a screenshot deck or a description: the 2D rubric on `/design`, the 3D rubric on its `Universe` group →=UI-59
  - anything the rubric scores must be reachable there: a dimension that cannot be seen cannot be scored, and adding the missing specimen is part of the work
- UI-17 [o] the 2D rubric: eight dimensions, each scored on its own and judged against its criteria
  | # | dimension | the question | judged against |
  |---|---|---|---|
  | 1 | hierarchy & focus | does the eye reach the most important thing first, and the way out last? | →=UI-3/5 |
  | 2 | typographic rhythm | do the type roles stay distinct, is measure respected, does line height match the amount of text? | →=UI-3/6 |
  | 3 | spacing & density | is spacing on the scale, and density consistent at each altitude (control, panel, page)? | →=UI-4 |
  | 4 | colour application & contrast | is every hue a role or an emotion, nothing decorative, every text pair AA? | →=UI-3/7 |
  | 5 | component consistency | does one primitive look the same everywhere, and does each state read as that state? | →=UI-4/11 |
  | 6 | motion coherence | do durations and easings match the size of the change, and is nothing lost under reduced motion? | →=UI-9/10 |
  | 7 | emotional & brand fit | does it feel like this universe (quiet, lit, unhurried) rather than a generic dark dashboard? | →=UI-11/12/13 |
  | 8 | web ↔ mobile parity | does the same screen read the same way on both, allowing for platform convention? | →=UI-11 |
- UI-18 [o] the 3D rubric: seven dimensions for the universe scene, scored the same way; what the scene must be →=VIS
  | # | dimension | the question |
  |---|---|---|
  | 1 | body form & material | is each body type identifiable at a glance, at every distance it is seen from? |
  | 2 | emotion legibility | does the palette read on a body and in the field without collapsing into mush? |
  | 3 | background & depth | do the sky, the layers and the atmosphere give depth without hiding what sits in front? |
  | 4 | state legibility | do dimming, word loss, gist rising and awakening read as what they are? |
  | 5 | choreography | do time acceleration and consolidation read as one motion, not a jump cut? |
  | 6 | 2D ↔ 3D coherence | do chrome and scene look like one product: is the chrome lit by the sky it floats on? |
  | 7 | performance floor | does it hold the frame budget on the reference device, at the reference pixel ratio? |
- UI-19 [o] scoring: Meets (ships; any note is preference, not defect), Needs-work (a real defect; ships once resolved or deferred), Blocking (cannot ship; never deferred)
  - score every dimension each round, including untouched ones
- UI-20 [o] every note of every round is a ledger row (round, dimension, score, note, status) in the change's own task file
  - a note closes as `resolved` or `deferred`, never silently dropped
  - `deferred` needs a reason and a home (an SSOT decision or a task) and is listed in the sign-off
  - a note is resolved by a change the reviewer sees on the surface, or withdrawn by the reviewer in the next round; never by argument
- UI-21 [o] rounds loop until the gate holds: build or fix → score every dimension and log every note → repeat while any Needs-work or Blocking stays open; there is no fixed number of rounds
  - sign-off requires every dimension Meets, zero open Blocking, every note closed (deferred ones listed), and the objective deliverables true: the decision recorded, the showcase rendering it, the contrast and style-escape gates passing
  - the sign-off names its reviewer and its deferred items
  - an implementing agent may drive the rounds, but a round by an independent designer is the stronger gate and supersedes an agent-reviewed sign-off
- UI-22 [o] a signed-off language is not frozen: a change touching a scored dimension re-opens that dimension and anything downstream of it for one round, in the change's own ledger
  - the full rubric re-runs only when the language itself is revised
- UI-23 [o] the design system is one cross-app package, `@cosimosi/ui` (`packages/ui`), the platform-aware exception to the DOM/native-free packages rule →=ARCH
  - each primitive is a DOM `*.tsx` and an RN `*.native.tsx` sibling selected by the package `exports` conditions; the web barrel `index.ts` and the native barrel `index.native.ts` export the same API
  - it imports no auth, client-cache, api-client, state-machine or i18n package (guard `packages/ui/src/guards.test.ts`) →~UI-28
  - generated config is the one exception: only `lib/sheet-geometry.ts` reads it, and only the `ui` values group
- UI-24 [o] `packages/ui/src/tokens.ts` is the single token source: `pnpm gen:tokens` (`scripts/gen-tokens.mjs`) emits the committed Tailwind v4 `@theme` file `theme.gen.css`, which is never hand-edited (`pnpm check:gen` holds it fresh)
  - emitted groups (`CSS_TOKEN_GROUPS`): color, container, font, radius, shadow, duration, ease, ring, z; spacing and font-size stay TS-only, covered by Tailwind's own scales
  - a utility's name is the token's name exactly (`--color-bg` ⇒ `bg-bg`); a class over a name no token has is silently absent and paints nothing
  - React Native reads the same map through `native-styles.ts`; `native-tokens.test.ts` keeps every theme colour parseable by `StyleSheet`, which silently drops an OKLCH string
- UI-25 [o] design tokens and theme CSS are code, never `values.yaml`; interaction geometry and timing that change behaviour are values: `ui.sheet_*` (breakpoint, dismiss and flick thresholds, height bounds, settle clock) through `@cosimosi/config` →=ARCH
  - a chain test pins the Tailwind and CSS syntax that cannot import TypeScript to those values
- UI-26 [o] styling engines: web uses Tailwind CSS v4 through `@tailwindcss/vite`; mobile uses plain RN `StyleSheet` from the token map, with no NativeWind and no Tailwind runtime ← NativeWind v5 needs Expo's Metro fork, which collides with the bare RN CLI
  - the web entry CSS (`apps/web/src/app/styles/index.css`) is the only place tokens enter the web app; it declares `@source` over `packages/ui/src`, or the classes used inside primitives are never generated
  - visual axes are set through `variant` / `size` props; a consumer `className` adds layout and spacing only, never a colour override, because `cx` resolves no utility conflicts
- UI-27 [o] self-host the variable dynamic subset from `wanted-sans` with `font-display: swap` ← no third-party requests, unpredictable user-written glyphs
  - `--font-sans` replaces Tailwind's default sans, so every element inherits it and nothing opts in
  - `apps/blog` imports the same stylesheet directly and names the same stack, without depending on `@cosimosi/ui`
  - React Native drops the `font` group and paints the system face until Wanted Sans is linked into the native build; then `font` returns to the native map as a family name
- UI-28 [o] primitives are domain-agnostic: named exports, kebab-case files, copy only through props (`scripts/lint-raw-strings.mjs` scans `packages/ui/src`), no data fetching
  - both siblings honour the same props; `BrandMark` (a canvas solid) is the one web-only primitive, exported from the web barrel only
  - a control with no visible label takes `ariaLabel`, so nothing is unnamed; controlled and uncontrolled where conventional
  - promote on use: a primitive is pulled up the moment a second slice grows its own copy, and the barrels are the catalog
  - deferred until a slice needs them: Slider/Stepper and Drawer; the obvious Slider consumer must never exist, since a continuous scalar has no place on the writing flow's editable surface →~WRITE-8
- UI-29 [o] the accessibility baseline is hand-rolled (no headless-UI dependency) and binds every primitive
  - keyboard reachable; focus visible through the shared `FOCUS_RING` utilities and `--color-focus-ring`
  - modal surfaces trap and restore focus (`useFocusTrap` on web; RN `Modal` manages its own)
  - disabled is visual and semantic (`disabled`, `accessibilityState`); loading is disabled plus `aria-busy`
  - field contract (TextField, Select): label association, one `aria-describedby` carrying description then error, `aria-invalid`, `ariaLabel` when labelless
  - Tabs are controlled (`value` + `onValueChange`) so navigation state stays in the app: web `tablist`/`tab`/`tabpanel` with roving focus, wrapping arrows and Home/End; native a horizontally scrolling `tablist` row of pressable `tab`s with selected state
  - reduced motion: `base.css` neutralizes CSS motion; `useReducedMotion` (web `matchMedia`, RN `AccessibilityInfo`) drops JS motion
  - every documented token text pair meets WCAG AA 4.5:1 in every registered theme (`tokens.test.ts` via `a11y/contrast.ts`), so a theme is gated the moment it is added
- UI-30 [x] background tone and optional palette accent store in `packages/ui` →~INV-11
  - domain-to-visual mapping (emotion to colour) belongs to the rendering projection, never here →=VIS
  - resolve the static colour theme once at the composition boundary. Keep it out of this store
- UI-31 [o] every visual change is expressed inside `packages/ui` (tokens, primitives, `base.css`); app slices consume tokens and primitives only and carry no style escape
  - guard `pnpm lint:style-escapes` scans `features`, `widgets` and `pages` of both apps for raw colour literals and arbitrary Tailwind values that hardcode geometry or colour; structure-only arbitrary values stay allowed; a line opts out only with `style-escape-ignore` and a reason
  - a colour literal below the palette layer fails `packages/ui/src/palette.test.ts`
  - shared domain chips (mood, neuron) live in each app's `entities/episodic-memory`, promoted down rather than copied sideways →=ARCH
  - mobile chrome reads device insets through the `shared/native` safe-area seam (`useScreenInsets`), never through guessed absolute offsets
- UI-32 [o] colour is authored once, in `packages/ui/src/palette.ts`, in two layers, primitive OKLCH ramps and semantic roles; nothing below the palette names a colour
  - ramps `navy`, `lavender`, `chartreuse`, `mint`, `gold`, `red`, `green`, 11 steps each on one shared perceptual lightness scale, are the only raw colour literals in the codebase
  - a role maps to a ramp step, never a literal, so two roles that should match cannot drift
  - `base.css`, primitives and slices read `var(--color-<role>)` or a utility over it
  - the emotion palette sits on the same lightness ladder →~MOOD
- UI-33 [o] the semantic roles
  | role | carries |
  |---|---|
  | `bg`, `surface`, `surface-raised` | the three ground planes: page, panel, raised panel |
  | `text`, `text-muted`, `text-subtle` | primary copy, secondary copy, labels and metadata |
  | `border` | hairline separation between surfaces |
  | `primary`, `secondary`, `tertiary` | the three accents, each with a `-foreground` pair for text on it |
  | `danger`, `success`, `warning` | status, each with a `-foreground` pair |
  | `focus-ring` | the keyboard focus indicator, one colour for every control |
  | `overlay` | the scrim behind a modal surface |
  | `specular` | the lit edge of a surface (a rim highlight, a wash, a thumb), physical light owned by the theme |
  | `depth` | the colour every shadow is mixed from, the theme's ground pushed to black |
  - `specular` and `depth` are roles, not raw white and black, so a theme's light and darkness move with its ground
- UI-34 [o] colour application
  - surfaces step up, never out: depth is the step plus a shadow, not a border colour
  - accents are for action and identity, on a control, a rim or a single word, never filling an area: a large field of `primary` reads as a warning on dark
  - status colour never travels alone: a red rim or a dot always comes with text
  - emotion colour is domain output (`moodColor` from `@cosimosi/emotion`): a surface may show it (a dot beside a name, a body preview), never mixes it into chrome and never invents its own mapping →=MOOD
- UI-35 [o] a theme is a complete role map registered in `palette.ts`; adding one is a data change in that file and nothing else
  - `pnpm gen:tokens` emits one `[data-theme='<key>']` block per theme; `ThemeKey` and the showcase's theme list derive from the registry; the contrast suite covers it at once →~UI-29
  - the active theme is `defaultThemeKey`, stamped on the document root at the web composition boundary (`apps/web/src/main.tsx`) so portalled chrome re-skins; RN resolves the registry statically
  - shadows mix `var(--color-depth)` and lit rims `var(--color-specular)`, so elevation follows the theme
  - shipped theme: `aurora` (navy ground; lavender, chartreuse, mint)
- UI-36 [o] `primaryRamp` is the one ramp visible above the palette, for a shaded solid that needs the ladder a role's step sits on; its consumer picks steps and still names no colour
  - a theme whose `primary` moves to another hue family must move `primaryRamp` with it
  - consumer: `BrandMark`, the trademark as a turning icosahedron on its own canvas, never on `@cosimosi/3d-renderer`; its ladder spans nearly the whole ramp, because a solid reads through the spread between its faces, and its highlight mixes toward `specular`
- UI-37 [o] use only Wanted Sans (OFL-1.1, variable, weight 400–1000) for `font-family` ← one face covers mixed Korean and extended Latin
  - type over the dark lit canvas reads heavier: one weight step down from a light mock, never below `font-normal`
  - a label placed directly on the scene gets legibility from the ground behind it (a shadow or a faint dark halo), not from family or weight
- UI-38 [?] defer the serif font decision until the diary reader can be assessed ← a second family adds a Korean download alongside the 3D scene, an RN asset link and another face to tune
  - the case for it: a Korean serif (such as Maru Buri) would make the trace-versus-record contrast physical →~DIARY-4
  - when it arrives: a `font.serif` token plus an `@font-face`, named by the reading route; nothing else moves
- UI-39 [o] six type roles, one rhythm: size carries hierarchy, weight emphasis, colour only importance (`text` → `text-muted` → `text-subtle`); every heading and text uses a role recipe verbatim
  | role | web recipe | used for |
  |---|---|---|
  | display | `text-4xl font-semibold tracking-tight` | a page's one title |
  | title | `text-2xl font-semibold tracking-tight` | a section heading, a dialog title |
  | section | `text-lg font-semibold` | a block heading inside a panel |
  | body | `text-base leading-7` | prose the user reads |
  | small | `text-sm leading-6 text-text-muted` | secondary copy, descriptions |
  | eyebrow | `text-xs font-semibold uppercase tracking-wide text-text-subtle` | a category label above a group |
  - every prose column is capped with `max-w-measure` (the `container.measure` token)
  - single-line labels keep the default leading
  - an eyebrow labels a group and stays out of the document outline; a real heading uses a heading element
  - a locally invented `text-*` / `font-*` combination is a finding, not a style
- UI-40 [?] a display tier for public pages above the chrome roles is required (→=UI-3) but not yet decided: a larger ratio at desktop widths (≥1.333) interpolated with `clamp()` between a phone and a desktop scale, not stepped at breakpoints
  - until it exists, a public page uses the chrome roles and never invents type treatments locally →~MKT
- UI-41 [o] spacing, density and hierarchy come from scales and a fixed channel order
  - one 4px-based spacing scale (`tokens.spacing`) and one radius scale: density is a step, never a value between two; both reach RN through the native map (`tokens.radius.lg`, never a hand-written number)
  - altitudes: inside a control 2–3, inside a panel 4–5, between panels 6–8, between page sections the section rhythm (a heading, a rule, then its content)
  - hierarchy channels, each used only when the one before is not enough: position → size → weight → colour → surface → border; a border is the last resort
  - a group of controls reads left to right by decreasing emphasis: the committing action last on the right, the way out beside it as `text`
- UI-42 [o] two materials, opaque and dust, share one depth model, and both cast the theme's `depth` colour
  | material | class | for |
  |---|---|---|
  | opaque surface | `card-surface`, `Card` `solid` | content that must stay readable on a content page's ground: lists, forms, panels |
  | dust, reading | `dust-surface`, `Card` `glass` (the variant's kept name), `Dialog`, `Sheet`, `Menu` | a floating panel or popover over the scene: a near-black face, points on the rim →!UI-65 |
  | dust, control | `btn-contained`, `btn-outlined`, `field-surface`, `toast-surface`, `tooltip-surface`, `badge`, `segment-thumb` | a control or a small notice: a thin seam of points, a face only where text needs one |
  | dust, cue | `cue` | a ring of points round another surface, pointing it out →=ONB-2 |
  | bloom | `bloom-soft` | an element that reads as a light source, not a surface |
  - use dust for chrome over the universe, never for a content page
  - a dust reading surface holds no second surface: no `card-surface`, `Card` `solid` or other filled or bordered rounded block sits inside a `Dialog`, `Sheet`, `Menu` or `Card` `glass`
    - its content lies on the face itself, grouped by spacing (→=UI-41) and divided, where a division is needed, by a hairline separator (`border` role →=UI-33)
    - inside one stay only controls and notices in their own dust (buttons, fields, segmented controls, badges, inline alerts) and a fill that is the content itself (a colour swatch, an image, a preview specimen)
    - web only: native has no dust and keeps its cards →=UI-65
  - no refraction or blur of the scene and no `backdrop-filter` on any surface ← each costs a GPU pass for little visible effect
  - shadow steps encode distance, not importance: `sm` resting, `md` a panel, `lg` a floating surface
- UI-43 [x] glass is a CSS-only material and chrome is never drawn through WebGL or a canvas
- UI-44 [o] `Button` is two independent axes: appearance (`contained`, `outlined`, `text`) carries emphasis, colour (`primary`, `secondary`, `tertiary`, `neutral`, `danger`) carries meaning; any appearance composes with any colour, so no screen needs a one-off button
  - one `contained` button per group; everything else is outlined or text
  - contained and outlined use the same dust with no filled face (→!UI-65). Distinguish by label weight and colour. `contained` uses its role colour. Text is a bare label without a seam
  - on hover or keyboard focus, gather dense role-coloured dust near `text` labels and round icon controls, never a stroke (`button-text` →=UI-65). Motes drift independently, yield slightly to the pointer and disperse on exit
    - keyboard focus means `:focus-visible` alone: a control that keeps focus after a pointer press shows no cloud once the pointer has left it
    - no hover or focus state gives the label a border colour, outline, underline, text stroke or blur filter: the glyphs are as sharp hovered as at rest
    - the label's seat stays a soft `depth` shade under the glyphs for contrast over a bright sky, never a traced outline round them →~UI-7
  - a control's dust is drawn in its role tone; the `dust` prop adjusts the dust alone (`color` a theme role, `brightness` 0–2, `emphasis` `normal` or `accent`) and the label keeps its role and contrast
  - `normal` is every button's default, the universe's start action and start-over included; `accent` is spent once, on the screen's committing action or the tour cue →~UI-3
  - universe icon controls are round and borderless, lit only by a dark shadow hugging the strokes. No rim or plate
  - parity gap: the mobile toolbar and view toggle use `IconButton variant="outlined"`, where web uses round `text` controls under a `drop-shadow` halo →~UI-69
  - the toolbar carries no contained button; the home screen's committing action, writing a diary, is outlined at the largest size →~WRITE-1
- UI-45 [o] back navigation always shows a bare left arrow and the destination name (`variant="text"`, `color="neutral"`, leading `BackIcon`). No fill or rim
  - pulled left by its own padding so the glyph lines up with the content beneath; the arrow points left on every surface, since every back navigation returns the way it came
  - the label names the destination, never the gesture
- UI-46 [o] supporting headers have three cells: back on the left →!UI-45, title centred on the header, one view control or nothing on the right
  - a three-cell grid, never `justify-between`, so the title stays centred while the controls beside it change width
  - the title names where the reader is: on the account home, the open tab rather than the account in general →~ACCT-9
  - surfaces: the diary archive, with its list/calendar switch on the right →~DIARY-18, and the account home, whose right cell stays empty because nothing belongs opposite the way out
- UI-47 [o] fields are dust surfaces with a `well` face a step lighter than `depth` and a rim of points dense enough to read in a still frame (→!UI-65); colour never enters the fill, validation recolours the rim (`danger`, `success`) and the keyboard focus ring stays CSS
  - a bounded choice among fields is a picker in the same well, because the affordance says the set is closed (a mood is a picker, not a free field); a chip row that would sprawl on a small screen collapses into one
  - the web picker is a real `<select>`, inheriting the platform menu, keyboard, type-ahead and assistive behaviour; RN opens a modal option list that changes nothing on dismiss and marks the current value
  - in toolbars, place bounded choices in a `Menu` behind a `Button` showing the selection. Its accessible name combines field name and selection
- UI-48 [o] exactly two visible options use one `SegmentedControl` in `toggle` mode. Press anywhere to switch
  - `role="switch"`, with the held option carried in the accessible name
  - three or more options (or one) stay a radiogroup: no `aria-controls` (it selects a value, swaps no panel), one tab stop, an out-of-set `value` focusing the first segment
  - the held choice is a sliding thumb, an `aria-hidden` sibling of the radios and never a wrapper, because ink weight alone cannot say which is held; no label is measured, and reduced motion lands it instantly
  - consumer: the diary archive's list/calendar switch →~DIARY-24
- UI-49 [o] badges, toggles and alerts light from rim and glow, never from a solid slab of accent
  - badges are outline-first (colour in the rim, the text and an optional dot, the fill a whisper); where a host draws them the rim is points (`data-dust='canvas'` →!UI-65), and over the raw universe they raise their fill (`data-on-scene`) so small text keeps its contrast
  - a switch commits immediately, a checkbox waits for the form
  - use the shared `Alert` for inline alerts (rim, faint fill, plain ink). Never recreate it per screen
  - alert rims use role-coloured dust like badges (points under a host, CSS stipple otherwise →!UI-65), never solid lines
- UI-50 [o] overlays: a tooltip explains, a toast reports, a dialog interrupts; all three are dust surfaces (→!UI-65), portalled, and return focus where they found it
  - a `Dialog`'s face is near-black (`depth`) and what is behind it dims strongly: the viewport host darkens the sky and thins every other surface's dust while it is open, and a DOM scrim (`dust-modal-scrim`) does the same where no host draws it
  - what lies under the dialog's own box is hidden whole, never dimmed in place →=UI-70
  - a `Dialog` is bounded by the viewport and scrolls its own body, so it never pushes its actions past the bottom edge
  - it is a centred modal at `md` and above and a bottom sheet below (`ui.sheet_breakpoint_rem`): the breakpoint changes where it sits, never what it promises (same scrim, focus trap and Escape); the bottom form adds a swipe-down exit (`lib/use-sheet-drag.ts`)
  - every bottom-anchored surface adds its control room on top of the safe-area inset: web `calc(env(safe-area-inset-bottom) + …)`, RN two spacing steps
  - stacking order (`tokens.z`, read as `var(--z-*)`, never a raw number): base → dropdown → overlay → modal → guide → toast → tooltip
  - `z.guide` holds the guided-step chrome, above `modal` so a caption and its always-available skip stay readable over the dialog they point at, below `toast` so an error still speaks over guidance; where a caption sits →=ONB-12
- UI-51 [o] `Sheet` opens beside its subject without backdrop, focus trap or portal. No `scrim`, `overlay` or `modal` props. Interruptions require `Dialog`
  - nothing is dimmed, and what lies under the sheet's own box is hidden whole and inert →=UI-70
  - Escape is unbound (nothing is dimmed to escape from); `closeDisabled` blocks every way out, the dismissing throw included, while a commit is in flight, and resizing stays
  - on its bottom-edge shape a handle resizes it: a tap collapses and restores it (no drag-only function, WCAG 2.5.7), a pull past the short end dismisses it; a sheet whose content never filled the short end is never grown
- UI-52 [o] `Menu` is a short command list behind one control; the primitive owns only showing, the keyboard position and the three ways out (a choice, Escape, a press elsewhere)
  - every item closes the list before it acts; dismissal returns focus to the trigger
  - placement is stated (`side` / `align`) and nothing is measured: a trigger near the right edge must pass `align="end"`
  - Escape is stopped inside the list, so a menu inside a `Dialog` never closes the dialog
  - brighten popover rows on pointer hover via one `.menu-row` class, with a specular wash and rim (red for destructive actions)
- UI-53 [o] portal `Tooltip` to `document.body` to escape stacking contexts. Use explicit placement and reposition on resize and scroll
  - a hover-only tip is the default for a name the control already carries
  - a tooltip that is the content (an explanation behind ⓘ) also opens on press, stays held until a press elsewhere, Escape or blur, and gives up width at a screen edge
  - on web, a pointer can move from the trigger to the open tip and keep reading it. An open tip persists while the trigger has keyboard focus or the trigger or tip is hovered. Escape dismisses it without moving focus, and the dismissed tip waits for a new focus, hover or press before reopening
- UI-54 [o] `Progress` takes server integers `value` and `max` verbatim. Determinate only, no ratio prop ← avoid mismatched numbers and fill
  - web `role="progressbar"` and RN `accessibilityRole` plus `accessibilityValue` announce the same pair
  - `ObscuredText` renders runs decided elsewhere: an obscured run keeps its characters under a blur no shape survives (selection disabled; a solid system-ink bar under forced colours; a text-shadow smear on RN), and every run stays in the accessibility tree →=FORGET
- UI-55 [o] exactly one `Toast` in the tree
  - `packages/ui` owns the queued seam (`ToastQueueContext`, `usePushToast`, `ToastEntry`; React only, messages already resolved); each app's `app/providers/toast-provider.tsx` holds the queue and renders only its head entry
  - a new surface joins the queue as an owner rather than adding a portal; the error path →=ERR
  - session-scoped owners (`SESSION_SCOPED_TOAST_OWNERS`) are dropped at the session boundary by each app's client-cache provider: the queue lives above auth so an auth error can toast, and a queued notice must never surface for the next user
- UI-56 [o] motion confirms a change that already happened: it never delays the user, never loops and never carries information absent from the static frame
  - durations by the size of the change: `duration.fast` state feedback, `duration.base` chrome entering or leaving, `duration.slow` a surface crossing the screen
  - `ease.standard` everywhere; `ease.emphasized` only where something should feel picked up (a checkbox tick, a springing control)
  - reduced motion is global →=UI-29; if something would be lost, the motion carried meaning it should not have →~UI-10
- UI-57 [o] web and native use the same Cosimosi vector control glyphs from `packages/ui/src/primitives/icon-glyphs.ts`; the platform renderers expose product meanings (`DiaryIcon`, `BackIcon`, …) to consumers
  - the set uses rounded strokes on a 24-unit grid and keeps each action recognizable at toolbar size
  - two meanings can share a glyph and stay two exports (`StarActionsIcon`, `SettingsIcon`); daily Twinkle is outlined and permanent Twinkle is filled
  - the inner-sky meanings belong to the set: move forward, back, left, right, up and down, previous star, next star, return to the arrival, the inner sky (enter) and leave →~CONSOL-24 →~UI-69
  - no control uses a text character or an emoji as its icon
  - size `ICON_SIZE` in `currentColor` (RN: an explicit token colour, default neutral text); `ICON_SIZE_LG` only for a glyph standing alone with no rim or plate, where only the ink grows, never the touch target
  - `aria-hidden` on every icon; an icon-only control carries its name in `label`; icons clarify a label and never replace it, except in a dense toolbar, where the tooltip is then mandatory
  - the showcase's own outline glyphs are anatomy specimens, imported by nothing outside it
- UI-58 [o] every feature designs its states; a feature without them is unfinished
  | state | treatment |
  |---|---|
  | default | the resting design |
  | hover | a step up in fill or rim density, never a size or position change |
  | focus | the shared ring: `ring-width` of `focus-ring` at `ring-offset` from the control |
  | pressed | the surface settles inward (inner shadow), the glow tightens |
  | disabled | 50% opacity, pointer events off, semantics set |
  | loading | disabled + `aria-busy` + a spinner in place of the leading icon |
  | empty | what is missing, why, and the one action that fixes it |
  | error | what failed in the user's terms and the way to retry; never an apology, never an error code as the explanation |
  - failure has two altitudes: a screen that could not load is an error state (a card with a status badge, what failed, why, the retry); a failure inside chrome that still works is the inline `Alert` (one row, status hue on the rim, plain ink carrying the way out)
  - `Alert` takes `live="alert"` for something that already failed and `live="status"` for a consequence being offered; the hue stays out of the ink
  - a toast reports a failure once, the alert stays until the user acts; the internal bucket's reference id →=ERR
  - a pending phase keeps its shape: a note says what is happening and skeletons stand where the result will land, under `aria-busy` and a polite live region
- UI-59 [o] the design showcase `/design` is the review surface: web `apps/web/src/pages/design` and mobile `apps/mobile/src/pages/design` (`cosimosi://design`), both behind the diagnostics gate
  - groups Foundations, Primitives and Patterns render the tokens from the registry, every primitive in every state and the composed chrome; the `Universe` group →=VIS
  - it renders the shipped components, never lookalikes; static states come from the `.state-hover` / `.state-pressed` / `.state-focus` wrappers in `base.css`, extra selectors on the real rules
  - the 2D groups read no domain data and need no GPU, so they open instantly and reproduce exactly; the mobile screen sits in both navigation stacks, so a review needs no session
  - `Sheet` and `Dialog` sit together in the Overlays group, so what stays visible behind each reads on one screen
  - `/test` verifies platform wiring and never hosts a sign-off surface →=ARCH
- UI-60 [o] when UI explains proximity in the universe, it names shared meaning or shared neurons, never similar feelings or chronological order →!INV-3
  - position means connectivity, never date, emotion, palette, wording or customization →=VIS-1
- UI-61 [o] address the reader plainly and honestly in both languages. Convey meaning through words, with no exaggeration, flattery or office-speak
  - no decorative emoji in labels, buttons or status lines; meaning goes into the words
  - restraint holds on screen too: few always-visible controls over the universe, occasional functions behind a menu or a non-blocking surface →~UI-1
  - the brain-model denial sentences are an exact-match allowlist (`REVIEWED_DENIALS` in `apps/web/src/pages/landing/model/copy-honesty.test.ts`): re-voicing one updates the list →=MKT
- UI-62 [o] user-facing Korean copy speaks one register, the friendly `해요체` of the Toss blog voice (`-어요`, `-죠`, `-거든요`), talking to the reader the way a person would →!UI-61
  - forbidden: literary question endings (`~왔나`, `~인가`); the stiff `-습니다` style; calling the reader `당신` (drop the subject, or use `직접` / `내`); translation-ese (`~를 통해`, `가지다`, `~에 있어`, `하기 위하여`); heavy nominalization; office-speak (`매핑된다`, `동작한다`)
  - actions use the product's own verbs (`별 쪼개기`, `별 띄우기`), never terse functional labels →~WRITE-2/3
  - dev-only diagnostic surfaces (`/test`) are not user copy
- UI-63 [o] both languages are signed off and run in re-review mode →!UI-22; the 2D sign-off left no deferred note, the 3D sign-off carries three, and the next 3D round reads them first
  - no React Native device pass yet: the mobile frame budget, the nebula's cloud in particular, is unmeasured (web measured 260729: 8.3 ms median at 2880×1800 with four live canvases); its home is the mobile `Universe` group read on hardware →~VIS
  - the specimens added at the 3D close (ambient bodies, the gist pair, the awaken flare, the mobile group) have not been read on screen
  - `muted-dusk` draws ANGER and STRESS at ΔE 0.024, one colour for two feelings →=MOOD
  - neither sign-off had an independent designer at the keyboard, so a designer's round supersedes both →~UI-21
  - the 3D rubric's performance floor keeps the rendering floors (instancing, the frame budget, TSL rendering) and the web + RN parity path →=VIS

- UI-64 [o] the native launcher shows the existing lavender faceted Cosimosi mark on a midnight navy tile
  - iOS uses an opaque app icon in the AppIcon asset catalog; Android uses matching square and round launcher resources at each supported density

- UI-65 [o] the renderer draws web surfaces over the universe with dust points, never a CSS edge or translucent pane
  - the face is a dark reading body (`depth`), the boundary a seam of points thickest on the rim; the surface has no border or rim of its own, and its one shadow is the lift below, a distance cue, never an edge
  - kinds: `panel`, `popover` (reading surfaces), `field`, `button-contained`, `button-outlined`, `button-text`, `toast`, `tooltip` (controls), `cue` (a ring round another surface); points per kind come from one shared pool →=VIS-52
  - `button-text` has no seam and no body: at rest it holds no points; hovered or focused it gathers a dense cloud inside and around the control padding that never settles into a line and never crosses the glyphs; reduced motion shows the cloud still, with no drift and no parting →=UI-44
    - a cloud is as visible as it is gathered: no mote's core or seat is more opaque than the cloud's gathered share, so a cloud caught gathering or dispersing reads fainter than a gathered one and never as a sharp partial ring
    - at rest means no points: a control that is neither hovered nor keyboard-focused only fades, and once its disperse has run it holds none, however briefly or often the pointer crossed it
    - each control's cloud answers its own hover and focus alone: a neighbour's hover never holds or relights it
    - guard: a unit test over the dust arithmetic sweeps a pointer across neighbouring text controls and fails on a mote brighter than its cloud's gathered share or a point left after the disperse
  - `normal` emphasis settles into a seam one or two pixels wide that reads almost as a line; `accent` fans into one wide band; a cue is always `accent`
  - one choreography for every surface: scattered → gathering → settled → scattering; a surface the viewer has seen whole is never taken apart to be gathered again, and a surface pressed open from another takes over the first one's points
  - the DOM content arrives as the dust settles and goes before it scatters (`--dust-content`, `data-dust-phase`)
  - mechanism: a `@cosimosi/ui` primitive registers its element in `dustRegistry` while mounted; a canvas host reads the registry every frame, measures the elements and reports back (seam →=ARCH-54, pass →=VIS-52)
  - every point sits on a seat: a faint `depth` halo drawn under its core in the same draw, so the seam reads over the brightest sky the scene can reach (→~UI-7) as a light core on a dark ring
    - against the brightest sky swatch, the seated core or the seat ring around it reaches 3:1, and the core reaches 3:1 against its own seat (WCAG 1.4.11 non-text contrast)
    - the seat stays outside the face's text: it never draws a second edge inside the body
  - the band has depth: motes on the rim's inner side are fine and sharp, strays outside it larger, softer and dimmer, so the seam reads as gathered matter, not a dotted line
  - the body lifts the surface off the sky with the theme's `depth` shadow at its distance step (a control `sm`, a panel `md`, a popover, toast, tooltip or dialog `lg` →=UI-42), in both forms
  - seat, depth and lift add no pass, draw call or point: they live in the point and body quads already drawn (→=VIS-52), and reduced motion keeps all three, since none of them moves
  - reduced motion seats every surface instantly; `forced-colors`, a lost GPU device, a tab with no running host and a browser without WebGPU or WebGL2 wear the CSS form (`data-dust='css'`): depth face, dotted hairline, no `backdrop-filter`
    - a `text` control has no edge to stand in for: its CSS form on hover or focus is a soft borderless wash in its role tone, never a dotted hairline
  - the renderer names no colour: palette values come from the registry, from theme roles →~UI-32
  - mobile (React Native) keeps its current primitives: no dust pass and no stand-in on native
- UI-66 [o] every bounded interactive web surface uses dust through a `@cosimosi/ui` primitive on every route: universe, demo, landing, login, signup, account, archive, admin and design →~UI-4
  - covered: rimmed buttons and icon-button variants, fields and selects, cards and reading panels floating over the scene (a public page's scene sections included), dialogs, sheets, menus, toasts, tooltips, badges, inline alerts, segmented controls, HUD panels and per-screen custom controls
  - a translucent pane (a rounded block on a see-through ground) is never a stand-in for a dust panel; a blurred dark vignette with no edge, behind bare text on the scene, is not a pane
  - no app slice draws a border, ring or box-shadow of its own on such a surface; the primitive wears the material and owns the CSS form
  - exceptions: plain text and labels; deliberately borderless controls (round icon controls →=UI-44, the way back →=UI-45, `text` buttons); the keyboard focus ring, which stays CSS →=UI-9; hairline separators between list rows (`border` role →=UI-33); opaque content surfaces (`card-surface`, `Card` `solid`) on a content page's ground, never inside a dust reading surface (→=UI-42); the CSS form where no host runs →~UI-65
  - a surface a host draws carries no second edge: its CSS border is declared but transparent while `data-dust='canvas'` →~UI-7
  - guard: a unit test over the web app's source lists every interactive element carrying a border, ring or shadow utility, and every translucent rounded pane, outside the exceptions, and fails on a new one
  - guard: a static check over `base.css` fails on a hover or focus rule that gives `.btn-text` a border colour, outline, underline or blur filter
  - guard: the web app's unit tests fail when a rendered dust reading surface contains a `card-surface` →=UI-42
- UI-67 [o] routes without a viewport universe canvas mount one shared transparent host fixed to the viewport. It draws only the dust pass
  - one host per document: a canvas that covers the viewport (universe, demo, the empty sky on login and signup, the landing backdrop, a design bench that fills the viewport) announces itself and draws the page's chrome, and the shared host stays unmounted while one runs; a specimen canvas inside a page draws its own surfaces only
  - draw only points above page content, without pointer events. The primitive keeps its CSS `depth` face
    - nothing the host mounts is a pointer target: the canvas and every wrapper round it are `pointer-events: none`, so a press reaches the page beneath on every route the host runs on
    - guard: a unit test fails when an element under the shared host can take the pointer
  - when the host draws bodies, suppress the CSS edge and face. With a points-only host, suppress only the edge. Keep the face, field `well`, button body and badge fill in CSS
  - it follows scroll and resize because surfaces are measured in viewport pixels every frame; a surface behind an open `Dialog` is drawn thinned, the dim itself being the DOM scrim →=UI-50
  - a hidden tab parks it (→=VIS-24), a route with no registered surface steps and draws nothing, a lost device or no WebGPU and WebGL2 hands every surface its CSS form, and unmounting disposes device, buffers and listeners

- UI-68 [o] a held control says so in its dust: `aria-pressed`, `aria-selected`, `aria-checked` or `aria-current` set true reads as held, and its seam seats denser and brighter in its role tone and stays lit
  - held is a resting state apart from hover (passing) and focus (the CSS ring →=UI-9): a held control that is hovered or focused shows both
  - the registry reads held state from ARIA. Slices never declare it or use `accent` for it ← accent is reserved for one use per screen →=UI-44
  - the CSS form says held with a denser stipple in the role tone; held moves nothing, so reduced motion shows it unchanged
  - a `text` control wears no seam (→=UI-44), so it says held with the design system's held wash (`item-selected`: the role's colour, a whisper of fill, a soft glow) and its label at full weight, never a slice's own background step
- UI-69 [o] the universe chrome is one closed list on web and mobile: a new control enters this list before it appears on screen
  | control | web | mobile | on press |
  |---|---|---|---|
  | view toggle | top-left | top-left | switches the pinned or free hold →=VIS-47 |
  | time HUD | top centre; under the view toggle below `sm` | under the view toggle | nothing: a readout →=TIME-6 |
  | Twinkle balance | top-right | top-right | opens `TwinkleDetailSheet` →=TWINK-32 |
  | `/me` (`SettingsIcon`, `universe_home_settings`) | toolbar, first | toolbar, first | opens `/me` →=ACCT-36 |
  | decoration (`DecorateIcon`, `store_open_action`) | toolbar, second | toolbar, second | opens the decoration panel →=DECOR-5 |
  | archive (`DiaryIcon`, `diary_reader_title`) | toolbar, third | toolbar, third | opens the diary archive →=DIARY-5 |
  | writing (`universe_home_write`) | bottom centre | bottom centre | opens the writing-flow dialog →=WRITE-1 |
  | inner-sky control | under the view toggle; above writing below `sm` | above writing | enters or leaves the inner sky →=CONSOL-21 |
  - "the time HUD" names the date readout →=TIME-6; "the toolbar" names the row or column of icon controls, a column under the Twinkle balance on both apps
  - the inner-sky control enters outside, labelled `inner_sky_name` with the published count (accessible name `inner_sky_enter`), and leaves inside, labelled `inner_sky_leave`, in the same place →=CONSOL-26
  - the inner-sky control shows only while a gist is published →=CONSOL-21
  - the first-run line `universe_first_run_welcome` sits above writing and is no control →=AUTH-21
  - outside the list: a surface that a control or a selection opens, the guided-step chrome →=ONB-13, the canvas error fallback →=VIS-0, the dev-only perf HUD →=VIS-24 and the inner sky's own movement controls →=CONSOL-26
  - a toolbar control is icon-only and carries its name →=UI-57; its look →=UI-44
  - a control or readout of this list that lies under an open `Dialog` or `Sheet` is hidden whole and inert until that surface goes →=UI-70
- UI-70 [o] what lies under an open `Dialog` or `Sheet` is never seen through its face and never answers under it
  - in the canvas form and the CSS form alike ← under a host that draws bodies the DOM face is transparent, so any DOM between the canvas and the surface would read through it →~UI-65
  - a control, readout or other surface any part of whose box lies under the face is hidden whole, its dust with it, and is inert (no pointer, no focus, absent from the accessibility tree); it is never shown cut by the surface's edge or printed over its content
  - order: a `Dialog` covers a `Sheet` and never the reverse; of two dialogs the later-opened covers the earlier
  - the cover starts as the surface starts to gather and lifts as it starts to scatter or moves off; reduced motion makes both instant →=UI-10
  - exempt: the surface's own content (a `Menu` or control inside it included) and whatever stacks above the modal layer (guide, toast, tooltip →=UI-50)
  - a `Menu`, `Toast`, `Tooltip`, guide caption or in-flow `Card` `glass` covers nothing: nothing under one is hidden or made inert
  - chrome with no dust of its own (the Twinkle balance, the time HUD, the first-run line) follows the same rule as a dust control →=UI-69
  - a control that held focus when it became covered hands focus to the covering surface and has it back when that surface closes →~UI-50
  - beside a `Sheet` the universe stays visible and the camera interactive; only what the sheet covers goes →=UI-51 →=DECOR-5
  - slices measure and declare nothing: the design system measures cover the way it measures surfaces →=UI-65
  - guard: unit tests over the dust arithmetic and over the universe chrome with an open `Sheet` fail when a covered control stays visible, focusable or pressable

## flow
- design change: decide in the language → express in `packages/ui` (`tokens.ts` → `pnpm gen:tokens`, primitives, `base.css`) → render on `/design` → review round(score every dimension, log every note) → (any Needs-work or Blocking: fix → round | all Meets: sign-off)

## constraints
- the only `values.yaml` group UI owns is `ui.sheet_*`; tokens, theme CSS, motion timing and copy are never values →=UI-25
- every string lives in `packages/i18n/messages/*.json` and reaches a primitive through props; no copy lives in `packages/ui` →=CLIENT

## chg
- r10 261221 UI-42✎ UI-66✎ opaque card anywhere→content page ground only, +nested card guard ; UI-44✎ UI-65✎ +cloud on hover and `:focus-visible` only, as visible as gathered, none at rest ; UI-67✎ +host never a pointer target ; UI-50✎ UI-51✎ UI-69✎ UI-70+ what an open `Dialog` or `Sheet` covers is hidden whole and inert
- r9 261221 UI-57✎ +inner-sky meanings, no text character or emoji as an icon ; UI-69+ the universe chrome list ; UI-18✎ UI-33✎ UI-35✎ glass→chrome, surface, lit rims ; UI-44✎ HUD toolbar→toolbar ; stale wording and repeated text trimmed
- r8 261216 UI-44✎ UI-65✎ sparse text hover outside the hit box→dense motes gathering into the padding around the glyphs
- r7 261216 UI-44✎ text hover dotted ring and blooming glyphs→dust motes that part around the pointer, sharp label ; UI-65✎ +`button-text` kind, text CSS form wash with no hairline ; UI-66✎ +static `.btn-text` hover guard
- r6 261216 UI-49✎ alert rim→dust ; UI-65✎ +seat (3:1 over the brightest sky), +band depth, +lift shadow ; UI-66✎ +alerts and scene panels, +translucent pane guard ; UI-67✎ +points-only host keeps the CSS face ; UI-68+ held state
- r5 261215 UI-1✎ floating chrome glass→dust ; UI-7✎ glass contrast floor→dust face floor ; UI-42✎ opaque+glass→opaque+dust, no backdrop-filter ; UI-43- CSS-only glass ban ; UI-44✎ lens and rim→one dust material, no filled face, `dust` prop ; UI-47✎ recessed well→dust field with `well` face ; UI-49✎ badge rim→points under a host ; UI-50✎ overlays glass→dust, near-black dialog ; UI-65+ dust material ; UI-66+ coverage ; UI-67+ shared host
- r4 261202 UI-53✎ trigger-only hover and held Escape→hoverable and dismissible web tooltips
- r3 261202 UI-57✎ Phosphor→shared Cosimosi control glyphs, UI-64+ native launcher artwork
- r2 261103 UI-30- the background seam (tone + accent store and `useBackground`), unused by both apps
- r1 261102 initial
