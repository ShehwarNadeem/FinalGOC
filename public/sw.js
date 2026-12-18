// Never store sign-in pages, profile data, messages, API responses or call metadata.
const cacheName = 'fuzion-shell-v1'
const assets = ['/offline.html', '/fuzion.svg']
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.addAll(assets))
      .then(() => self.skipWaiting()),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('fuzion-shell-') && k !== cacheName)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin) return
  if (req.mode === 'navigate' && !url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(req).catch(() => caches.match('/offline.html')))
  } else if (assets.includes(url.pathname)) {
    event.respondWith(fetch(req).catch(() => caches.match(url.pathname)))
  }
})
