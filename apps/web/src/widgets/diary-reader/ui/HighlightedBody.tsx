import { highlightSegments } from '@cosimosi/memory'

export interface HighlightedBodyProps {
  /** A stretch of the diary's immutable body — never a memory's current or decayed text ([D10]). */
  text: string
  query: string
}

// widgets/diary-reader ui ([D9][D10]): marks the keyword inside the original body an opened entry
// shows once it has been read. It highlights in place and never excerpts around the hit — a
// match-centred excerpt is the snippet [D10] rules out.
export function HighlightedBody({ text, query }: HighlightedBodyProps) {
  const segments = highlightSegments(text, query)
  if (segments.length === 1 && !segments[0]?.match) return text

  return (
    <>
      {segments.map((segment, index) =>
        segment.match ? (
          // Marked typographically rather than with a fill: the palette has no highlight role, and a
          // weight + underline reads on every theme without inventing one.
          <mark
            key={index}
            className="bg-transparent font-medium text-text underline decoration-2 underline-offset-2"
          >
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  )
}
