import { defineNuxtRouteMiddleware, useAuth, navigateTo, preloadRouteComponents, useNuxtApp } from '#imports'
import { getAdminLandingPath } from '~/utils/adminAccess'

export default defineNuxtRouteMiddleware(async (to) => {
  if (!import.meta.client) return

  const nuxtApp = useNuxtApp()
  // During hydration the document still contains the original route's server HTML.
  const redirect = (path: string) => navigateTo(path, { external: nuxtApp.isHydrating, replace: true })
  const auth = useAuth()
  auth.hydrateFromStorage()
  const token = auth.token

  const adminRoute = to.path.startsWith('/admin')
  if (!adminRoute && to.path !== '/') return
  if (!token) return adminRoute ? redirect('/') : undefined

  // Warm only the page module of a previously verified destination. Rendering
  // and page reads still wait for the server and the permission middleware.
  const permission = to.meta.permission
  if (adminRoute && !nuxtApp.isHydrating && auth.profileVerified &&
    typeof permission === 'string' && auth.permissions.includes(permission)) {
    void preloadRouteComponents(to.path).catch(() => {
      // Normal route loading can retry if this speculative request failed.
    })
  }

  try {
    const verified = await auth.fetchUser()
    if (!verified || auth.token !== token) {
      // An expired token must still leave a protected page during hydration.
      if (!auth.token) return adminRoute ? redirect('/') : undefined
      return false
    }
    if (to.path === '/' || to.path === '/admin' || to.path === '/admin/') {
      const landingPath = getAdminLandingPath(auth.permissions)
      if (to.path === '/' || landingPath !== '/admin') return redirect(landingPath)
    }
  } catch {
    if (auth.token && auth.token !== token) return false
    if (auth.token === token) auth.logout()
    if (adminRoute) return redirect('/')
  }
})
