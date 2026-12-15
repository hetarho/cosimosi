import { memo, useMemo, useState } from 'react'

import { VALUES } from '@cosimosi/config'
import {
  DustChromeLayer,
  PostFX,
  SkinProvider,
  SkySphere,
  StarField,
  resolveActiveSkin,
  useSkin,
} from '@cosimosi/3d-renderer'
import { showcaseEmotions } from '@cosimosi/emotion'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  IconButton,
  SegmentedControl,
  Select,
  Switch,
  TextArea,
  TextField,
  Tooltip,
  dustRegistry,
  type DustAppearance,
  type DustSurfaceTone,
  useReducedMotion,
} from '@cosimosi/ui'

import { ShowcaseCanvas } from './ShowcaseCanvas.tsx'
import { StarIcon } from './showcase-icons.tsx'
import { T } from '../lib/showcase-copy.ts'
import { Specimen } from './showcase-shell.tsx'

/** One quiet feeling behind the chrome — the sky is the ground here, not the subject. */
const STAGE_SKY_EMOTIONS = 2

const SPREADS = [
  { value: 'normal', label: T.dustNormal },
  { value: 'accent', label: T.dustAccent },
] as const
const DUST_TONES = (
  [
    'primary',
    'secondary',
    'tertiary',
    'neutral',
    'success',
    'warning',
    'danger',
  ] as const satisfies readonly DustSurfaceTone[]
).map((value) => ({ value, label: value }))

/**
 * The dust material on the real renderer, inside the showcase.
 *
 * Every other specimen on this page shows the material's CSS form, which is what a surface wears
 * with no canvas behind it. This one puts a live sky under a card and its controls and hands the
 * design system's registry to the renderer the way the product does, so a review can see the
 * points gather, seat and drift without leaving the page. The host is one specimen, not the
 * viewport, so it draws only what sits fully inside it and never dims the page for a dialog.
 *
 * It is also where the hand-off between surfaces can be watched in both of its forms. Release
 * swaps the card for one button and back: the control that was pressed goes, and its dust is
 * carried to what the press brought up. Lend brings up a second control while the pressed one
 * stays: it keeps its dust, and the new control's is sent out from its rim.
 */
export function DustStage() {
  const [shown, setShown] = useState(true)
  const [lent, setLent] = useState(false)
  const [emphasis, setEmphasis] = useState<NonNullable<DustAppearance['emphasis']>>('accent')
  const [color, setColor] = useState<DustSurfaceTone>('primary')
  const [brightness, setBrightness] = useState(100)
  const dust = { emphasis, color, brightness: brightness / 100 }
  return (
    <Specimen label={T.dustStageLabel} note={T.dustStageNote}>
      <div id="dust" className="flex scroll-mt-6 flex-wrap items-end gap-x-6 gap-y-3">
        <div className="flex flex-col items-start gap-1.5">
          <span className="text-sm font-medium">{T.dustSpread}</span>
          <SegmentedControl
            ariaLabel={T.dustSpread}
            items={SPREADS}
            value={emphasis}
            onValueChange={(next) => setEmphasis(next === 'accent' ? 'accent' : 'normal')}
          />
        </div>
        <Select
          label={T.dustColor}
          items={DUST_TONES}
          value={color}
          onValueChange={(next) => setColor(next as DustSurfaceTone)}
        />
        <label className="flex min-w-44 flex-1 flex-col gap-1.5 text-sm font-medium">
          <span className="flex items-baseline justify-between gap-3">
            {T.dustBrightness}
            <span aria-hidden className="tabular-nums text-text-muted">
              {brightness}%
            </span>
          </span>
          <input
            type="range"
            min={0}
            max={200}
            step={5}
            value={brightness}
            aria-valuetext={String(brightness) + '%'}
            onChange={(event) => setBrightness(event.currentTarget.valueAsNumber)}
            className="h-10 w-full cursor-pointer accent-primary focus-visible:ring-2 focus-visible:ring-focus-ring"
          />
        </label>
      </div>
      <div className="relative h-96 overflow-hidden rounded-2xl border border-border">
        <div className="absolute inset-0">
          <SkinProvider defaultSkin={resolveActiveSkin(VALUES.rendering.activeSkin)}>
            <DustStageCanvas />
          </SkinProvider>
        </div>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-6 p-3 sm:p-8">
          {shown ? (
            <>
              <Card
                variant="glass"
                className="pointer-events-auto flex w-full max-w-sm flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-base font-semibold">{T.dustStageTitle}</span>
                  <Badge variant="primary" dust={{ emphasis: 'normal', brightness: 0.85 }}>
                    {T.dustStageBadge}
                  </Badge>
                </div>
                <p className="text-sm text-text-muted">{T.dustStageBody}</p>
                <div className="flex flex-wrap justify-end gap-3">
                  <Tooltip content={T.tooltipContent}>
                    <Button variant="outlined" color="neutral" size="sm">
                      {T.dustStageSecondary}
                    </Button>
                  </Tooltip>
                  <Button
                    variant="outlined"
                    color="primary"
                    size="sm"
                    onClick={() => setLent(true)}
                  >
                    {T.dustStageLend}
                  </Button>
                  <Button
                    size="sm"
                    dust={dust}
                    onClick={() => {
                      setLent(false)
                      setShown(false)
                    }}
                  >
                    {T.dustStagePrimary}
                  </Button>
                </div>
              </Card>
              {/* The row is always there, so the card does not shift when its control comes up. */}
              <div className="flex h-8 items-center">
                {lent ? (
                  <Button
                    variant="outlined"
                    color="neutral"
                    size="sm"
                    className="pointer-events-auto"
                    onClick={() => setLent(false)}
                  >
                    {T.dustStageReturn}
                  </Button>
                ) : null}
              </div>
            </>
          ) : (
            <Button
              variant="outlined"
              color="primary"
              size="lg"
              dust={dust}
              className="pointer-events-auto"
              onClick={() => setShown(true)}
            >
              {T.dustStageReopen}
            </Button>
          )}
        </div>
      </div>
    </Specimen>
  )
}

// Changing an appearance updates its registry entry. Keep that work outside the sky's tree.
const DustStageCanvas = memo(function DustStageCanvas() {
  const { skin } = useSkin()
  const reducedMotion = useReducedMotion()
  const skyStops = useMemo(() => showcaseEmotions(STAGE_SKY_EMOTIONS), [])
  return (
    <ShowcaseCanvas
      dpr={[1, VALUES.rendering.maxPixelRatio]}
      fov={skin.camera.fov}
      clearColor={skin.sky.night}
    >
      <SkySphere stops={skyStops} effect={skin.sky.effect} reducedMotion={reducedMotion} />
      <StarField reducedMotion={reducedMotion} />
      <DustChromeLayer source={dustRegistry} reducedMotion={reducedMotion} coversViewport={false} />
      <PostFX bloom={skin.bloom} />
    </ShowcaseCanvas>
  )
})

type FieldGround = 'night' | 'sky' | 'brightest'
type FieldForm = 'dust' | 'css'
type FieldSet = 'fields' | 'buttons'

const FIELD_GROUNDS = [
  { value: 'night', label: T.dustFieldsGroundNight },
  { value: 'sky', label: T.dustFieldsGroundSky },
  { value: 'brightest', label: T.dustFieldsGroundBrightest },
] as const satisfies readonly { value: FieldGround; label: string }[]

const FIELD_FORMS = [
  { value: 'dust', label: T.dustFieldsFormDust },
  { value: 'css', label: T.dustFieldsFormCss },
] as const satisfies readonly { value: FieldForm; label: string }[]

const FIELD_SETS = [
  { value: 'fields', label: T.dustFieldsSetFields },
  { value: 'buttons', label: T.dustFieldsSetButtons },
] as const satisfies readonly { value: FieldSet; label: string }[]

const BUTTON_APPEARANCES = ['contained', 'outlined', 'text'] as const
const BUTTON_COLORS = ['primary', 'secondary', 'tertiary', 'neutral', 'danger'] as const

const FIELD_SELECT_ITEMS = [
  { value: 'one', label: T.dustFieldsSegmentOne },
  { value: 'two', label: T.dustFieldsSegmentTwo },
] as const

/**
 * The controls a visitor types into and the quiet ones around them, on the real renderer.
 *
 * A field has the hardest job of any dust surface: it is small, it sits INSIDE another surface
 * made of the same material, and it has to read as a place to type in a still frame. So the same
 * set is shown twice — inside a panel and straight on the sky — and the ground under both can be
 * put at the two ends a surface is designed against (UI-7): the bare night, and one flat field of
 * the brightest tone an emotion can give the sky, which no real cloud reaches. The form switch
 * takes the canvas host away, so the CSS form the same controls wear without one can be judged on
 * the same ground.
 *
 * The set switch puts the buttons there instead: the three appearances in the five roles, which
 * are one material at three densities and have to be told apart, and read, on the same grounds.
 * One set at a time, because both at once would ask for more dust than the pool holds and the
 * specimen would show a crowded screen's thinned rims rather than the material.
 */
export function DustFieldStage() {
  const [ground, setGround] = useState<FieldGround>('sky')
  const [form, setForm] = useState<FieldForm>('dust')
  const [set, setSet] = useState<FieldSet>('fields')
  const controls = set === 'fields' ? <DustFieldSet /> : <DustButtonSet />
  return (
    <Specimen label={T.dustFieldsLabel} note={T.dustFieldsNote}>
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl
          ariaLabel={T.dustFieldsGround}
          items={FIELD_GROUNDS}
          value={ground}
          onValueChange={(next) => setGround(next as FieldGround)}
        />
        <SegmentedControl
          ariaLabel={T.dustFieldsForm}
          items={FIELD_FORMS}
          value={form}
          onValueChange={(next) => setForm(next as FieldForm)}
        />
        <SegmentedControl
          ariaLabel={T.dustFieldsSet}
          items={FIELD_SETS}
          value={set}
          onValueChange={(next) => setSet(next as FieldSet)}
        />
      </div>
      <div className="relative overflow-hidden rounded-2xl border border-border">
        <div className="absolute inset-0">
          <SkinProvider defaultSkin={resolveActiveSkin(VALUES.rendering.activeSkin)}>
            <DustFieldCanvas ground={ground} form={form} />
          </SkinProvider>
        </div>
        <div className="pointer-events-none relative grid gap-8 p-8 md:grid-cols-2">
          <Card
            variant="glass"
            role="group"
            aria-label={T.dustFieldsInPanel}
            className="pointer-events-auto flex flex-col gap-5 p-5"
          >
            {controls}
          </Card>
          <div
            role="group"
            aria-label={T.dustFieldsOnSky}
            className="pointer-events-auto flex flex-col gap-5 p-5"
          >
            {controls}
          </div>
        </div>
      </div>
    </Specimen>
  )
}

/** One of each: the fields in the states a still frame has to tell apart, then the quiet controls. */
function DustFieldSet() {
  const [choice, setChoice] = useState<string>(FIELD_SELECT_ITEMS[0].value)
  const [segment, setSegment] = useState<string>(FIELD_SELECT_ITEMS[0].value)
  return (
    <>
      <TextField aria-label={T.dustFieldsEmpty} placeholder={T.fieldPlaceholder} />
      <TextField aria-label={T.dustFieldsFilled} defaultValue={T.dustFieldsFilledValue} />
      <TextField aria-label={T.dustFieldsDate} type="date" defaultValue="2026-06-28" />
      <TextField
        aria-label={T.fieldInvalid}
        error={T.fieldError}
        defaultValue={T.dustFieldsFilledValue}
      />
      <TextField aria-label={T.fieldDisabled} placeholder={T.fieldPlaceholder} disabled />
      <Select
        ariaLabel={T.selectLabel}
        items={FIELD_SELECT_ITEMS}
        value={choice}
        onValueChange={setChoice}
      />
      <TextArea aria-label={T.textAreaLabel} placeholder={T.textAreaPlaceholder} rows={2} />
      <div className="flex flex-wrap items-center gap-4">
        <Switch ariaLabel={T.dustFieldsOff} defaultChecked={false} />
        <Switch ariaLabel={T.dustFieldsOn} defaultChecked />
        <Checkbox ariaLabel={T.dustFieldsOff} defaultChecked={false} />
        <Checkbox ariaLabel={T.dustFieldsOn} defaultChecked />
        <SegmentedControl
          ariaLabel={T.dustFieldsSegments}
          items={FIELD_SELECT_ITEMS}
          value={segment}
          onValueChange={setSegment}
        />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button variant="outlined" color="neutral" size="sm">
          {T.dustFieldsOutlined}
        </Button>
        <Button variant="text" color="neutral" size="sm">
          {T.dustFieldsText}
        </Button>
        <IconButton
          variant="outlined"
          color="neutral"
          size="sm"
          label={T.dustFieldsIconOutlined}
          icon={<StarIcon />}
        />
        <IconButton
          variant="text"
          color="neutral"
          size="sm"
          label={T.dustFieldsIconText}
          icon={<StarIcon />}
        />
      </div>
    </>
  )
}

/** Appearance × role, then the states a still frame has to show, then the icon-only controls. */
function DustButtonSet() {
  return (
    <>
      {BUTTON_APPEARANCES.map((variant) => (
        <div key={variant} className="flex flex-wrap items-center gap-3">
          {BUTTON_COLORS.map((color) => (
            <Button key={color} variant={variant} color={color} size="sm">
              {color}
            </Button>
          ))}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" disabled>
          {T.stateDisabled}
        </Button>
        <Button size="sm" loading>
          {T.stateLoading}
        </Button>
        <Button variant="text" size="sm" disabled>
          {T.stateDisabled}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {BUTTON_APPEARANCES.map((variant) => (
          <IconButton
            key={variant}
            variant={variant}
            color="primary"
            size="sm"
            label={`${variant} primary`}
            icon={<StarIcon />}
          />
        ))}
        <IconButton
          variant="outlined"
          color="neutral"
          size="sm"
          label={T.dustFieldsIconOutlined}
          icon={<StarIcon />}
        />
        <IconButton
          variant="text"
          color="neutral"
          size="sm"
          label={T.dustFieldsIconText}
          icon={<StarIcon />}
        />
      </div>
    </>
  )
}

function DustFieldCanvas({ ground, form }: { ground: FieldGround; form: FieldForm }) {
  const { skin } = useSkin()
  const reducedMotion = useReducedMotion()
  const skyStops = useMemo(() => showcaseEmotions(STAGE_SKY_EMOTIONS), [])
  // The brightest ground: the first emotion's own colour laid flat, with no cloud to thin it.
  const brightest = useMemo(() => {
    const hex = showcaseEmotions(1)[0]?.color ?? ''
    const value = Number.parseInt(hex.replace('#', ''), 16)
    return Number.isFinite(value) ? value : skin.sky.night
  }, [skin.sky.night])
  return (
    <ShowcaseCanvas
      dpr={[1, VALUES.rendering.maxPixelRatio]}
      fov={skin.camera.fov}
      clearColor={ground === 'brightest' ? brightest : skin.sky.night}
    >
      {ground === 'sky' ? (
        <SkySphere stops={skyStops} effect={skin.sky.effect} reducedMotion={reducedMotion} />
      ) : null}
      {ground === 'brightest' ? null : <StarField reducedMotion={reducedMotion} />}
      {form === 'dust' ? (
        <DustChromeLayer
          source={dustRegistry}
          reducedMotion={reducedMotion}
          coversViewport={false}
        />
      ) : null}
      <PostFX bloom={skin.bloom} />
    </ShowcaseCanvas>
  )
}
