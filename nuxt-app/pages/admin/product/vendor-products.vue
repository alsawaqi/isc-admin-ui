<script setup lang="ts">
import { definePageMeta, useNuxtApp } from '#imports'
import { ref } from 'vue'
import ProductActivationList from '~/components/ProductActivationList.vue'
import { useActivationProducts } from '~/composables/useActivationProducts'
import { isActive, productIdentity, type ActivationProduct as ProductRow } from '~/utils/activationProducts'
import { useFlashStore } from '~/stores/flashs'

definePageMeta({
  layout: 'admin',
  middleware: ['permission'],
  permission: 'product activation',
})

const { $axios } = (useNuxtApp() as any)
const flash = useFlashStore()

const list = useActivationProducts($axios, 'vendor')
const { fetchProducts } = list

// ---- Per-product commission ----
const showCommission = ref(false)
const commissionProduct = ref<ProductRow | null>(null)
const commissionType = ref<'percent' | 'fixed'>('percent')
const commissionValue = ref<number | null>(null)
const commissionError = ref<string | null>(null)
const commissionBusy = ref(false)

const openCommission = (product: ProductRow) => {
  commissionProduct.value = product
  commissionType.value = (product.Commission_Type === 'fixed' ? 'fixed' : 'percent')
  commissionValue.value = product.Commission_Value != null ? Number(product.Commission_Value) : null
  commissionError.value = null
  showCommission.value = true
}

const validateCommission = (): boolean => {
  commissionError.value = null
  const v = Number(commissionValue.value)
  if (commissionValue.value === null || isNaN(v) || v <= 0) {
    commissionError.value = 'Commission value must be greater than 0.'
    return false
  }
  if (commissionType.value === 'percent' && v > 100) {
    commissionError.value = 'Percent commission cannot exceed 100.'
    return false
  }
  return true
}

const saveCommission = async () => {
  if (!commissionProduct.value) return
  if (!validateCommission()) return

  commissionBusy.value = true
  try {
    await $axios.post(`/api/admin/vendor-products/${commissionProduct.value.id}/commission`, {
      vendor_offer_id: commissionProduct.value.Vendor_Offer_Id,
      commission_type: commissionType.value,
      commission_value: Number(commissionValue.value),
    })
    flash.success('Commission saved. It applies to future orders only.')
    showCommission.value = false
    commissionProduct.value = null
    await fetchProducts()
  } catch (e: any) {
    const errs = e?.response?.data?.errors
    const firstErr = errs ? (Object.values(errs)[0] as string[])?.[0] : null
    commissionError.value = firstErr || e?.response?.data?.message || 'Failed to save commission.'
  } finally {
    commissionBusy.value = false
  }
}

// ---- Activate / deactivate / soft delete / restore ----
const toggleActive = async (product: ProductRow) => {
  const activating = !isActive(product)
  const ok = await flash.confirm({
    title: activating ? 'Activate Product?' : 'Deactivate Product?',
    message: activating
      ? `"${productIdentity(product, true)}" will become visible and purchasable on the storefront again.`
      : `"${productIdentity(product, true)}" will be hidden from the storefront and cannot be purchased until reactivated.`,
    confirmText: activating ? 'Yes, activate' : 'Yes, deactivate',
    cancelText: 'Cancel',
  })
  if (!ok) return

  try {
    if (product.Vendor_Offer_Id) await $axios.patch(`/api/admin/vendor-offers/${product.Vendor_Offer_Id}`, { action: activating ? 'activate' : 'deactivate' })
    else await $axios.post(`/api/productmaster/${product.id}/${activating ? 'activate' : 'deactivate'}`)
    flash.success(activating ? 'Product activated.' : 'Product deactivated.')
    await fetchProducts()
  } catch (e: any) {
    flash.error(e?.response?.data?.message || 'Failed to update product status.')
  }
}

const deleteProduct = async (product: ProductRow) => {
  const ok = await flash.confirm({
    title: 'Remove Seller Offer?',
    message: `Move "${productIdentity(product, true)}" to Deleted? You can restore it later.`,
    confirmText: 'Yes, delete',
    cancelText: 'No, cancel',
  })
  if (!ok) return

  try {
    if (product.Vendor_Offer_Id) await $axios.patch(`/api/admin/vendor-offers/${product.Vendor_Offer_Id}`, { action: 'remove' })
    else await $axios.delete(`/api/productmaster/${product.id}`)
    flash.success('Product moved to Deleted. It can be restored from the Deleted view.')
    await fetchProducts()
  } catch (e: any) {
    flash.error(e?.response?.data?.message || 'Error deleting product.')
  }
}

const restoreProduct = async (product: ProductRow) => {
  const ok = await flash.confirm({
    title: 'Restore Product?',
    message: `"${productIdentity(product, true)}" will be restored and returned to the product list.`,
    confirmText: 'Yes, restore',
    cancelText: 'Cancel',
  })
  if (!ok) return

  try {
    if (product.Vendor_Offer_Id) await $axios.patch(`/api/admin/vendor-offers/${product.Vendor_Offer_Id}`, { action: 'restore' })
    else await $axios.post(`/api/productmaster/${product.id}/restore`)
    flash.success('Product restored successfully.')
    await fetchProducts()
  } catch (e: any) {
    flash.error(e?.response?.data?.message || 'Failed to restore product.')
  }
}

</script>

<template>
  <div>
    <ProductActivationList :list="list" @toggle="toggleActive" @remove="deleteProduct"
      @restore="restoreProduct" @commission="openCommission" />

    <!-- Set commission modal -->
    <div v-if="showCommission" class="modal-backdropx">
      <div class="modal-cardx">
        <h6 class="mb-1">Set Product Commission</h6>
        <div class="text-muted small mb-3">
          {{ commissionProduct ? productIdentity(commissionProduct, true) : '' }}
          — applies to future orders only.
        </div>

        <div v-if="commissionError" class="alert alert-danger py-2">{{ commissionError }}</div>

        <div class="mb-3">
          <label class="form-label small">Commission Type</label>
          <select v-model="commissionType" class="form-select">
            <option value="percent">percent (%)</option>
            <option value="fixed">fixed (OMR per unit)</option>
          </select>
        </div>

        <div class="mb-3">
          <label class="form-label small">Commission Value</label>
          <input
            v-model.number="commissionValue"
            type="number"
            min="0"
            :max="commissionType === 'percent' ? 100 : undefined"
            step="0.001"
            class="form-control"
            :placeholder="commissionType === 'percent' ? 'e.g. 10 (%)' : 'e.g. 2.500 (OMR per unit)'"
          />
          <div class="text-muted small mt-1">
            {{ commissionType === 'percent'
              ? 'Percentage of each line subtotal (0 < value ≤ 100).'
              : 'Fixed amount in OMR charged per unit sold (value > 0).' }}
          </div>
        </div>

        <div class="d-flex justify-content-end gap-2">
          <button class="btn btn-light" @click="showCommission = false" :disabled="commissionBusy">Cancel</button>
          <button class="btn btn-primary" @click="saveCommission" :disabled="commissionBusy">
            {{ commissionBusy ? 'Saving...' : 'Save Commission' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-backdropx {
  position: fixed;
  inset: 0;
  z-index: 2050;
  display: grid;
  place-items: center;
  padding: 1rem;
  background: rgba(15, 23, 42, 0.58);
  backdrop-filter: blur(3px);
}

.modal-cardx {
  width: min(520px, 100%);
  max-height: 90dvh;
  overflow: auto;
  overflow-wrap: anywhere;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 24px 80px rgba(15, 23, 42, 0.22);
  padding: 1.25rem;
}

</style>
