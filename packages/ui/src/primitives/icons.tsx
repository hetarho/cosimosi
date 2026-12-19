import {
  ICON_SIZE,
  ICON_STROKE_WIDTH,
  ICON_VIEW_BOX,
  iconGlyphs,
  type IconGlyph,
} from './icon-glyphs.ts'
import type { IconOwnProps } from './types.ts'

export { ICON_SIZE, ICON_SIZE_LG } from './icon-glyphs.ts'
export type IconProps = IconOwnProps & { className?: string }

function icon({ path, filled }: IconGlyph) {
  return function Icon({ size = ICON_SIZE, rotate, className }: IconProps) {
    return (
      <svg
        aria-hidden="true"
        focusable="false"
        className={className}
        width={size}
        height={size}
        viewBox={ICON_VIEW_BOX}
      >
        <path
          d={path}
          transform={rotate ? `rotate(${rotate} 12 12)` : undefined}
          fill={filled ? 'currentColor' : 'none'}
          stroke={filled ? 'none' : 'currentColor'}
          strokeWidth={ICON_STROKE_WIDTH}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )
  }
}

export const TwinkleSmallIcon = icon(iconGlyphs.twinkleSmall)
export const TwinkleGeneralIcon = icon(iconGlyphs.twinkleGeneral)
export const SettingsIcon = icon(iconGlyphs.settings)
export const DecorateIcon = icon(iconGlyphs.decorate)
export const DiaryIcon = icon(iconGlyphs.diary)
export const NoticeIcon = icon(iconGlyphs.notice)
export const ResetIcon = icon(iconGlyphs.reset)
export const DeleteIcon = icon(iconGlyphs.delete)
export const PinnedViewIcon = icon(iconGlyphs.pinnedView)
export const FreeViewIcon = icon(iconGlyphs.freeView)
export const StarActionsIcon = icon(iconGlyphs.settings)
export const NewestFirstIcon = icon(iconGlyphs.newestFirst)
export const OldestFirstIcon = icon(iconGlyphs.oldestFirst)
export const GalaxyIcon = icon(iconGlyphs.galaxy)
export const SpiralIcon = icon(iconGlyphs.spiral)
export const AltitudeIcon = icon(iconGlyphs.altitude)
export const BackIcon = icon(iconGlyphs.back)
export const DropdownIcon = icon(iconGlyphs.dropdown)
export const AddIcon = icon(iconGlyphs.add)
