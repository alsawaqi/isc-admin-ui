import { defineNuxtRouteMiddleware, useAuth, navigateTo, useNuxtApp } from '#imports'
import { getAdminLandingPath } from '~/utils/adminAccess'

export default defineNuxtRouteMiddleware(async (to) => {
  if (!import.meta.client) return

  const nuxtApp = useNuxtApp()
  // During hydration the document still contains the original route's server HTML.
  const redirect = (path: string) => navigateTo(path, { external: nuxtApp.isHydrating, replace: true })
  const auth = useAuth()
  auth.hydrateFromStorage()
  const token = auth.token

  if (to.path.startsWith('/admin')) {
    if (!token) return redirect('/')

    try {
      await auth.fetchUser()

      if (to.path === '/admin' || to.path === '/admin/') {
        const landingPath = getAdminLandingPath(auth.permissions)
        if (landingPath !== '/admin') return redirect(landingPath)
      }
    } catch {
      if (auth.token === token) auth.logout()
      return redirect('/')
    }
  }

  if (to.path === '/' && token) {
    try {
      await auth.fetchUser()
      return redirect(getAdminLandingPath(auth.permissions))
    } catch {
      if (auth.token === token) auth.logout()
    }
  }
})
