import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useDebounced } from './useDebounced'

/** Keeps a list's search, filters, order and page in the address, so Back, reload and shared links all keep them. */
export function useListParams(onChange?: () => void) {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(params.get('q') ?? '')
  const search = useDebounced(q)
  const change = (values: Record<string, string>) => {
    onChange?.()
    setParams((p) => {
      const n = new URLSearchParams(p)
      for (const [k, v] of Object.entries(values)) if (v) n.set(k, v); else n.delete(k)
      if (!('page' in values)) n.delete('page')
      return n
    }, { replace: !('page' in values) })
  }
  useEffect(() => {
    if (search !== (params.get('q') ?? '')) change({ q: search })
    // Only finished typing changes the address.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])
  const get = (k: string) => params.get(k) ?? ''
  return { q, setQ, get, change, page: Number(params.get('page')) || 1, set: (k: string) => (v: string) => change({ [k]: v }), clear: () => { setQ(''); onChange?.(); setParams({}, { replace: true }) } }
}
