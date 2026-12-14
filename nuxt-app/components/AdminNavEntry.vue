<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { AdminNavItem } from '~/utils/adminNavigation'

const props = defineProps<{ item: AdminNavItem, activeTo?: string }>()
const emit = defineEmits<{ select: [] }>()
const expanded = ref(false)

function includesPage(item: AdminNavItem): boolean {
  return Boolean(props.activeTo && (item.to === props.activeTo || item.children?.some(includesPage)))
}

const active = computed(() => includesPage(props.item))
watch([active, () => props.activeTo], ([onPath]) => {
  if (onPath) expanded.value = true
}, { immediate: true })
</script>

<template>
  <li class="admin-entry">
    <NuxtLink
      v-if="item.to"
      class="side-link"
      :class="{ selected: active }"
      :to="item.to"
      prefetch-on="interaction"
      :aria-current="active ? 'page' : undefined"
      @click="emit('select')"
    >
      <i v-if="item.icon" :class="item.icon" aria-hidden="true"></i>
      {{ item.label }}
    </NuxtLink>
    <template v-else>
      <button
        type="button"
        class="side-link"
        :class="{ ancestor: active }"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        <i v-if="item.icon" :class="item.icon" aria-hidden="true"></i>
        {{ item.label }}
        <i class="ri-arrow-right-s-line expand-arrow" aria-hidden="true"></i>
      </button>
      <ul v-if="expanded" class="side-children">
        <AdminNavEntry
          v-for="child in item.children"
          :key="child.to || child.label"
          :item="child"
          :active-to="activeTo"
          @select="emit('select')"
        />
      </ul>
    </template>
  </li>
</template>

<style scoped>
.admin-entry { list-style: none; margin: 0; padding: 0; }
.side-link {
  display: flex;
  align-items: center;
  text-align: start;
  gap: 12px;
  width: 100%;
  padding: 10px 13px;
  min-height: 44px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: #f0f5ff;
  font: inherit;
  font-weight: 500;
  font-size: 14px;
  line-height: 1.35;
  text-decoration: none;
  overflow-wrap: anywhere;
}
.side-link i { font-size: 20px; line-height: 1; color: #b7cfea; }
.side-link:is(.selected,.ancestor,:hover) i { color: white; }
.side-link .expand-arrow {
  margin-inline-start: auto;
  font-size: 18px;
  color: #abc3df;
}
.side-link[aria-expanded="true"] .expand-arrow { transform: rotate(90deg); }
.side-children {
  margin: 3px 0 5px;
  margin-inline-start: 21px;
  border-inline-start: 1px solid #364865;
  padding: 0;
  padding-inline-start: 7px;
}
.side-children .side-link {
  padding: 8px 10px;
  min-height: 38px;
  gap: 4px;
  font-size: 14px;
  font-weight: 400;
  color: #d4dfef;
}
.side-children .side-children { margin-inline-start: 10px; }
.side-link.ancestor { color: #afcfff; font-weight: 600; }
.side-link:hover { background: #233957; color: #fff; }
.side-link.selected {
  color: white;
  background: #1e59bc;
  box-shadow: inset 3px 0 #98d5ff;
  font-weight: 650;
}
.side-link.ancestor { background: #163455; }
.side-children .side-link.selected { background: #204977; }
.side-link:focus-visible { outline: 2px solid #d0e3ff; outline-offset: -2px; }
@media not all and (min-width: 1100px) {
  .side-children .side-link { min-height: 44px; }
}
</style>
