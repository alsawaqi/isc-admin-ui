<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { tableNavigationLabel } from '~/utils/adminAccessibility.js'
import { pageNumbers } from '~/utils/activationProducts'

const props = defineProps<{ title: string; page: number; last: number; total: number; from: number; to: number }>()
const emit = defineEmits<{ change: [page: number] }>()
const pages = computed(() => pageNumbers(props.page, props.last))
const draft = ref<number | string>(props.page)
watch(() => props.page, value => { draft.value = value })

function jump() {
  const value = Number(draft.value)
  if (Number.isInteger(value) && value >= 1 && value <= props.last) emit('change', value)
  else draft.value = props.page
}
</script>

<template>
  <footer>
    <span aria-live="polite">{{ from }}–{{ to }} of {{ total.toLocaleString('en-US') }} products</span>
    <nav v-if="last > 1" :aria-label="tableNavigationLabel(title, page, last)">
      <button type="button" :disabled="page <= 1" aria-label="Previous page" @click="emit('change', page - 1)">
        <i class="ri-arrow-left-s-line" aria-hidden="true" />
      </button>
      <button v-for="item in pages" :key="item" type="button" class="number"
        :aria-current="item === page ? 'page' : undefined" :aria-label="'Page ' + item"
        @click="emit('change', item)">{{ item }}</button>
      <form @submit.prevent="jump">
        <input v-model="draft" aria-label="Go to page" type="number" min="1" :max="last" step="1"
          inputmode="numeric" required @keydown.esc="draft = page">
        <span>of {{ last }}</span>
        <button type="submit">Go</button>
      </form>
      <button type="button" :disabled="page >= last" aria-label="Next page" @click="emit('change', page + 1)">
        <i class="ri-arrow-right-s-line" aria-hidden="true" />
      </button>
    </nav>
  </footer>
</template>

<style scoped>
footer, nav, form { display: flex; align-items: center; gap: 6px; }
footer { flex-wrap: wrap; justify-content: space-between; padding: 14px 18px; color: var(--muted); font-size: 14px; }
nav { flex-wrap: wrap; justify-content: center; }
button, input {
  border: 1px solid var(--line);
  color: var(--ink);
  background: var(--paper);
  min-width: 40px;
  height: 40px;
  border-radius: 8px;
  padding: 0 8px;
  text-align: center;
  font-weight: 500;
}
input { width: 68px; appearance: textfield; font-size: 16px; }
input::-webkit-inner-spin-button { appearance: none; }
button i { font-size: 20px; }
button:disabled { opacity: .48; cursor: default; }
button:hover:enabled, button[aria-current] { background: #1d55bd; color: white; }
@container (max-width: 835px) {
  footer { flex-direction: column; padding: 12px 6px; gap: 10px; }
  .number { display: none; }
  button, input { height: 44px; min-width: 42px; }
}
</style>
