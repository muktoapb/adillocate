import { ChevronRight, KeyRound, LogOut } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useUser } from '../auth'
import { InstallItem, InstallSteps } from '../components/Install'
import { SyntheticNote, useSignOut } from '../components/Layout'
import { initials, lastTab, LINKS, ROLE } from '../components/links'
import { Page } from '../components/Page'

/** The last tab on phones: less frequent pages and the person's own account. */
export function More() {
  const user = useUser()
  const signOut = useSignOut()
  const [steps, setSteps] = useState(false)
  const more = LINKS[user.role].filter((l) => l.more)
  return (
    <Page title={lastTab(user.role).text}>
      <section className="panel profile"><span className="avatar" aria-hidden>{initials(user.name)}</span><div><h2>{user.name}</h2><p className="muted">{ROLE[user.role]}</p><p className="caption">{user.email}</p></div></section>
      {more.length > 0 && <ul className="panel panel-flush settings">{more.map(({ to, text, icon: Icon }) => <li key={to}><Link className="menu-item" to={to}><Icon size={20} aria-hidden /><span>{text}</span><ChevronRight size={18} aria-hidden /></Link></li>)}</ul>}
      <ul className="panel panel-flush settings">
        <li><Link className="menu-item" to="/password"><KeyRound size={20} aria-hidden /><span>Change password</span><ChevronRight size={18} aria-hidden /></Link></li>
        <li><InstallItem onSteps={() => setSteps(true)} /></li>
        <li><button type="button" className="menu-item" onClick={signOut}><LogOut size={20} aria-hidden /><span>Sign out</span></button></li>
      </ul>
      <SyntheticNote />
      <InstallSteps open={steps} onClose={() => setSteps(false)} />
    </Page>
  )
}
