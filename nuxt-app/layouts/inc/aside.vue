<script setup lang="ts">
import { useNuxtApp, useRoute } from '#imports'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AdminNavEntry from '~/components/AdminNavEntry.vue'
import { useAuth } from '~/stores/auth'
import { activeAdminDestination, type AdminNavSection } from '~/utils/adminNavigation'
import { getAdminLandingPath } from '~/utils/adminAccess'

const props = defineProps<{ sections: AdminNavSection[] }>()
const emit = defineEmits<{ close: [], 'toggle-collapse': [], logout: [] }>()
const route = useRoute()
const auth = useAuth()
const { $axios, $beams } = useNuxtApp()
const activeTo = computed(() => activeAdminDestination(route.path, route.meta.permission))
const landing = computed(() => props.sections.length ? getAdminLandingPath(auth.permissions) : '/admin')
const menu = ref<HTMLElement | null>(null)

function revealActivePage() {
  menu.value?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' })
}
watch([activeTo, () => props.sections], revealActivePage, { flush: 'post' })

// The browser subscription belongs to the admin session, even when the drawer is hidden.
const prompt = ref<HTMLDialogElement | null>(null)
const showPrompt = ref(false)
const isEnabling = ref(false)
const errorMessage = ref('')
const canReceiveOrders = computed(() => auth.permissions.includes('orders placed'))

// Collect basic device info from browser
const parseBrowserInfo = (ua: string) => {
  ua = ua || ''

  // Order matters (Edge before Chrome, etc.)
  if (ua.includes('Edg/')) {
    const match = ua.match(/Edg\/([\d.]+)/)
    return { name: 'Edge', version: match?.[1] || null }
  }

  if (ua.includes('OPR/') || ua.includes('Opera')) {
    const match = ua.match(/OPR\/([\d.]+)/) || ua.match(/Opera\/([\d.]+)/)
    return { name: 'Opera', version: match?.[1] || null }
  }

  if (ua.includes('Chrome/')) {
    const match = ua.match(/Chrome\/([\d.]+)/)
    return { name: 'Chrome', version: match?.[1] || null }
  }

  if (ua.includes('Firefox/')) {
    const match = ua.match(/Firefox\/([\d.]+)/)
    return { name: 'Firefox', version: match?.[1] || null }
  }

  if (ua.includes('Safari/') && ua.includes('Version/')) {
    const match = ua.match(/Version\/([\d.]+)/)
    return { name: 'Safari', version: match?.[1] || null }
  }

  return { name: null, version: null }
}

const parseOSInfo = (ua: string) => {
  ua = ua || ''

  if (ua.includes('Windows NT 10.0')) {
    return { name: 'Windows', version: '10' }
  }
  if (ua.includes('Windows NT 6.3')) {
    return { name: 'Windows', version: '8.1' }
  }
  if (ua.includes('Windows NT 6.2')) {
    return { name: 'Windows', version: '8' }
  }
  if (ua.includes('Windows NT 6.1')) {
    return { name: 'Windows', version: '7' }
  }

  if (ua.includes('Mac OS X')) {
    const match = ua.match(/Mac OS X ([\d_]+)/)
    return {
      name: 'macOS',
      version: match?.[1]?.replace(/_/g, '.') || null,
    }
  }

  if (ua.includes('Android')) {
    const match = ua.match(/Android ([\d.]+)/)
    return {
      name: 'Android',
      version: match?.[1] || null,
    }
  }

  if (ua.includes('iPhone OS') || ua.includes('iPad; CPU OS')) {
    const match = ua.match(/OS ([\d_]+)/)
    return {
      name: 'iOS',
      version: match?.[1]?.replace(/_/g, '.') || null,
    }
  }

  return { name: null, version: null }
}

const buildDevicePayload = (deviceId: string) => {
  const ua = navigator.userAgent || ''
  const { userAgentData } = navigator as Navigator & { userAgentData?: { platform?: string } }
  const platform = userAgentData?.platform || navigator.platform || 'unknown'

  const browser = parseBrowserInfo(ua)
  const os = parseOSInfo(ua)

  return {
    device_id: deviceId,
    device_name: `${browser.name || 'Browser'} on ${os.name || platform}`,
    browser_name: browser.name,
    browser_version: browser.version,
    os_name: os.name || platform,
    os_version: os.version,
    user_agent: ua,
  }
}

const deviceRequests = new AbortController()
onBeforeUnmount(() => deviceRequests.abort())

async function enableNotifications() {
  const session = auth.token
  const stillAllowed = () => !deviceRequests.signal.aborted && auth.token === session && canReceiveOrders.value
  if (isEnabling.value) return
  if (!session || !stillAllowed()) {
    errorMessage.value = 'You do not have permission to enable order notifications.'
    return
  }
  if (!$beams) {
    errorMessage.value = 'Notifications are unavailable. Please try again later.'
    return
  }

  isEnabling.value = true
  errorMessage.value = ''
  try {
    await $beams.start()
    const deviceId = await $beams.getDeviceId()
    if (!stillAllowed()) return
    if (!deviceId) {
      errorMessage.value = 'Could not register this device for notifications.'
      return
    }

    await $beams.addDeviceInterest('admins')
    if (!stillAllowed()) return
    try {
      await $axios.post('/api/notification-devices', buildDevicePayload(deviceId), {
        signal: deviceRequests.signal, timeout: 10000,
      })
    } catch {
      if (!stillAllowed()) return
      // The push subscription works independently of the device list.
      console.warn('Unable to register the notification device in the admin device list.')
    }
    prompt.value?.close()
  } catch {
    errorMessage.value = 'Could not enable notifications. Please check your browser permissions.'
  } finally {
    // Finish the pending Beams operation before removing a revoked subscription.
    if (!canReceiveOrders.value) await disableNotificationsOnThisBrowser(session)
    isEnabling.value = false
  }
}

async function disableNotificationsOnThisBrowser(session: string) {
  if (!$beams) return
  try {
    const deviceId = await $beams.getDeviceId()
    if (!deviceId || canReceiveOrders.value || (auth.token && auth.token !== session)) return
    await $beams.stop()
    if (deviceRequests.signal.aborted || auth.token !== session) return
    await $axios.post('/api/notification-devices/disable', { device_id: deviceId }, { signal: deviceRequests.signal })
  } catch {
    if (deviceRequests.signal.aborted) return
    console.warn('Unable to disable order notifications on this browser.')
  }
}

onMounted(() => {
  if (!('Notification' in window)) return
  // The layout persists across routes. Each navigation can refresh this permission.
  watch(canReceiveOrders, async allowed => {
    if (!allowed) {
      prompt.value?.close()
      showPrompt.value = false
      if (auth.token && !isEnabling.value) await disableNotificationsOnThisBrowser(auth.token)
      return
    }
    if (Notification.permission === 'default') {
      errorMessage.value = ''
      showPrompt.value = true
      await nextTick()
      if (canReceiveOrders.value) prompt.value?.showModal()
    }
  }, { immediate: true })
})
</script>

<template>
  <div class="admin-rail">
    <div class="rail-header">
      <NuxtLink class="rail-brand" :to="landing" :prefetch="false" @click="emit('close')">
        <span>ISC</span> Admin
      </NuxtLink>
      <button
        type="button"
        data-sidebar-collapse
        aria-label="Collapse sidebar"
        title="Collapse sidebar"
        @click="emit('toggle-collapse')"
      >
        <i class="ri-arrow-left-s-line" aria-hidden="true"></i>
      </button>
      <button
        type="button"
        data-drawer-close
        aria-label="Close navigation"
        @focus="revealActivePage"
        @click="emit('close')"
      >
        <i class="ri-close-line" aria-hidden="true"></i>
      </button>
    </div>

    <nav ref="menu" aria-label="Admin navigation" class="rail-nav">
      <div v-for="section in sections" :key="section.label" class="rail-section">
        <div class="rail-title">{{ section.label }}</div>
        <ul :aria-label="section.label">
          <AdminNavEntry
            v-for="item in section.items"
            :key="item.to || item.label"
            :item="item"
            :active-to="activeTo"
            @select="emit('close')"
          />
        </ul>
      </div>
    </nav>

    <div class="rail-footer">
      <button type="button" @click="emit('close'); emit('logout')">
        <i class="ri-logout-box-r-line" aria-hidden="true"></i>
        Sign out
      </button>
    </div>
  </div>

  <Teleport v-if="showPrompt" to="body">
    <dialog ref="prompt" class="orders-prompt" aria-labelledby="orders-prompt-title" @close="showPrompt = false">
      <h2 id="orders-prompt-title">Enable order notifications</h2>
      <p>Get an alert when a new order is placed. Your browser will ask for permission.</p>
      <p v-if="errorMessage" role="alert">{{ errorMessage }}</p>
      <div class="prompt-actions">
        <button type="button" @click="prompt?.close()">Not now</button>
        <button type="button" :disabled="isEnabling" @click="enableNotifications">
          {{ isEnabling ? 'Enabling…' : 'Allow notifications' }}
        </button>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.admin-rail {
  height: 100%;
  width: 100%;
  display: flex;
  flex-direction: column;
  background: #101c32;
  color: #f7faff;
  color-scheme: dark;
}
.admin-rail button, .rail-brand {
  background: transparent;
  color: inherit;
  padding: 0;
  border: 0;
  border-radius: 9px;
  font-family: inherit;
  text-decoration: none;
  display: flex;
  align-items: center;
}
.admin-rail button:hover { background: #233957; color: #fff; }
.admin-rail button:focus-visible, .rail-brand:focus-visible {
  outline: 2px solid #d0e3ff;
  outline-offset: 1px;
}
.rail-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 15px 10px 15px 22px;
}
.rail-brand { font-size: 19px; font-weight: 600; gap: 10px; }
.rail-brand span {
  display: grid;
  place-items: center;
  width: 76px;
  height: 39px;
  border: 2px solid currentColor;
  border-radius: 50%;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: -0.04em;
  line-height: 1;
  color: inherit;
}
.rail-header button {
  height: 42px;
  width: 42px;
  justify-content: center;
  font-size: 22px;
}
.rail-header button[data-drawer-close] { display: none; }
.rail-nav {
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-color: #435574 transparent;
  scrollbar-width: thin;
  padding: 20px 11px 16px;
}
.rail-section + .rail-section { margin-top: 22px; }
.rail-title {
  color: #aac4e4;
  padding: 0 13px 10px;
  font-weight: 700;
  font-size: 12px;
  line-height: 18px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
.rail-section ul { margin: 0; padding: 0; list-style: none; }
.rail-footer { padding: 0 11px max(10px, env(safe-area-inset-bottom)); }
.rail-footer::before {
  content: '';
  display: block;
  height: 1px;
  margin: 0 12px 9px;
  background: #425572;
}
.rail-footer button {
  gap: 14px;
  font-weight: 500;
  font-size: 15px;
  min-height: 44px;
  width: 100%;
  padding: 8px 13px;
}
.rail-footer button i { font-size: 20px; line-height: 1; }
@media not all and (min-width: 1100px) {
  .rail-header button[data-drawer-close] { display: flex; }
  .rail-header button[data-sidebar-collapse] { display: none; }
}
.orders-prompt {
  position: fixed;
  inset: 0;
  margin: auto;
  padding: 24px;
  border: 0;
  border-radius: 16px;
  width: min(440px, 92vw);
  max-height: 92dvh;
  overflow: auto;
  background: #fff;
  color: #101c32;
  box-shadow: 0 14px 48px rgb(12 24 46 / 16%);
}
.orders-prompt::backdrop { background: rgb(12 24 46 / 48%); }
.orders-prompt h2 {
  color: #101c32;
  font-size: 20px !important;
  line-height: 1.35 !important;
  font-weight: 700;
  margin: 0;
}
.orders-prompt p { margin: 12px 0 0; color: #4a5c77; font-size: 15px; }
.orders-prompt [role="alert"] { color: #b42318; }
.prompt-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 22px;
}
.prompt-actions button {
  padding: 10px 14px;
  border-radius: 9px;
  background: #eff3f9;
  color: #253653;
  font-size: 14px;
  min-height: 44px;
  font-weight: 600;
}
.prompt-actions button:last-child { color: #fff; background: #175be8; }
.prompt-actions button:disabled { opacity: 0.65; }
.prompt-actions button:focus-visible { outline: 2px solid #175be8; outline-offset: 2px; }
</style>
