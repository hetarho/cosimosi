import { SpendKind } from '@cosimosi/api-client'

// The pending spend a cost display is asked to price ([G4]): only *what action on which
// target* — a recall or gist-view of one episodic memory (episodicMemoryId), or the
// read of one diary's original body (diaryId, DIARY-29). The price, coverage, and shortfall are the
// server quote's; this carries no figure of its own (CC3 — the FE never prices).
export interface PendingSpend {
  readonly kind: SpendKind
  readonly episodicMemoryId?: string
  readonly diaryId?: string
}

// A recall of one memory, priced by its decay depth (deeper decay → costlier, [G4][F4]).
export function recallSpend(episodicMemoryId: string): PendingSpend {
  return { kind: SpendKind.RECALL, episodicMemoryId }
}

// A gist-view quote names the memory alone. The depth it is priced at is the memory's own current
// stage, derived server-side by the same rule the subsequent ViewSemantic read charges from — so
// the quote a user is shown and the price they pay cannot name different rungs.
export function gistViewSpend(episodicMemoryId: string): PendingSpend {
  return { kind: SpendKind.GIST_VIEW, episodicMemoryId }
}

// A read of one diary's original body. The server holds the price, a flat one per read (DIARY-29).
export function diaryViewSpend(diaryId: string): PendingSpend {
  return { kind: SpendKind.DIARY_VIEW, diaryId }
}

export function restoreMemoryTextSpend(episodicMemoryId: string): PendingSpend {
  return { kind: SpendKind.RESTORE_MEMORY_TEXT, episodicMemoryId }
}

// Hosts supply their locale seam; action-to-label selection stays shared across platforms.
export function spendCostLabel(
  kind: SpendKind,
  copy: {
    memory_restore_cost_label(): string
    twinkle_cost_gist_label(): string
    diary_reader_read_cost_label(): string
    twinkle_cost_recall_label(): string
  },
): string {
  if (kind === SpendKind.RESTORE_MEMORY_TEXT) return copy.memory_restore_cost_label()
  if (kind === SpendKind.GIST_VIEW) return copy.twinkle_cost_gist_label()
  if (kind === SpendKind.DIARY_VIEW) return copy.diary_reader_read_cost_label()
  return copy.twinkle_cost_recall_label()
}
