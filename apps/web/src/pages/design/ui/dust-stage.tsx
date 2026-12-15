import { useMemo, useState } from 'react'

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
import { Badge, Button, Card, Tooltip, dustRegistry, useReducedMotion } from '@cosimosi/ui'

import { ShowcaseCanvas } from './ShowcaseCanvas.tsx'
import { T } from '../lib/showcase-copy.ts'
import { Specimen } from './showcase-shell.tsx'

/** One quiet feeling behind the chrome — the sky is the ground here, not the subject. */
const STAGE_SKY_EMOTIONS = 2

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
  return (
    <Specimen label={T.dustStageLabel} note={T.dustStageNote}>
      <div className="relative h-96 overflow-hidden rounded-2xl border border-border">
        <div className="absolute inset-0">
          <SkinProvider defaultSkin={resolveActiveSkin(VALUES.rendering.activeSkin)}>
            <DustStageCanvas />
          </SkinProvider>
        </div>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-6 p-8">
          {shown ? (
            <>
              <Card
                variant="glass"
                className="pointer-events-auto flex w-full max-w-sm flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-base font-semibold">{T.dustStageTitle}</span>
                  <Badge variant="primary">{T.dustStageBadge}</Badge>
                </div>
                <p className="text-sm text-text-muted">{T.dustStageBody}</p>
                <div className="flex justify-end gap-2">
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

function DustStageCanvas() {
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
}
