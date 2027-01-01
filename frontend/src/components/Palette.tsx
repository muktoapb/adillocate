import { CornerDownLeft, FileSearch, KeyRound, LogOut, type LucideIcon, Search } from 'lucide-react'
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useLoad } from '../api/hooks'
import type { RequestList } from '../api/types'
import { useUser } from '../auth'
import { useDebounced } from '../pages/useDebounced'
import { requestPath } from '../pages/MyRequests'
import { LINKS, NEW_REQUEST } from './links'
import { statusText } from './ui'

interface Item { id: string; text: string; about?: string; icon: LucideIcon; run: () => void }

/** Search for a request, a page or an action from anywhere on a computer. */
export function Palette({ onClose, signOut }: { onClose: () => void; signOut: () => void }) {
  const user = useUser()
  const navigate = useNavigate()
  const box = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [q, setQ] = useState('')
  const [at, setAt] = useState(0)
  const search = useDebounced(q, 150)
  const found = useLoad<RequestList>(user.role !== 'administrator' && search.length > 1 ? `/requests?${new URLSearchParams({ q: search, size: '7' })}` : null)
  useEffect(() => { box.current?.showModal() }, [])
  const go = (to: string) => () => navigate(to)
  const pages: Item[] = [
    ...LINKS[user.role].map((l) => ({ id: l.to, text: l.text, icon: l.icon, run: go(l.to) })),
    ...(user.role === 'representative' ? [{ id: 'new', text: NEW_REQUEST.text, icon: NEW_REQUEST.icon, run: go(NEW_REQUEST.to) }] : []),
    { id: 'password', text: 'Change password', icon: KeyRound, run: go('/password') }, { id: 'out', text: 'Sign out', icon: LogOut, run: signOut },
  ].filter((i) => i.text.toLowerCase().includes(q.trim().toLowerCase()))
  const requests: Item[] = q.trim().length > 1 ? (found.data?.items ?? []).map((r) => ({
    id: `r${r.id}`, text: r.title || 'Untitled draft', about: [r.reference, r.neighbourhood?.name, statusText(r.status)].filter(Boolean).join(', '), icon: FileSearch, run: go(requestPath(r)),
  })) : []
  const items = [...pages, ...requests]
  const current = Math.min(at, Math.max(0, items.length - 1))
  const choose = (i: Item | undefined) => { if (i) { onClose(); i.run() } }
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') setAt((current + 1) % Math.max(1, items.length))
    else if (e.key === 'ArrowUp') setAt((current - 1 + items.length) % Math.max(1, items.length))
    else if (e.key === 'Enter') choose(items[current])
    else return
    e.preventDefault()
  }
  useEffect(() => { document.getElementById(`${id}-${current}`)?.scrollIntoView({ block: 'nearest' }) }, [current, id])
  const group = (title: string, list: Item[], offset: number) => list.length > 0 && (
    <div role="group" aria-label={title}><p className="palette-group" aria-hidden>{title}</p>
      {list.map((i, n) => (
        <div key={i.id} id={`${id}-${n + offset}`} role="option" aria-selected={n + offset === current} className="palette-item" onMouseMove={() => setAt(n + offset)} onClick={() => choose(i)}>
          <i.icon size={18} aria-hidden /><span className="palette-text">{i.text}{i.about && <span className="caption">{i.about}</span>}</span>{n + offset === current && <CornerDownLeft size={16} aria-hidden />}
        </div>))}
    </div>)
  return (
    <dialog ref={box} className="palette" aria-label="Search" onCancel={(e) => { e.preventDefault(); onClose() }} onClick={(e) => { if (e.target === box.current) onClose() }}>
      <div className="palette-search"><Search size={20} aria-hidden />
        <input autoFocus role="combobox" aria-expanded aria-controls={`${id}-list`} aria-activedescendant={items.length ? `${id}-${current}` : undefined} aria-label="Search for a page, action or request"
          placeholder={user.role === 'administrator' ? 'Search pages and actions' : 'Search requests, pages and actions'} value={q} onChange={(e) => { setQ(e.target.value); setAt(0) }} onKeyDown={keys} /><kbd>Esc</kbd></div>
      <div className="palette-list" role="listbox" id={`${id}-list`} aria-label="Results">{group('Go to', pages, 0)}{group('Requests', requests, pages.length)}</div>
      {!items.length && <p className="palette-none muted" role="status">{found.loading && search.length > 1 ? 'Searching' : 'Nothing matches these words.'}</p>}
    </dialog>
  )
}
