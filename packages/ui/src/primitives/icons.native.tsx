import Svg, { Path } from 'react-native-svg'

import { color } from '../native-styles.ts'
import {
  ICON_SIZE,
  ICON_STROKE_WIDTH,
  ICON_VIEW_BOX,
  iconGlyphs,
  type IconGlyph,
} from './icon-glyphs.ts'
import type { IconOwnProps } from './types.ts'

export { ICON_SIZE, ICON_SIZE_LG } from './icon-glyphs.ts'
export type IconProps = IconOwnProps & { color?: string }

function icon({ path, filled }: IconGlyph) {
  return function Icon({ size = ICON_SIZE, color: ink = color.text }: IconProps) {
    return (
      <Svg
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        width={size}
        height={size}
        viewBox={ICON_VIEW_BOX}
      >
        <Path
          d={path}
          fill={filled ? ink : 'none'}
          stroke={filled ? 'none' : ink}
          strokeWidth={ICON_STROKE_WIDTH}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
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
export const BackIcon = icon(iconGlyphs.back)
export const DropdownIcon = icon(iconGlyphs.dropdown)
export const AddIcon = icon(iconGlyphs.add)
export const ArrivalIcon = icon(iconGlyphs.arrival)
export const InnerSkyIcon = icon(iconGlyphs.innerSky)
export const LeaveInnerSkyIcon = icon(iconGlyphs.leaveInnerSky)
export const MoveBackIcon = icon(iconGlyphs.moveBack)
export const MoveDownIcon = icon(iconGlyphs.moveDown)
export const MoveForwardIcon = icon(iconGlyphs.moveForward)
export const MoveLeftIcon = icon(iconGlyphs.moveLeft)
export const MoveRightIcon = icon(iconGlyphs.moveRight)
export const MoveUpIcon = icon(iconGlyphs.moveUp)
export const NextStarIcon = icon(iconGlyphs.nextStar)
export const PreviousStarIcon = icon(iconGlyphs.previousStar)

// The inner sky's on-screen movement pad: the icon key `flightDirections()` returns maps to its
// product icon, so neither app restates the table (UI-57).
export const MOVE_ICONS = {
  forward: MoveForwardIcon,
  back: MoveBackIcon,
  left: MoveLeftIcon,
  right: MoveRightIcon,
  up: MoveUpIcon,
  down: MoveDownIcon,
} as const
