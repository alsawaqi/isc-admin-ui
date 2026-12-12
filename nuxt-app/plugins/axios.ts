// plugins/axios.ts
import axios, { type AxiosInstance } from 'axios'
import NProgress from 'nprogress'
import 'nprogress/nprogress.css'
import { defineNuxtPlugin, useRouter, useRuntimeConfig } from '#app'
import { useAuth } from '~/stores/auth'

declare module 'axios' {
  interface AxiosRequestConfig {
    // Background inbox checks must not start or finish the page navigation indicator.
    silent?: boolean
  }
}

declare module '#app' {
  interface NuxtApp {
    $axios: AxiosInstance
  }
}

export default defineNuxtPlugin((nuxtApp) => {
  const config = useRuntimeConfig()
  const router = useRouter()
  const auth = useAuth()

  const instance = axios.create({
    baseURL: config.public.apiBase as string,
    withCredentials: true,
  })

  function getCookie(name: string): string | null {
    const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'))
    return match ? match[2] ?? null : null
  }

  instance.interceptors.request.use((config) => {
    if (import.meta.client) {
      if (!config.silent) NProgress.start()
      if (config.url !== '/api/login') {
        auth.hydrateFromStorage()
        if (auth.token) config.headers.Authorization = `Bearer ${auth.token}`
      }

      const csrfToken = getCookie('XSRF-TOKEN')
      if (csrfToken) {
        config.headers['X-XSRF-TOKEN'] = decodeURIComponent(csrfToken)
      }
    }

    return config
  })

  instance.interceptors.response.use(
    (response) => {
      if (import.meta.client && !response.config.silent) NProgress.done()
      return response
    },
    async (error) => {
      if (import.meta.client) {
        if (!error.config?.silent) NProgress.done()
        const status = error.response?.status
        const sentToken = error.config?.headers?.Authorization

        // An earlier request can expire after the user has signed in again.
        if ((status === 401 || status === 419) && auth.token && sentToken === `Bearer ${auth.token}`) {
          auth.logout()
          // The initial route guard owns redirects until hydration finishes.
          if (!nuxtApp.isHydrating) await router.replace('/')
        }
      }

      return Promise.reject(error)
    }
  )

  return {
    provide: {
      axios: instance
    }
  }
})
