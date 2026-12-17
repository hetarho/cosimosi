import { useMemo, useState } from 'react'

import { VALUES } from '@cosimosi/config'
import {
  PostFX,
  SKY_EFFECTS,
  SkinProvider,
  SkySphere,
  StarField,
  resolveActiveSkin,
  resolveSkyEffect,
  useSkin,
  type SkyEffectKey,
} from '@cosimosi/3d-renderer'
import { MAX_SHOWCASE_EMOTIONS, showcaseEmotions } from '@cosimosi/emotion'
import { useReducedMotion } from '@cosimosi/ui'

import { AmbientPanel } from './ambient-panel.tsx'
import { BackdropPanel } from './backdrop-panel.tsx'
import { GistShapePanel } from './gist-forms-panel.tsx'
import { InnerSkyPanel } from './inner-sky-panel.tsx'
import { NebulaDemoPanel } from './nebula-panel.tsx'
import { ShowcaseCanvas } from './ShowcaseCanvas.tsx'
import { StatesPanel } from './states-panel.tsx'
import { ChoiceChip, Section } from './showcase-shell.tsx'
import { StarShapePanel } from './star-forms-panel.tsx'
import { T } from '../lib/showcase-copy.ts'

/**
 * The 3D half of the design language, on the same page as the chrome.
 *
 * The rubric asks whether the chrome and the scene look like one product — whether the dust is lit by
 * the sky it floats on — and that question cannot be answered from two separate surfaces. So the bodies,
 * the skies and the colour field are reviewed here, a scroll away from the buttons and the panels they
 * have to live with, against the real renderer rather than an approximation of it.
 */
export function UniversePanel() {
  return (
    <>
      <Section id="star-forms" title={T.starFormsTitle} blurb={T.starFormsBlurb}>
        <StarShapePanel />
      </Section>

      <Section id="gist-forms" title={T.gistFormsTitle} blurb={T.gistFormsBlurb}>
        <GistShapePanel />
      </Section>

      <Section id="sky" title={T.skyTitle} blurb={T.skyBlurb}>
        <SkySection />
      </Section>

      <Section id="backdrop" title={T.backdropTitle} blurb={T.backdropBlurb}>
        <BackdropPanel />
      </Section>

      <Section id="ambient" title={T.ambientTitle} blurb={T.ambientBlurb}>
        <AmbientPanel />
      </Section>

      <Section id="nebula" title={T.nebulaTitle} blurb={T.nebulaBlurb}>
        <NebulaDemoPanel />
      </Section>

      <Section id="states-3d" title={T.statesTitle3D} blurb={T.statesBlurb3D}>
        <StatesPanel />
      </Section>

      <Section id="inner-sky" title={T.innerSkyTitle} blurb={T.innerSkyBlurb}>
        <InnerSkyPanel />
      </Section>
    </>
  )
}

/** The count the section opens on — a review convenience, not a property of any sky. */
const OPENING_EMOTIONS = 5
const EMOTION_COUNTS = Array.from({ length: MAX_SHOWCASE_EMOTIONS }, (_, i) => i + 1)

/**
 * One sky at a time, over the shared starfield, with the skin's own camera and bloom.
 *
 * The count is free of the sky: every recipe divides itself by the weights it is handed, so a sky given
 * thirteen feelings shows thirteen smaller territories rather than a muddier version of five. Switching
 * skies therefore keeps whatever count is set — what changes is how that same set of feelings is
 * arranged.
 */
function SkySection() {
  return (
    <SkinProvider defaultSkin={resolveActiveSkin(VALUES.rendering.activeSkin)}>
      <SkyStage />
    </SkinProvider>
  )
}

function SkyStage() {
  const { skin } = useSkin()
  const reducedMotion = useReducedMotion()
  const [effectKey, setEffectKey] = useState<SkyEffectKey>(skin.sky.effect)
  const [count, setCount] = useState(OPENING_EMOTIONS)
  const active = resolveSkyEffect(effectKey)
  const emotions = useMemo(() => showcaseEmotions(count), [count])

  return (
    <div className="flex flex-col gap-4">
      <div className="h-96 card-surface overflow-hidden rounded-2xl">
        <ShowcaseCanvas
          dpr={[1, VALUES.rendering.maxPixelRatio]}
          fov={skin.camera.fov}
          clearColor={skin.sky.night}
        >
          <SkySphere stops={emotions} effect={effectKey} reducedMotion={reducedMotion} />
          <StarField reducedMotion={reducedMotion} />
          <PostFX bloom={skin.bloom} />
        </ShowcaseCanvas>
      </div>

      <div className="flex flex-wrap gap-2">
        {SKY_EFFECTS.map((entry, index) => {
          const selected = entry.key === effectKey
          return (
            <ChoiceChip
              key={entry.key}
              selected={selected}
              onSelect={() => setEffectKey(entry.key)}
              title={entry.blurb}
            >
              <span className="mr-1.5 tabular-nums opacity-60">{index + 1}</span>
              {entry.label}
            </ChoiceChip>
          )
        })}
      </div>
      <p className="text-sm text-text-muted">{active.blurb}</p>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs uppercase tracking-wide text-text-subtle">
          {T.skyEmotionCount}
        </span>
        {EMOTION_COUNTS.map((n) => {
          const selected = n === count
          return (
            <ChoiceChip key={n} selected={selected} onSelect={() => setCount(n)}>
              {n}
            </ChoiceChip>
          )
        })}
      </div>
    </div>
  )
}
