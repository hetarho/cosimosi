import { useMemo, type ReactNode } from 'react'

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
  TextArea,
  TextField,
  dustRegistry,
  useReducedMotion,
} from '@cosimosi/ui'

import { T } from '../lib/showcase-copy.ts'
import { ShowcaseCanvas } from './ShowcaseCanvas.tsx'
import { DustButtonSet, DustFieldSet } from './dust-stage.tsx'
import { Specimen } from './showcase-shell.tsx'

export type DustForm = 'canvas' | 'css'

const FORMS: readonly { form: DustForm; label: string }[] = [
  { form: 'canvas', label: T.dustFormCanvas },
  { form: 'css', label: T.dustFormCss },
]

/**
 * One set of specimens in both forms a dust surface can wear, side by side.
 *
 * The canvas column lays a specimen canvas under the set and hands it the design system's registry,
 * so its surfaces are drawn as points. The css column has no host under it: the specimen canvas
 * claims only what sits fully inside its own box, and a document that has a host attached keeps the
 * shared host off the page, so these surfaces wear the form a browser with no canvas gets (UI-65).
 * The set is rendered twice, so what is compared is the same markup in two materials.
 */
export function DustForms({ children }: { children: ReactNode }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {FORMS.map(({ form, label }) => (
        <section
          key={form}
          data-dust-form={form}
          aria-label={label}
          className="card-surface relative isolate overflow-hidden rounded-2xl"
        >
          {form === 'canvas' ? (
            <div className="absolute inset-0 -z-10">
              <SkinProvider defaultSkin={resolveActiveSkin(VALUES.rendering.activeSkin)}>
                <DustFormCanvas />
              </SkinProvider>
            </div>
          ) : null}
          <div className="relative flex flex-col gap-4 p-5">
            <span className="text-xs font-semibold uppercase tracking-wide text-text-subtle">
              {label}
            </span>
            {children}
          </div>
        </section>
      ))}
    </div>
  )
}

function DustFormCanvas() {
  const { skin } = useSkin()
  const reducedMotion = useReducedMotion()
  const skyStops = useMemo(() => showcaseEmotions(2), [])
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
}

/** Every primitive the dust material covers, in its resting state. */
export function DustPrimitivesSpecimen() {
  return (
    <Specimen label={T.dustFormsPrimitivesLabel} note={T.dustFormsNote}>
      <DustForms>
        <Card variant="glass" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-base font-semibold">{T.dustStageTitle}</span>
            <Badge variant="primary" dust={{ emphasis: 'normal' }}>
              {T.dustStageBadge}
            </Badge>
          </div>
          <DustFieldSet />
        </Card>
        <DustButtonSet />
      </DustForms>
    </Specimen>
  )
}

/** The states a still frame has to tell apart: disabled, invalid, busy, held. */
export function DustStatesSpecimen() {
  return (
    <Specimen label={T.dustFormsStatesLabel} note={T.dustFormsNote}>
      <DustForms>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm">{T.stateDefault}</Button>
          <Button size="sm" disabled>
            {T.stateDisabled}
          </Button>
          <Button size="sm" loading>
            {T.stateLoading}
          </Button>
          <Button variant="outlined" color="neutral" size="sm" aria-pressed>
            {T.statePressed}
          </Button>
        </div>
        <TextField
          aria-label={T.fieldInvalid}
          error={T.fieldError}
          defaultValue={T.dustFieldsFilledValue}
        />
        <TextField aria-label={T.fieldDisabled} placeholder={T.fieldPlaceholder} disabled />
        <TextArea
          aria-label={T.textAreaLabel}
          placeholder={T.textAreaPlaceholder}
          rows={2}
          disabled
        />
      </DustForms>
    </Specimen>
  )
}

/** A composed panel: the way chrome sits on chrome in the product. */
export function DustPatternSpecimen() {
  return (
    <Specimen label={T.dustFormsPatternsLabel} note={T.dustFormsNote}>
      <DustForms>
        <Card variant="glass" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-base font-semibold">{T.writingHeading}</span>
            <Badge variant="neutral">{T.writingDate}</Badge>
          </div>
          <TextArea
            aria-label={T.writingHeading}
            placeholder={T.writingPlaceholder}
            rows={3}
            defaultValue={T.writingBody}
          />
          <div className="flex flex-wrap items-center justify-end gap-3">
            <Button variant="text" color="neutral" size="sm">
              {T.writingBack}
            </Button>
            <Button variant="outlined" size="sm">
              {T.writingLaunch}
            </Button>
          </div>
        </Card>
      </DustForms>
    </Specimen>
  )
}
