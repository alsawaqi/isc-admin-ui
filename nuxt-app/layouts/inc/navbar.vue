<script setup lang="ts">
import { navigateTo, useHead, useNuxtApp, useRoute } from '#imports'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useAuth } from '~/stores/auth'
import type { AdminNavSection } from '~/utils/adminNavigation'
import { searchAdminPages } from '~/utils/adminPageSearch'
import { canReceiveOrderAlerts } from '~/utils/adminOrderAlerts'

const props = defineProps<{ sections: AdminNavSection[]; collapsed: boolean }>()
const emit = defineEmits<{ open: []; expand: [] }>()
const { $axios, $pusher } = useNuxtApp()
const auth = useAuth()
const route = useRoute()
const mounted = ref(false)
const accountName = computed(() => {
  const user = mounted.value ? auth.user : null
  return [user?.name, user?.User_Name].find(name => typeof name === 'string' && name.trim())?.trim() || 'Account'
})

const panel = ref<'search' | 'notifications' | 'account' | null>(null)
const header = ref<HTMLElement>()
const search = ref<HTMLInputElement>()
const bell = ref<HTMLButtonElement>()
const account = ref<HTMLButtonElement>()
const query = ref('')
const matches = computed(() => searchAdminPages(props.sections, query.value))
const active = ref(-1)

watch(matches, () => {
  active.value = -1
  document.getElementById('admin-pages')?.scrollTo(0, 0)
}, { flush: 'post' })

function closePanels() {
  panel.value = null
  active.value = -1
  query.value = ''
}

watch(() => route.fullPath, closePanels)

function dismiss(event: Event) {
  if (!(event.target instanceof Element) || !header.value?.contains(event.target)) {
    closePanels()
  } else if (panel.value && !event.target.closest('[data-panel="' + panel.value + '"]')) {
    closePanels()
  }
}

function escape(event: KeyboardEvent) {
  if (!panel.value) return
  event.preventDefault()
  event.stopPropagation()
  if (panel.value === 'account') account.value?.focus()
  if (panel.value === 'notifications') bell.value?.focus()
  closePanels()
}

function focusSearch(event: KeyboardEvent) {
  if (event.key !== '/' || event.defaultPrevented || event.isComposing ||
    event.ctrlKey || event.metaKey || event.altKey || header.value?.closest('[inert]')) return
  if (event.target instanceof Element &&
    event.target.closest('input, textarea, select, [contenteditable], [role="textbox"], [inert]')) return
  if (document.querySelector('dialog[open], .modal.show, [aria-modal="true"]')) return
  event.preventDefault()
  search.value?.focus()
}

function move(step: number) {
  panel.value = 'search'
  const count = matches.value.length
  if (!count) return
  active.value = active.value < 0 && step < 0 ? count - 1 : (active.value + step + count) % count
  nextTick(() => document.getElementById('admin-page-' + active.value)?.scrollIntoView({ block: 'nearest' }))
}

function visit(index: number) {
  const item = matches.value[index]
  if (panel.value !== 'search' || !item) return
  closePanels()
  search.value?.blur()
  return navigateTo(item.to)
}

type AdminNotification = {
  id: number | string
  title: string
  message: string | null
  read_at: string | null
  created_at: string | null
}

const notices = ref<AdminNotification[]>([])
const unread = computed(() => notices.value.filter(item => !item.read_at).length)
const fetching = ref(false)
const marking = ref(false)
const loadFailed = ref(false)
const markFailed = ref(false)
let version = 0
let requests = new AbortController()

useHead(() => ({ title: unread.value ? `(${unread.value}) ISC Admin` : 'ISC Admin' }))

function timeAgo(iso: string | null) {
  if (!iso) return ''
  const minutes = Math.floor((Date.now() - Date.parse(iso)) / 60000)
  if (!Number.isFinite(minutes)) return ''
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return minutes + ' min ago'
  if (minutes < 1440) return Math.floor(minutes / 60) + ' hr ago'
  const days = Math.floor(minutes / 1440)
  return days === 1 ? '1 day ago' : days + ' days ago'
}

async function fetchNotifications() {
  if (!auth.token || requests.signal.aborted) return
  const current = ++version
  fetching.value = true
  loadFailed.value = false
  try {
    const { data } = await $axios.get<{ data: AdminNotification[] }>('/api/notifications', { signal: requests.signal, timeout: 15000 })
    if (!Array.isArray(data?.data)) throw new Error('Invalid notification list')
    if (current === version) notices.value = data.data
  } catch {
    if (current === version) loadFailed.value = true
  } finally {
    if (current === version) fetching.value = false
  }
}

async function markAllRead() {
  const { signal } = requests
  if (signal.aborted || marking.value || !unread.value) return
  const current = version
  marking.value = true
  markFailed.value = false
  try {
    await $axios.post('/api/notifications/mark-as-read', undefined, { signal, timeout: 15000 })
    if (signal.aborted) return
    // An order may have arrived during the update. Let the server decide which ones are read.
    if (version !== current || fetching.value) await fetchNotifications()
    else {
      const now = new Date().toISOString()
      notices.value.forEach(item => { item.read_at ??= now })
    }
  } catch {
    if (!signal.aborted) markFailed.value = true
  } finally {
    if (!signal.aborted) marking.value = false
  }
}

async function toggleNotifications() {
  if (panel.value === 'notifications') return closePanels()
  panel.value = 'notifications'
  const { signal } = requests
  await fetchNotifications()
  if (panel.value === 'notifications' && !loadFailed.value && !fetching.value && !signal.aborted) await markAllRead()
}

const signingOut = ref(false)
async function logout() {
  if (signingOut.value) return
  signingOut.value = true
  const token = auth.token
  try {
    await $axios.post('/api/logout', undefined, { timeout: 8000 })
  } catch {
    // Clear local access even if the server cannot be reached.
  } finally {
    if (auth.token === token) {
      auth.logout()
      await navigateTo('/')
    }
    signingOut.value = false
  }
}
defineExpose({ logout })

onMounted(() => {
  mounted.value = true
  document.addEventListener('keydown', focusSearch)
  document.addEventListener('pointerdown', dismiss)
  document.addEventListener('focusin', dismiss)
  watch([() => auth.user && auth.token, () => canReceiveOrderAlerts(auth.permissions)], ([session, allowed], _, onCleanup) => {
    // Never reuse the previous account's inbox or cached order details after access changes.
    notices.value = []
    fetching.value = false
    marking.value = false
    markFailed.value = false
    loadFailed.value = false
    if (!session) return
    requests = new AbortController()
    onCleanup(() => {
      ++version
      requests.abort()
    })
    void fetchNotifications()
    if (allowed) {
      const channel = $pusher?.subscribe('orders')
      channel?.bind('order.placed', fetchNotifications)
      onCleanup(() => {
        channel?.unbind('order.placed', fetchNotifications)
        $pusher?.unsubscribe('orders')
      })
    }
  }, { immediate: true, flush: 'sync' })
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', focusSearch)
  document.removeEventListener('pointerdown', dismiss)
  document.removeEventListener('focusin', dismiss)
})
</script>

<template>
  <header ref="header" class="admin-bar" @keydown.esc="escape">
    <button type="button" class="bar-action drawer-trigger" data-drawer-open
      aria-label="Open navigation" aria-controls="admin-sidebar" @click="emit('open')">
      <i class="ri-menu-line" aria-hidden="true" />
    </button>
    <button v-if="collapsed" type="button" class="bar-action expand-trigger" data-sidebar-expand
      aria-label="Expand sidebar" aria-controls="admin-sidebar" @click="emit('expand')">
      <i class="ri-menu-unfold-line" aria-hidden="true" />
    </button>

    <div class="page-search" data-panel="search">
      <i class="ri-search-line" aria-hidden="true" />
      <input ref="search" v-model="query" type="text" role="combobox" autocomplete="off"
        placeholder="Search pages" aria-label="Search pages" aria-keyshortcuts="/" aria-autocomplete="list"
        :aria-expanded="panel === 'search'" aria-controls="admin-pages"
        :aria-activedescendant="active >= 0 ? 'admin-page-' + active : undefined"
        @focus="panel = 'search'" @click="panel = 'search'" @input="panel = 'search'"
        @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)"
        @keydown.enter="!$event.isComposing && visit(Math.max(active, 0))">
      <kbd v-if="panel !== 'search'" aria-hidden="true">/</kbd>
      <div v-show="panel === 'search'" class="bar-popup bar-results">
        <ul id="admin-pages" role="listbox" aria-label="Pages">
          <li v-for="(item, index) in matches" :id="'admin-page-' + index" :key="item.to"
            role="option" :aria-selected="index === active"
            @mousedown.prevent @click="visit(index)">
            <span>{{ item.label }}</span>
            <small>{{ item.group }}</small>
          </li>
        </ul>
        <p v-if="!matches.length" role="status">No matching pages</p>
      </div>
    </div>

    <div class="bar-notices" data-panel="notifications">
      <button ref="bell" class="bar-action" type="button" @click="toggleNotifications"
        :aria-label="unread ? 'Notifications, ' + unread + ' unread' : 'Notifications'"
        :aria-expanded="panel === 'notifications'" aria-controls="admin-notifications">
        <i class="ri-notification-3-line" aria-hidden="true" />
        <span v-if="unread" class="unread-count">{{ unread }}</span>
      </button>
      <div v-show="panel === 'notifications'" id="admin-notifications" class="bar-popup bar-notifications">
        <strong>Notifications</strong>
        <p v-if="loadFailed" role="alert">
          Couldn’t load notifications.
          <button type="button" @click="fetchNotifications">Try again</button>
        </p>
        <p v-else-if="markFailed && unread" role="alert">
          Couldn’t mark notifications as read.
          <button type="button" @click="markAllRead">Try again</button>
        </p>
        <ul v-if="notices.length" tabindex="0" aria-label="Recent notifications">
          <li v-for="item in notices" :key="item.id">
            <span>{{ item.title }}</span>
            <small v-if="item.message">{{ item.message }}</small>
            <time v-if="item.created_at" :datetime="item.created_at">{{ timeAgo(item.created_at) }}</time>
          </li>
        </ul>
        <p v-else-if="!loadFailed" role="status">{{ fetching ? 'Loading notifications…' : 'No notifications' }}</p>
      </div>
    </div>
    <span class="bar-rule" aria-hidden="true" />
    <div class="bar-profile" data-panel="account">
      <button ref="account" type="button" class="profile-trigger" :aria-label="'Account, ' + accountName"
        :aria-expanded="panel === 'account'" aria-controls="admin-account"
        @click="panel = panel === 'account' ? null : 'account'">
        <span class="bar-avatar" aria-hidden="true">{{ accountName.slice(0, 1).toUpperCase() }}</span>
        <span class="profile-name">{{ accountName }}</span>
        <i class="ri-arrow-down-s-line" aria-hidden="true" />
      </button>
      <div v-show="panel === 'account'" id="admin-account" class="bar-popup bar-account">
        <strong>{{ accountName }}</strong>
        <button type="button" :disabled="signingOut" @click="logout">
          <i class="ri-logout-box-r-line" aria-hidden="true" />
          {{ signingOut ? 'Signing out…' : 'Sign out' }}
        </button>
      </div>
    </div>
  </header>
</template>

<style scoped>
.admin-bar {
  --bar-pad: clamp(16px, 2.2vw, 36px);
  --bar-accent: #175be8;
  --bar-hover: color-mix(in srgb, var(--bar-accent) 9%, var(--admin-surface));
  position: sticky;
  top: 0;
  z-index: 1010;
  height: 72px;
  padding-inline: var(--bar-pad);
  display: flex;
  align-items: center;
  gap: 16px;
  background: var(--admin-surface);
  color: var(--admin-text);
  border-bottom: 1px solid var(--admin-border);
  font-size: 15px;
  line-height: 1.4;
}

.admin-bar button {
  cursor: pointer;
  background: transparent;
  color: inherit;
  padding: 0;
  border: 0;
  border-radius: 9px;
}

.admin-bar :is(button, ul):focus-visible {
  outline: 3px solid var(--bar-accent);
  outline-offset: 2px;
}

.admin-bar i {
  font-size: 21px;
  line-height: 1;
}

.admin-bar .bar-action {
  position: relative;
  flex: 0 0 42px;
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
}

.admin-bar .drawer-trigger { display: none; }
.bar-action i { font-size: 23px; }
.bar-notices { margin-inline-start: auto; }
.bar-profile, .bar-notices, .page-search { position: relative; }
.bar-rule { background: var(--admin-border); width: 1px; height: 32px; }
.bar-action:hover, .admin-bar button[aria-expanded="true"] { background: var(--bar-hover); }

.page-search {
  display: flex;
  align-items: center;
  min-width: 0;
  flex: 0 1 495px;
  color: var(--admin-muted);
}

.page-search > i, .page-search kbd { position: absolute; pointer-events: none; }
.page-search > i { inset-inline-start: 14px; }
.page-search kbd {
  inset-inline-end: 12px;
  padding: 1px 8px;
  border: 1px solid var(--admin-border);
  border-radius: 6px;
  color: inherit;
  background: var(--admin-surface);
  font: inherit;
}

.page-search input {
  width: 100%;
  min-width: 0;
  height: 42px;
  padding-block: 0;
  padding-inline: 46px;
  color: var(--admin-text);
  background: var(--admin-bg);
  border: 1px solid var(--admin-border);
  border-radius: 9px;
  font: inherit;
  font-size: 16px;
}

.page-search input::placeholder { color: var(--admin-muted); opacity: 1; }
.page-search input:focus {
  padding-inline-end: 12px;
  border-color: var(--bar-accent);
  box-shadow: 0 0 0 3px rgb(23 91 232 / 14%);
}

.unread-count {
  position: absolute;
  inset-block-start: 0;
  inset-inline-end: 0;
  min-width: 18px;
  padding-inline: 4px;
  border-radius: 10px;
  color: white;
  background: #c82b42;
  font-size: 11px;
  font-weight: 700;
  line-height: 18px;
}

.admin-bar .profile-trigger {
  display: flex;
  align-items: center;
  min-height: 44px;
  gap: 10px;
  padding-inline: 4px;
  font-weight: 600;
}

.profile-name { max-width: 18vw; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bar-avatar {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: #dcebff;
  color: #124fbf;
  font-size: 18px;
  font-weight: 700;
  display: grid;
  place-items: center;
}

.bar-popup {
  position: absolute;
  top: calc(100% + 9px);
  inset-inline-end: 0;
  z-index: 1;
  background: var(--admin-surface);
  color: var(--admin-text);
  border: 1px solid var(--admin-border);
  box-shadow: 0 12px 34px rgb(10 32 70 / 14%);
  border-radius: 13px;
  overflow-wrap: anywhere;
  padding: 6px;
  font-size: 14px;
  max-height: calc(100dvh - 86px);
  overflow-y: auto;
  overscroll-behavior: contain;
}

.bar-popup strong { display: block; padding: 10px 12px 14px; border-bottom: 1px solid var(--admin-border); }
.bar-popup p { margin: 0; padding: 14px 12px; color: var(--admin-muted); }
.bar-popup p button { text-decoration: underline; }
.bar-popup ul {
  padding: 0;
  margin: 0;
  max-height: min(400px, 52dvh);
  overflow-y: auto;
  overscroll-behavior: contain;
}

.bar-popup li { display: grid; gap: 2px; padding: 10px 12px; }
.bar-popup li span { font-weight: 600; }
.bar-popup small, .bar-popup time { color: var(--admin-muted); font-size: 13px; }
.bar-popup time { margin-top: 4px; font-size: 12px; }
.bar-results li { border-radius: 8px; cursor: pointer; }
.bar-results li:is(:hover, [aria-selected="true"]), .bar-account button:hover { background: var(--bar-hover); }
.bar-results { inset-inline-start: 0; min-width: 300px; }
.bar-notifications { width: 355px; }
.bar-notifications li + li { border-top: 1px solid var(--admin-border); }
.bar-account { width: min(240px, 90vw); }
.bar-account button {
  display: flex;
  align-items: center;
  padding: 11px 12px;
  width: 100%;
  margin-top: 4px;
  gap: 10px;
}

@media not all and (min-width: 1100px) {
  .admin-bar .drawer-trigger { display: grid; }
  .admin-bar .expand-trigger { display: none; }
}

@media (max-width: 760px) {
  .admin-bar { height: 64px; gap: 8px; --bar-pad: 12px; }
  .profile-name, .profile-trigger i, .bar-rule, .page-search kbd { display: none; }
  .page-search input { padding-inline: 36px 6px; }
  .page-search > i { inset-inline-start: auto; margin-inline-start: 10px; font-size: 18px; }
  .page-search, .bar-notices { position: static; }
  .bar-results, .bar-notifications { inset-inline: var(--bar-pad); min-width: 0; width: auto; top: 95%; }
}

@media (max-width: 375px) {
  .admin-bar { gap: 3px; --bar-pad: 8px; }
  .page-search > i { display: none; }
  .page-search input { padding-inline: 10px; }
}
</style>
