import { defineNuxtRouteMiddleware, navigateTo } from '#imports'
import { useAuth } from '~/stores/auth'

export default defineNuxtRouteMiddleware(async (to) => {
  if (!import.meta.client) return

  const auth = useAuth()
  if (!auth.token) {
    return navigateTo('/')
  }

  const metaPermission = to.meta?.permission ?? to.meta?.permissions
  const requiredPermissions = Array.isArray(metaPermission)
    ? metaPermission.filter((value): value is string => typeof value === 'string')
    : typeof metaPermission === 'string'
      ? [metaPermission]
      : []

  if (!requiredPermissions.length) return

  try {
    if (!auth.permissions.length) {
      await auth.fetchUser()
    }

    const missingPermissions = requiredPermissions.filter(
      (permission) => !auth.permissions.includes(permission),
    )

    if (missingPermissions.length) {
      return navigateTo({
        path: '/403',
        query: { from: to.fullPath },
      })
    }
  } catch {
    return navigateTo('/')
  }
})
