<script setup lang="ts">
import { definePageMeta, useNuxtApp, useRoute } from '#imports';

import ProductActivationList from '~/components/ProductActivationList.vue'
import { useActivationProducts } from '~/composables/useActivationProducts'
import { isActive, productIdentity, type ActivationProduct as Products } from '~/utils/activationProducts'
import { useFlashStore } from '~/stores/flashs'
definePageMeta({
  layout: 'admin',
  middleware: ['permission'],
  permission: 'product activation'
});

import { ref, onMounted, watch, nextTick } from 'vue'
const { $axios, $r2Url } = (useNuxtApp() as any);

const flash = useFlashStore()
const route = useRoute()


const showSpecModal = ref(false)
let currentProductId: number | null = null

type SpecRow = {
  id?: number | null
  product_specification_description_id: number
  Product_Specification_Description_Name: string
  options: Array<{ id: string; value: string }>
  product_specification_value_id: string // <-- string, not number|null
}




interface ProductSpec {
  id?: number;
  product_specification_description_id: number;
  Product_Specification_Description_Name: string;
  value: string;
}




const list = useActivationProducts($axios, 'company')
const { fetchProducts } = list

const saveResult = ref<null | {
  created: number
  updated: number
  unchanged: number
  enriched_rows: Array<{
    index: number
    action: 'created' | 'updated' | 'unchanged'
    product_name: string
    spec_name: string
    value_label?: string | null
    from_label?: string | null
    to_label?: string | null
  }>
}>(null)

const productSpecs = ref<SpecRow[]>([])

const showBarcodeModal = ref(false)
const productBarcodes = ref<string[]>([])
const currentBarcodeProductId = ref<number | null>(null)

  const showImagesModal = ref(false)
const currentImageProductId = ref<number | null>(null)

type ProductImageRow = {
  id: number
  Image_Path: string
  Product_Image_Code?: string
}

const productImages = ref<ProductImageRow[]>([])
const imageFiles = ref<File[]>([])
const imagePreviews = ref<string[]>([])
const imagesBusy = ref(false)

// A second selection may complete before the first request. Never show one
// product's editor data under another product's save or delete controls.
let editorRequest = 0
let imageRequest = 0
const fetchImages = async () => {
  const productId = currentImageProductId.value
  if (!productId) return
  const request = ++imageRequest
  const res = await $axios.get(`/api/product-images/${productId}`)
  if (request === imageRequest && currentImageProductId.value === productId) {
    productImages.value = res.data
  }
}

const openImagesModal = async (productId: number) => {
  const request = ++editorRequest
  productImages.value = []
  currentImageProductId.value = productId
  showImagesModal.value = true
  try {
    await fetchImages()
  } catch {
    if (request !== editorRequest) return
    flash.error('Failed to load images')
  }
}

const closeImagesModal = () => {
  editorRequest++
  imageRequest++
  showImagesModal.value = false
  currentImageProductId.value = null
  imageFiles.value = []
  imagePreviews.value.forEach((u) => URL.revokeObjectURL(u))
  imagePreviews.value = []
}

const handleImageFiles = (event: Event) => {
  const input = event.target as HTMLInputElement
  if (!input.files) return

  imagePreviews.value.forEach((u) => URL.revokeObjectURL(u))
  imageFiles.value = Array.from(input.files)
  imagePreviews.value = imageFiles.value.map((f) => URL.createObjectURL(f))
}

const uploadImages = async () => {
  if (!currentImageProductId.value) return
  if (!imageFiles.value.length) {
    flash.error('Choose images first')
    return
  }

  imagesBusy.value = true
  try {
    const fd = new FormData()
    imageFiles.value.forEach((f) => fd.append('file[]', f)) // ✅ maps to "file" array in Laravel

    await $axios.post(`/api/product-images/${currentImageProductId.value}`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })

    flash.success('Images uploaded successfully!')
    imageFiles.value = []
    imagePreviews.value.forEach((u) => URL.revokeObjectURL(u))
    imagePreviews.value = []

    await fetchImages()
  } catch {
    flash.error('Upload failed')
  } finally {
    imagesBusy.value = false
  }
}

const deleteImage = async (imageId: number) => {
  const ok = await flash.confirm({
    title: 'Delete image?',
    message: 'This will remove the image from storage and database.',
    confirmText: 'Delete',
    cancelText: 'Cancel',
  })

  if (!ok) return

  imagesBusy.value = true
  try {
    await $axios.delete(`/api/product-images/${imageId}`)
    flash.success('Image deleted')
    await fetchImages()
  } catch {
    flash.error('Delete failed')
  } finally {
    imagesBusy.value = false
  }
}

const emit = defineEmits(['close', 'uploaded'])

const props = defineProps<{
  productId: number
  show: boolean
  existingImages: string[]
}>()



const files = ref<File[]>([])
const previews = ref<string[]>([])

watch(() => props.show, (val) => {
  if (!val) {
    files.value = []
    previews.value = []
  }
})

const handleFiles = (event: Event) => {
  const input = event.target as HTMLInputElement
  if (!input.files) return

  files.value = Array.from(input.files)
  previews.value = files.value.map(file => URL.createObjectURL(file))
}

const submit = async () => {
  const formData = new FormData()
  files.value.forEach(file => formData.append('file[]', file))

  try {
    await $axios.post(`/api/product-images/${props.productId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    emit('uploaded')
    emit('close')
     flash.success('Images uploaded successfully!')
  } catch {
     flash
  }
}

const openBarcodeModal = async (productId: number) => {
  const request = ++editorRequest
  try {
    const res = await $axios.get(`/api/productmaster/${productId}/barcodes`)
    if (request !== editorRequest) return
    currentBarcodeProductId.value = productId
    productBarcodes.value = res.data.length ? res.data : ['']
    showBarcodeModal.value = true
  } catch {
    if (request === editorRequest) flash.error('Failed to load barcodes')
  }
}

const addBarcode = () => {
  productBarcodes.value.push('')
}

const removeBarcode = (index: number) => {
  productBarcodes.value.splice(index, 1)
}

const saveBarcodes = async () => {
  try {
    const formData = new FormData()
    formData.append('barcodes', JSON.stringify(productBarcodes.value.filter(b => b.trim() !== '')))

    await $axios.post(`/api/productmaster/${currentBarcodeProductId.value}/barcodes`, formData)

      flash.success('Barcodes saved successfully!')
    showBarcodeModal.value = false
  } catch (err: any) {
    // Handle 422 response from Laravel
    if (err?.response?.status === 422 && err?.response?.data?.message) {
      flash.error(err.response.data.message)
    } else {
      flash.error('An error occurred while saving barcodes.')
    }
  }
}


const openSpecModal = async (productId: number, valueId?: number) => {
  const request = ++editorRequest
  try {
    const res = await $axios.get(`/api/product-specifications/${productId}`)
    if (request !== editorRequest) return
    const rows = valueId
      ? res.data.filter((s: any) => Number(s.product_specification_value_id) === valueId)
      : res.data
    if (valueId && !rows.length) {
      flash.info('This value is no longer selected in this product’s specification editor.')
      return
    }
    currentProductId = productId
    productSpecs.value = rows.map((s: any) => {
      const options = (s.options || []).map((v: any) => ({
        id: String(v.id),
        value: v.value
      }))

      // If null, choose first option (or '' if none)
      let selected = s.product_specification_value_id != null
        ? String(s.product_specification_value_id)
        : (options[0]?.id ?? '')

      // (If the saved id isn’t in options, inject placeholder)
      if (selected && !options.some((o: { id: any; }) => o.id === selected)) {
        const label = s.selected_label ?? `(Saved) #${selected}`
        options.unshift({ id: selected, value: label })
      }

      return {
        id: s.id ?? null,
        product_specification_description_id: Number(s.product_specification_description_id),
        Product_Specification_Description_Name: s.Product_Specification_Description_Name,
        options,
        product_specification_value_id: selected
      }
    })

    await nextTick()
    showSpecModal.value = true
  } catch {
    if (request !== editorRequest) return
    flash.error('Could not open the product specifications. Reload the page to try again.')
  }
}

const showSummaryModal = ref(false)

const saveSpecifications = async () => {
  if (!currentProductId) return

  const specsPayload = productSpecs.value
    // only rows with a non-empty selection
    .filter(s => typeof s.product_specification_value_id === 'string' && s.product_specification_value_id.trim() !== '')
    // map and coerce to numbers
    .map(s => ({
      product_specification_description_id: Number(s.product_specification_description_id),
      product_specification_value_id: Number(s.product_specification_value_id)
    }))

  if (specsPayload.length === 0) {
    flash.error('Please select at least one specification value.')
    return
  }


  try {
    const { data } = await $axios.post('/api/product-specifications-update', {
      product_id: currentProductId,
      specifications: specsPayload
    })

    // pull summary for UI
    saveResult.value = {
      created: data?.summary?.created ?? 0,
      updated: data?.summary?.updated ?? 0,
      unchanged: data?.summary?.unchanged ?? 0,
      enriched_rows: data?.summary?.enriched_rows ?? []
    }



    showSpecModal.value = false
    showSummaryModal.value = true
      flash.success('Specifications saved successfully!')
  } catch {
    
    flash.error('Failed to save specifications.')
  }
}


const toggleActive = async (product: Products) => {
  const activating = !isActive(product)
  const ok = await flash.confirm({
    title: activating ? 'Activate Product?' : 'Deactivate Product?',
    message: activating
      ? `"${productIdentity(product)}" will become visible and purchasable on the storefront again.`
      : `"${productIdentity(product)}" will be hidden from the storefront and cannot be purchased until reactivated.`,
    confirmText: activating ? 'Yes, activate' : 'Yes, deactivate',
    cancelText: 'Cancel',
  })
  if (!ok) return

  try {
    await $axios.post(`/api/productmaster/${product.id}/${activating ? 'activate' : 'deactivate'}`)
    flash.success(activating ? 'Product activated.' : 'Product deactivated.')
    await fetchProducts()
  } catch (error: any) {
    flash.error(error?.response?.data?.message || 'Failed to update product status.')
  }
}

const deleteProduct = async (product: Products) => {
  const id = product.id
     const ok = await flash.confirm({
    title: 'Delete Product?',
    message: `Move "${productIdentity(product)}" to Deleted? You can restore it later.`,
    confirmText: 'Yes, delete',
    cancelText: 'No, cancel',
  })
  if (!ok) return;

  try {
    const success = await $axios.delete(`/api/productmaster/${id}`);
     if (success) {
      flash.success('Product moved to Deleted. It can be restored from the Deleted view.')
    }
    await fetchProducts(); // Refresh the product list after deletion
  } catch (error) {
    flash.error('Error deleting product.')
  }
};

const restoreProduct = async (product: Products) => {
  const ok = await flash.confirm({
    title: 'Restore Product?',
    message: `"${productIdentity(product)}" will be restored and returned to the product list.`,
    confirmText: 'Yes, restore',
    cancelText: 'Cancel',
  })
  if (!ok) return

  try {
    await $axios.post(`/api/productmaster/${product.id}/restore`)
    flash.success('Product restored successfully.')
    await fetchProducts()
  } catch (error: any) {
    flash.error(error?.response?.data?.message || 'Failed to restore product.')
  }
}


onMounted(async () => {
  const productId = Number(route.query.spec_product_id)
  const valueId = Number(route.query.spec_value_id)
  if (Number.isSafeInteger(productId) && productId > 0 && Number.isSafeInteger(valueId) && valueId > 0) {
    await openSpecModal(productId, valueId)
  }
})
</script>

<template>
  <ProductActivationList :list="list" @toggle="toggleActive" @remove="deleteProduct"
    @restore="restoreProduct" @specifications="openSpecModal" @barcodes="openBarcodeModal"
    @images="openImagesModal" />

  <teleport to="body">
    <div v-if="showSpecModal">
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" style="background: rgba(0,0,0,0.3)">
        <div class="modal-dialog modal-lg">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title">Edit Specifications · Product #{{ currentProductId }}</h5>
              <button type="button" class="btn-close" @click="showSpecModal = false"></button>
            </div>

            <div class="modal-body">
              <div v-for="(spec, index) in productSpecs" :key="spec.product_specification_description_id"
                class="row gy-2 mb-3 align-items-center">
                <label class="form-label mb-0 col-12 col-md-4 text-break">{{ spec.Product_Specification_Description_Name }}</label>
                <div class="col-12 col-md-8">



                  <select class="form-select"
                    :key="`${spec.product_specification_description_id}:${spec.product_specification_value_id}`"
                    v-model="spec.product_specification_value_id" :disabled="spec.options.length === 0">
                    <option value="" disabled>Select a value</option> <!-- empty string -->
                    <option v-for="opt in spec.options" :key="opt.id" :value="opt.id">
                      {{ opt.value }}
                    </option>
                  </select>

                  <small v-if="spec.options.length === 0" class="text-muted">No values available for this spec.</small>
                </div>
              </div>
            </div>

            <div class="modal-footer">
              <button class="btn btn-secondary" @click="showSpecModal = false">Close</button>
              <button class="btn btn-primary" @click="saveSpecifications">Save</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </teleport>

  <teleport to="body">
    <div v-if="showBarcodeModal">
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" style="background: rgba(0,0,0,0.3)">
        <div class="modal-dialog">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title">Manage Barcodes · Product #{{ currentBarcodeProductId }}</h5>
              <button type="button" class="btn-close" @click="showBarcodeModal = false"></button>
            </div>
            <div class="modal-body">
              <div v-for="(barcode, index) in productBarcodes" :key="index"
                class="d-flex align-items-center gap-2 mb-2">
                <input v-model="productBarcodes[index]" type="text" class="form-control" placeholder="Enter Barcode" />
                <button class="btn btn-sm btn-danger" @click="removeBarcode(index)">×</button>
              </div>
              <button class="btn btn-outline-primary" @click="addBarcode">Add Barcode</button>
            </div>
            <div class="modal-footer">
              <button class="btn btn-secondary" @click="showBarcodeModal = false">Close</button>
              <button class="btn btn-primary" @click="saveBarcodes">Save</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </teleport>


 
  <teleport to="body">
  <div v-if="showImagesModal">
    <div class="modal-backdrop fade show"></div>

    <div class="modal fade show d-block" tabindex="-1" style="background: rgba(0,0,0,0.3)">
      <div class="modal-dialog modal-xl">
        <div class="modal-content">

          <div class="modal-header">
            <h5 class="modal-title">Manage Product Images · Product #{{ currentImageProductId }}</h5>
            <button type="button" class="btn-close" @click="closeImagesModal"></button>
          </div>

          <div class="modal-body">
            <div class="row g-3">

              <!-- Upload -->
              <div class="col-lg-4">
                <label class="form-label fw-semibold">Upload new images</label>
                <input type="file" multiple accept="image/*" class="form-control" @change="handleImageFiles" />

                <button class="btn btn-primary w-100 mt-3"
                        :disabled="imagesBusy || !imageFiles.length"
                        @click="uploadImages">
                  {{ imagesBusy ? 'Working...' : 'Upload' }}
                </button>

                <div class="d-flex flex-wrap gap-2 mt-3">
                  <img v-for="(p, i) in imagePreviews"
                       :key="'prev-' + i"
                       :src="p"
                       class="img-thumbnail"
                       style="width:110px;height:110px;object-fit:cover;" />
                </div>
              </div>

              <!-- Existing images -->
              <div class="col-lg-8">
                <div class="d-flex flex-wrap gap-2 align-items-center justify-content-between">
                  <label class="form-label fw-semibold mb-0">Existing Images</label>
                  <button class="btn btn-sm btn-outline-secondary" :disabled="imagesBusy" @click="fetchImages">
                    Refresh
                  </button>
                </div>

                <div class="d-flex flex-wrap gap-3 mt-3">
                  <div v-for="img in productImages"
                       :key="img.id"
                       class="border rounded p-2 position-relative"
                       style="width:160px">
                    <img :src="`${$r2Url}/` + img.Image_Path"
                         class="img-thumbnail w-100"
                         style="height:120px;object-fit:cover;" />

                    <button class="btn btn-sm btn-danger position-absolute"
                            style="top:6px;right:6px"
                            :disabled="imagesBusy"
                            @click="deleteImage(img.id)">
                      <iconify-icon icon="mingcute:delete-2-line"></iconify-icon>
                    </button>

                    <div class="text-muted small mt-1 text-truncate">
                      {{ img.Product_Image_Code || ('#' + img.id) }}
                    </div>
                  </div>

                  <div v-if="!productImages.length" class="text-muted">
                    No images yet.
                  </div>
                </div>
              </div>

            </div>
          </div>

          <div class="modal-footer">
            <button class="btn btn-secondary" @click="closeImagesModal">Close</button>
          </div>

        </div>
      </div>
    </div>
  </div>
</teleport>

  <teleport to="body">
    <div v-if="showSummaryModal">
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" style="background: rgba(0,0,0,0.3)">
        <div class="modal-dialog modal-lg">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title">
                Specification Update Summary
                <small class="ms-2 text-muted" v-if="saveResult">
                  (created: {{ saveResult.created }}, updated: {{ saveResult.updated }}, unchanged: {{
                  saveResult.unchanged }})
                </small>
              </h5>
              <button type="button" class="btn-close" @click="showSummaryModal = false"></button>
            </div>
            <div class="modal-body">
              <div class="table-responsive" role="region" aria-label="Specification update summary" tabindex="0">
                <table class="table table-sm">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Product</th>
                    <th>Specification</th>
                    <th>Action</th>
                    <th class="text-nowrap">Old Value</th>
                    <th class="text-nowrap">New/Value</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(r, i) in saveResult?.enriched_rows || []" :key="i">
                    <td>{{ r.index + 1 }}</td>
                    <td>{{ r.product_name }}</td>
                    <td>{{ r.spec_name }}</td>
                    <td class="text-capitalize">{{ r.action }}</td>

                    <!-- For updated: show from -> to; for others: show value -->
                    <td>
                      <template v-if="r.action === 'updated'">
                        {{ r.from_label ?? '—' }}
                      </template>
                      <template v-else>—</template>
                    </td>
                    <td>
                      <template v-if="r.action === 'updated'">
                        {{ r.to_label ?? '—' }}
                      </template>
                      <template v-else>
                        {{ r.value_label ?? '—' }}
                      </template>
                    </td>
                  </tr>
                </tbody>
                </table>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-primary" @click="showSummaryModal = false">OK</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </teleport>




</template>
