// Nuxt client boundary for the navigation tests. Pinia and both guards run unchanged.
export const app = {}
export const defineNuxtRouteMiddleware = guard => guard
export const useNuxtApp = () => app
export const useAuth = () => app.auth
export const navigateTo = (to, options) => ({ to, options })
export const preloadRouteComponents = async path => { app.preloaded.push(path) }
export const clearNuxtState = () => {}
