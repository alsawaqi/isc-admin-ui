<script setup lang="ts">
import { useRoute } from '#imports'
import { computed, ref, watch } from 'vue'
import AdminNavEntry from '~/components/AdminNavEntry.vue'
import { useAuth } from '~/stores/auth'
import { activeAdminDestination, type AdminNavSection } from '~/utils/adminNavigation'
import { getAdminLandingPath } from '~/utils/adminAccess'

const props = defineProps<{ sections: AdminNavSection[] }>()
const emit = defineEmits<{ close: [], 'toggle-collapse': [], logout: [] }>()
const route = useRoute()
const auth = useAuth()
const activeTo = computed(() => activeAdminDestination(route.path, route.meta.permission))
const landing = computed(() => props.sections.length ? getAdminLandingPath(auth.permissions) : '/admin')
const menu = ref<HTMLElement | null>(null)

function revealActivePage() {
  menu.value?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' })
}
watch([activeTo, () => props.sections], revealActivePage, { flush: 'post' })
</script>

<template>
  <div class="admin-rail">
    <div class="rail-header">
      <NuxtLink class="rail-brand" :to="landing" prefetch-on="interaction" @click="emit('close')">
        <img src="/logo.jpg" width="86" height="42" alt="ISC">
        <span>Admin</span>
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
</template>

<style scoped>
.admin-rail {
  height: 100%;
  width: 100%;
  display: flex;
  flex-direction: column;
  background: var(--rail-ink);
  color: #f7faff;
  color-scheme: dark;
}
.admin-rail button, .rail-brand {
  background: transparent;
  color: inherit;
  padding: 0;
  border: 0;
  border-radius: 3px;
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
  padding: 14px 10px 14px 18px;
  min-height: 72px;
  border-block-end: 1px solid #345275;
  background: #081c35;
}
.rail-brand { gap: 12px; }
.rail-brand span {
  font: 700 21px/1.2 var(--isc-face);
  text-transform: uppercase;
  letter-spacing: .055em;
}
.rail-brand img {
  display: block;
  width: 86px;
  height: 42px;
  padding: 3px 5px;
  object-fit: contain;
  border-radius: 3px;
  background: #fff;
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
  padding: 18px 10px 12px;
}
.rail-section + .rail-section { margin-top: 18px; }
.rail-title {
  display: flex;
  align-items: center;
  gap: 12px;
  color: #b1c9e8;
  padding: 0 13px 10px;
  font-weight: 700;
  font-size: 12px;
  line-height: 18px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
.rail-title::after {
  content: "";
  flex: 1;
  height: 5px;
  background: var(--admin-rule);
  opacity: .4;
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
</style>
