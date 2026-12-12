import { useEffect, useRef, useState } from 'react'

import { UniverseCanvas, type UniverseCanvasProps } from '@cosimosi/3d-renderer'

import { useDocumentVisible } from '../../../shared/lib/document-visibility.ts'

// Several specimens share a section. Observe each canvas box so a neighbouring preview
// cannot keep this one drawing. The renderer and its scene stay mounted while parked.
export function ShowcaseCanvas({ active = true, ...props }: UniverseCanvasProps) {
  const box = useRef<HTMLDivElement>(null)
  const documentVisible = useDocumentVisible()
  const observable = typeof IntersectionObserver !== 'undefined'
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const target = box.current
    if (!observable || !target) return
    let observing = true
    const observer = new IntersectionObserver((entries) => {
      // A quick scroll can cross both edges before delivery. Edge contact also counts.
      const latest = entries.at(-1)
      if (observing && latest) setInView(latest.isIntersecting)
    })
    observer.observe(target)
    return () => {
      observing = false
      observer.disconnect()
    }
  }, [observable])

  return (
    <div ref={box} className="size-full">
      <UniverseCanvas {...props} active={active && documentVisible && (!observable || inView)} />
    </div>
  )
}
