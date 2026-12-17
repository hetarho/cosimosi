/**
 * Every string the design showcase renders.
 *
 * This is a dev-only review surface, so its copy is deliberately OUTSIDE the product i18n catalogue
 * — shipping label text for a page no user reaches would only pad the translator's work. Routing it
 * through one object keeps that exemption honest: the raw-string lint sees expressions, not
 * literals, and a reviewer can read the whole vocabulary of the showcase in one place.
 */
export const T = {
  // Shell
  title: 'Design language',
  subtitle:
    'The 2D language of the universe: the tokens it is built from, every primitive in every state, and the chrome those primitives compose into. What a design review reads.',
  navLabel: 'Showcase sections',
  activeTheme: 'Active theme',
  registeredThemes: 'Registered',
  themeAttribute: 'data-theme',

  // Groups
  groupFoundations: 'Foundations',
  groupPrimitives: 'Primitives',
  groupPatterns: 'Patterns',
  groupUniverse: 'Universe',

  // Foundations — theme
  themeTitle: 'Theme',
  themeBlurb:
    'A theme is a role map, not a palette of its own. Every colour below is a CSS variable the generator wrote from the registry — adding a universe is a data change in packages/ui and nothing else.',
  roleName: 'Role',
  roleValue: 'Authored value',

  contrastTitle: 'Contrast',
  contrastBlurb:
    'Every text pair the language uses, measured against its ground. AA for normal text is 4.5:1; the same pairs are gated in the token test, so a failing row here means a failing build.',
  contrastPass: 'AA',
  contrastFail: 'below AA',
  contrastAgainst: 'on',

  typeTitle: 'Typography',
  typeBlurb:
    'Six roles, one rhythm. Size carries hierarchy, weight carries emphasis, and the eyebrow carries category — never colour alone. Body copy is capped at the reading measure so the eye keeps finding the next line.',
  typeSpecimen: 'The universe remembers what you return to.',
  measureTitle: 'Reading measure',
  measureBody:
    'A paragraph capped at the measure token. Beyond roughly this width the eye loses the start of the next line, so every column of prose in the product — the diary body, a dialog description, an empty-state explanation — is bounded by it rather than by whatever the container happens to be.',

  spacingTitle: 'Spacing',
  spacingBlurb:
    'One scale, used at every altitude: gaps inside a control, padding inside a panel, gutters between panels. Density is chosen by picking a step, never by inventing a value between two.',

  radiusTitle: 'Radius',
  radiusBlurb:
    'Radius encodes size, not decoration: controls take md, panels take the larger steps, and full is reserved for pills and dots.',

  elevationTitle: 'Elevation',
  elevationBlurb:
    'Two materials, one depth model. Opaque surfaces step up from the ground for content that must stay readable; dust floats over the universe for chrome that belongs to it — a band of fine motes in the primary, a few specular glints, around a soft dark body. Every surface arrives the same way: scattered and soft, gathering as it sharpens, its words following the dust. Without a canvas behind it the dust is a static dotted rim in the same colours; here that is what you see.',
  elevationShadows: 'Shadows',
  elevationSurfaces: 'Surfaces',
  cardSolidTitle: 'Solid',
  cardSolidBody: 'Content surface — lists, panels, forms. Opaque, so text never fights the scene.',
  cardPanelTitle: 'Dust panel',
  cardPanelBody:
    'Floating chrome. A near-black reading face bounded by points; the face comes from the theme, not from white.',
  dustSubtle: 'dust · ambient HUD (lighter body)',
  dustDefault: 'dust · panels',
  dustStrong: 'dust · dialogs',

  motionTitle: 'Motion',
  motionBlurb:
    'Motion confirms a change; it never announces itself. Fast for state feedback, base for entering chrome, slow for a surface crossing the screen. Standard easing everywhere except a control that should feel picked up.',
  motionPlay: 'Play',
  motionReducedOn: 'Reduced motion is on — durations collapse to zero, nothing is lost.',
  motionReducedOff: 'Reduced motion is off.',

  focusTitle: 'Focus',
  focusBlurb:
    'Every interactive element takes the same ring: two pixels of focus-ring colour, offset two pixels from the control so it reads against any surface. Tab through the row — the ring must never be the thing you have to hunt for.',

  // Primitives
  primitiveStates: 'default · hover · focus · pressed · disabled',
  stateDefault: 'default',
  stateHover: 'hover',
  stateFocus: 'focus',
  statePressed: 'pressed',
  stateDisabled: 'disabled',
  stateLoading: 'loading',
  stateError: 'error',
  stateValid: 'valid',
  stateEmpty: 'empty',

  buttonTitle: 'Button',
  buttonBlurb:
    'Two independent axes: appearance carries emphasis, colour carries meaning. Any appearance composes with any colour, so a page never needs a one-off button.',
  buttonMatrix: 'Appearance × colour',
  buttonSizes: 'Sizes',
  buttonStates: 'States',
  buttonIcons: 'With icons',

  iconButtonTitle: 'Icon button',
  iconButtonBlurb:
    'The same two axes, square. It always carries an accessible name — an unlabeled icon is a guess.',

  badgeTitle: 'Badge',
  badgeBlurb:
    'Status, not decoration. Colour lives in the rim and the text, never in a solid fill, and a coloured dot never appears without its label.',
  badgeOnScene: 'Over the universe',

  fieldTitle: 'Fields',
  fieldBlurb:
    'A recessed well the scene reads through. Colour never enters the fill — validation rides the border and the ring.',
  fieldLabel: 'Label',
  fieldPlaceholder: 'Placeholder',
  fieldDescribed: 'With description',
  fieldDescription: 'Helper text sits under the field, before the error can replace it.',
  fieldInvalid: 'Invalid',
  fieldError: 'This field is required.',
  fieldDisabled: 'Disabled',
  textAreaLabel: 'Text area',
  textAreaPlaceholder: 'Multi-line input',
  selectLabel: 'Bounded choice',
  selectDescribed: 'With description',
  selectInvalid: 'Invalid',
  selectDisabled: 'Disabled',
  selectStates:
    'A real select element wearing the well — the platform menu and its keyboard are inherited, not rebuilt.',

  toggleTitle: 'Toggles',
  toggleBlurb:
    'A switch commits immediately; a checkbox waits for the form. The distinction is the reason both exist.',
  switchLabel: 'Notifications',
  switchDisabledLabel: 'Locked by policy',
  checkboxLabel: 'Remember this choice',
  checkboxDisabledLabel: 'Unavailable',

  overlayTitle: 'Overlays',
  overlayBlurb:
    'Chrome that arrives on top: a tooltip explains, a menu gathers, a toast reports, a dialog interrupts. Each is dust, each is portalled, each returns focus where it found it. Narrow the window past 48rem and the dialog becomes the bottom sheet a thumb can reach — and swipe back down, or drag its handle to leave the universe more room.',
  tooltipTrigger: 'Hover or focus me',
  tooltipContent: 'A tooltip explains; it never carries the only copy of something.',
  hintLabel: 'Explanation on press',
  hintNote: 'Touch has no hover, so the tip that IS the content opens on a press as well.',
  hintTrigger: 'What this value means',
  hintContent:
    'A tip long enough to be a sentence wraps to the reading measure instead of running off the edge of the screen, and it stays open until the next press elsewhere.',
  menuLabel: 'Menu',
  menuNote:
    'Open it: the row under the pointer LIGHTS. On this dark body a darker wash reads as nothing.',
  menuTrigger: 'Row actions',
  menuHistory: 'View history',
  menuOpen: 'Open the diary',
  menuDelete: 'Delete',
  toastTrigger: 'Show toast',
  toastBody: 'Saved.',
  dustStageLabel: 'On the live sky',
  dustStageNote:
    'Tune the particles on Release. Compare its edge with Ring, then release the card and gather it back.',
  dustSpread: 'Spread',
  dustNormal: 'Normal',
  dustAccent: 'Accent',
  dustColor: 'Particle color',
  dustBrightness: 'Brightness',
  dustStageTitle: 'A surface made of dust',
  dustStageBadge: 'live',
  dustStageBody:
    'Hover over Ring for a tooltip. Lend sends particles to a second button while keeping this card in place.',
  dustStageSecondary: 'Ring',
  dustStagePrimary: 'Release',
  dustStageReopen: 'Gather it back',
  dustStageLend: 'Lend',
  dustStageReturn: 'Give it back',
  dustFormCanvas: 'Canvas form',
  dustFormCss: 'CSS form',
  dustFormsNote:
    'The same markup twice: points drawn by a canvas host on the left, and the dotted hairline a surface wears with no host on the right.',
  dustFormsPrimitivesLabel: 'Every primitive, in both forms',
  dustFormsStatesLabel: 'States, in both forms',
  dustFormsPatternsLabel: 'A composed panel, in both forms',
  dustFieldsLabel: 'Fields on the live sky',
  dustFieldsNote:
    'The same controls inside a panel and straight on the sky, on the grounds a surface is designed against: the bare night, a sky with its clouds, and the brightest tone a sky can reach. Switch the form to see what each wears without a canvas.',
  dustFieldsGround: 'Ground',
  dustFieldsGroundNight: 'Night',
  dustFieldsGroundSky: 'Sky',
  dustFieldsGroundBrightest: 'Brightest',
  dustFieldsForm: 'Form',
  dustFieldsFormDust: 'Dust',
  dustFieldsFormCss: 'CSS',
  dustFieldsSet: 'Controls',
  dustFieldsSetFields: 'Fields',
  dustFieldsSetButtons: 'Buttons',
  dustFieldsInPanel: 'In a panel',
  dustFieldsOnSky: 'On the sky',
  dustFieldsEmpty: 'Empty',
  dustFieldsFilled: 'Filled',
  dustFieldsFilledValue: 'A value someone typed',
  dustFieldsDate: 'Date',
  dustFieldsOff: 'Off',
  dustFieldsOn: 'On',
  dustFieldsOutlined: 'Outlined',
  dustFieldsText: 'Text',
  dustFieldsIconOutlined: 'Outlined icon',
  dustFieldsIconText: 'Text icon',
  dustFieldsSegments: 'Segments',
  dustFieldsSegmentOne: 'One',
  dustFieldsSegmentTwo: 'Two',
  dialogTrigger: 'Open dialog',
  dialogTitle: 'Release this star?',
  dialogBody:
    'The memory fades from the universe and the diary keeps its text. This cannot be undone.',
  dialogClose: 'Close',
  sheetTrigger: 'Open sheet',
  sheetTitle: 'Decorate your universe',
  sheetBody:
    'Nothing is dimmed and nothing is trapped — what this is about stays visible beside it.',
  sheetClose: 'Close',
  sheetRow: 'A row you can pick',
  sheetSave: 'Save',
  dialogDontAsk: 'Don’t ask again',
  dialogCancel: 'Cancel',
  dialogConfirm: 'Release',

  feedbackTitle: 'Feedback',
  feedbackBlurb:
    'What the interface shows while it has nothing to show. A skeleton holds the shape of what is coming; a spinner marks a control that is busy; an inline alert is the row that stays after the toast has gone.',
  skeletonLabel: 'Skeleton',
  spinnerLabel: 'Spinner',
  alertLabel: 'Inline alert',
  alertDanger: 'The stars did not rise. Nothing was saved — try again.',
  alertWarning:
    'This date is ahead of your universe’s present, so it is kept as a diary without lighting a star.',
  alertInfo: 'The universe advanced while you were writing.',
  alertSuccess: 'Your stars are up.',

  // Patterns
  writingTitle: 'Writing flow',
  writingBlurb:
    'The first screen anyone meets. One field, one action, and nothing competing with the text being written.',
  writingHeading: 'Write a diary',
  writingDate: 'Today',
  writingPlaceholder: 'What stayed with you today?',
  writingBody:
    'The rain stopped sometime in the afternoon and I did not notice until the light changed. I read the same page four times and kept none of it.',
  writingSplit: 'Split into stars',
  writingProposed: 'Proposed stars',
  writingLaunch: 'Send up the stars',
  writingBack: 'Back to writing',

  detailTitle: 'Star detail',
  detailBlurb:
    'What a chosen star says about itself. It arrives in the surface that interrupts — a centred modal on a wide screen, a bottom sheet on a narrow one.',
  detailStrength: 'Strength',
  detailRecalled: 'Recalled 3× · last Y1 · D18',
  detailRecall: 'Recall',
  detailHistory: 'History',
  detailSource: 'Open the diary',
  detailBody: 'The water was the colour of old coins. We did not say much on the way back.',

  hudTitle: 'HUD',
  hudBlurb:
    'The only chrome that sits on the universe permanently, so it stays at the edges and stays quiet.',
  hudTime: 'Universe time · Y1 · D28',
  hudBalance: 'Twinkle · 42',
  hudWrite: 'Write',

  listTitle: 'List page',
  listBlurb:
    'The archive: dense enough to scan, spaced enough to read. Every row is the same three-part rhythm — identity, excerpt, status.',
  listHeading: 'Diary',
  listSearch: 'Search memories',
  listSortRecent: 'Recent',
  listSortStrongest: 'Strongest',
  listMemories: 'memories',
  listMore: 'More',
  listBack: 'Back',

  statesTitle: 'Empty · loading · error',
  statesBlurb:
    'The three screens a feature must design before it is finished. Each one says what happened and offers the next move; none of them apologises.',
  emptyHeading: 'No stars yet',
  emptyBody: 'The first diary you write becomes the first light in this universe.',
  emptyAction: 'Write the first one',
  loadingHeading: 'Loading the universe',
  errorHeading: 'The universe did not load',
  errorBody: 'The connection dropped before the stars arrived.',
  errorAction: 'Try again',

  // Universe — the 3D review surface
  starFormsTitle: 'Star forms',
  starFormsBlurb:
    'Every candidate body a memory star can wear, at one size and one brightness so only the form and its feeling differ. Drag to turn the scene, scroll to come closer.',
  skyTitle: 'Emotion skies',
  skyBlurb:
    'A shader-lit sphere enclosing the scene, not a wash behind it — look around inside it. Each sky arranges the same four axes differently, and every colour comes from the universe\u2019s own feelings. Hand any sky any number of emotions: more feelings means smaller territories, never a muddier wash.',
  skyEmotionCount: 'How many emotions',
  backdropTitle: 'Backdrops',
  backdropBlurb:
    'The decorative field behind everything, chosen as two things rather than one. A MOTE is what a single particle is — its form and its colour. A FIELD is the space they fill — where they sit, how many there are, and how their light moves, so "packed", "barely there" and "nothing at all" are rows like any other. Any mote goes into any field, and the pair is a backdrop. Every field draws its motes at all four sizes, graded so that half stay at the geometry\'s own size and the largest is a rarity — a sky of one size reads as a texture rather than as depth, and a sky of four in equal numbers reads as two layers of dots. It carries no memory, no feeling and no strength, which is exactly why it is free to change.',
  backdropMoteBench: 'Mote — one particle',
  backdropFieldBench: 'Field — the space they fill',
  backdropSky: 'Emotion sky',
  backdropAxisForm: 'Form',
  backdropAxisSize: 'Mote size',
  backdropAxisTone: 'Tone',
  backdropAxisScatter: 'Scatter',
  backdropAxisDensity: 'Density',
  backdropAxisLife: 'Life',
  backdropAxisTwinkle: 'Twinkle',
  backdropTwinkleValue: (rate: number, depth: number) =>
    `${rate.toFixed(2)}× speed · ${Math.round(depth * 100)}% swing`,
  backdropMoteSizeMix: (mix: readonly { readonly size: number; readonly share: number }[]) =>
    mix.map(({ size, share }) => `${size}× ${Math.round(share * 100)}%`).join(' · '),
  backdropCost: 'Fixed cost',
  backdropCostValue: (triangles: number) => `${triangles.toLocaleString('en-US')} tris`,
  backdropCostOver: (ceiling: number) =>
    `over the ${ceiling.toLocaleString('en-US')} tri ceiling — reviewable, not shippable`,
  gistFormsTitle: 'Gist forms',
  gistFormsBlurb:
    'Every body a risen gist can wear, and the universe wears one of them — until a gist is decorated, the plain one. A gist is a summary, so these are deliberately plainer than the star forms: none of them reads a form seed, so every gist in a universe is the same shape, and each is one idea of light on the same plain shell. What tells two gists apart is their feeling and how far they have risen — never a silhouette of their own.',
  gistFormsStars: 'Episodic stars',
  gistFormsLadder:
    'Left to right: one rung deeper each step, so the same body should read as less defined rather than as a different one. Below each gist is the memory it summarises, at its real size — the gist has to look simpler than that star.',
  gistFormsActive: (name: string) => `An undecorated universe wears ${name}.`,
  gistForms: {
    halo: {
      name: 'Halo',
      detail: 'The original shipped body: a soft glow ball with a faint grain.',
    },
    bead: {
      name: 'Bead',
      detail: 'The same light pulled tight, so it collects into a small defined centre.',
    },
    ring: {
      name: 'Ring',
      detail:
        'A flat annulus lying level with the ground, turning on the axis a gist rises along — an outline from above, one line from the side.',
    },
    corona: {
      name: 'Corona',
      detail: 'Light only at the limb — a hollow shell you can see a star through.',
    },
    echo: {
      name: 'Echo',
      detail: 'Concentric rings of the same falloff: one shape, said more than once.',
    },
    pearl: {
      name: 'Pearl',
      detail: 'The one opaque form: a matte body under a fixed key light, not a glow.',
    },
    lens: {
      name: 'Lens',
      detail: 'Light caught in a lens: wider than it is tall, and fading out at both ends.',
    },
  },
  statesTitle3D: 'States',
  statesBlurb3D:
    'What a memory looks like as it is forgotten, as it rises, and as a neuron wakes. Three of the four are decisions to leave the design alone, and they say so — a state that should read as nothing is a design choice like any other.',
  statesForgettingLabel: 'Forgetting',
  statesForgettingNote:
    'One memory at five lengths of absence. Mood, strength and seed are identical across the row, so the only variable is time. It loses light and it loses MOVEMENT — never size, which is strength, and never hue or chroma, which are the feeling. Watch for a few seconds: a single frame cannot show it.',
  statesMotionLabel: 'Motion',
  statesElapsed: (days: number) => (days === 0 ? 'today' : `${days}d`),
  statesWordLossLabel: 'Word loss',
  statesWordLossNote:
    'Nothing in 3D here, deliberately. Brightness already says the memory has eroded; which words went is read up close, in the star panel. A lost word keeps its place in the line and gives up its shape — you see the gap without being told about it. Words are read, not seen from across a universe.',
  statesWordLossStages: [
    '첫 겨울 바다에서 헤엄쳤다',
    '첫 겨울 xxxx 헤엄쳤다',
    'xxxx xxxx xxxx 헤엄쳤다',
  ],
  statesStage: (index: number) => `stage ${index}`,
  statesGistLabel: 'Gist risen',
  statesGistNote:
    'Height alone. The pair is one memory twice: the left column is remembered only, the right has risen, so its gist bodies sit above their own original over the same x and y. That a second body exists above IS the relationship — a line between them would only crowd the sky, and dimming the original would spend forgetting\u2019s channel on abstraction.',
  statesGistLegend:
    'Left: episodic only. Right: two risen stages over their own star — softer the higher they go, and the original keeps its light.',
  statesAwakenLabel: 'Awakening',
  statesAwakenNote:
    'Each press wakes one knot in the web. Its glow fades as a white-gold flare carries the light to a new neuron. The flare has no emotion colour.',
  statesAwakenReplay: 'Wake a neuron',
  statesAwakenLegend:
    'Watch the junction after the flare. A thin layer of dust remains where the knot glowed.',

  ambientTitle: 'Ambient bodies',
  ambientBlurb:
    'The three bodies a universe is mostly made of, read together because each is defined against the others. None of them carries a feeling — colour is the one thing here that is not a variable.',
  ambientLabel: 'Neuron, synapse, latent web',
  ambientNote:
    'Neurons hold still. Light runs inward from both ends of each synapse. Behind them, grains twinkle along the curved strands of the latent web. Turn motion off to compare their shapes.',
  ambientLegend: [
    { term: 'Cell-star', detail: 'The neuron: dim inside, lit at its own silhouette. Motionless.' },
    {
      term: 'Filament',
      detail:
        'Three synapses, strong to faint. Width is strength; the shimmer meets in the middle.',
    },
    {
      term: 'Latent web',
      detail: 'The grains twinkle independently. The knots where strands meet breathe more gently.',
    },
  ],

  nebulaTitle: 'Emotion colour field',
  nebulaBlurb:
    'The nebula is not a body. It is what a region of the universe looks like when the memories in it bleed their colour into the space between them.',

  innerSkyTitle: 'Inner sky',
  innerSkyBlurb:
    'One-universe prototype, variant c — follow the colour. From outside, every published gist overlaps as one light at the centre; press it and the camera crosses into it. Inside you stand at the centre with one star per gist around you, each on its own memory\u2019s direction. Pick a remembered colour and that light\u2019s stars glide into an arch ahead while the rest dim and step back along their own directions.',
  innerSkyPublished: 'Published gists',
  innerSkyReducedMotion: 'Preview reduced motion',
  innerSkyLegend:
    'Drag or use the arrow keys to look around; Tab walks the stars and turns the view to each. The quote and the reading are faked: nothing is requested and nothing is spent.',
  innerSky: {
    enter: '중심의 빛을 눌러 기억 안으로 들어가기',
    enterLabel: '기억 안으로',
    outsideCaption: '가운데 빛에는 내 기억의 요지가 모여 있어요.',
    emptyCaption: '아직 요지가 생긴 기억이 없어서 가운데 빛도 없어요.',
    leave: '바깥으로',
    region: '나를 둘러싼 요지 별',
    regionHint: '끌거나 화살표 키로 둘러봐요. Tab으로 별을 하나씩 고르면 그쪽으로 시선이 돌아가요.',
    chips: '별빛의 색',
    allStars: '모든 별',
    chipHint: '별빛의 색으로 좁혀 보세요.',
    families: {
      gold: '금빛',
      sky: '하늘',
      pink: '분홍',
      violet: '보라',
      mint: '민트',
    },
    gathered: (family: string, count: number) => `${family} 별 ${count}개를 앞으로 모았어요.`,
    released: '모든 별이 제자리로 돌아갔어요.',
    starLabel: (title: string) => `${title} 요지 별 선택`,
    quote: (cost: number) => `별가루 ${cost}개로 이 별의 요지를 볼까요?`,
    quoteNote: '시안에서는 별가루가 줄지 않아요.',
    quoteClose: '요지 보기 취소',
    cancel: '취소',
    proceed: '요지 보기',
    readEyebrow: '요지',
    readFaked: '시안이라 서버에 묻지 않고, 미리 적어 둔 요지를 보여 줘요.',
    back: '다시 둘러보기',
    /** The wireframe's sixteen memories: title, gist sentence and the quote's figure. */
    memories: {
      'inner-walk': {
        title: '강변 산책',
        gist: '엄마와 나란히 걸으면 말이 없어도 마음이 편해진다.',
        twinkleCost: 7,
      },
      'inner-train': {
        title: '새벽 기차',
        gist: '낯선 곳으로 떠날 때 나는 두려움보다 설렘을 먼저 느낀다.',
        twinkleCost: 10,
      },
      'inner-bookshop': {
        title: '오래된 책방',
        gist: '잠깐 길을 돌아간 덕분에 나만의 자리를 찾았다.',
        twinkleCost: 4,
      },
      'inner-concert': {
        title: '첫 연주',
        gist: '틀린 음보다 끝까지 들어 준 사람들의 얼굴이 남았다.',
        twinkleCost: 7,
      },
      'inner-busstop': {
        title: '빗속의 정류장',
        gist: '우산을 기울여 준 작은 배려가 하루를 바꿨다.',
        twinkleCost: 4,
      },
      'inner-letter': {
        title: '친구의 편지',
        gist: '오랜만에 만난 사이에도 어제 하던 말을 이어 갈 수 있다.',
        twinkleCost: 7,
      },
      'inner-dinner': {
        title: '늦은 저녁',
        gist: '지친 날에는 함께 차려 먹는 밥 한 끼가 큰 힘이 된다.',
        twinkleCost: 10,
      },
      'inner-lastclass': {
        title: '마지막 수업',
        gist: '내가 가르치며 더 많이 배운 시간이었다.',
        twinkleCost: 4,
      },
      'inner-sea': {
        title: '여름 바다',
        gist: '아무 일정도 없는 오후가 내게는 필요했다.',
        twinkleCost: 7,
      },
      'inner-saturday': {
        title: '토요일 아침',
        gist: '아빠와 빵을 고르는 일이 일주일 중 가장 기다려졌다.',
        twinkleCost: 4,
      },
      'inner-hike': {
        title: '등산길',
        gist: '쉬어 가기로 한 순간부터 풍경이 눈에 들어왔다.',
        twinkleCost: 10,
      },
      'inner-firstnight': {
        title: '자취 첫날',
        gist: '혼자만의 공간에 불을 켜니 비로소 실감이 났다.',
        twinkleCost: 7,
      },
      'inner-alley': {
        title: '겨울 골목',
        gist: '돌아갈 집이 있다는 게 유난히 고마웠다.',
        twinkleCost: 4,
      },
      'inner-window': {
        title: '햇빛 드는 창가',
        gist: '무언가를 돌보는 일이 나를 다시 일으켜 주었다.',
        twinkleCost: 10,
      },
      'inner-pool': {
        title: '수영장',
        gist: '몸에 힘을 뺀 뒤에야 물 위에 뜰 수 있었다.',
        twinkleCost: 7,
      },
      'inner-moving': {
        title: '이사 전날',
        gist: '오래 머문 곳을 떠나며 내게 소중한 것이 선명해졌다.',
        twinkleCost: 4,
      },
    } as Readonly<
      Record<
        string,
        { readonly title: string; readonly gist: string; readonly twinkleCost: number }
      >
    >,
  },

  // Demo data
  moodLabels: {
    JOY: 'Joy',
    CALM: 'Calm',
    SAD: 'Sad',
    ANGER: 'Anger',
    FEAR: 'Fear',
    LOVE: 'Love',
    NEUTRAL: 'Neutral',
    EXCITEMENT: 'Excitement',
    GRATITUDE: 'Gratitude',
    RELIEF: 'Relief',
    STRESS: 'Stress',
    TIRED: 'Tired',
    EMPTINESS: 'Emptiness',
  },
} as const
