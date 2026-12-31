import {
  ChartColumn, ClipboardList, FileText, FolderTree, History, KeyRound, ListOrdered, LogOut, MapPin, Menu, Scale,
  Settings, SlidersHorizontal, Users, X, type LucideIcon,
} from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import wordmark from '../assets/logo/adillocate-wordmark-reversed.png'
import { api } from '../api/client'
import type { Role } from '../api/types'
import { useAuth, useUser } from '../auth'
import { Button } from './ui'

const LINKS: Record<Role, [string, string, LucideIcon][]> = {
  representative: [['/requests', 'My requests', ClipboardList]],
  officer: [
    ['/queue', 'Request queue', ClipboardList], ['/priorities', 'Priorities', ListOrdered], ['/scenarios', 'Scenarios', Scale],
    ['/dashboard', 'Dashboard', ChartColumn], ['/report', 'Report', FileText],
  ],
  administrator: [
    ['/admin/users', 'Users', Users], ['/admin/neighbourhoods', 'Neighbourhoods', MapPin],
    ['/admin/categories', 'Categories', FolderTree], ['/admin/scoring', 'Scoring', SlidersHorizontal],
    ['/admin/settings', 'Settings', Settings], ['/admin/history', 'History', History],
  ],
}
const ROLE: Record<Role, string> = { representative: 'Community representative', officer: 'Council officer', administrator: 'Administrator' }

export function SyntheticNote() {
  return <p className="caption">Demonstration only. All people, places and requests are invented.</p>
}

export function Layout({ children }: { children: ReactNode }) {
  const user = useUser()
  const { setUser } = useAuth()
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  const first = useRef(true)
  useEffect(() => {
    setOpen(false)
    if (first.current) { first.current = false; return }
    // Move to the new page's start, for keyboard and screen reader users too.
    main.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [pathname])
  const signOut = async () => {
    await api('/auth/logout', 'POST').catch(() => {})
    location.assign('/')
    setUser(null)
  }
  const brand = <Link to="/" className="brand"><img src={wordmark} alt="Adillocate home" width={148} height={22} /></Link>
  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <div className="topbar on-navy">
        {brand}
        <Button icon={open ? X : Menu} aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>Menu</Button>
      </div>
      <header className={`side on-navy ${open ? 'open' : ''}`} id="menu">
        {brand}
        <nav aria-label="Main">
          {LINKS[user.role].map(([to, text, Icon]) => (
            <NavLink key={to} to={to} className="nav-link"><Icon size={18} aria-hidden />{text}</NavLink>
          ))}
        </nav>
        <div className="side-foot">
          <div className="who"><p className="strong">{user.name}</p><p className="caption">{ROLE[user.role]}</p></div>
          <NavLink to="/password" className="nav-link"><KeyRound size={18} aria-hidden />Change password</NavLink>
          <button type="button" className="nav-link" onClick={signOut}><LogOut size={18} aria-hidden />Sign out</button>
        </div>
      </header>
      <div className="page">
        <main id="main" ref={main} tabIndex={-1}>{children}</main>
        <footer className="foot"><SyntheticNote /></footer>
      </div>
    </div>
  )
}
