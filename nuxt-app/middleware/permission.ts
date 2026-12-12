import { defineNuxtRouteMiddleware, navigateTo } from '#imports'
import { useAuth } from '~/stores/auth'

export default defineNuxtRouteMiddleware((to) => {
  if (!import.meta.client) return

  const auth = useAuth()
  if (!auth.token || !auth.profileVerified) {
    return navigateTo('/')
  }

  const metaPermission = to.meta?.permission ?? to.meta?.permissions
  const requiredPermissions = Array.isArray(metaPermission)
    ? metaPermission.filter((value): value is string => typeof value === 'string')
    : typeof metaPermission === 'string'
      ? [metaPermission]
      : []

  // The global guard has already validated this profile. An empty permission
  // list is a valid response, not a reason to fetch the same profile again.
  if (requiredPermissions.some(permission => !auth.permissions.includes(permission))) {
    return navigateTo({ path: '/403', query: { from: to.fullPath } })
  }
})
