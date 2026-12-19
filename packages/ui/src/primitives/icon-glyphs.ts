export interface IconGlyph {
  path: string
  filled?: boolean
}

export const ICON_VIEW_BOX = '0 0 24 24'
export const ICON_STROKE_WIDTH = 1.8
export const ICON_SIZE = 16
export const ICON_SIZE_LG = 20

const sparkle =
  'M12 2.5c.9 5.5 3.8 8.5 9.5 9.5-5.7 1-8.6 4-9.5 9.5C11.1 16 8.2 13 2.5 12c5.7-1 8.6-4 9.5-9.5Z'

// Both platforms draw the same paths. Only the platform adapter decides how ink is supplied.
export const iconGlyphs = {
  twinkleSmall: { path: sparkle },
  twinkleGeneral: { path: sparkle, filled: true },
  settings: {
    path: 'M7.7 4.5h8.6l4.4 7.5-4.4 7.5H7.7L3.3 12l4.4-7.5ZM15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z',
  },
  decorate: {
    path: 'M18.5 12a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM6 12C3 14.5 1.9 16.6 2.7 17.4c1.1 1.1 6.1-.4 11.2-3.3 5.2-3 8.4-6.3 7.4-7.5-.7-.8-2.5-.6-5.3.3',
  },
  diary: {
    path: 'M12 6.2C9.3 4 6.2 4 3 5.4v13c3.1-1.5 6.2-1.4 9 .7 2.8-2.1 5.9-2.2 9-.7v-13c-3.2-1.4-6.3-1.4-9 .8Zm0 0v12.9',
  },
  notice: {
    path: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 11v5m0-8.5h.01',
  },
  reset: {
    path: 'M4 5v5h5m-5 0a8.1 8.1 0 1 1 .8 7.2',
  },
  delete: {
    path: 'M3.5 6.5h17m-15 0 1 12a1.8 1.8 0 0 0 1.8 1.7h7.4a1.8 1.8 0 0 0 1.8-1.7l1-12m-9.5 0V4.8a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1.7M10 10.3v6m4-6v6',
  },
  pinnedView: {
    path: 'M14.8 3.1a1.2 1.2 0 0 1 1.7 0l4.4 4.4a1.2 1.2 0 0 1 0 1.7l-.5.5a1.2 1.2 0 0 1-1.7 0l-3.6 3.6.5 2.8a1.3 1.3 0 0 1-2.2 1.1L11 14.8l-6.4 6.4-1.7.2.2-1.7 6.4-6.4-2.4-2.4a1.3 1.3 0 0 1 1.1-2.2l2.8.5 3.6-3.6a1.2 1.2 0 0 1 0-1.7Z',
    filled: true,
  },
  freeView: {
    path: 'M9 4H4v5m0-5 5 5m6-5h5v5m0-5-5 5M4 15v5h5m-5 0 5-5m11 0v5h-5m5 0-5-5',
  },
  newestFirst: {
    path: 'M3 6h9M3 12h6m-6 6h3m11-12v12m-4-4 4 4 4-4',
  },
  oldestFirst: {
    path: 'M3 6h3m-3 6h6m-6 6h9m5 0V6m-4 4 4-4 4 4',
  },
  galaxy: {
    path: 'M7.4 10.2C4 12.6 1.9 15.4 2.7 17c1.1 2.2 6.2 1.5 11.5-1.1 5.3-2.7 8.4-6.4 7.2-8.5-.7-1.3-2.8-1.5-5.2-.8M12 3.3c.4 3 1.6 4.6 4.4 5.1-2.8.5-4 2.1-4.4 5.1-.4-3-1.6-4.6-4.4-5.1C10.4 7.9 11.6 6.3 12 3.3ZM6 20.4c3.9.8 9.5-1.3 12.7-4.3',
  },
  spiral: {
    path: 'M2.3 12C2.3 4 12.7.3 17.3 6.3 20.7 10.7 17 16.6 13 14.2 12.4 13.8 12 13 12 12 12 11 11.6 10.2 11 9.8 7 7.4 3.3 13.3 6.7 17.7 11.3 23.7 21.7 20 21.7 12',
  },
  altitude: {
    path: 'M5 18.5h14M6.5 10.5 12 5l5.5 5.5M12 5v9',
  },
  back: { path: 'M20 12H4m6-6-6 6 6 6' },
  dropdown: { path: 'm5 9 7 7 7-7' },
  add: { path: 'M12 5v14M5 12h14' },
} satisfies Record<string, IconGlyph>
