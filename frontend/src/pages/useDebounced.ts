import { useEffect, useState } from 'react'

/** The latest text, once typing has paused. */
export function useDebounced(value: string, wait = 300) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setSettled(value.trim()), wait)
    return () => clearTimeout(t)
  }, [value, wait])
  return settled
}
