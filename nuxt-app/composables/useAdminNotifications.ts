import type { AxiosInstance } from 'axios'
import { computed, nextTick, ref, watch } from 'vue'
import { canReceiveOrderAlerts } from '../utils/adminOrderAlerts'

type AdminNotification = {
  id: string | number
  title: string
  message: string | null
  read_at: string | null
  created_at: string | null
  is_new_order?: boolean
}

type Account = {
  token: string | null
  user: { id?: string | number } | null
  profileVerified: boolean
  permissions: string[]
}

const deniedHint = 'Allow notifications in your browser settings to enable alerts.'
const pollDelay = 20_000
const alertHint = 'New order alerts work while this admin tab is open and visible.'

export function useAdminNotifications(
  api: Pick<AxiosInstance, 'get' | 'post'>,
  auth: Account,
  active: () => boolean,
  inboxOpen: () => boolean,
) {
  const session = computed(() => active() && auth.profileVerified && auth.user ? auth.token : null)
  const accountId = computed(() => session.value ? auth.user?.id : undefined)
  const allowed = computed(() => canReceiveOrderAlerts(auth.permissions))
  const notices = ref<AdminNotification[]>([])
  const unread = computed(() => notices.value.filter(item => !item.read_at).length)
  const fetching = ref(false)
  const loadFailed = ref(false)
  const markFailed = ref(false)

  const showAlerts = computed(() => allowed.value && accountId.value != null)
  const alertsEnabled = ref(false)
  const alertsAvailable = ref(false)
  const requesting = ref(false)
  const alertStatus = ref(alertHint)
  const alertKey = computed(() => 'isc:order-alerts:' + accountId.value)
  let generation = 0
  let lastAlert: Notification | undefined
  let seen: Set<string> | undefined

  function syncAlerts() {
    if (!showAlerts.value) return
    // Android needs a service worker to display notifications. This client only uses foreground alerts.
    alertsAvailable.value = typeof window.Notification === 'function'
      && typeof window.Notification.requestPermission === 'function'
      && !/\bAndroid\b/i.test(window.navigator.userAgent)
    if (!alertsAvailable.value) {
      alertsEnabled.value = false
      alertStatus.value = 'Browser alerts are unavailable here. Use the notification bell.'
      return
    }
    const permission = window.Notification.permission
    if (permission === 'granted' && alertStatus.value === deniedHint) alertStatus.value = alertHint
    if (permission !== 'granted') {
      alertsEnabled.value = false
      alertStatus.value = permission === 'denied' ? deniedHint : alertHint
      return
    }
    try {
      alertsEnabled.value = window.localStorage.getItem(alertKey.value) === 'on'
    } catch {
      // Keep the choice in memory when this browser blocks storage.
    }
  }

  function setAlerts(enabled: boolean) {
    alertsEnabled.value = enabled
    alertStatus.value = alertHint
    if (!enabled) lastAlert?.close()
    try {
      if (enabled) window.localStorage.setItem(alertKey.value, 'on')
      else {
        window.localStorage.removeItem(alertKey.value)
        window.localStorage.removeItem(alertKey.value + ':latest')
      }
    } catch {
      // In restricted browsers the setting lasts only for this tab.
    }
  }

  async function toggleAlerts() {
    if (!showAlerts.value || !alertsAvailable.value || requesting.value) return
    if (alertsEnabled.value) return setAlerts(false)
    const current = generation
    requesting.value = true
    try {
      const result = window.Notification.permission === 'default'
        ? await window.Notification.requestPermission()
        : window.Notification.permission
      if (current !== generation) return
      if (result === 'granted') setAlerts(true)
      else syncAlerts()
    } catch {
      if (current === generation) alertStatus.value = 'Browser alerts are unavailable here. Use the notification bell.'
    } finally {
      if (current === generation) requesting.value = false
    }
  }

  function alertNewOrders(items: AdminNotification[]) {
    if (!showAlerts.value) return
    const orders = items.filter(item => item.is_new_order)
    // The first successful inbox read is history, even after a failed first poll.
    const fresh = orders.filter(item => !item.read_at && seen && !seen.has(String(item.id)))
    seen = new Set([...(seen ?? []), ...orders.map(item => String(item.id))].slice(-100))
    if (!fresh.length || !alertsEnabled.value) return
    const marker = alertKey.value + ':latest'
    try {
      const recent = new Set((window.localStorage.getItem(marker) ?? '').split(',').filter(Boolean))
      const ids = fresh.map(item => String(item.id))
      if (ids.every(id => recent.has(id))) return
      for (const id of ids) recent.add(id)
      window.localStorage.setItem(marker, [...recent].slice(-100).join(','))
    } catch {
      // Matching notification tags also coalesce simultaneous alerts in most browsers.
    }
    try {
      lastAlert?.close()
      lastAlert = new window.Notification('New order received', {
        body: 'Open the admin panel to review orders.',
        tag: 'isc-new-order',
      })
    } catch {
      setAlerts(false)
      alertStatus.value = 'Browser alerts are unavailable here. Use the notification bell.'
    }
  }

  let current: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let markOnOpen = false
  let savingReceipt = false

  function pause() {
    clearTimeout(timer)
    // On resume, refetch first. A cancelled receipt may already have reached Laravel.
    if (savingReceipt && inboxOpen()) markOnOpen = true
    savingReceipt = false
    current?.abort()
    current = undefined
    fetching.value = false
    if (window.navigator.onLine === false) loadFailed.value = true
  }

  async function markDisplayed(signal: AbortSignal) {
    const ids = notices.value.filter(item => !item.read_at).map(item => item.id)
    if (!ids.length) return
    try {
      await api.post('/api/notifications/mark-as-read', { ids }, { signal, timeout: 15000, silent: true })
      if (signal.aborted) return
      const now = new Date().toISOString()
      notices.value.forEach(item => { if (ids.includes(item.id)) item.read_at = now })
    } catch {
      if (!signal.aborted) markFailed.value = true
    }
  }

  async function refresh() {
    if (!session.value || document.hidden || window.navigator.onLine === false) return pause()
    syncAlerts()
    // Bell clicks, focus and visibility events share any pending request.
    if (current) return
    clearTimeout(timer)
    current = new AbortController()
    const { signal } = current
    fetching.value = true
    loadFailed.value = false
    try {
      const { data } = await api.get<{ data: AdminNotification[] }>('/api/notifications', {
        signal, timeout: 15000, silent: true,
      })
      if (signal.aborted) return
      if (!Array.isArray(data?.data)) throw new Error('Invalid notification list')
      notices.value = data.data.filter(item => allowed.value || !item.is_new_order)
      alertNewOrders(notices.value)
      await nextTick()
      if (signal.aborted) return
      const acknowledge = markOnOpen && inboxOpen()
      // A second open during the read receipt needs its own snapshot.
      markOnOpen = false
      if (acknowledge) {
        markFailed.value = false
        savingReceipt = true
        await markDisplayed(signal)
        if (!signal.aborted) savingReceipt = false
      }
    } catch {
      if (!signal.aborted) loadFailed.value = true
    } finally {
      if (!signal.aborted) {
        current = undefined
        fetching.value = false
        if (markOnOpen && !loadFailed.value && inboxOpen()) void refresh()
        else timer = setTimeout(refresh, pollDelay)
      }
    }
  }

  function openInbox() {
    markOnOpen = true
    void refresh()
  }

  watch([session, accountId, allowed], (_, __, onCleanup) => {
    if (!session.value) return
    if (!allowed.value && accountId.value != null) setAlerts(false)
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', pause)
    window.addEventListener('storage', syncAlerts)
    document.addEventListener('visibilitychange', refresh)
    onCleanup(() => {
      generation++
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', pause)
      window.removeEventListener('storage', syncAlerts)
      document.removeEventListener('visibilitychange', refresh)
      pause()
      markOnOpen = false
      notices.value = []
      seen = undefined
      lastAlert?.close()
      lastAlert = undefined
      requesting.value = false
      alertsEnabled.value = false
      alertStatus.value = alertHint
      loadFailed.value = false
      markFailed.value = false
    })
    void refresh()
  }, { immediate: true, flush: 'sync' })

  return {
    notices, unread, fetching, loadFailed, markFailed, openInbox,
    showAlerts, alertsEnabled, alertsAvailable, requesting, alertStatus, toggleAlerts,
  }
}
