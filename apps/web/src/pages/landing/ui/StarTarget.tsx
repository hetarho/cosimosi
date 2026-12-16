import type { CSSProperties } from 'react'

import { percent, type StagedSlot } from './sky-stage.ts'

import './sky-stage.css'

// The same affordance above the WebGPU star and the poster. The label is part of the button,
// so targeting the name is just as good as hitting the core. Only the light responds to hover.
interface StarTargetProps {
  readonly slot: StagedSlot
  readonly origin?: StagedSlot
  readonly recalled?: boolean
  readonly color: string
  readonly name: string
  readonly detail?: string
  readonly description?: string
  readonly onPress?: () => void
  readonly selected?: boolean
}

export function StarTarget({
  slot,
  origin,
  recalled,
  color,
  name,
  detail,
  description,
  onPress,
  selected,
}: StarTargetProps) {
  const light = {
    color,
    '--travel-x': `${(origin ?? slot).at[0] - slot.at[0]}vw`,
    '--travel-y': `${(origin ?? slot).at[1] - slot.at[1]}dvh`,
  } as CSSProperties
  const body = (
    <>
      <span aria-hidden className="sky-light" style={light}>
        <svg viewBox="-40 -40 80 80" fill="currentColor" className="sky-spark">
          <g className="sky-satellites">
            <circle cx="-28" cy="-13" r="1.2" />
            <circle cx="17" cy="22" r="0.9" />
            <circle cx="29" cy="-10" r="0.7" />
            <circle cx="-21" cy="19" r="0.8" />
            <path d="M20 -27 Q20 -20 26 -20 Q20 -20 20 -13 Q20 -20 14 -20 Q20 -20 20 -27" />
          </g>
          <path d="M0 -34 Q2 -3 28 0 Q2 3 0 34 Q-2 3 -28 0 Q-2 -3 0 -34" />
          <path
            fill="var(--color-specular)"
            d="M0 -24 Q2 -2 20 0 Q2 2 0 24 Q-2 2 -20 0 Q-2 -2 0 -24"
          />
          <circle fill="var(--color-specular)" r="3.5" />
        </svg>
      </span>
      <span className="sky-name">
        {name}
        {detail ? (
          <span className="block text-sm font-normal text-text-muted">{detail}</span>
        ) : null}
      </span>
    </>
  )
  if (!onPress) {
    return (
      <div data-recalled={recalled} className="sky-target" style={percent(slot)}>
        {body}
      </div>
    )
  }
  return (
    <button
      type="button"
      className="sky-target pointer-events-auto cursor-pointer rounded-lg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus-ring"
      style={percent(slot)}
      aria-label={detail ? [name, detail].join(', ') : name}
      aria-description={description}
      onClick={onPress}
      aria-pressed={selected}
    >
      {body}
    </button>
  )
}

/** Two clusters radiating out of the shared cell. No edge runs from memory to memory. */
export function SharedCell({
  slot,
  label,
  reach,
}: {
  readonly slot: StagedSlot
  readonly label: string
  readonly reach: number
}) {
  return (
    <div data-shared-cell className="sky-cell" style={{ ...percent(slot), width: `${reach * 2}%` }}>
      <svg aria-hidden viewBox="-100 -20 200 40" preserveAspectRatio="none">
        {[-1, 1].map((side) => (
          <g key={side} transform={`scale(${side}, 1)`} fill="currentColor">
            <path d="M5 0 Q36 -12 84 0 Q34 -9 5 0" opacity="0.42" />
            <path d="M7 0 Q24 8 58 2 Q24 10 7 0" opacity="0.25" />
            <circle cx="27" cy="-5" r="0.85" />
            <circle cx="46" cy="4" r="0.55" />
            <circle cx="68" cy="-3.4" r="0.7" />
          </g>
        ))}
      </svg>
      <span className="sky-name">{label}</span>
    </div>
  )
}
