import { defineNuxtPlugin } from '#app'

export default defineNuxtPlugin(() => {
  void retireLegacyPush()
})

async function retireLegacyPush() {
  // Request the self-retiring script on the next visit, even for a versioned URL.
  // Never register a worker for browsers that did not previously use push.
  try {
    const registration = await navigator.serviceWorker?.getRegistration('/')
    if (!registration?.active || registration.installing || registration.waiting) return
    const url = new URL(registration.active.scriptURL)
    if (url.origin !== location.origin || !['/service-worker.js', '/beams-sw.js'].includes(url.pathname)) return
    await registration.update()
  } catch {
    // The normal browser update check will retry after an offline visit.
  }
}
