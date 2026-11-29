const CACHE_NAME = 'gouri-agency-shell-v1'
const SHELL_FILES = ['/', '/offline.html', '/app-icon.svg', '/app-icon-192.png', '/app-icon-512.png', '/favicon.svg']

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL_FILES)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('gouri-agency-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()))
})

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put('/', response.clone()))
      return response
    }).catch(async () => (await caches.match('/offline.html')) || Response.error()))
    return
  }

  const isStaticAsset = url.pathname.startsWith('/assets/') || url.pathname.startsWith('/home-slider/') || ['/app-icon.svg', '/app-icon-180.png', '/app-icon-192.png', '/app-icon-512.png', '/favicon.svg'].includes(url.pathname)
  if (!isStaticAsset) return
  event.respondWith(caches.match(request).then(cached => {
    if (cached) return cached
    return fetch(request).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()))
      return response
    })
  }))
})
