import { useCallback, useEffect, useRef, useState } from 'react'

import { VALUES } from '@cosimosi/config'

/** Give the newly populated scene time to settle without gating free-play actions. */
export function useOverviewHold() {
  const [holding, setHolding] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const begin = useCallback(() => {
    clearTimeout(timer.current)
    setHolding(true)
    timer.current = setTimeout(() => setHolding(false), VALUES.demo.revealHoldMs)
  }, [])

  useEffect(() => () => clearTimeout(timer.current), [])
  return { holding, begin }
}
