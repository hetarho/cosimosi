/** A listed model's option label: its id, with the vendor's display name when it adds something. */
export function modelOptionLabel(entry: { id: string; displayName: string }): string {
  return entry.displayName !== '' && entry.displayName !== entry.id
    ? `${entry.id} — ${entry.displayName}`
    : entry.id
}
