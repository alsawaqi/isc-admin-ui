// Remove this legacy push registration only. Preserve site caches and other workers.
self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    try {
      const subscription = await self.registration.pushManager?.getSubscription()
      await subscription?.unsubscribe()
    } catch {
      // Browser policies can block access to push subscriptions.
    } finally {
      await self.registration.unregister()
    }
  })())
})
