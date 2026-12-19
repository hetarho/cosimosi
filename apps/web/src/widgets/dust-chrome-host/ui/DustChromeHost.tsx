import { useState, useSyncExternalStore } from 'react'

import { VALUES } from '@cosimosi/config'
import { DustChromeLayer, UniverseCanvas, dustViewportHosts } from '@cosimosi/3d-renderer'
import { ObservedErrorBoundary } from '@cosimosi/observability/react'
import { dustRegistry, useDustHostAnnouncement, useReducedMotion } from '@cosimosi/ui'

import { useDocumentVisible } from '../../../shared/lib/document-visibility.ts'
import { canDrawDust } from '../lib/canvas-support.ts'
import { sharedHostShows } from '../model/host-choice.ts'

const registryBusy = () => dustRegistry.provisional() === 'canvas'
// A prerender has no canvas to offer.
const busyOnServer = () => true

const DPR: [number, number] = [1, VALUES.rendering.maxPixelRatio]

export interface DustChromeHostProps {
  /** Whether a renderer backend exists; injected by tests, which have none. */
  readonly canDraw?: () => boolean
}

/**
 * The page's dust where no canvas covers the viewport (UI-67): account, archive and admin pages
 * stand on an opaque ground and opaque sections, so a canvas behind them would be hidden. This one
 * is fixed over the viewport above the content, takes no pointer, clears to transparent and draws
 * the points alone; each surface's face stays its own CSS `depth`, and the dim behind a dialog is
 * the DOM scrim. Mounted once, from the root layout.
 *
 * It stays off while a viewport canvas is mounted or a host is on its way, so one host draws a
 * document's chrome. A hidden tab parks it, a lost device or a browser with no WebGPU and no WebGL2
 * leaves every surface its CSS form, and unmounting it takes the canvas's device with it.
 */
export function DustChromeHost({ canDraw = canDrawDust }: DustChromeHostProps) {
  const viewportHost = useSyncExternalStore(
    dustViewportHosts.subscribe,
    dustViewportHosts.present,
    busyOnServer,
  )
  const busy = useSyncExternalStore(dustRegistry.subscribe, registryBusy, busyOnServer)
  const [supported] = useState(canDraw)
  const [showing, setShowing] = useState(false)
  const show = supported && sharedHostShows({ viewportHost, registryBusy: busy, showing })
  if (show !== showing) setShowing(show)
  return show ? <SharedDustCanvas /> : null
}

function SharedDustCanvas() {
  const visible = useDocumentVisible()
  const reducedMotion = useReducedMotion()
  // Surfaces that mount before the renderer is up wait for it rather than painting whole first.
  useDustHostAnnouncement(visible)
  return (
    <div
      aria-hidden
      inert
      data-dust-host="shared"
      // Above a dialog so its rim is drawn over its face, below toasts and the guide (UI-50).
      // R3F sets pointer-events:auto inline on its wrapper. Keep the whole decoration click-through.
      className="pointer-events-none fixed inset-0 z-[calc(var(--z-modal)_+_1)] **:pointer-events-none!"
    >
      <ObservedErrorBoundary fallback={null}>
        <UniverseCanvas transparent active={visible} dpr={DPR}>
          <DustChromeLayer source={dustRegistry} reducedMotion={reducedMotion} pointsOnly />
        </UniverseCanvas>
      </ObservedErrorBoundary>
    </div>
  )
}
