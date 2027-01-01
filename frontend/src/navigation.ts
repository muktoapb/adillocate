import { useSyncExternalStore } from 'react'
import { type Location, type NavigationType, useLocation, useNavigate } from 'react-router'
import type { Role } from './api/types'

// Printing keeps the desktop tables, whatever the size of the paper.
const wideQuery = window.matchMedia('(min-width: 900px), print')
const watch = (f: () => void) => { wideQuery.addEventListener('change', f); return () => wideQuery.removeEventListener('change', f) }
/** True for the desktop layout. The same limit is used in app.css. */
export const useWide = () => useSyncExternalStore(watch, () => wideQuery.matches)

export const HOME: Record<Role, string> = { representative: '/requests', officer: '/queue', administrator: '/admin/users' }

/** The page each page was opened from, so that Back can return to a filtered list and its place. */
const openedFrom = new Map<string, string | undefined>()
let last: { key: string; path: string } | null = null
export function track(location: Location, type: NavigationType) {
  if (last?.key === location.key) return
  if (last && type === 'PUSH') openedFrom.set(location.key, last.path)
  if (last && type === 'REPLACE') openedFrom.set(location.key, openedFrom.get(last.key))
  last = { key: location.key, path: location.pathname }
}
const isList = (path: string) => /^\/(requests|queue|priorities|scenarios(\/\d+)?|dashboard|report|more)$/.test(path)

export function useBack(parent: string | undefined) {
  const { key } = useLocation()
  const navigate = useNavigate()
  return () => {
    const from = openedFrom.get(key)
    if (from && (from === parent || isList(from))) navigate(-1)
    else navigate(parent ?? '/')
  }
}

export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
