import { useCallback, useEffect, useRef, useState } from 'react'
import { type ApiError, api, asApiError } from './client'

export interface Loaded<T> { data: T | null; error: ApiError | null; loading: boolean; reload: () => void; set: (d: T) => void }

// Lists seen in this visit, so that going back shows them at once. Kept in memory only, and emptied on sign-out.
const seen = new Map<string, unknown>()
export const forgetSeen = () => seen.clear()
const lists = new Set<() => Promise<void>>()
/** Loads every list on screen again, for pull to refresh and for returning to the app. */
export const refreshLists = () => Promise.all([...lists].map((f) => f()))

/**
 * Loads one address. Earlier results stay visible while a filter or page change loads.
 * `keep` is for lists: they reappear at once on return and take part in refreshing. Never use it for a form's values.
 */
export function useLoad<T>(path: string | null, { keep = false } = {}): Loaded<T> {
  const [data, set] = useState<T | null>(() => (keep && path !== null ? ((seen.get(path) as T) ?? null) : null))
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(true)
  const latest = useRef(0)
  const load = useCallback(async () => {
    if (path === null) return
    const turn = ++latest.current
    setLoading(true)
    try {
      const d = await api<T>(path)
      if (turn !== latest.current) return
      if (keep) seen.set(path, d)
      set(d); setError(null)
    } catch (e) {
      if (turn !== latest.current) return
      const problem = asApiError(e)
      if (!keep || problem.status) set(null) // Without a connection, an earlier list is still useful.
      setError(problem)
    }
    setLoading(false)
  }, [path, keep])
  useEffect(() => { load(); return () => { latest.current++ } }, [load])
  useEffect(() => {
    if (!keep) return
    lists.add(load)
    return () => { lists.delete(load) }
  }, [keep, load])
  return { data, error, loading, reload: load, set }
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
