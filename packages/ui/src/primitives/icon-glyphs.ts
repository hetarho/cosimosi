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
  back: { path: 'M20 12H4m6-6-6 6 6 6' },
  dropdown: { path: 'm5 9 7 7 7-7' },
  add: { path: 'M12 5v14M5 12h14' },
  moveForward: { path: 'M8 8 L12 4 L16 8 M5 18 L12 11 L19 18' },
  moveBack: { path: 'M8 16 L12 20 L16 16 M5 6 L12 13 L19 6' },
  moveLeft: { path: 'M15.5 5 L8.5 12 L15.5 19' },
  moveRight: { path: 'M8.5 5 L15.5 12 L8.5 19' },
  moveUp: { path: 'M5 12 L12 5 L19 12 M8 18.5 L16 18.5' },
  moveDown: { path: 'M5 12 L12 19 L19 12 M8 5.5 L16 5.5' },
  previousStar: {
    path: 'M7 8 L3 12 L7 16 M15.5 7 C16 9.9 17.5 11.5 20.5 12 C17.5 12.5 16 14.1 15.5 17 C15 14.1 13.5 12.5 10.5 12 C13.5 11.5 15 9.9 15.5 7 Z',
  },
  nextStar: {
    path: 'M17 8 L21 12 L17 16 M8.5 7 C8 9.9 6.5 11.5 3.5 12 C6.5 12.5 8 14.1 8.5 17 C9 14.1 10.5 12.5 13.5 12 C10.5 11.5 9 9.9 8.5 7 Z',
  },
  arrival: {
    path: 'M17 12 C17 14.8 14.8 17 12 17 C9.2 17 7 14.8 7 12 C7 9.2 9.2 7 12 7 C14.8 7 17 9.2 17 12 Z M11.9 12 L12.1 12 M12 2.5 L12 5 M12 19 L12 21.5 M2.5 12 L5 12 M19 12 L21.5 12',
  },
  innerSky: {
    path: 'M19.5 7.5 C20.5 9.2 17.9 12.5 13.8 15 C9.7 17.5 5.5 18.2 4.5 16.5 C3.5 14.8 6.1 11.5 10.2 9 C14.3 6.5 18.5 5.8 19.5 7.5 Z M12 9 L13 11 L15 12 L13 13 L12 15 L11 13 L9 12 L11 11 Z',
  },
  leaveInnerSky: {
    path: 'M13.8 15 C9.7 17.5 5.5 18.2 4.5 16.5 C3.5 14.8 6.1 11.5 10.2 9 C14.3 6.5 18.5 5.8 19.5 7.5 M12 11.5 L21.5 11.5 M18.5 8.5 L21.5 11.5 L18.5 14.5',
  },
} satisfies Record<string, IconGlyph>
