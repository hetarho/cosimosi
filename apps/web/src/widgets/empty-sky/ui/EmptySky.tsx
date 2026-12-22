import { useMemo, useRef, type ReactNode } from 'react'

import { VALUES } from '@cosimosi/config'
import {
  DustChromeLayer,
  PostFX,
  SkinProvider,
  SkySphere,
  UniverseCanvas,
  resolveActiveSkin,
  useDustViewportHost,
  useSkin,
  type GradientStop,
} from '@cosimosi/3d-renderer'
import { moodColor } from '@cosimosi/emotion'
import { ObservedErrorBoundary } from '@cosimosi/observability/react'
import {
  LATENT_WEB_DETAIL,
  UNIVERSE_ARRIVAL_CAMERA_POSITION,
  UNIVERSE_CAMERA_RIG,
  universeLatentWeb,
} from '@cosimosi/universe/scene'
import { LatentWebLayer } from '@cosimosi/universe-render'
import { dustRegistry, useDustHostAnnouncement, useReducedMotion } from '@cosimosi/ui'

import { useDocumentVisible } from '../../../shared/lib/document-visibility.ts'
import {
  EMPTY_SKY_EFFECT,
  EMPTY_SKY_DUST_TWINKLE_RATE,
  EMPTY_SKY_MOODS,
  EMPTY_SKY_RATE,
  EMPTY_SKY_WEIGHTS,
} from '../config/illustration.ts'

// The committed raster of this same sky. It is an address, not a tuning value.
const POSTER = '/landing-hero.png'
const NO_CONSUMED_KNOTS: ReadonlySet<number> = new Set()

// The sky turning to a new feeling is the view coming round to one chosen thing, which is what the
// universe camera's focus glide does; the turn takes that glide's pace rather than a 2D UI token.
const SKY_TURN_LAMBDA = UNIVERSE_CAMERA_RIG.glideLambda.focusing

export interface EmptySkyProps {
  /**
   * Scene layers drawn into this same canvas after the latent web, so a page that stages
   * something on the night (the `/about` experience) has one sky and one dust host, never a second
   * canvas. They mount only with the canvas: never under reduced motion, never after a throw.
   */
  readonly children?: ReactNode
  /** DOM stand-ins laid over the poster, under the canvas: what shows while the canvas is absent. */
  readonly posterChildren?: ReactNode
  /** The sky's slices; absent, the illustrative palette of the empty universe. */
  readonly skyStops?: readonly GradientStop[]
  /** Which of `skyStops` the sky turns to face; absent, the sky does not turn. */
  readonly skyFacing?: number
}

// The universe with nothing in it yet — the emotion sky, and the unlit web the first memory will be
// drawn from. Exactly two scene layers of its own, and the omissions are deliberate (the chrome's dust
// pass draws over the finished frame, outside the scene). No episodic layer, no cell body, no filament,
// no colour field, no camera controls, no sim bridge and no frame pump: this is not navigable, and a
// page a stranger passes through is not where the frame budget the demo needs one click later should
// go. A page that stages memories on it hands its own layers in as children; the door hands none.
//
// It is honest twice over. It is the same two layers a new account opens on — an illustrative palette
// drifting at the public pace (config/illustration.ts), and nothing invented beyond those two —
// and, because the widget mounts no coordinate source of its own, there is no position that any
// sentence could mis-describe as anatomy.
function EmptySkyCanvas({
  children,
  skyStops,
  skyFacing,
}: Pick<EmptySkyProps, 'children' | 'skyStops' | 'skyFacing'>) {
  const { skin } = useSkin()
  const reducedMotion = useReducedMotion()
  // A ground stays mounted for the page's whole life, so a hidden tab parks its loop rather than
  // leaving the device to idle at full rate.
  const documentVisible = useDocumentVisible()
  // Every place this sky is mounted pins it over the whole viewport, so it draws the page's chrome
  // (UI-67): it says so before its renderer is up, and the shared host stays away while it is here.
  useDustHostAnnouncement(documentVisible)
  useDustViewportHost()

  const illustrative = useMemo<readonly GradientStop[]>(
    () =>
      EMPTY_SKY_MOODS.map((mood) => ({
        color: moodColor(mood),
        weight: EMPTY_SKY_WEIGHTS[mood] ?? 1,
      })),
    [],
  )
  const stops = skyStops ?? illustrative

  // The sky reads its rate every frame from a ref, because in the product a rAF loop writes it during
  // a time acceleration. Here it is a constant nothing touches: the public pace, held. The loop runs
  // from the first frame the renderer is ready with no input at all, so both layers move on arrival.
  const rateRef = useRef(EMPTY_SKY_RATE)

  // No coordinate buffer is passed, so the web has no lights: cool, dim and colourless throughout. It
  // is the universe's own web (same seed, same lens), so the first memory a visitor makes lands in it.
  // The web app's universe canvas shares this same object, whichever of the two mounts first.
  const web = useMemo(() => universeLatentWeb(LATENT_WEB_DETAIL.web), [])

  return (
    <UniverseCanvas
      dpr={[1, VALUES.rendering.maxPixelRatio]}
      fov={skin.camera.fov}
      clearColor={skin.sky.night}
      cameraPosition={UNIVERSE_ARRIVAL_CAMERA_POSITION}
      active={documentVisible}
    >
      {/* The page's chrome as dust, over the composed sky (VIS-29, VIS-52). */}
      <DustChromeLayer source={dustRegistry} reducedMotion={reducedMotion} />
      <SkySphere
        effect={EMPTY_SKY_EFFECT}
        stops={stops}
        livePalette={skyStops !== undefined}
        reducedMotion={reducedMotion}
        rateRef={rateRef}
        {...(skyFacing === undefined ? {} : { facing: skyFacing, facingLambda: SKY_TURN_LAMBDA })}
      />
      <LatentWebLayer
        web={web}
        consumed={NO_CONSUMED_KNOTS}
        reducedMotion={reducedMotion}
        paceScale={EMPTY_SKY_DUST_TWINKLE_RATE}
      />
      {children}
      {/* Dust renders at priority 2, which disables Fiber's automatic scene render. Submit the
          whole sky at priority 1 even when the door has no additional bodies (VIS-29). */}
      <PostFX bloom={skin.bloom} />
    </UniverseCanvas>
  )
}

// The poster is the DEFAULT, not the failure case: a visitor never waits on WebGPU to see the sky, and
// the words over it are readable before any of this resolves. The canvas replaces it once mounted, and
// reduced motion or a renderer that cannot initialize simply leaves it in place.
//
// It is decorative in every place this widget is mounted — a full-bleed ground behind a page's own
// words — so it is hidden from assistive technology rather than described. A backdrop that announced
// itself would be read out before the sentence it exists to sit behind.
function EmptySkyPoster() {
  return (
    <img
      aria-hidden
      src={POSTER}
      alt=""
      className="size-full object-cover"
      // The poster IS the first paint, so it must not be deferred.
      loading="eager"
      decoding="async"
    />
  )
}

/**
 * The empty universe as a ground: the sky a public surface stands on before anyone has a session.
 *
 * It fills whatever box it is given, so a page decides where the sky is — the sign-in screen pins it
 * behind one screen, and the `/about` experience draws its staged memories into it (children for the
 * canvas, poster children for the stand-in) — and this owns only what is drawn.
 */
export function EmptySky({ children, posterChildren, skyStops, skyFacing }: EmptySkyProps) {
  const reducedMotion = useReducedMotion()

  // Reduced motion keeps the poster and never mounts the canvas at all — this sky's whole motion is
  // its slow drift, so there is nothing left to honour once it is off. A page's stand-ins stay.
  if (reducedMotion) {
    if (posterChildren === undefined) return <EmptySkyPoster />
    return (
      <div className="relative size-full">
        <div className="absolute inset-0">
          <EmptySkyPoster />
        </div>
        {posterChildren}
      </div>
    )
  }

  // The poster sits UNDER the canvas rather than being swapped for it, which is what makes "the poster
  // is the default" true rather than aspirational. It is the first paint, the canvas clears to opaque
  // night over it once the renderer is up, and every way the renderer can fail to arrive — a slow init,
  // a rejected `renderer.init()` that never throws during render, no WebGPU at all — leaves the poster
  // showing with nothing to detect. The boundary below is only for a render-time throw, and it has no
  // `resetKeys` on purpose: retrying WebGPU behind a headline buys nothing.
  return (
    <div className="relative size-full">
      <div className="absolute inset-0">
        <EmptySkyPoster />
      </div>
      {posterChildren}
      <div className="absolute inset-0">
        <ObservedErrorBoundary fallback={EmptySkyFallback}>
          <SkinProvider defaultSkin={resolveActiveSkin(VALUES.rendering.activeSkin)}>
            <EmptySkyCanvas skyStops={skyStops} skyFacing={skyFacing}>
              {children}
            </EmptySkyCanvas>
          </SkinProvider>
        </ObservedErrorBoundary>
      </div>
    </div>
  )
}

// A render-time throw takes the canvas out and leaves the poster beneath it, so the fallback renders
// nothing of its own. It exists to stop the throw, not to draw a replacement.
function EmptySkyFallback() {
  return null
}
