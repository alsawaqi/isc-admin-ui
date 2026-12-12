<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import '~/assets/css/admin-responsive.css'
import { useRoute } from '#imports'
import { useAdminUI } from '~/composables/useAdminUI'
import Aside from './inc/aside.vue'
import NavBar from './inc/navbar.vue'
import Footer from './inc/footer.vue'
import FlashHost from '~/components/FlashHost.vue'
import { useAuth } from '~/stores/auth'
import { buildAdminNavigation } from '~/utils/adminNavigation'

const auth = useAuth()
const route = useRoute()
const navbar = ref<InstanceType<typeof NavBar>>()
const { mounted, desktop, drawer, open, collapsed, toggleCollapse, handleDrawerKey } = useAdminUI()
const sections = computed(() => buildAdminNavigation(mounted.value ? auth.permissions : []))

watch(() => route.fullPath, () => { open.value = false })

onMounted(() => {
  // Legacy admin pages still use these plugins. Load them once per document.
  const scripts = [
    '/isc-assets/js/lib/dataTables.min.js',
    '/isc-assets/js/lib/iconify-icon.min.js',
    '/isc-assets/js/lib/jquery-ui.min.js',
    '/isc-assets/js/lib/jquery-jvectormap-2.0.5.min.js',
    '/isc-assets/js/lib/jquery-jvectormap-world-mill-en.js',
    '/isc-assets/js/lib/magnifc-popup.min.js',
    '/isc-assets/js/lib/slick.min.js',
    '/isc-assets/js/lib/prism.js',
    '/isc-assets/js/lib/file-upload.js',
    '/isc-assets/js/lib/audioplayer.js',
  ]
  scripts.forEach(src => {
    if (document.querySelector(`script[src="${src}"]`)) return
    const script = document.createElement('script')
    script.src = src
    script.async = false
    document.body.appendChild(script)
  })
})
</script>

<template>
  <div class="admin-workspace" :class="{ 'nav-collapsed': collapsed }">
    <div v-if="open" class="drawer-shade" aria-hidden="true" @click="open = false" />
    <div
      id="admin-sidebar" ref="drawer" class="nav-frame" :class="{ 'drawer-open': open }"
      :role="open ? 'dialog' : undefined" :aria-modal="open || undefined"
      :aria-label="open ? 'Admin navigation' : undefined" @keydown="handleDrawerKey"
    >
      <Aside :sections="sections" @close="open = false" @toggle-collapse="toggleCollapse" @logout="navbar?.logout()" />
    </div>
    <div class="dashboard-main" :inert="open">
      <a class="skip-content" href="#admin-content">Skip to content</a>
      <NavBar ref="navbar" :sections="sections" :collapsed="collapsed" @open="open = !desktop" @expand="toggleCollapse" />
      <FlashHost />
      <main id="admin-content" tabindex="-1">
        <slot />
      </main>
      <Footer />
    </div>
  </div>
</template>

<style scoped>
.admin-workspace {
  --nav-width: 248px;
  font-family: "Inter", "Segoe UI", system-ui, sans-serif;
  --admin-bg: #f3f6fb;
  --admin-surface: #fff;
  --admin-border: #dce4f0;
  --admin-text: #101e37;
  --admin-muted: #576981;
  --admin-accent: #155be6;
  --admin-tint: #edf4ff;
  --admin-line: #e9eef5;
  --admin-positive: #04764b;
  --admin-negative: #c12d42;
  min-height: 100dvh;
  background: var(--admin-bg);
}
:global(html[data-theme="dark"] .admin-workspace) {
  --admin-bg: #0d1626;
  --admin-surface: #15233a;
  --admin-border: #33455f;
  --admin-text: #f2f6ff;
  --admin-muted: #b1c2da;
  --admin-accent: #8fb8ff;
  --admin-tint: #243d65;
  --admin-line: #2b3e59;
  --admin-positive: #65dfb2;
  --admin-negative: #ff939e;
}
.nav-frame {
  position: fixed;
  inset-block: 0;
  inset-inline-start: 0;
  width: min(var(--nav-width), 88vw);
  z-index: 1020;
  background: #101c32;
  visibility: hidden;
}
.drawer-shade { position: fixed; inset: 0; z-index: 1029; background: rgb(8 21 44 / 48%); }
.nav-frame.drawer-open { visibility: visible; z-index: 1030; }
.admin-workspace .dashboard-main {
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
  width: auto !important;
  margin: 0 !important;
  padding: 0 !important;
  transition: none;
}
#admin-content { flex: 1; min-width: 0; outline: none; }
.skip-content { position: fixed; left: -100vw; top: 8px; z-index: 1025; }
.skip-content:focus { left: 12px; background: white; color: #155be6; padding: 8px 16px; }
@media (min-width: 1100px) {
  .admin-workspace:not(.nav-collapsed) .nav-frame { visibility: visible; }
  .admin-workspace:not(.nav-collapsed) .dashboard-main { margin-inline-start: var(--nav-width) !important; }
}
</style>
