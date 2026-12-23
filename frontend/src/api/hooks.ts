import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, api, asApiError } from './client'

export interface Loaded<T> { data: T | null; error: ApiError | null; loading: boolean; reload: () => void; set: (d: T) => void }

/** Loads one address. Earlier results stay visible while a filter or page change loads. */
export function useLoad<T>(path: string | null): Loaded<T> {
  const [data, set] = useState<T | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(true)
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    if (path === null) return
    let current = true
    setLoading(true)
    api<T>(path)
      .then((d) => { if (current) { set(d); setError(null) } })
      .catch((e) => { if (current) { set(null); setError(asApiError(e)) } })
      .finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [path, turn])
  const reload = useCallback(() => setTurn((t) => t + 1), [])
  return { data, error, loading, reload, set }
}

/** Runs one change at a time and keeps its error, so a double click cannot send it twice. */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const running = useRef(false)
  const run = useCallback(async (work: () => Promise<void>) => {
    if (running.current) return
    running.current = true
    setBusy(true)
    setError(null)
    try {
      await work()
    } catch (e) {
      setError(asApiError(e))
    } finally {
      running.current = false
      setBusy(false)
    }
  }, [])
  return { busy, error, run, setError }
}
