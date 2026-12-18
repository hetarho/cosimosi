const paths = {
  back: 'M20 12H4m7-7-7 7 7 7',
  next: 'M4 12h16m-7-7 7 7-7 7',
  close: 'M6 6l12 12M18 6 6 18',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  shrink: 'M4 9h5V4m11 5h-5V4M4 15h5v5m6 0v-5h5',
  search: 'M17 17l4 4M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
  home: 'M12 3v4M12 17v4M3 12h4m10 0h4M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0M12 11v2',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M9 9a3 3 0 1 1 4 2.8c-1 .35-1 1.1-1 1.8m0 3h.01',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  spiral:
    'M10 13c3 2 6-2 3-4-5-3-10 4-5 8 6 5 16-3 11-11M14 11c-3-2-6 2-3 4 5 3 10-4 5-8C10 2 0 10 5 18',
  spectrum: 'M2 12h3l3-7 4 14 4-14 3 7h3',
  map: 'm3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15',
}
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.6"
    >
      <path d={paths[name]} />
    </svg>
  )
}
export function Mark() {
  return (
    <svg
      viewBox="0 0 42 42"
      width="38"
      height="38"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
    >
      <ellipse cx="21" cy="21" rx="19.2" ry="7.8" transform="rotate(-39 21 21)" />
      <ellipse cx="21" cy="21" rx="17.7" ry="11.8" transform="rotate(-68 21 21)" />
      <path
        fill="currentColor"
        stroke="none"
        d="M21 10Q22 20 31 21Q22 22 21 32Q20 22 11 21Q20 20 21 10"
      />
      <circle cx="34" cy="9" r="2" stroke="none" fill="currentColor" />
    </svg>
  )
}
