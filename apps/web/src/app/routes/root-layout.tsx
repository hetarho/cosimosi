import { Outlet } from '@tanstack/react-router'

import { DustChromeHost } from '../../widgets/dust-chrome-host/index.ts'

// Every route draws its chrome as dust (UI-66). Where no canvas covers the viewport, the one shared
// host beside the outlet does; it steps aside on its own for the routes that bring such a canvas.
export function RootLayout() {
  return (
    <>
      <Outlet />
      <DustChromeHost />
    </>
  )
}
