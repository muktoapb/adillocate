import {
  ChartColumn, CirclePlus, ClipboardList, Ellipsis, FileText, FolderTree, History, ListOrdered, MapPin, Scale, Settings,
  SlidersHorizontal, UserRound, Users, type LucideIcon,
} from 'lucide-react'
import type { Role } from '../api/types'

export interface NavItem { to: string; text: string; icon: LucideIcon; short?: string; /** Shown under More on phones. */ more?: boolean }
export const LINKS: Record<Role, NavItem[]> = {
  representative: [{ to: '/requests', text: 'My requests', short: 'Requests', icon: ClipboardList }],
  officer: [
    { to: '/queue', text: 'Request queue', short: 'Queue', icon: ClipboardList }, { to: '/priorities', text: 'Priorities', icon: ListOrdered },
    { to: '/scenarios', text: 'Scenarios', icon: Scale }, { to: '/dashboard', text: 'Dashboard', icon: ChartColumn },
    { to: '/report', text: 'Report', icon: FileText, more: true },
  ],
  administrator: [
    { to: '/admin/users', text: 'Users', icon: Users }, { to: '/admin/neighbourhoods', text: 'Neighbourhoods', short: 'Areas', icon: MapPin },
    { to: '/admin/scoring', text: 'Scoring', icon: SlidersHorizontal }, { to: '/admin/settings', text: 'Settings', icon: Settings },
    { to: '/admin/categories', text: 'Categories', icon: FolderTree, more: true }, { to: '/admin/history', text: 'History', icon: History, more: true },
  ],
}
export const NEW_REQUEST: NavItem = { to: '/requests/new/edit', text: 'New request', icon: CirclePlus }
export const lastTab = (role: Role): NavItem => role === 'representative'
  ? { to: '/more', text: 'Account', icon: UserRound } : { to: '/more', text: 'More', icon: Ellipsis }
export const ROLE: Record<Role, string> = { representative: 'Community representative', officer: 'Council officer', administrator: 'Administrator' }
export const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).filter((_, i, all) => i === 0 || i === all.length - 1).join('').toUpperCase()
export const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent)
export const COMMAND = isMac ? '⌘' : 'Ctrl+'
