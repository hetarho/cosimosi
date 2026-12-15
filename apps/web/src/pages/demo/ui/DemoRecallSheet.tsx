import type { EpisodicMemory } from '@cosimosi/memory'
import { Button, Dialog, ObscuredText, TextArea } from '@cosimosi/ui'
import { currentDecaySpans } from '@cosimosi/universe'
import { starChannels } from '@cosimosi/universe/scene'
import { StarPreview } from '@cosimosi/universe-render'

import { SequenceAnchor } from '../../../features/highlight-next-control/index.ts'
import { m } from '../../../shared/i18n/index.ts'
import type { DemoAnchor } from '../model/anchors.ts'

export interface DemoRecallSheetProps {
  readonly open: boolean
  readonly memory: EpisodicMemory | null
  /** The read-time "now" the faded words are resolved at — the demo clock. */
  readonly universeTime: string
  /** The reading this memory comes back as, prepared by the fixture ([Z5]); `null` when the set
   *  authored none, which is the honest "it came back unchanged" case. */
  readonly reconsolidatedText: string | null
  /** Set once the recall has been applied — the surface switches to what came back. */
  readonly done: boolean
  readonly before?: EpisodicMemory | null
  readonly bodyShape?: string | null
  readonly onConfirm: () => void
  readonly onClose: () => void
}

// pages/demo ui: 회고하기, in the product's own shapes — the read-only twin of `widgets/recall-flow`
// ([R1]). The shipped flow carries a sync-consent modal, an operation-id'd call, a fenced in-flight
// state and a cost quote for paid restoration, none of which is reachable from here and none of
// which [Z2] / [Z8] would let render if it were. What the twin keeps is the walk: the faded words as
// they are now, the invitation to write them back, the confirm, then what the memory reads as
// afterwards.
//
// The rewrite field is READ-ONLY and already filled, the way the writing sheet's fields are: the
// demo's re-readings are precomputed ([Z5]), so the honest presentation is a prepared sentence the
// visitor sends back rather than a box whose contents would be quietly discarded. No cost line, no
// consent step, no spinner — nothing here can fail, and there is no price to show.
export function DemoRecallSheet({
  open,
  memory,
  universeTime,
  reconsolidatedText,
  done,
  before,
  bodyShape,
  onConfirm,
  onClose,
}: DemoRecallSheetProps) {
  // Only the missing memory unmounts this. `open` rides through to the Dialog, so the surface can go
  // DOWN and come back up the way it came in — which is what a beat whose payoff plays on the canvas
  // behind it needs: the sheet gets out of the way, the change is watched, the result comes back.
  if (!memory) return null

  // A memory the set authored no re-reading for comes back as it went in — so the sentence the
  // visitor sends back IS the current one, and the result says "clearer again, unchanged".
  const rewrite = reconsolidatedText ?? memory.currentText

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={m.recall_flow_title()}
      closeLabel={m.common_dismiss()}
      footer={
        <div className="flex justify-end">
          {done ? (
            <SequenceAnchor id={'recall-dismiss-action' satisfies DemoAnchor}>
              <Button color="neutral" onClick={onClose}>
                {m.common_dismiss()}
              </Button>
            </SequenceAnchor>
          ) : (
            <SequenceAnchor id={'recall-confirm-action' satisfies DemoAnchor}>
              <Button color="primary" dust={{ emphasis: 'accent' }} onClick={onConfirm}>
                {m.recall_confirm()}
              </Button>
            </SequenceAnchor>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {done ? (
          <>
            {before ? (
              <div data-demo-recall-comparison="" className="grid grid-cols-2 gap-3">
                {[
                  { label: m.demo_recall_before(), memory: before },
                  { label: m.demo_recall_after(), memory },
                ].map((item) => {
                  const channels = starChannels(item.memory, universeTime)
                  return (
                    <section key={item.label} className="flex flex-col gap-2">
                      <h3 className="text-sm font-semibold text-text">{item.label}</h3>
                      <div
                        className="h-28 overflow-hidden rounded-xl border border-border"
                        aria-hidden
                      >
                        <StarPreview
                          memory={item.memory}
                          universeTime={universeTime}
                          shape={bodyShape ?? undefined}
                          reducedMotion
                        />
                      </div>
                      <p className="text-xs text-text-muted">
                        {m.star_meta_brightness()}{' '}
                        <span className="tabular-nums text-text">
                          {Math.round(channels.brightness * 100)}%
                        </span>
                      </p>
                    </section>
                  )
                })}
              </div>
            ) : null}
            {reconsolidatedText ? (
              <div className="flex flex-col gap-2">
                <p className="text-sm text-text-muted">{m.recall_result_reconsolidated()}</p>
                <p className="text-sm leading-relaxed whitespace-pre-wrap text-text">
                  {reconsolidatedText}
                </p>
              </div>
            ) : (
              <p className="text-sm leading-relaxed text-text-muted">
                {m.recall_result_reinforced()}
              </p>
            )}
          </>
        ) : (
          <>
            {/* The same free read the panel shows: what the words are now, smeared where the
                forgetting took them. The original diary is never shown here ([I8]). */}
            <ObscuredText
              className="whitespace-pre-line"
              spans={currentDecaySpans(memory, universeTime).map((span) => ({
                text: span.text,
                obscured: span.lost,
              }))}
            />
            {/* The demo's own instruction, not the product prompt: that one also says recalling is
                free, and naming a price by its absence is still a price on a page that has none
                (DEMO-8). */}
            <p className="text-sm leading-relaxed text-text-muted">
              {m.demo_recall_rewrite_prompt()}
            </p>
            <TextArea
              label={m.recall_rewrite_label()}
              value={rewrite}
              rows={5}
              readOnly
              onChange={() => undefined}
            />
            <p className="text-sm text-text-subtle">{m.demo_recall_prepared_note()}</p>
          </>
        )}
      </div>
    </Dialog>
  )
}
