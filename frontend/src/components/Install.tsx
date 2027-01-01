import { Download, Share, X } from 'lucide-react'
import { useState } from 'react'
import appIcon from '../assets/logo/adillocate-app-icon.png'
import { install, useInstall } from '../pwa'
import { Button, Dialog } from './ui'

export function InstallSteps({ open, onClose }: { open: boolean; onClose: () => void }) {
  const how = useInstall()
  return (
    <Dialog open={open} title="Install Adillocate" onClose={onClose} closable>
      <ol className="numbered">
        {how === 'iphone' ? <>
          <li>Open this page in Safari and tap <Share size={18} aria-hidden /> <strong>Share</strong>.</li>
          <li>Choose <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li>
        </> : <>
          <li>In the Safari menu, open <strong>File</strong>.</li>
          <li>Choose <strong>Add to Dock</strong>, then <strong>Add</strong>.</li>
        </>}
        <li>Open Adillocate from its icon.</li>
      </ol>
    </Dialog>
  )
}

/** A row for menus. Shows nothing when the app is installed or the browser cannot install it. */
export function InstallItem({ onSteps }: { onSteps: () => void }) {
  const how = useInstall()
  if (!how) return null
  return <button type="button" className="menu-item" onClick={() => (how === 'prompt' ? install() : onSteps())}><Download size={18} aria-hidden /><span>Install the app</span></button>
}

const HIDDEN = 'adillocate.install.hidden'
/** Offered once at the top of a phone's first screen. Closing it keeps it closed; the option stays in the last tab. */
export function InstallCard() {
  const how = useInstall()
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(HIDDEN) !== null } catch { return true } })
  const [steps, setSteps] = useState(false)
  if (!how || hidden) return null
  const hide = () => { setHidden(true); try { localStorage.setItem(HIDDEN, '1') } catch { /* It returns next time. */ } }
  return (
    <aside className="install" aria-label="Install the app">
      <img src={appIcon} alt="" width={44} height={44} />
      <p><strong>Use Adillocate as an app</strong><span className="caption">Full screen, from your home screen.</span></p>
      <Button kind="secondary" onClick={() => (how === 'prompt' ? install() : setSteps(true))}>Install</Button>
      <button type="button" className="icon-btn" onClick={hide} aria-label="Hide this"><X size={18} aria-hidden /></button>
      <InstallSteps open={steps} onClose={() => setSteps(false)} />
    </aside>
  )
}
