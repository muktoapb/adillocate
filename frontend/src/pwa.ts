import { useSyncExternalStore } from 'react'

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
/** How this browser installs the app: with a prompt, or with steps the person follows. */
export type Install = 'prompt' | 'iphone' | 'mac-safari' | null

const changed = new EventTarget()
let offered: InstallEvent | null = null
let updated = false
const tell = () => changed.dispatchEvent(new Event('change'))
const subscribe = (f: () => void) => { changed.addEventListener('change', f); return () => changed.removeEventListener('change', f) }

const matches = (query: string) => window.matchMedia(query).matches
export const isInstalled = () =>
  matches('(display-mode: standalone), (display-mode: window-controls-overlay)') || (navigator as { standalone?: boolean }).standalone === true

function method(): Install {
  if (isInstalled() || !window.isSecureContext) return null
  if (offered) return 'prompt'
  const agent = navigator.userAgent
  const touchMac = /Macintosh/.test(agent) && navigator.maxTouchPoints > 1
  if (/iPhone|iPad/.test(agent) || touchMac) return 'iphone'
  if (/Macintosh/.test(agent) && /Version\/[\d.]+ Safari/.test(agent)) return 'mac-safari'
  return null
}
export const useInstall = () => useSyncExternalStore(subscribe, method)
export async function install() {
  const event = offered
  if (!event) return
  offered = null // A browser allows each offer to be used once.
  await event.prompt()
  tell()
}
/** True when a newer version has been stored while this window was open. */
export const useUpdated = () => useSyncExternalStore(subscribe, () => updated)

const online = (f: () => void) => {
  window.addEventListener('online', f); window.addEventListener('offline', f)
  return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f) }
}
export const useOnline = () => useSyncExternalStore(online, () => navigator.onLine)

export function startPwa() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offered = e as InstallEvent; tell() })
  window.addEventListener('appinstalled', () => { offered = null; tell() })
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const hadOne = Boolean(navigator.serviceWorker.controller)
  navigator.serviceWorker.addEventListener('controllerchange', async () => {
    if (!hadOne) return
    // A page loaded after the release is already new, so only an older window gets the message.
    const newest = (await caches.keys()).filter((n) => n.startsWith('adillocate-')).at(-1)
    const page = newest && await caches.match('/index.html', { cacheName: newest }).then((r) => r?.text()).catch(() => undefined)
    const mine = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src')
    if (page && mine && !page.includes(mine)) { updated = true; tell() }
  })
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then((r) => {
      // An installed app can stay open for days, so look again when the person comes back to it.
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') r.update().catch(() => {}) })
    }).catch(() => {}) // The app works without it.
  })
}
