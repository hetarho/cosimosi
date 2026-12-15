import { useMemo, useState } from 'react'

import { useTransport } from '@connectrpc/connect-query'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { createGetMoodColorsQueryOptions } from '@cosimosi/api-client'
import { MOODS, type Color, type Mood } from '@cosimosi/emotion'
import {
  moodColorPresetsQueryKey,
  moodColorRows,
  useMoodColorEditor,
} from '@cosimosi/emotion/react'
import { Alert, Button, Card } from '@cosimosi/ui'

import { m, moodLabel } from '../../../shared/i18n/index.ts'
import { MoodColorDialog } from './MoodColorDialog.tsx'

const SWATCH_RIM = 'border border-border' // UI-66 scope: a colour specimen, not an interactive surface; its rim keeps a dark mood legible on a dark ground

/** The thirteen colours as they stand. Choosing happens in the dialog, one feeling at a time. */
export function MoodColorsTab() {
  const transport = useTransport()
  const queryClient = useQueryClient()
  const query = useQuery({ ...createGetMoodColorsQueryOptions(transport), retry: false })
  const rows = useMemo(() => moodColorRows(query.data?.colors ?? []), [query.data?.colors])
  const editor = useMoodColorEditor(rows)
  const [editing, setEditing] = useState<Mood>()
  // What all thirteen wear right now, live: the dialog needs the other twelve to warn about a colour
  // that would be hard to tell apart from one of them, and this card is the only place that knows.
  const { colorFor } = editor
  const palette = useMemo(
    () => Object.fromEntries(MOODS.map((mood) => [mood, colorFor(mood)])) as Record<Mood, Color>,
    [colorFor],
  )

  // A failed write leaves the dialog and its draft open, where the immediate failure notice is
  // visible. The card keeps a secondary copy if the person closes the editor. A landed choice
  // contributed to the aggregate, so its cached ranking and shares are dropped before reopening.
  const save = async (mood: Mood, color: Color) => {
    if (!(await editor.choose(mood, color))) return
    setEditing(undefined)
    await queryClient.invalidateQueries({ queryKey: moodColorPresetsQueryKey(mood) })
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-base font-medium text-text">{m.palette_editor_title()}</h2>
        <p className="mt-1 text-sm text-text-muted">{m.palette_editor_body()}</p>
      </div>
      {query.isPending ? <p className="text-sm text-text-muted">{m.common_loading()}</p> : null}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {MOODS.map((mood) => (
          <li key={mood}>
            <Button
              variant="outlined"
              color="neutral"
              aria-label={m.palette_swatch_label({ mood: moodLabel(mood) })}
              disabled={query.isPending || editor.savingMood !== undefined}
              onClick={() => setEditing(mood)}
              className="w-full justify-start! text-left"
            >
              <span
                aria-hidden="true"
                className={`size-5 shrink-0 rounded-full ${SWATCH_RIM}`}
                style={{ backgroundColor: editor.colorFor(mood) }}
              />
              <span className="truncate">{moodLabel(mood)}</span>
            </Button>
          </li>
        ))}
      </ul>
      {editor.error && !editing ? <Alert variant="danger">{m.palette_save_failed()}</Alert> : null}
      {editing ? (
        // Keyed by feeling: the dialog seeds its draft from `current` once, so a different feeling
        // has to be a different instance rather than the same one handed new props.
        //
        // The whole palette is handed down, so "too close to another feeling" is raised WHILE choosing
        // instead of as a line on this card after the save landed — the moment it can still change
        // what a reader picks. This card therefore carries no near-duplicate notice of its own.
        <MoodColorDialog
          key={editing}
          mood={editing}
          current={editor.colorFor(editing)}
          otherColors={palette}
          saving={editor.savingMood !== undefined}
          saveFailed={editor.error}
          onClose={() => setEditing(undefined)}
          onSave={(color) => void save(editing, color)}
        />
      ) : null}
    </Card>
  )
}
