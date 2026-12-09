<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useNuxtApp } from '#imports'
import type { AxiosInstance } from 'axios'
import { apiErrorMessage } from '~/utils/apiError'

interface ProductUsage {
  id: number
  name: string
  code: string | null
  sku: string | null
  kind: 'catalogue' | 'submission'
  deleted_at: string | null
}

interface UsagePage {
  value: string
  products: ProductUsage[]
  page: number
  last_page: number
  total: number
  restricted_submissions: boolean
  can_edit_catalogue: boolean
}

const props = defineProps<{ value: { id: number; value: string } }>()
const emit = defineEmits<{ close: []; unused: [id: number] }>()
const axios = useNuxtApp().$axios as AxiosInstance
const dialog = ref<HTMLDialogElement>()
const result = ref<UsagePage>()
const loading = ref(false)
const error = ref('')

async function load(page: number): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const { data } = await axios.get<UsagePage>(`/api/product-specification-values/${props.value.id}/products`, { params: { page } })
    if (data.page > data.last_page) {
      await load(data.last_page)
      return
    }
    result.value = data
    if (!data.total && !data.restricted_submissions) emit('unused', props.value.id)
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  dialog.value?.showModal()
  load(1)
})
</script>

<template>
  <dialog ref="dialog" class="usage-dialog rounded border p-4" aria-labelledby="usage-title" @close="emit('close')">
    <header class="d-flex align-items-start justify-content-between gap-3">
      <h5 id="usage-title">Products using “{{ result?.value ?? value.value }}”</h5>
      <button type="button" class="btn-close" aria-label="Close" @click="dialog?.close()"></button>
    </header>
    <p v-if="loading" role="status">Loading products…</p>
    <p v-if="error" role="alert" class="text-danger">{{ error }}</p>
    <template v-if="result">
      <p v-if="result.total">Replace this value on the affected products before deleting it.</p>
      <ul v-if="result.products.length" class="list-unstyled">
        <li v-for="item in result.products" :key="`${item.kind}-${item.id}`" class="border-bottom py-2">
          <strong>{{ item.name }}</strong>
          <div class="small text-muted">
            #{{ item.id }}<template v-if="item.code"> · {{ item.code }}</template><template v-if="item.sku"> · SKU {{ item.sku }}</template>
            <template v-if="item.kind === 'submission'"> · Vendor submission</template>
            <template v-if="item.deleted_at"> · Archived</template>
          </div>
          <NuxtLink v-if="item.kind === 'submission'" :to="`/admin/products-temp/${item.id}`" target="_blank" rel="noopener">Review submission</NuxtLink>
          <NuxtLink v-else-if="result.can_edit_catalogue && !item.deleted_at"
            :to="{ path: '/admin/product/viewproducts', query: { spec_product_id: item.id, spec_value_id: value.id } }"
            target="_blank" rel="noopener">Edit specification</NuxtLink>
        </li>
      </ul>
      <p v-if="result.restricted_submissions">A vendor submission uses this value. An admin with vendor request access can review it.</p>
      <p v-if="!result.total && !result.restricted_submissions">No products currently use this value. Close this message and try deleting it again.</p>
      <nav v-if="result.last_page > 1" class="d-flex align-items-center gap-2 mb-2" aria-label="Product list pages">
        <button class="btn btn-sm btn-outline-secondary" :disabled="loading || result.page <= 1" @click="load(result.page - 1)">Previous</button>
        <span>Page {{ result.page }} of {{ result.last_page }}</span>
        <button class="btn btn-sm btn-outline-secondary" :disabled="loading || result.page >= result.last_page" @click="load(result.page + 1)">Next</button>
      </nav>
    </template>
    <button type="button" class="btn btn-outline-secondary" :disabled="loading" @click="load(1)">Refresh list</button>
  </dialog>
</template>

<style scoped>
.usage-dialog { width: min(34rem, 94vw); max-height: 85vh; margin: auto; overflow-y: auto; }
.usage-dialog::backdrop { background: rgb(0 0 0 / 45%); }
</style>
