import { clearNuxtState, useNuxtApp } from '#imports'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  adminProfile,
  clearAdminSession,
  readAdminSession,
  refreshAdminProfile,
  saveAdminSession,
} from '~/utils/adminSession.js'

export const useAuth = defineStore('auth', () => {
  const user = ref<ReturnType<typeof adminProfile>>(null)
  const permissions = computed<string[]>(() => user.value?.permissions ?? [])
  const token = ref<string | null>(null)

  const profileVerified = ref(false)
  let pending: { token: string; controller: AbortController; result: Promise<boolean> } | undefined

  function invalidateProfile() {
    profileVerified.value = false
    pending?.controller.abort()
    pending = undefined
  }

  const setAuth = (account: unknown, accessToken: string, remember = false) => {
    invalidateProfile()
    user.value = adminProfile(account)
    token.value = accessToken
    if (import.meta.client) saveAdminSession(accessToken, user.value, remember)
  }

  const logout = () => {
    invalidateProfile()
    user.value = null
    token.value = null
    if (import.meta.client) {
      clearAdminSession()
      clearNuxtState('product-activation-return')
    }
  }

  const hydrateFromStorage = () => {
    if (!import.meta.client || token.value) return
    const session = readAdminSession()
    token.value = session?.token ?? null
    user.value = session?.user ?? null
  }

  // Share overlapping requests only. A subsequent navigation must revalidate even
  // if the last successful check was only a moment ago.
  const fetchUser = () => {
    const requestedToken = token.value
    if (!requestedToken) return Promise.resolve(false)
    if (pending?.token === requestedToken) return pending.result

    const { $axios } = useNuxtApp()
    const controller = new AbortController()
    const current = () => !controller.signal.aborted && token.value === requestedToken
    const result = $axios.get('/api/user', { signal: controller.signal })
      .then(({ data }) => {
        if (!current()) return false
        const profile = adminProfile(data)
        if (!profile) throw new Error('Invalid admin profile')
        user.value = profile
        profileVerified.value = true
        if (import.meta.client) refreshAdminProfile(requestedToken, profile)
        return true
      })
      .catch(error => {
        if (!current()) return false
        throw error
      })
      .finally(() => {
        if (pending?.controller === controller) pending = undefined
      })

    pending = { token: requestedToken, controller, result }
    return result
  }

  return { user, permissions, token, profileVerified, setAuth, logout, hydrateFromStorage, fetchUser }
})
