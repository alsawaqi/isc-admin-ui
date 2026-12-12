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

  const setAuth = (account: unknown, accessToken: string, remember = false) => {
    user.value = adminProfile(account)
    token.value = accessToken
    if (import.meta.client) saveAdminSession(accessToken, user.value, remember)
  }

  const logout = () => {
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

  const fetchUser = async () => {
    const requestedToken = token.value
    if (!requestedToken) return

    const { $axios } = useNuxtApp()
    const { data } = await $axios.get('/api/user')
    if (token.value !== requestedToken) return

    user.value = adminProfile(data)
    if (import.meta.client) refreshAdminProfile(requestedToken, user.value)
  }

  return { user, permissions, token, setAuth, logout, hydrateFromStorage, fetchUser }
})
