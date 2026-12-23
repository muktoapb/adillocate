import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { type ApiError, api, asApiError } from '../api/client'
import type { RequestDetail } from '../api/types'
import { useUser } from '../auth'
import { moneyText, parseMoney } from '../format'

export interface DraftFields {
  title: string; description: string; neighbourhood_id: number | null; category_id: number | null
  urgency: number | null; cost: string; people: string
}
const EMPTY: DraftFields = { title: '', description: '', neighbourhood_id: null, category_id: null, urgency: null, cost: '', people: '' }
interface Local { fields: DraftFields; clientKey: string }

const fromServer = (r: RequestDetail): DraftFields => ({
  title: r.title, description: r.description, neighbourhood_id: r.neighbourhood?.id ?? null, category_id: r.category?.id ?? null,
  urgency: r.submitted.urgency, cost: moneyText(r.submitted.cost_sen), people: r.submitted.people === null ? '' : String(r.submitted.people),
})
export function parsePeople(text: string): number | null | 'invalid' {
  const clean = text.replace(/[\s,]/g, '')
  return !clean ? null : /^\d{1,8}$/.test(clean) ? Number(clean) : 'invalid'
}
/** A half-typed number stays on this device and is sent as empty until it makes sense. */
const toServer = (f: DraftFields) => {
  const cost = parseMoney(f.cost), people = parsePeople(f.people)
  return {
    title: f.title, description: f.description, neighbourhood_id: f.neighbourhood_id, category_id: f.category_id, urgency: f.urgency,
    cost_sen: cost === 'invalid' ? null : cost, people: people === 'invalid' ? null : people,
  }
}
function read(key: string): Local | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch { return null }
}
function write(key: string, value: Local) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Private browsing: the server copy still works. */ }
}

/**
 * Keeps a draft safe. Each change is stored on this device at once and sent to the server after a pause.
 * The device copy is removed only when the server has the same text, so a lost connection or an ended
 * session loses nothing.
 */
export function useDraft(idParam: string) {
  const user = useUser()
  const navigate = useNavigate()
  const [fields, setFields] = useState<DraftFields>(EMPTY)
  const [server, setServer] = useState<RequestDetail | null>(null)
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState<ApiError | null>(null)
  const [saveError, setSaveError] = useState<ApiError | null>(null)
  const [savedAt, setSavedAt] = useState<Date | null>(null)
  const [restored, setRestored] = useState(false)
  const latest = useRef<{ fields: DraftFields; server: RequestDetail | null; clientKey: string; dirty: boolean; saving: Promise<RequestDetail | null> | null }>(
    { fields: EMPTY, server: null, clientKey: crypto.randomUUID(), dirty: false, saving: null })
  const key = (id: number | string) => `adillocate.draft.${user.id}.${id}`
  const loadedId = useRef<string | null>(null)

  const load = useCallback(async () => {
    const now = latest.current
    setReady(false); setLoadError(null); setSaveError(null)
    try {
      const found = idParam === 'new' ? null : await api<RequestDetail>(`/requests/${idParam}`)
      if (found && found.status !== 'draft') { navigate(`/requests/${found.id}`, { replace: true }); return }
      const local = read(key(idParam))
      now.server = found
      now.clientKey = local?.clientKey ?? crypto.randomUUID()
      now.fields = local?.fields ?? (found ? fromServer(found) : EMPTY)
      now.dirty = Boolean(local)
      loadedId.current = idParam
      setServer(found); setFields(now.fields); setRestored(Boolean(local)); setReady(true)
    } catch (e) { setLoadError(asApiError(e)) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idParam])
  useEffect(() => { if (loadedId.current !== idParam) load() }, [idParam, load])

  /** Sends anything unsent and returns the server's copy, or null if it could not be saved. */
  const save = useCallback((): Promise<RequestDetail | null> => {
    const now = latest.current
    if (now.saving) return now.saving
    now.saving = (async () => {
      try {
        while (now.dirty || !now.server) {
          const sending = now.fields
          now.dirty = false
          const isNew = !now.server
          const saved: RequestDetail = isNew
            ? await api('/requests', 'POST', { ...toServer(sending), client_key: now.clientKey })
            : await api(`/requests/${now.server!.id}`, 'PATCH', { ...toServer(sending), version: now.server!.version })
          now.server = saved
          setServer(saved)
          if (isNew) {
            localStorage.removeItem(key('new'))
            loadedId.current = String(saved.id)
            navigate(`/requests/${saved.id}/edit`, { replace: true })
          }
          // If a repeated create returned an older copy, or typing went on, send once more.
          const stored = toServer(fromServer(saved)), wanted = toServer(sending)
          if (isNew && (Object.keys(wanted) as (keyof typeof wanted)[]).some((k) => (typeof wanted[k] === 'string' ? wanted[k].trim() : wanted[k]) !== stored[k])) now.dirty = true
          if (now.dirty || typeof parseMoney(now.fields.cost) === 'string' || typeof parsePeople(now.fields.people) === 'string') {
            write(key(saved.id), { fields: now.fields, clientKey: now.clientKey })
          } else localStorage.removeItem(key(saved.id))
        }
        setSavedAt(new Date()); setSaveError(null)
        return now.server
      } catch (e) {
        now.dirty = true
        write(key(now.server?.id ?? 'new'), { fields: now.fields, clientKey: now.clientKey })
        setSaveError(asApiError(e))
        return null
      } finally { now.saving = null }
    })()
    return now.saving
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const change = (patch: Partial<DraftFields>) => {
    const now = latest.current
    now.fields = { ...now.fields, ...patch }
    now.dirty = true
    write(key(now.server?.id ?? 'new'), { fields: now.fields, clientKey: now.clientKey })
    setFields(now.fields)
  }
  useEffect(() => {
    if (!ready || !latest.current.dirty) return
    const t = setTimeout(save, 800)
    return () => clearTimeout(t)
  }, [fields, ready, save])
  useEffect(() => {
    const retry = () => { if (latest.current.dirty) save() }
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [save])

  /** Throws away the copy on this device and shows the server's version. */
  const discardLocal = () => { localStorage.removeItem(key(idParam)); latest.current.dirty = false; load() }
  const setLatest = (r: RequestDetail) => { latest.current.server = r; setServer(r) }
  const forget = () => { latest.current.dirty = false; localStorage.removeItem(key(latest.current.server?.id ?? 'new')) }
  return { fields, server, ready, loadError, saveError, savedAt, restored, change, save, discardLocal, setLatest, forget, reload: load }
}
