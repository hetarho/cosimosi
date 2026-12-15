// Class strings the demo's sheets share for things that are not dust surfaces.

/** UI-66 exception: bare text and round icon controls (UI-44) are lit by a halo hugging the glyphs, not by a surface edge. */
export const HUD_HALO = 'drop-shadow-md'

/** UI-66 scope: a non-interactive specimen window; the rim keeps the sky's edge readable. */
export const FRAME_RIM = 'border border-border'

/** UI-66 exception: the keyboard focus ring stays CSS (UI-9); the row itself is borderless. */
export const ROW_BUTTON =
  'flex w-full items-baseline justify-between gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-surface-hover disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring'
