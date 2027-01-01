import { ArrowDown, Keyboard, KeyRound, LogOut, PanelLeft, RefreshCw, Search, WifiOff } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router'
import mark from '../assets/logo/adillocate-mark.png'
import wordmark from '../assets/logo/adillocate-wordmark.png'
import { api } from '../api/client'
import { refreshLists, useLoad } from '../api/hooks'
import type { RequestList, Role } from '../api/types'
import { useAuth, useUser } from '../auth'
import { track, useWide } from '../navigation'
import { useOnline, useUpdated } from '../pwa'
import { InstallItem, InstallSteps } from './Install'
import { COMMAND, initials, isMac, lastTab, LINKS, NEW_REQUEST, ROLE } from './links'
import { Palette } from './Palette'
import { Dialog } from './ui'

export function SyntheticNote() {
  return <p className="caption">Demonstration only. All people, places and requests are invented.</p>
}

/** The number of things waiting for this person, shown beside the first link. */
const WAITING: Record<Role, string | null> = { officer: '/requests?status=submitted&size=1', representative: '/requests?status=clarification&size=1', administrator: null }
const WAITING_TEXT: Record<Role, string> = { officer: 'new', representative: 'waiting for your reply', administrator: '' }

const NARROW = 'adillocate.sidebar.narrow'
const startsNarrow = () => { try { const v = localStorage.getItem(NARROW); return v === null ? window.innerWidth < 1100 : v === '1' } catch { return false } }

export function useSignOut() {
  const { setUser } = useAuth()
  return async () => {
    await api('/auth/logout', 'POST').catch(() => {})
    location.assign('/')
    setUser(null)
  }
}

export function Layout({ children }: { children: ReactNode }) {
  const user = useUser()
  const wide = useWide()
  const navigate = useNavigate()
  const place = useLocation(), type = useNavigationType()
  const { pathname } = place
  const [narrow, setNarrow] = useState(startsNarrow)
  const [searching, setSearching] = useState(false)
  const [helping, setHelping] = useState(false)
  const [installing, setInstalling] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  const signOut = useSignOut()
  const updated = useUpdated()
  const links = LINKS[user.role]
  const waiting = useLoad<RequestList>(WAITING[user.role], { keep: true })
  const count = waiting.data?.total ?? 0
  useEffect(() => track(place, type), [place, type])
  const reload = waiting.reload
  const opened = useRef(pathname)
  useEffect(() => { if (opened.current !== pathname) { opened.current = pathname; reload() } }, [pathname, reload])
  const resize = () => setNarrow((n) => { try { localStorage.setItem(NARROW, n ? '0' : '1') } catch { /* Only remembered for this visit. */ } return !n })

  useEffect(() => {
    if (!wide) return
    const keys = (e: KeyboardEvent) => {
      const command = isMac ? e.metaKey : e.ctrlKey
      if (document.querySelector('dialog[open]')) return
      if (command && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') setSearching(true)
      else if (command && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') resize()
      else if (command && e.key === '/') setHelping(true)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [wide])

  // Coming back to an app that stayed open should not show yesterday's lists.
  useEffect(() => {
    let left = Date.now()
    const back = () => { if (document.visibilityState === 'hidden') left = Date.now(); else if (Date.now() - left > 60_000) refreshLists() }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [])

  const badge = (i: number) => i === 0 && count > 0 && <span className="badge num">{count}<span className="sr"> {WAITING_TEXT[user.role]}</span></span>
  const tabs = [...links.filter((l) => !l.more), ...(user.role === 'representative' ? [NEW_REQUEST] : []), lastTab(user.role)]
  // Pages above the tabs, such as one request or a form, use the whole screen and have a Back button.
  const top = pathname === '/more' || links.some((l) => l.to === pathname)
  const underMore = links.some((l) => l.more && l.to === pathname)
  return (
    <div className={`shell ${narrow ? 'narrow' : ''} ${top ? '' : 'deep'}`}>
      <a className="skip" href="#main">Skip to content</a>
      {wide && (
        <header className="side">
          <div className="side-top">
            <Link to="/" className="brand"><img className="brand-wide" src={wordmark} alt="Adillocate home" width={140} height={21} /><img className="brand-narrow" src={mark} alt="Adillocate home" width={40} height={24} /></Link>
            <button type="button" className="icon-btn" onClick={resize} aria-label={narrow ? 'Widen the sidebar' : 'Narrow the sidebar'} aria-expanded={!narrow} title={`${narrow ? 'Widen' : 'Narrow'} the sidebar (${COMMAND}B)`}><PanelLeft size={18} aria-hidden /></button>
          </div>
          <button type="button" className="side-search" onClick={() => setSearching(true)} title={narrow ? `Search (${COMMAND}K)` : undefined}><Search size={18} aria-hidden /><span>Search</span><kbd>{COMMAND}K</kbd></button>
          <nav aria-label="Main">
            {links.map(({ to, text, icon: Icon }, i) => (
              <Link key={to} to={to} aria-current={pathname.startsWith(to) || (to === '/queue' && pathname.startsWith('/requests')) ? 'page' : undefined} className="nav-link" title={narrow ? text : undefined}><Icon size={18} aria-hidden /><span>{text}</span>{badge(i)}</Link>
            ))}
          </nav>
          <div className="side-foot">
            <button type="button" className="who" popoverTarget="account" title={narrow ? user.name : undefined}>
              <span className="avatar" aria-hidden>{initials(user.name)}</span><span className="who-text"><strong>{user.name}</strong><span className="caption">{ROLE[user.role]}</span></span></button>
          </div>
        </header>
      )}
      {wide && (
        <div className="menu" id="account" popover="auto" ref={menu} onClick={(e) => { if ((e.target as Element).closest('.menu-item')) menu.current?.hidePopover() }}>
          <button type="button" className="menu-item" onClick={() => navigate('/password')}><KeyRound size={18} aria-hidden /><span>Change password</span></button>
          <button type="button" className="menu-item" onClick={() => setHelping(true)}><Keyboard size={18} aria-hidden /><span>Keyboard shortcuts</span></button>
          <InstallItem onSteps={() => setInstalling(true)} />
          <button type="button" className="menu-item" onClick={signOut}><LogOut size={18} aria-hidden /><span>Sign out</span></button>
        </div>
      )}
      <div className="page">
        <Offline />
        {!wide && top && <PullToRefresh />}
        <main id="main" tabIndex={-1}>{children}</main>
      </div>
      {!wide && top && (
        <nav className="tabbar" aria-label="Main">
          {tabs.map(({ to, text, short, icon: Icon }, i) => (
            <Link key={to} to={to} aria-current={(to === '/more' && underMore) || pathname === to ? 'page' : undefined}><span className="tab-icon"><Icon size={22} aria-hidden />{badge(i)}</span><span>{short ?? text}</span></Link>
          ))}
        </nav>
      )}
      {updated && <div className="toast" role="status"><RefreshCw size={18} aria-hidden /><span>A new version is ready.</span><button type="button" onClick={() => location.reload()}>Update</button></div>}
      {searching && <Palette onClose={() => setSearching(false)} signOut={signOut} />}
      <InstallSteps open={installing} onClose={() => setInstalling(false)} />
      <Dialog open={helping} title="Keyboard shortcuts" onClose={() => setHelping(false)} closable>
        <dl className="shortcuts">
          {[['Search requests, pages and actions', `${COMMAND}K`], ['Narrow or widen the sidebar', `${COMMAND}B`], ['Show this list', `${COMMAND}/`], ['Move through a list', '↑ ↓'], ['Open the selected row', 'Enter'], ['Cards: leave for later, add to plan', '← →'], ['Close a dialog', 'Esc']].map(([what, key]) => <div key={what}><dt>{what}</dt><dd><kbd>{key}</kbd></dd></div>)}
        </dl>
      </Dialog>
    </div>
  )
}

function Offline() {
  return useOnline() ? null : <p className="offline" role="status"><WifiOff size={16} aria-hidden />You are offline. Lists may be out of date.</p>
}

/** Installed apps have no reload button, so pulling a list down loads it again. */
function PullToRefresh() {
  const dial = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const working = useRef(false)
  useEffect(() => {
    let start: number | null = null, pulled = 0
    const draw = (y: number) => {
      const d = dial.current
      if (!d) return
      d.style.opacity = String(Math.min(1, y / 60)); d.style.transform = `translate(-50%, ${y}px) rotate(${y * 3}deg)`
    }
    const down = (e: TouchEvent) => { start = window.scrollY <= 0 && !working.current && !document.querySelector('dialog[open]') && !(e.target as Element).closest('.chips, .scroll') ? e.touches[0].clientY : null; pulled = 0 }
    const move = (e: TouchEvent) => {
      if (start === null) return
      if (window.scrollY > 0) { start = null; pulled = 0; draw(0); return }
      pulled = Math.min(90, Math.max(0, (e.touches[0].clientY - start) * 0.45))
      draw(pulled)
    }
    const up = async () => {
      if (start === null) return
      start = null
      if (pulled < 60) { draw(0); return }
      working.current = true
      setBusy(true); draw(60)
      await Promise.all([refreshLists(), new Promise((r) => setTimeout(r, 400))])
      working.current = false
      setBusy(false); draw(0)
    }
    window.addEventListener('touchstart', down, { passive: true }); window.addEventListener('touchmove', move, { passive: true })
    window.addEventListener('touchend', up); window.addEventListener('touchcancel', up)
    return () => { window.removeEventListener('touchstart', down); window.removeEventListener('touchmove', move); window.removeEventListener('touchend', up); window.removeEventListener('touchcancel', up) }
  }, [])
  return <><div className={`puller ${busy ? 'busy' : ''}`} ref={dial} aria-hidden>{busy ? <RefreshCw size={20} /> : <ArrowDown size={20} />}</div><span className="sr" role="status">{busy && 'Refreshing'}</span></>
}
