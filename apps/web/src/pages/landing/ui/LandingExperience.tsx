import { useEffect, useMemo, useRef, useState } from 'react'
import { MotionConfig, motion } from 'motion/react'

import { Button, useReducedMotion } from '@cosimosi/ui'

import { m, useActiveLocale } from '../../../shared/i18n/index.ts'
import { experienceContent } from '../config/experience-content.ts'
import { CAPTION_MOTION } from '../lib/step-motion.ts'
import {
  EXPERIENCE_ACTS,
  INITIAL_EXPERIENCE_STATE,
  backExperience,
  experienceFacts,
  pickDay,
  recallLinked,
  restartExperience,
  touchScene,
  type ExperienceActId,
  type ExperienceFacts,
} from '../model/experience.ts'
import { ExperienceScene } from './ExperienceScene.tsx'
import { LandingTextLink } from './LandingTextLink.tsx'

export interface LandingExperienceProps {
  readonly onTryDemo: () => void
  readonly onSignUp: () => void
}

interface ActView {
  readonly title: (facts: ExperienceFacts) => string
  readonly explanation: () => string
  readonly next: (() => string) | null
}

// An explicit reading path through one diary. Looking at another example or inspecting another
// star changes the illustration and its excerpt, never the subject of the explanation.
const ACT_VIEWS: Readonly<Record<ExperienceActId, ActView>> = {
  choose: {
    title: () => m.landing_exp_choose_title(),
    explanation: () => m.landing_exp_choose_body(),
    next: () => m.landing_exp_choose_cue(),
  },
  born: {
    title: () => m.landing_exp_born_title(),
    explanation: () => m.landing_exp_born_body(),
    next: () => m.landing_exp_born_cue(),
  },
  linked: {
    title: (facts) => m.landing_exp_linked_title({ neuron: facts.linked?.neuron.label ?? '' }),
    explanation: () => m.landing_exp_linked_body(),
    next: () => m.landing_exp_linked_cue(),
  },
  recalled: {
    title: () => m.landing_exp_recalled_title(),
    explanation: () => m.landing_exp_recalled_body(),
    next: null,
  },
}

function Invitation({ onTryDemo, onSignUp }: LandingExperienceProps) {
  return (
    <>
      <p className="text-balance break-keep">{m.landing_exp_definition()}</p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button color="primary" variant="outlined" onClick={onTryDemo}>
          {m.landing_cta_demo()}
        </Button>
        <Button color="primary" dust={{ emphasis: 'accent' }} onClick={onSignUp}>
          {m.landing_cta_signup()}
        </Button>
      </div>
      <p className="text-sm leading-6 text-balance break-keep text-text-muted">
        {m.landing_exp_research()}{' '}
        <LandingTextLink href="/blog/">{m.landing_exp_research_link()}</LandingTextLink>
      </p>
    </>
  )
}

export function LandingExperience({ onTryDemo, onSignUp }: LandingExperienceProps) {
  const locale = useActiveLocale()
  const content = useMemo(() => experienceContent(locale), [locale])
  const [state, setState] = useState(INITIAL_EXPERIENCE_STATE)
  const [example, setExample] = useState(0)
  const [scene, setScene] = useState(0)
  const day = content.days[example]
  const facts = useMemo(() => experienceFacts(content, state), [content, state])
  const view = ACT_VIEWS[state.act]
  const caption = view.title(facts)
  const reduced = useReducedMotion()

  const headingRef = useRef<HTMLHeadingElement | null>(null)
  const shownAct = useRef(state.act)
  const [announcement, setAnnouncement] = useState('')
  useEffect(() => {
    if (shownAct.current === state.act) return
    shownAct.current = state.act
    headingRef.current?.focus({ preventScroll: true })
    setAnnouncement(caption)
  }, [state.act, caption])

  const advance = () => {
    switch (state.act) {
      case 'choose':
        return setState(pickDay(state, example))
      case 'born':
        return setState(touchScene(state, scene))
      case 'linked':
        return setState(recallLinked(state))
      case 'recalled':
        return
    }
  }

  const excerpt = () => {
    if (state.act === 'choose') {
      return { label: m.landing_exp_example({ name: day.label }), text: day.diaryText }
    }
    if (facts.linked === null)
      return { label: day.scenes[scene].name, text: day.scenes[scene].text }
    const index = facts.linked.earlierIndex
    const { name, currentText } = facts.memories[index]
    return state.act === 'linked'
      ? { label: m.landing_exp_faded({ name }), text: facts.earlierTexts[index] }
      : { label: m.landing_exp_returned({ name }), text: currentText }
  }
  const passage = excerpt()

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative size-full">
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
        {/* The opening is readable before any input. On a short screen only this reading area
            can scroll. Remounting it at each step starts at the heading even after a long quote. */}
        <section
          key={state.act}
          data-experience-band={state.act}
          className="absolute inset-x-0 bottom-0 z-10 flex flex-col overflow-y-auto px-5 pb-5 md:px-8"
        >
          <motion.div
            initial={reduced ? false : CAPTION_MOTION.initial}
            animate={CAPTION_MOTION.animate}
            transition={CAPTION_MOTION.transition}
            className="relative isolate mx-auto flex w-full max-w-measure flex-col items-center gap-3 text-center md:gap-4"
          >
            <div
              aria-hidden
              data-experience-shade
              className="pointer-events-none absolute -inset-x-4 -inset-y-4 -z-10 rounded-3xl bg-bg/60 blur-2xl"
            />
            <span className="text-sm font-medium tracking-widest text-text-muted tabular-nums">
              {m.landing_exp_progress({
                current: EXPERIENCE_ACTS.indexOf(state.act) + 1,
                total: EXPERIENCE_ACTS.length,
              })}
            </span>
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="text-2xl font-semibold tracking-tight text-balance break-keep text-text focus:outline-hidden md:text-4xl"
            >
              {caption}
            </h1>
            <p className="leading-relaxed text-balance break-keep text-text md:text-lg">
              {view.explanation()}
            </p>
            <figure className="flex w-full max-w-xl flex-col items-center gap-1 py-1 md:py-3">
              <figcaption className="flex flex-wrap items-center justify-center gap-x-2 text-sm font-medium text-text-muted">
                {passage.label}
                {state.act === 'choose' ? (
                  <Button
                    variant="text"
                    size="sm"
                    color="neutral"
                    onClick={() => {
                      setExample((example + 1) % content.days.length)
                      setScene(0)
                    }}
                  >
                    {m.landing_exp_days_label()}
                  </Button>
                ) : null}
              </figcaption>
              <blockquote className="leading-relaxed text-balance break-keep text-text-muted">
                {passage.text}
              </blockquote>
            </figure>
            {view.next ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                {state.act !== 'choose' ? (
                  <Button
                    variant="text"
                    size="sm"
                    color="neutral"
                    onClick={() => setState(backExperience(state))}
                  >
                    {m.landing_exp_back()}
                  </Button>
                ) : null}
                <Button variant="outlined" color="primary" onClick={advance}>
                  {view.next()}
                </Button>
              </div>
            ) : (
              <>
                <Invitation onTryDemo={onTryDemo} onSignUp={onSignUp} />
                <div className="flex items-center gap-2">
                  <Button
                    variant="text"
                    size="sm"
                    color="neutral"
                    onClick={() => setState(backExperience(state))}
                  >
                    {m.landing_exp_back()}
                  </Button>
                  <Button
                    variant="text"
                    size="sm"
                    color="neutral"
                    onClick={() => {
                      setState(restartExperience())
                      setExample(0)
                      setScene(0)
                    }}
                  >
                    {m.landing_exp_restart()}
                  </Button>
                </div>
              </>
            )}
          </motion.div>
        </section>
        <div className="absolute inset-0">
          <ExperienceScene
            act={state.act}
            facts={facts}
            selectedScene={scene}
            onSelectScene={setScene}
            onRecallLinked={advance}
          />
        </div>
      </div>
    </MotionConfig>
  )
}
