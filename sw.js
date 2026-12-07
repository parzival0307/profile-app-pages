const CACHE = 'profile-app-v28'
const APP_BASE = new URL('./', self.location.href)
const appUrl = (path = '') => new URL(path, APP_BASE).href

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    const shell = await fetch(appUrl())
    if (!shell.ok) throw new Error('Unable to precache the application shell.')
    await cache.put(appUrl(), shell)
    await cache.addAll([
      appUrl('icon.svg'),
      appUrl('icon-192.png'),
      appUrl('icon-512.png'),
      appUrl('apple-touch-icon.png'),
      appUrl('manifest.webmanifest'),
    ])

    const manifestResponse = await fetch(appUrl('asset-manifest.json'))
    if (!manifestResponse.ok) throw new Error('Unable to load the Vite asset manifest.')
    const manifest = await manifestResponse.json()
    const assets = [...new Set(Object.values(manifest).flatMap((entry) => [
      entry.file,
      ...(entry.css || []),
      ...(entry.assets || []),
    ]))]
    await Promise.all(assets.map(async (path) => {
      const asset = appUrl(path)
      const response = await fetch(asset)
      if (!response.ok) throw new Error(`Unable to precache ${asset}.`)
      await cache.put(asset, response)
    }))
  })())
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => (key.startsWith('demo-id-') || key.startsWith('profile-app-')) && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return

  event.respondWith((async () => {
    const cached = await caches.match(request)
    if (cached && request.mode !== 'navigate') return cached

    try {
      const response = await fetch(request)
      if (response.ok) {
        event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, response.clone())))
      }
      return response
    } catch {
      const fallback = cached || await caches.match(request)
      if (fallback) return fallback
      return request.mode === 'navigate' ? caches.match(appUrl()) : Response.error()
    }
  })())
})
