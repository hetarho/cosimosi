import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ComponentType,
  type RefObject,
} from 'react'
import { MotionConfig, motion } from 'motion/react'

import { Button } from '@cosimosi/ui'

import { m, useActiveLocale } from '../../../shared/i18n/index.ts'
import { experienceContent } from '../config/experience-content.ts'
import { CAPTION_MOTION } from '../lib/step-motion.ts'
import {
  INITIAL_EXPERIENCE_STATE,
  backExperience,
  experienceFacts,
  pickDay,
  recallLinked,
  restartExperience,
  touchScene,
  type ExperienceActId,
  type ExperienceContent,
  type ExperienceFacts,
  type ExperienceState,
} from '../model/experience.ts'
import { ExperienceScene } from './ExperienceScene.tsx'
import { LandingTextLink } from './LandingTextLink.tsx'

/** The experience's two asks: its props are closed to them (MKT-15). */
export interface LandingExperienceProps {
  readonly onTryDemo: () => void
  readonly onSignUp: () => void
}

// The visitor's five inputs and nothing else (MKT-18): no wheel, scroll, key or timer reaches the
// reducer, so nothing but a deliberate press can move an act.
type ExperienceAction =
  | { readonly type: 'pick'; readonly day: number }
  | { readonly type: 'touch'; readonly scene: number }
  | { readonly type: 'recall' }
  | { readonly type: 'back' }
  | { readonly type: 'restart' }

function reduceExperience(state: ExperienceState, action: ExperienceAction): ExperienceState {
  switch (action.type) {
    case 'pick':
      return pickDay(state, action.day)
    case 'touch':
      return touchScene(state, action.scene)
    case 'recall':
      return recallLinked(state)
    case 'back':
      return backExperience(state)
    case 'restart':
      return restartExperience()
  }
}

interface ActBodyProps {
  readonly caption: string
  readonly headingRef: RefObject<HTMLHeadingElement | null>
  readonly content: ExperienceContent
  readonly facts: ExperienceFacts
  readonly onPickDay: (day: number) => void
  readonly onRestart: () => void
  readonly onTryDemo: () => void
  readonly onSignUp: () => void
}

interface ActView {
  /** The act's caption, which is also what the live region announces when the act opens. */
  readonly caption: (facts: ExperienceFacts) => string
  readonly Body: ComponentType<ActBodyProps>
}

// Focus lands here on every act change, so the heading takes programmatic focus only (UI-9: the
// visible ring belongs to the controls the visitor tabs to).
function ActHeading({ caption, headingRef }: Pick<ActBodyProps, 'caption' | 'headingRef'>) {
  return (
    <h1
      ref={headingRef}
      tabIndex={-1}
      className="break-keep text-lg font-semibold text-balance text-text focus:outline-hidden"
    >
      {caption}
    </h1>
  )
}

function ActCue({ children }: { readonly children: string }) {
  return <p className="text-sm leading-6 text-text-muted">{children}</p>
}

// The found memory's words as they stand: eroded at `linked`, reconsolidated at `recalled`.
function EarlierWords({
  facts,
  recalled,
}: {
  readonly facts: ExperienceFacts
  readonly recalled: boolean
}) {
  if (facts.linked === null) return null
  const index = facts.linked.earlierIndex
  const words = recalled ? facts.memories[index]?.currentText : facts.earlierTexts[index]
  if (words === undefined) return null
  return <blockquote className="text-base leading-7 text-text-muted">{words}</blockquote>
}

function ChooseBody({ caption, headingRef, content, onPickDay }: ActBodyProps) {
  return (
    <>
      <ActHeading caption={caption} headingRef={headingRef} />
      <p className="text-base leading-7 text-text">{m.landing_exp_choose_body()}</p>
      <ActCue>{m.landing_exp_choose_cue()}</ActCue>
      <div role="group" aria-label={m.landing_exp_days_label()} className="flex flex-wrap gap-2">
        {content.days.map((day, index) => (
          <Button
            key={day.label}
            variant="outlined"
            color="neutral"
            onClick={() => onPickDay(index)}
          >
            {day.label}
          </Button>
        ))}
      </div>
    </>
  )
}

function BornBody({ caption, headingRef }: ActBodyProps) {
  return (
    <>
      <ActHeading caption={caption} headingRef={headingRef} />
      <ActCue>{m.landing_exp_born_cue()}</ActCue>
    </>
  )
}

function LinkedBody({ caption, headingRef, facts }: ActBodyProps) {
  return (
    <>
      <ActHeading caption={caption} headingRef={headingRef} />
      <EarlierWords facts={facts} recalled={false} />
      <ActCue>{m.landing_exp_linked_cue()}</ActCue>
    </>
  )
}

// The invitation (MKT-3): the demo then the signup, hardcoded with no ordering prop; the signup is the
// screen's one `contained` button and spends its one `accent` band (UI-44). The research line carries
// the inspired-by framing, its denial and the page's one link to the blog (MKT-2, MKT-8, MKT-22).
function RecalledBody({
  caption,
  headingRef,
  facts,
  onRestart,
  onTryDemo,
  onSignUp,
}: ActBodyProps) {
  return (
    <>
      <ActHeading caption={caption} headingRef={headingRef} />
      <EarlierWords facts={facts} recalled />
      <p className="text-base leading-7 text-text">{m.landing_exp_definition()}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button color="primary" variant="outlined" size="lg" onClick={onTryDemo}>
          {m.landing_cta_demo()}
        </Button>
        <Button color="primary" size="lg" dust={{ emphasis: 'accent' }} onClick={onSignUp}>
          {m.landing_cta_signup()}
        </Button>
      </div>
      <p className="text-sm leading-6 text-text-muted">{m.landing_exp_research()}</p>
      <LandingTextLink href="/blog/">{m.landing_exp_research_link()}</LandingTextLink>
      <div>
        <Button variant="text" color="neutral" size="sm" onClick={onRestart}>
          {m.landing_exp_restart()}
        </Button>
      </div>
    </>
  )
}

// The act→view record, exhaustive over the act union: the only render path for an act's caption,
// cue and controls (MKT-1), so an act added to the tuple without a view fails `tsc`.
const ACT_VIEWS: Readonly<Record<ExperienceActId, ActView>> = {
  choose: { caption: () => m.landing_exp_choose_title(), Body: ChooseBody },
  born: { caption: () => m.landing_exp_born_title(), Body: BornBody },
  linked: {
    caption: (facts) => m.landing_exp_linked_title({ neuron: facts.linked?.neuron.label ?? '' }),
    Body: LinkedBody,
  },
  recalled: { caption: () => m.landing_exp_recalled_title(), Body: RecalledBody },
}

const {
  initial: CAPTION_INITIAL,
  animate: CAPTION_ANIMATE,
  transition: CAPTION_TRANSITION,
} = CAPTION_MOTION

/**
 * The `/about` experience (MKT-17, MKT-18): four acts on one sky, each opened by one press of the
 * visitor's and each undone by `back`. The sky and its stars fill the screen; the act's caption and
 * controls sit in one band below the stars, and only that band may scroll on a viewport too short for
 * it. Acts live in component state alone: no history entry, no storage, nothing sent (MKT-23).
 */
export function LandingExperience({ onTryDemo, onSignUp }: LandingExperienceProps) {
  const locale = useActiveLocale()
  const content = useMemo(() => experienceContent(locale), [locale])
  const [state, dispatch] = useReducer(reduceExperience, INITIAL_EXPERIENCE_STATE)
  const facts = useMemo(() => experienceFacts(content, state), [content, state])
  const view = ACT_VIEWS[state.act]
  const caption = view.caption(facts)

  // An act change moves focus to the new caption and announces it once (MKT-21); the first paint
  // does neither, so arriving on the page never steals focus or speaks over the page title.
  const headingRef = useRef<HTMLHeadingElement | null>(null)
  const shownAct = useRef(state.act)
  const [announcement, setAnnouncement] = useState('')
  useEffect(() => {
    if (shownAct.current === state.act) return
    shownAct.current = state.act
    headingRef.current?.focus()
    setAnnouncement(caption)
  }, [state.act, caption])

  const onPickDay = useCallback((day: number) => dispatch({ type: 'pick', day }), [])
  const onTouchScene = useCallback((scene: number) => dispatch({ type: 'touch', scene }), [])
  const onRecallLinked = useCallback(() => dispatch({ type: 'recall' }), [])
  const onRestart = useCallback(() => dispatch({ type: 'restart' }), [])
  const Body = view.Body

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative size-full">
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
        {/* The caption band comes first in reading order, so the act's words are read before the
            stars they name; on screen it sits below them (MKT-21). */}
        <section
          data-experience-band
          className="absolute inset-x-0 bottom-0 z-10 max-h-1/2 overflow-y-auto px-6 pt-4 pb-8 md:pb-12"
        >
          <motion.div
            key={state.act}
            initial={CAPTION_INITIAL}
            animate={CAPTION_ANIMATE}
            transition={CAPTION_TRANSITION}
            className="relative mx-auto flex max-w-measure flex-col items-start gap-3"
          >
            {/* The reading shade, local to the words: a soft edgeless dark ground no wider than its
                own blur, never a pane (UI-66), so the sky keeps moving round the band. */}
            <div
              aria-hidden
              data-experience-shade
              className="pointer-events-none absolute -inset-x-6 -inset-y-4 -z-10 rounded-3xl bg-bg/45 blur-2xl"
            />
            <Body
              caption={caption}
              headingRef={headingRef}
              content={content}
              facts={facts}
              onPickDay={onPickDay}
              onRestart={onRestart}
              onTryDemo={onTryDemo}
              onSignUp={onSignUp}
            />
          </motion.div>
        </section>
        <div className="absolute inset-0">
          <ExperienceScene
            act={state.act}
            facts={facts}
            onTouchScene={onTouchScene}
            onRecallLinked={onRecallLinked}
          />
        </div>
        {/* The in-page step back, after the stars in reading order; hidden where there is nothing to
            undo. The browser's own back leaves `/about`, since no act pushes a history entry. */}
        {state.act === 'choose' ? null : (
          <div className="absolute top-16 left-4 z-10">
            <Button
              variant="text"
              color="neutral"
              size="sm"
              onClick={() => dispatch({ type: 'back' })}
            >
              {m.landing_exp_back()}
            </Button>
          </div>
        )}
      </div>
    </MotionConfig>
  )
}
