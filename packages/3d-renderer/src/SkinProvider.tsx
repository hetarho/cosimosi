import { useMemo, useState, type ReactNode } from 'react'
import { SkinContext, skinValue } from './skin-context.ts'
import type { SkinKey } from './assets/skins/presets.ts'

// The skin seam. `defaultSkin` is the initial skin; the build-time active skin is
// `RENDERING.activeSkin` in tuning.ts, resolved by resolveActiveSkin (assets/skins/presets.ts,
// re-exported by skin-context.ts). setSkinKey is exposed so a future end-user runtime
// switcher ([P4]) drives it without any consumer change.
export function SkinProvider({
  children,
  defaultSkin = 'emotion',
}: {
  children: ReactNode
  defaultSkin?: SkinKey
}) {
  const [skinKey, setSkinKey] = useState<SkinKey>(defaultSkin)
  const value = useMemo(() => skinValue(skinKey, setSkinKey), [skinKey])
  return <SkinContext value={value}>{children}</SkinContext>
}
