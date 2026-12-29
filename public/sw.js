// Notifications only. No fetch handler and no caching, so it can never serve an old version of the site.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

self.addEventListener('push', event => {
  let data = {}
  try { data = event.data.json() } catch { /* show a generic message */ }
  event.waitUntil(self.registration.showNotification(data.title || 'לוח אישי', {
    body: data.body || '',
    tag: data.tag,
    icon: '/icon-192.png',
    lang: data.lang,
    dir: data.lang === 'en' ? 'ltr' : 'rtl',
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window' })
    return open ? open.focus() : self.clients.openWindow('/')
  })())
})
