import { Dialog } from '@cosimosi/ui'
import {
  currentDecaySpans,
  useEpisodicMemoryStore,
  useUniverseClockStore,
} from '@cosimosi/universe'
import { CurrentMemoryText } from '../../../entities/episodic-memory/index.ts'
import { m } from '../../../shared/i18n/index.ts'

// A tap views the same current passage as the star panel. Reading here never
// requests a reconstruction, a restored original or a paid semantic read.
export function MemoryReading({
  episodicMemoryId,
  onClose,
}: {
  episodicMemoryId: string
  onClose: () => void
}) {
  const memory = useEpisodicMemoryStore((state) => state.byId[episodicMemoryId])
  const now = useUniverseClockStore((state) => state.currentUniverseTime)
  if (!memory) return null
  return (
    <Dialog open title={memory.name} onClose={onClose} closeLabel={m.common_dismiss()}>
      <CurrentMemoryText spans={currentDecaySpans(memory, now)} />
    </Dialog>
  )
}
