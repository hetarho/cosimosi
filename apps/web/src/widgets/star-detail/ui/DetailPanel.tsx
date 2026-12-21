import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react'
import type { ActorRefFrom } from 'xstate'

import { Button, Dialog, IconButton, Menu, StarActionsIcon, cx } from '@cosimosi/ui'
import { useWornOrnaments } from '@cosimosi/store/react'
import {
  currentDecaySpans,
  resolveSelection,
  starDetailMachine,
  useEpisodicMemoryStore,
  useInnerSkyTargetStore,
  useRecallTargetStore,
  useNeuronStore,
  useUniverseClockStore,
  type StarDetailPhase,
} from '@cosimosi/universe'
import { parseGistNodeId, type universeNavigationMachine } from '@cosimosi/universe/scene'
import { useDiaryMemoryNavigation } from '@cosimosi/universe/react'
import { StarPreviewActivity } from '@cosimosi/universe-render'

import { useMachine, useSelector } from '@cosimosi/state-machine/react'
import { CurrentMemoryText } from '../../../entities/episodic-memory/index.ts'
import { ProvenanceList } from '../../../entities/episodic-memory/index.ts'
import { StarMeta } from './StarMeta.tsx'
import { useProvenanceQuery } from '@cosimosi/memory/react'
import { m } from '../../../shared/i18n/index.ts'
import { GistViewSheet } from './GistViewSheet.tsx'

const FOOT_RULE = 'border-t border-border pt-5' // UI-66 exception: a hairline separator, not a surface edge

type NavigationActorRef = ActorRefFrom<typeof universeNavigationMachine>

/** What the panel shows for one selection: its own accessible name and its body. */
interface DetailView {
  readonly title: string
  readonly body: ReactNode
}

// widgets/star-detail ([D1]): the read-only surface that opens over the running canvas when a node
// is selected — it never remounts the renderer (A1) and imports no three/visual entity (§3.4).
// It reads the selected id from the canvas navigation machine (the single selection owner, §3.2)
// and owns only its own view phase (starDetailMachine). It composes the entity readings + every
// hand-off; it performs no recall, spend, or navigation itself (A5/A6/A8). The host is the shared
// `Dialog`, which is a centred modal on a wide screen and a bottom sheet on a narrow one.
//
// One action stands in the open and the rest are gathered behind a control on the star's own frame.
// 회고하기 is what a diarist comes here to do; 변천사 · 원본 일기 · 놓아주기 · 이 일기 지우기 are
// things they occasionally decide to do, and five buttons in a row make the panel read as a control
// surface rather than as a star.
export function DetailPanel({
  navigationActorRef,
  onRecallRequested,
  onOpenDiary,
  onDeleteSourceDiary,
  onLetGo,
}: {
  navigationActorRef: NavigationActorRef
  /** Episodic-only: opens the recall flow for this memory (owned downstream); no recall here. */
  onRecallRequested: (episodicMemoryId: string) => void
  /** Emits the origin-diary navigation intent for this memory (the reader is owned downstream). */
  onOpenDiary: (episodicMemoryId: string) => void
  /** Emits the full-delete intent for this star's source diary — the deletion flow (owned
   *  downstream) affects ALL stars born from that diary, not only the selected one. */
  onDeleteSourceDiary: (episodicMemoryId: string) => void
  /** Emits the letting-go intent for this memory (the deletion flow is owned downstream). */
  onLetGo: (episodicMemoryId: string) => void
}) {
  const diaryNavigation = useDiaryMemoryNavigation(navigationActorRef)
  const clearDiaryNavigation = diaryNavigation.clear
  const selectedNodeId = useSelector(
    navigationActorRef,
    (snapshot) => snapshot.context.selectedNodeId,
  )
  const episodicById = useEpisodicMemoryStore((state) => state.byId)
  const neuronById = useNeuronStore((state) => state.byId)
  const universeTime = useUniverseClockStore((state) => state.currentUniverseTime)
  // Resolved at the WIDGET, not inside the entity readings: they stay provider-free,
  // and the panel's star wears exactly what the sky behind it wears ([P4]).
  const worn = useWornOrnaments()

  const selection = useMemo(
    () =>
      resolveSelection(selectedNodeId, { episodicById, neuronById, resolveGist: parseGistNodeId }),
    [selectedNodeId, episodicById, neuronById],
  )
  const [snapshot, send] = useMachine(starDetailMachine)
  const phase = snapshot.value as StarDetailPhase

  const kind = selection.kind
  // Drive the panel phase off the selection identity: a gist body shows the paid gist-view
  // sheet (below) rather than this meta panel, so the meta phase closes; an episodic/neuron
  // selection opens (re-entering meta so a re-select drops a stale provenance view), and
  // no/empty selection closes. Keyed on the id + kind so a store refresh does not reset it.
  useEffect(() => {
    if (kind === 'gist') {
      send({ type: 'CLOSE' })
    } else if (kind === 'episodic' || kind === 'neuron') {
      send({ type: 'OPEN' })
    } else {
      send({ type: 'CLOSE' })
    }
  }, [selectedNodeId, kind, send])

  const clearSelection = useCallback(() => {
    clearDiaryNavigation()
    navigationActorRef.send({ type: 'CLEAR_SELECTION' })
  }, [navigationActorRef, clearDiaryNavigation])

  // The lost run the panel is about to draw decides the restoration offer: one computation serves
  // the text and the menu, so the offer never disagrees with what the diarist can see (RECALL-23).
  const decaySpans = useMemo(
    () => (selection.kind === 'episodic' ? currentDecaySpans(selection.memory, universeTime) : []),
    [selection, universeTime],
  )
  const hasLostRun = decaySpans.some((span) => span.lost)

  // The gist action is free navigation: close the panel, then name the memory whose gist star the
  // inner sky should select. The paid gist view keeps its own confirmation (RECALL-31).
  const openGist = useCallback(
    (memoryId: string) => {
      send({ type: 'OPEN_GIST' })
      clearSelection()
      useInnerSkyTargetStore.getState().request(memoryId)
    },
    [send, clearSelection],
  )

  const episodicId = selection.kind === 'episodic' ? selection.memory.id : null
  const provenance = useProvenanceQuery(episodicId, phase === 'provenance')

  // Held one animation past the close, because the host stays on screen for the length of its exit.
  // What is held is the VIEW ITSELF, not the selection it was built from: the selection is already
  // gone by then, and re-deriving a body from a cleared one would empty the panel mid-slide.
  // Re-rendering the same elements keeps their own state and issues no new read. This lives ABOVE
  // the gist branch below, because a hook cannot sit behind an early return.
  const open = phase !== 'closed' && selection.kind !== 'none'
  const heldView = useRef<DetailView | null>(null)

  // A gist body opens the priced gist-view over the canvas (A5); closing clears the canvas
  // selection so re-selecting the same body reopens it.
  if (selection.kind === 'gist') {
    return <GistViewSheet episodicMemoryId={selection.episodicMemoryId} onClose={clearSelection} />
  }

  const view: DetailView | null = open
    ? {
        // The star's own name is the surface's name — a heading that says which star this is beats a
        // generic one the user has to look past.
        title: selection.kind === 'episodic' ? selection.memory.name : m.star_detail_title_neuron(),
        body: (
          <>
            {/* Hidden, not unmounted, behind the provenance view: the star preview keeps its
                renderer for the panel's whole life and only parks while another phase is shown. */}
            <div className={cx('flex flex-col gap-5', phase !== 'meta' && 'hidden')}>
              {diaryNavigation.active ? (
                <nav
                  aria-label={m.diary_memory_navigation_label()}
                  className="flex items-center justify-between gap-2"
                >
                  <Button
                    variant="text"
                    color="neutral"
                    size="sm"
                    disabled={!diaryNavigation.hasPrevious}
                    onClick={diaryNavigation.previous}
                  >
                    {m.diary_memory_previous()}
                  </Button>
                  <span aria-live="polite" className="text-xs tabular-nums text-text-muted">
                    {m.diary_memory_position({
                      current: diaryNavigation.position,
                      total: diaryNavigation.total,
                    })}
                  </span>
                  <Button
                    variant="text"
                    color="neutral"
                    size="sm"
                    disabled={!diaryNavigation.hasNext}
                    onClick={diaryNavigation.next}
                  >
                    {m.diary_memory_next()}
                  </Button>
                </nav>
              ) : null}
              <StarPreviewActivity active={phase === 'meta'}>
                <StarMeta
                  selection={selection}
                  universeTime={universeTime}
                  shape={worn.STAR_SHADER}
                  onOpenGist={
                    selection.kind === 'episodic' ? () => openGist(selection.memory.id) : undefined
                  }
                  previewAction={
                    selection.kind === 'episodic' ? (
                      // No tooltip: the control carries its name in `label`, and UI-57
                      // makes a tip mandatory for an icon in a DENSE TOOLBAR — this is one control on
                      // a picture, and the list it opens says each thing in words the moment it does.
                      <Menu
                        ariaLabel={m.star_detail_actions_label()}
                        side="bottom"
                        align="end"
                        trigger={
                          <IconButton
                            variant="text"
                            color="neutral"
                            size="sm"
                            className="rounded-full"
                            label={m.star_detail_actions_label()}
                            icon={<StarActionsIcon />}
                          />
                        }
                        items={[
                          {
                            value: 'provenance',
                            label: m.star_detail_provenance(),
                            onSelect: () => send({ type: 'SHOW_PROVENANCE' }),
                          },
                          ...(hasLostRun
                            ? [
                                {
                                  value: 'restore-text',
                                  label: m.memory_restore_title(),
                                  onSelect: () => {
                                    send({ type: 'RESTORE_TEXT' })
                                    useRecallTargetStore
                                      .getState()
                                      .request(selection.memory.id, 'restore')
                                  },
                                },
                              ]
                            : []),
                          {
                            value: 'diary',
                            label: m.star_detail_open_diary(),
                            onSelect: () => onOpenDiary(selection.memory.id),
                          },
                          {
                            value: 'letgo',
                            label: m.star_detail_letgo(),
                            onSelect: () => onLetGo(selection.memory.id),
                          },
                          {
                            value: 'delete-source',
                            label: m.star_detail_delete_source(),
                            tone: 'danger',
                            onSelect: () => onDeleteSourceDiary(selection.memory.id),
                          },
                        ]}
                      />
                    ) : undefined
                  }
                />
              </StarPreviewActivity>
              {selection.kind === 'episodic' && (
                <>
                  <CurrentMemoryText spans={decaySpans} />
                  <div className={`flex justify-end ${FOOT_RULE}`}>
                    <Button
                      color="primary"
                      size="md"
                      onClick={() => onRecallRequested(selection.memory.id)}
                    >
                      {m.star_detail_recall()}
                    </Button>
                  </div>
                </>
              )}
            </div>

            {phase === 'provenance' && (
              <div className="flex flex-col gap-4">
                <Button color="neutral" size="sm" onClick={() => send({ type: 'BACK' })}>
                  {m.star_detail_back()}
                </Button>
                <ProvenanceList
                  entries={provenance.entries}
                  status={provenance.status}
                  onRetry={provenance.retry}
                />
              </div>
            )}
          </>
        ),
      }
    : null
  if (view) heldView.current = view
  const shown = view ?? heldView.current
  if (!shown) return null

  return (
    <Dialog
      open={open}
      onClose={clearSelection}
      title={shown.title}
      closeLabel={m.common_dismiss()}
    >
      {shown.body}
    </Dialog>
  )
}
