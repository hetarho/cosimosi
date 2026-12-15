/** What the shared dust host reads before it decides whether to be on the page. */
export interface SharedHostInputs {
  /** A canvas that covers the viewport is mounted (`dustViewportHosts`), running or parked. */
  readonly viewportHost: boolean
  /** The surface registry has a host attached or announced (`dustRegistry.provisional()`). */
  readonly registryBusy: boolean
  /** The shared host is on the page already, so the registry's host may be the shared one. */
  readonly showing: boolean
}

/**
 * One host per document (UI-67): the shared host steps aside for any viewport canvas, and comes on
 * only where the registry has no host and none on its way. Once on, the registry's host is its own,
 * so from then on only a viewport canvas takes the page back.
 */
export function sharedHostShows({
  viewportHost,
  registryBusy,
  showing,
}: SharedHostInputs): boolean {
  if (viewportHost) return false
  return showing || !registryBusy
}
