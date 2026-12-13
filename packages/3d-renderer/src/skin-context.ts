import { createContext, use } from 'react'
import { UNIVERSE_SKINS, type SkinKey, type UniverseSkin } from './assets/skins/presets.ts'

// `resolveActiveSkin` is owned by the skins; the skin seam keeps exporting it for its consumers.
export { resolveActiveSkin } from './assets/skins/presets.ts'

export interface SkinContextValue {
  readonly skin: UniverseSkin
  readonly skinKey: SkinKey
  readonly setSkinKey: (key: SkinKey) => void
}

export const SkinContext = createContext<SkinContextValue | null>(null)

export function skinValue(skinKey: SkinKey, setSkinKey: (key: SkinKey) => void): SkinContextValue {
  return { skin: UNIVERSE_SKINS[skinKey], skinKey, setSkinKey }
}

export function useSkin(): SkinContextValue {
  const ctx = use(SkinContext)
  if (ctx === null) throw new Error('useSkin must be used within <SkinProvider>')
  return ctx
}
