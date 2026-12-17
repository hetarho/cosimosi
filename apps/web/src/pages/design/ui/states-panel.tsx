import { useMemo, useState } from 'react'

import { VALUES } from '@cosimosi/config'
import {
  CameraControls,
  DEFAULT_GIST_SHAPE,
  GIST_INSTANCE_DIFFUSE,
  GIST_INSTANCE_TINT,
  InstancedNodeLayer,
  PostFX,
  SkinProvider,
  SkySphere,
  StarField,
  createGistShapeBodySource,
  createStarShapeBodySource,
  resolveActiveSkin,
  useSkin,
  type CoordinateBufferRef,
  type InstanceChannels,
} from '@cosimosi/3d-renderer'
import type { EpisodicMemory } from '@cosimosi/memory'
import { REDACTION_TOKEN } from '@cosimosi/memory-logic'
import { ObscuredText } from '@cosimosi/ui'
import {
  AwakenNeuron,
  LatentWebLayer,
  memoryStarChannels,
  useAwakenReplay,
} from '@cosimosi/universe-render'
import {
  SHOWCASE_ELAPSED_DAYS,
  SHOWCASE_UNIVERSE_TIME,
  awakenShowcaseWeb,
  forgettingShowcaseScene,
  gistShowcaseScene,
  type ForgettingShowcaseScene,
  type GistShowcaseScene,
} from '@cosimosi/universe/showcase'
import { UNIVERSE_CAMERA_ENVELOPE, universeEmotionSlices } from '@cosimosi/universe/scene'
import { Button, Switch, useReducedMotion } from '@cosimosi/ui'

import { ShowcaseCanvas } from './ShowcaseCanvas.tsx'
import { T } from '../lib/showcase-copy.ts'
import { Specimen } from './showcase-shell.tsx'

/**
 * The three things a memory can be seen doing, each read as a difference rather than described.
 *
 * Forgetting is a row of one memory at five ages: what differs is light and MOVEMENT, because a
 * fading star may not shrink (size is strength's) and may not pale (hue and chroma are the
 * emotion's). Watch it for a few seconds — a single frame cannot show this specimen's subject.
 *
 * Rising is a pair: the same memory, remembered and abstracted. Height carries the whole statement.
 *
 * Awakening is a flare that hands off: a knot of the web becomes a neuron, once, in place.
 */

/** Bench magnification — the row is read at arm's length, not from the universe's own distance. */
const STAR_MAGNIFICATION = 2.4
const SHAPE_KEY = 'facet'

export function StatesPanel() {
  const [animate, setAnimate] = useState(true)
  const forgetting = useMemo(() => forgettingShowcaseScene(), [])
  const gist = useMemo(() => gistShowcaseScene(), [])

  return (
    <div className="flex flex-col gap-8">
      <Specimen label={T.statesForgettingLabel} note={T.statesForgettingNote}>
        <div className="flex flex-col gap-3">
          <Switch checked={animate} onCheckedChange={setAnimate} label={T.statesMotionLabel} />
          <Stage>
            <ForgettingCanvas scene={forgetting} animate={animate} />
          </Stage>
          <ol className="flex justify-between text-xs tabular-nums text-text-subtle">
            {SHOWCASE_ELAPSED_DAYS.map((days) => (
              <li key={days}>{T.statesElapsed(days)}</li>
            ))}
          </ol>
        </div>
      </Specimen>

      {/* The 3D body says nothing here by decision, so what the specimen shows is the 2D treatment
          that does the talking — the same erosion, read up close. */}
      <Specimen label={T.statesWordLossLabel} note={T.statesWordLossNote}>
        <ol className="card-surface flex flex-col gap-2 rounded-2xl p-5">
          {T.statesWordLossStages.map((stage, i) => (
            <li key={stage} className="flex gap-3 text-sm">
              <span className="w-14 shrink-0 text-xs tabular-nums text-text-subtle">
                {T.statesStage(i)}
              </span>
              <ObscuredText
                className={i === 0 ? 'text-text' : 'text-text-muted'}
                spans={stage
                  .split(/(\s+)/)
                  .filter((piece) => piece !== '')
                  .map((piece) => ({ text: piece, obscured: piece === REDACTION_TOKEN }))}
              />
            </li>
          ))}
        </ol>
      </Specimen>

      <Specimen label={T.statesGistLabel} note={T.statesGistNote}>
        <div className="flex flex-col gap-3">
          <Stage>
            <GistCanvas scene={gist} animate={animate} />
          </Stage>
          <p className="text-xs text-text-subtle">{T.statesGistLegend}</p>
        </div>
      </Specimen>

      <Specimen label={T.statesAwakenLabel} note={T.statesAwakenNote}>
        <AwakenSpecimen animate={animate} />
      </Specimen>
    </div>
  )
}

function Stage({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-96 card-surface overflow-hidden rounded-2xl">
      <SkinProvider defaultSkin={resolveActiveSkin(VALUES.rendering.activeSkin)}>
        {children}
      </SkinProvider>
    </div>
  )
}

function ForgettingCanvas({
  scene,
  animate,
}: {
  scene: ForgettingShowcaseScene
  animate: boolean
}) {
  const { skin } = useSkin()
  const reducedMotion = useReducedMotion()
  const positions = useMemo<CoordinateBufferRef>(
    () => ({ current: scene.positions }),
    [scene.positions],
  )
  const skyStops = useMemo(() => universeEmotionSlices(scene.memories), [scene.memories])
  const moving = animate && !reducedMotion

  return (
    <ShowcaseCanvas
      dpr={[1, VALUES.rendering.maxPixelRatio]}
      fov={skin.camera.fov}
      clearColor={skin.sky.night}
    >
      <SkySphere stops={skyStops} effect={skin.sky.effect} reducedMotion={!moving} />
      <StarField reducedMotion={!moving} />
      <EpisodicLayer memories={scene.memories} positions={positions} animate={moving} />
      <CameraControls {...UNIVERSE_CAMERA_ENVELOPE} />
      <PostFX bloom={skin.bloom} />
    </ShowcaseCanvas>
  )
}

/**
 * The pair: both memories' episodic bodies on one line, and the risen one's gist bodies above their
 * own original. The original is NOT dimmed — dimming is forgetting's channel, and spending it here
 * would make an abstracted memory look like a neglected one.
 */
function GistCanvas({ scene, animate }: { scene: GistShowcaseScene; animate: boolean }) {
  const { skin } = useSkin()
  const reducedMotion = useReducedMotion()
  const moving = animate && !reducedMotion
  const positions = useMemo<CoordinateBufferRef>(
    () => ({ current: scene.positions }),
    [scene.positions],
  )
  const gistPositions = useMemo<CoordinateBufferRef>(
    () => ({ current: scene.gistPositions }),
    [scene.gistPositions],
  )
  const skyStops = useMemo(() => universeEmotionSlices(scene.memories), [scene.memories])
  // The undecorated look, from the catalogue rather than typed here: this panel is a picture of the
  // universe as it currently is, so it takes its gist body the way the real gist layer does.
  const gistSource = useMemo(() => createGistShapeBodySource(DEFAULT_GIST_SHAPE), [])
  const gistChannels = useMemo<InstanceChannels>(
    () => ({
      scales: scene.gistScales,
      attributes: [
        { name: GIST_INSTANCE_TINT, array: scene.gistTints, itemSize: 3 },
        { name: GIST_INSTANCE_DIFFUSE, array: scene.gistSoftness, itemSize: 1 },
      ],
    }),
    [scene],
  )

  return (
    <ShowcaseCanvas
      dpr={[1, VALUES.rendering.maxPixelRatio]}
      fov={skin.camera.fov}
      clearColor={skin.sky.night}
    >
      <SkySphere stops={skyStops} effect={skin.sky.effect} reducedMotion={!moving} />
      <StarField reducedMotion={!moving} />
      <EpisodicLayer memories={scene.memories} positions={positions} animate={moving} />
      <InstancedNodeLayer
        source={gistSource}
        bodyId="gist-star"
        kind="shader"
        count={scene.gistCount}
        positions={gistPositions}
        channels={gistChannels}
      />
      <CameraControls {...UNIVERSE_CAMERA_ENVELOPE} />
      <PostFX bloom={skin.bloom} />
    </ShowcaseCanvas>
  )
}

/**
 * The flare, replayable. Each press births a new neuron id, because the choreography is idempotent
 * per id by design — a real launch flares once and never again for that neuron.
 */
function AwakenSpecimen({ animate }: { animate: boolean }) {
  const { replay, flare, consumed } = useAwakenReplay()
  const web = useMemo(() => awakenShowcaseWeb(), [])

  return (
    <div className="flex flex-col gap-3">
      <Button color="neutral" className="self-start" onClick={replay}>
        {T.statesAwakenReplay}
      </Button>
      <Stage>
        <AwakenCanvas web={web} consumed={consumed} flare={flare} animate={animate} />
      </Stage>
      <p className="text-xs text-text-subtle">{T.statesAwakenLegend}</p>
    </div>
  )
}

function AwakenCanvas({
  web,
  consumed,
  flare,
  animate,
}: {
  web: ReturnType<typeof awakenShowcaseWeb>
  consumed: ReadonlySet<number>
  flare: ReturnType<typeof useAwakenReplay>['flare']
  animate: boolean
}) {
  const { skin } = useSkin()
  const reducedMotion = useReducedMotion()
  const moving = animate && !reducedMotion

  return (
    <ShowcaseCanvas
      dpr={[1, VALUES.rendering.maxPixelRatio]}
      fov={skin.camera.fov}
      clearColor={skin.sky.night}
    >
      <StarField reducedMotion={!moving} />
      <LatentWebLayer web={web} consumed={consumed} reducedMotion={!moving} />
      <AwakenNeuron field={web.knots} {...flare} reducedMotion={!moving} />
      <CameraControls {...UNIVERSE_CAMERA_ENVELOPE} />
      <PostFX bloom={skin.bloom} />
    </ShowcaseCanvas>
  )
}

/** The production channels, unchanged — every specimen is a real projection, not a mock of one. */
function EpisodicLayer({
  memories,
  positions,
  animate,
}: {
  memories: readonly EpisodicMemory[]
  positions: CoordinateBufferRef
  animate: boolean
}) {
  const source = useMemo(() => createStarShapeBodySource(SHAPE_KEY, { animate }), [animate])
  const channels = useMemo<InstanceChannels>(
    () => memoryStarChannels(memories, SHOWCASE_UNIVERSE_TIME, STAR_MAGNIFICATION),
    [memories],
  )

  return (
    <InstancedNodeLayer
      source={source}
      bodyId={SHAPE_KEY}
      kind="shader"
      count={memories.length}
      positions={positions}
      channels={channels}
    />
  )
}
