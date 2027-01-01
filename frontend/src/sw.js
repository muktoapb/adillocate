// Keeps the app's own files on the device, so it opens at once and shows a proper screen without a connection.
// Requests to /api are never handled here: no personal data is stored by this file.
// FILES and VERSION are filled in by vite.config.ts at each build.
const FILES = __FILES__
const CACHE = 'adillocate-__VERSION__'

/** This build's copy first, then one kept from the previous build. */
const stored = async (request) => {
  const options = { ignoreVary: true }
  return (await (await caches.open(CACHE)).match(request, options)) ?? caches.match(request, options)
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // The previous build's files stay, because a window opened before the update may still ask for them.
    const names = (await caches.keys()).filter((n) => n.startsWith('adillocate-') && n !== CACHE)
    await Promise.all(names.slice(0, -1).map((n) => caches.delete(n)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  if (request.mode === 'navigate') {
    // The newest page when there is a connection, the stored one when there is not.
    event.respondWith(fetch(request).then((r) => (r.ok ? r : Promise.reject(r))).catch(async (r) =>
      (await stored('/index.html')) ?? (r instanceof Response ? r : Response.error())))
  } else if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(stored(request).then((found) => found ?? fetch(request)))
  }
})
