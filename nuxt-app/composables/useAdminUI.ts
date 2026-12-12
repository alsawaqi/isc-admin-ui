import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useMediaQuery, useScrollLock } from '@vueuse/core'

export function useAdminUI() {
  const desktop = useMediaQuery('(min-width: 1100px)')
  const drawer = ref<HTMLElement>()
  const open = ref(false)
  const collapsed = ref(false)
  const mounted = ref(false)
  const locked = useScrollLock(() => import.meta.client ? document.body : null)

  onMounted(() => {
    mounted.value = true
    try {
      document.documentElement.dataset.theme = localStorage.getItem('theme') === 'dark' ? 'dark' : 'light'
    } catch {
      // Storage can be unavailable in a restricted browser session.
    }
  })

  watch(desktop, () => { open.value = false })
  watch(open, async (visible) => {
    locked.value = visible
    await nextTick()
    if (visible) drawer.value?.querySelector<HTMLElement>('[data-drawer-close]')?.focus()
    else if (!desktop.value) document.querySelector<HTMLElement>('[data-drawer-open]')?.focus()
  })
  onBeforeUnmount(() => { locked.value = false })

  async function toggleCollapse() {
    collapsed.value = !collapsed.value
    await nextTick()
    const selector = collapsed.value ? '[data-sidebar-expand]' : '[data-sidebar-collapse]'
    document.querySelector<HTMLElement>(selector)?.focus()
  }

  function handleDrawerKey(event: KeyboardEvent) {
    if (!open.value || !drawer.value) return
    if (event.key === 'Escape') {
      event.preventDefault()
      open.value = false
      return
    }
    if (event.key !== 'Tab') return
    const controls = Array.from(drawer.value.querySelectorAll<HTMLElement>('a[href],button:not(:disabled)'))
      .filter(el => el.tabIndex >= 0 && el.getClientRects().length > 0)
    const first = controls.at(0)
    const last = controls.at(-1)
    if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
      event.preventDefault()
      ;(event.shiftKey ? last : first)?.focus()
    }
  }

  return { mounted, desktop, drawer, open, collapsed, toggleCollapse, handleDrawerKey }
}
