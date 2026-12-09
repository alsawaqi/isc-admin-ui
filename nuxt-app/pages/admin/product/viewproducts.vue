<script setup lang="ts">
import { definePageMeta, useNuxtApp, useRoute } from '#imports';

import { useFlashStore } from '~/stores/flashs'
definePageMeta({
  layout: 'admin',
  middleware: ['permission'],
  permission: 'product activation'
});

import { ref, onMounted,  watch, nextTick, reactive } from 'vue'
const { $axios, $r2Url } = (useNuxtApp() as any);

const flash = useFlashStore()
const route = useRoute()


const table = reactive({
  page: 1,
  perPage: 10,
  search: '',
  sortBy: 'id',
  sortDir: 'desc',
  productDepartmentId: '',
  productSubDepartmentId: '',
  productSubSubDepartmentId: '',
})

// paginator info from backend
const pagination = ref({
  total: 0,
  from: 0,
  to: 0,
  last_page: 1,
})



const showSpecModal = ref(false)
let currentProductId: number | null = null

type SpecRow = {
  id?: number | null
  product_specification_description_id: number
  Product_Specification_Description_Name: string
  options: Array<{ id: string; value: string }>
  product_specification_value_id: string // <-- string, not number|null
}




interface Products {
  id: number;
  Product_Name: string;
  Product_Description?: string | null;
  Product_Code?: string;
  Product_Sku?: string | null;
  created_at: string;
  Product_Price: number;
  Is_Active?: boolean | number | string | null;
  deleted_at?: string | null;
  Product_Department_Id?: number | null;
  Product_Sub_Department_Id?: number | null;
  Product_Sub_Sub_Department_Id?: number | null;
  department?: {
    Product_Department_Name?: string | null;
    Product_Department_Name_Ar?: string | null;
  } | null;
  sub_department?: {
    Sub_Department_Name?: string | null;
    Sub_Department_Name_Ar?: string | null;
  } | null;
  subDepartment?: {
    Sub_Department_Name?: string | null;
    Sub_Department_Name_Ar?: string | null;
  } | null;
  sub_sub_department?: {
    Product_Sub_Sub_Department_Name?: string | null;
    Product_Sub_Sub_Department_Name_Ar?: string | null;
  } | null;
  subSubDepartment?: {
    Product_Sub_Sub_Department_Name?: string | null;
    Product_Sub_Sub_Department_Name_Ar?: string | null;
  } | null;
}

interface ProductSpec {
  id?: number;
  product_specification_description_id: number;
  Product_Specification_Description_Name: string;
  value: string;
}




const products = ref<Products[]>([]);

// 'current' shows live products, 'deleted' lists soft-deleted (trashed) products
const viewMode = ref<'current' | 'deleted'>('current')

const departmentOptions = ref<any[]>([])
const subDepartmentOptions = ref<any[]>([])
const subSubDepartmentOptions = ref<any[]>([])

const fetchDepartmentOptions = async () => {
  const { data } = await $axios.get('/api/productdepartment/all')
  departmentOptions.value = Array.isArray(data) ? data : []
}

const fetchSubDepartmentOptions = async (departmentId: string | number) => {
  if (!departmentId) {
    subDepartmentOptions.value = []
    return
  }

  const { data } = await $axios.get(`/api/sub-departments/${departmentId}`)
  subDepartmentOptions.value = Array.isArray(data?.sub_departments) ? data.sub_departments : []
}

const fetchSubSubDepartmentOptions = async (subDepartmentId: string | number) => {
  if (!subDepartmentId) {
    subSubDepartmentOptions.value = []
    return
  }

  const { data } = await $axios.get(`/api/sub-sub-departments/${subDepartmentId}`)
  subSubDepartmentOptions.value = Array.isArray(data) ? data : []
}

const categoryName = (product: Products, level: 'department' | 'subDepartment' | 'subSubDepartment') => {
  if (level === 'department') {
    return product.department?.Product_Department_Name || 'Unassigned'
  }

  if (level === 'subDepartment') {
    return product.subDepartment?.Sub_Department_Name
      || product.sub_department?.Sub_Department_Name
      || 'Unassigned'
  }

  return product.subSubDepartment?.Product_Sub_Sub_Department_Name
    || product.sub_sub_department?.Product_Sub_Sub_Department_Name
    || 'Unassigned'
}

const clearCategoryFilters = () => {
  table.productDepartmentId = ''
  table.productSubDepartmentId = ''
  table.productSubSubDepartmentId = ''
  table.page = 1
}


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

const fetchImages = async () => {
  if (!currentImageProductId.value) return
  const res = await $axios.get(`/api/product-images/${currentImageProductId.value}`)
  productImages.value = res.data
}

const openImagesModal = async (productId: number) => {
  currentImageProductId.value = productId
  showImagesModal.value = true
  try {
    await fetchImages()
  } catch (err) {
    console.error('Failed to fetch product images', err)
    flash.error('Failed to load images')
  }
}

const closeImagesModal = () => {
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
  } catch (err) {
    console.error(err)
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
  } catch (err) {
    console.error(err)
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
  } catch (err) {
     flash
  }
}

const openBarcodeModal = async (productId: number) => {
  currentBarcodeProductId.value = productId
  try {
    const res = await $axios.get(`/api/productmaster/${productId}/barcodes`)
    productBarcodes.value = res.data.length ? res.data : ['']
    showBarcodeModal.value = true
  } catch (err) {
    console.error('Failed to fetch barcodes:', err)
    alert('Failed to load barcodes')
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
    console.error('Barcode saving error:', err)
  }
}


const openSpecModal = async (productId: number, valueId?: number) => {
  try {
    const res = await $axios.get(`/api/product-specifications/${productId}`)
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




    // Debug: confirm types/values
    console.table(productSpecs.value.map(x => ({
      descId: x.product_specification_description_id,
      selected: x.product_specification_value_id,
      selectedType: typeof x.product_specification_value_id,
      optionIds: x.options.map(o => o.id).join(','),
      optionIdTypes: Array.from(new Set(x.options.map(o => typeof o.id))).join(',')
    })))

    await nextTick()
    showSpecModal.value = true
  } catch (err) {
    console.error('Failed to fetch product specs', err)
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

  // DEBUG: sanity check
  console.table(specsPayload)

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
  } catch (err) {
    
    flash.error('Failed to save specifications.')
  }
}


const fetchProducts = async () => {
  try {
    const { data } = await $axios.get('/api/productmaster', {

      params: {
        owner: 'company',
        page: table.page,
        per_page: table.perPage,
        search: table.search,
        sort_by: table.sortBy,
        sort_dir: table.sortDir,
        product_department_id: table.productDepartmentId || undefined,
        product_sub_department_id: table.productSubDepartmentId || undefined,
        product_sub_sub_department_id: table.productSubSubDepartmentId || undefined,
        trashed: viewMode.value === 'deleted' ? 1 : undefined,
      },
    });
    products.value = data.data;


    pagination.value = {
      total: data.total,
      from: data.from,
      to: data.to,
      last_page: data.last_page,
    }

  } catch (error) {
    flash.error('Error fetching products.')
  }
};


watch(
  () => [
    table.page,
    table.perPage,
    table.search,
    table.sortBy,
    table.sortDir,
    table.productDepartmentId,
    table.productSubDepartmentId,
    table.productSubSubDepartmentId,
  ],
  async () => {
    await fetchProducts()
  }
)

watch(
  () => table.productDepartmentId,
  async (departmentId) => {
    table.page = 1
    table.productSubDepartmentId = ''
    table.productSubSubDepartmentId = ''
    subSubDepartmentOptions.value = []
    await fetchSubDepartmentOptions(departmentId)
  }
)

watch(
  () => table.productSubDepartmentId,
  async (subDepartmentId) => {
    table.page = 1
    table.productSubSubDepartmentId = ''
    await fetchSubSubDepartmentOptions(subDepartmentId)
  }
)

watch(
  () => table.productSubSubDepartmentId,
  () => {
    table.page = 1
  }
)

watch(viewMode, async () => {
  if (table.page !== 1) {
    table.page = 1 // the table watcher refetches
  } else {
    await fetchProducts()
  }
})

const isActive = (product: Products) =>
  product.Is_Active === undefined || product.Is_Active === null
    ? true
    : Number(product.Is_Active) === 1

const toggleActive = async (product: Products) => {
  const activating = !isActive(product)
  const ok = await flash.confirm({
    title: activating ? 'Activate Product?' : 'Deactivate Product?',
    message: activating
      ? `"${product.Product_Name}" will become visible and purchasable on the storefront again.`
      : `"${product.Product_Name}" will be hidden from the storefront and cannot be purchased until reactivated.`,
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

const deleteProduct = async (id: number) => {
     const ok = await flash.confirm({
    title: 'Delete Product?',
    message: `This moves the product to Deleted; it can be restored later from the Deleted view.`,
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
    message: `"${product.Product_Name}" will be restored and returned to the product list.`,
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
  await Promise.all([
    fetchDepartmentOptions(),
    fetchProducts(),
    Number.isSafeInteger(productId) && productId > 0 && Number.isSafeInteger(valueId) && valueId > 0
      ? openSpecModal(productId, valueId) : undefined,
  ]);
});

</script>
<template>

  <div class="dashboard-main-body">


    <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-24">
      <h6 class="fw-semibold mb-0" style="color: #ef4444">Company Product Activation</h6>
      <ul class="d-flex align-items-center gap-2">
        <li class="fw-medium">
          <a href="index.php" class="d-flex align-items-center gap-1 hover-text-primary">
            <iconify-icon icon="solar:home-smile-angle-outline" class="icon text-lg"></iconify-icon>
            Dashboard
          </a>
        </li>
        <li>-</li>
        <li class="fw-medium">Company Products</li>
      </ul>
    </div>




    <div class="card h-100 p-0 radius-12 overflow-hidden border-0 shadow-sm">
      <div class="card-header d-flex flex-wrap align-items-center justify-content-between gap-3 bg-light">
        <div class="d-flex flex-wrap align-items-center gap-3">
          <div class="d-flex align-items-center gap-2">
            <span class="text-muted">Show</span>
            <select v-model="table.perPage" class="form-select form-select-sm w-auto">
               <option :value="10">10</option>
                <option :value="15">15</option>
                <option :value="20">20</option>
            </select>


          </div>

          <div class="d-flex align-items-center gap-2">
            <span class="text-muted">View</span>
            <select v-model="viewMode" class="form-select form-select-sm w-auto">
              <option value="current">Current</option>
              <option value="deleted">Deleted</option>
            </select>
          </div>

          <div class="icon-field d-flex align-items-center position-relative">
            <input type="text" name="#0" class="form-control form-control-sm ps-5" v-model="table.search"  placeholder="Search products...">
            <span class="icon position-absolute start-0 ps-2 d-flex align-items-center h-100 text-muted">
              <iconify-icon icon="ion:search-outline" class="fs-5"></iconify-icon>
            </span>
          </div>
        </div>

        <div class="activation-filter-grid w-100">
          <div>
            <label class="form-label small text-muted mb-1">Category</label>
            <select v-model="table.productDepartmentId" class="form-select form-select-sm">
              <option value="">All categories</option>
              <option
                v-for="department in departmentOptions"
                :key="department.id"
                :value="department.id"
              >
                {{ department.Product_Department_Name }}
              </option>
            </select>
          </div>

          <div>
            <label class="form-label small text-muted mb-1">Subcategory</label>
            <select
              v-model="table.productSubDepartmentId"
              class="form-select form-select-sm"
              :disabled="!table.productDepartmentId"
            >
              <option value="">All subcategories</option>
              <option
                v-for="subDepartment in subDepartmentOptions"
                :key="subDepartment.id"
                :value="subDepartment.id"
              >
                {{ subDepartment.Sub_Department_Name }}
              </option>
            </select>
          </div>

          <div>
            <label class="form-label small text-muted mb-1">Sub-subcategory</label>
            <select
              v-model="table.productSubSubDepartmentId"
              class="form-select form-select-sm"
              :disabled="!table.productSubDepartmentId"
            >
              <option value="">All sub-subcategories</option>
              <option
                v-for="subSubDepartment in subSubDepartmentOptions"
                :key="subSubDepartment.id"
                :value="subSubDepartment.id"
              >
                {{ subSubDepartment.Product_Sub_Sub_Department_Name }}
              </option>
            </select>
          </div>

          <div class="d-flex align-items-end">
            <button type="button" class="btn btn-sm btn-outline-secondary w-100" @click="clearCategoryFilters">
              Clear filters
            </button>
          </div>
        </div>
      </div>

      <div class="card-body p-0">
        <div class="table-responsive">
        <table class="table mb-0 align-middle text-sm text-gray-700 dark:text-gray-300 table-bordered">
          <thead class="bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-white">
            <tr>
              <th scope="col" class="p-3">
                <div class="form-check style-check d-flex align-items-center gap-2">
                  <label class="form-check-label fw-semibold small" for="serial">S.L</label>
                </div>
              </th>
              <th scope="col" class="p-3">
                <div class="d-flex align-items-center gap-1 fw-semibold">Name</div>
              </th>
              <th scope="col" class="p-3 fw-semibold">Description</th>
              <th scope="col" class="p-3">
                <div class="d-flex align-items-center gap-1 fw-semibold">Category</div>
              </th>
              <th scope="col" class="p-3">
                <div class="d-flex align-items-center gap-1 fw-semibold">Subcategory</div>
              </th>
              <th scope="col" class="p-3">
                <div class="d-flex align-items-center gap-1 fw-semibold">Sub-subcategory</div>
              </th>
              <th scope="col" class="p-3">
                <div class="d-flex align-items-center gap-1 fw-semibold">Created Date</div>
              </th>
              <th scope="col" class="p-3">
                <div class="d-flex align-items-center gap-1 fw-semibold">Amount</div>
              </th>
              <th scope="col" class="p-3 text-center fw-semibold">Active</th>
              <th scope="col" class="p-3 text-center fw-semibold">Edit Specifications</th>
              <th scope="col" class="p-3 text-center fw-semibold">Edit Barcodes</th>
              <th scope="col" class="p-3 text-center fw-semibold">Edit Image</th>
              <th scope="col" class="p-3 text-center fw-semibold">Action</th>
            </tr>
          </thead>

          <tbody>
            <tr v-for="(product, index) in products" :key="product.id" class="hover:bg-gray-50 dark:hover:bg-gray-700">
              <td class="p-3">
                <div class="d-flex align-items-center">
                  <span class="text-muted small">{{ index + 1 }}</span>
                </div>
              </td>

              <td class="p-3">
                <div class="d-flex flex-column">
                  <span class="fw-semibold">{{ product.Product_Name }}</span>
                  <span v-if="product.Product_Code || product.Product_Sku" class="text-muted small">
                    {{ product.Product_Code || product.Product_Sku }}
                  </span>
                </div>
              </td>
              <td class="p-3 product-description">{{ product.Product_Description?.trim() || '—' }}</td>

              <td class="p-3">
                <span class="category-pill">{{ categoryName(product, 'department') }}</span>
              </td>

              <td class="p-3">
                <span class="category-pill">{{ categoryName(product, 'subDepartment') }}</span>
              </td>

              <td class="p-3">
                <span class="category-pill">{{ categoryName(product, 'subSubDepartment') }}</span>
              </td>

              <td class="p-3">
                <span class="text-muted small">{{ product.created_at }}</span>
              </td>

              <td class="p-3">
                <span class="fw-semibold">OMR {{ Number(product.Product_Price || 0).toFixed(3) }}</span>
              </td>

              <!-- Active badge -->
              <td class="p-3 text-center">
                <span v-if="viewMode === 'deleted'" class="state-pill state-pill-deleted">Deleted</span>
                <span v-else-if="isActive(product)" class="state-pill state-pill-active">Active</span>
                <span v-else class="state-pill state-pill-inactive">Inactive</span>
              </td>

              <!-- Edit Specifications -->
              <td class="p-3 text-center">
                <span v-if="viewMode === 'deleted'" class="text-muted">—</span>
                <button v-else type="button" @click.prevent="openSpecModal(product.id)"
                  class="btn-icon-lg bg-yellow-100 text-yellow-700">
                  <iconify-icon icon="mdi:format-list-bulleted-type" class="fs-5"></iconify-icon>
                </button>
              </td>

              <!-- Edit Barcodes -->
              <td class="p-3 text-center">
                <span v-if="viewMode === 'deleted'" class="text-muted">—</span>
                <button v-else type="button" @click.prevent="openBarcodeModal(product.id)"
                  class="btn-icon-lg bg-blue-100 text-blue-700">
                  <iconify-icon icon="mdi:barcode-scan" class="fs-5"></iconify-icon>
                </button>
              </td>

              <!-- Edit Image -->
              <td class="p-3 text-center">
                <span v-if="viewMode === 'deleted'" class="text-muted">—</span>
                <button v-else type="button"
                  class="btn btn-sm btn-outline-primary px-3 py-2 rounded-pill d-inline-flex align-items-center gap-1"
                  @click="openImagesModal(product.id)">
                  <iconify-icon icon="mdi:image-multiple-outline" class="fs-5"></iconify-icon>
                  <span>View Images</span>
                </button>
              </td>

              <!-- Actions -->
              <td class="p-3 text-center">
                <div v-if="viewMode === 'deleted'" class="d-flex justify-content-center gap-2 table-action-group">
                  <button type="button" class="btn btn-sm btn-outline-success text-nowrap"
                    @click.prevent="restoreProduct(product)">
                    Restore
                  </button>
                </div>
                <div v-else class="d-flex justify-content-center gap-2 table-action-group">
                  <button type="button"
                    :class="['btn btn-sm text-nowrap', isActive(product) ? 'btn-outline-warning' : 'btn-outline-success']"
                    @click.prevent="toggleActive(product)">
                    {{ isActive(product) ? 'Deactivate' : 'Activate' }}
                  </button>

                  <NuxtLink :to="`/admin/product/${product.id}`" class="btn-icon-lg bg-green-100 text-green-700">
                    <iconify-icon icon="lucide:edit" class="fs-5"></iconify-icon>
                  </NuxtLink>

                  <button type="button" @click.prevent="deleteProduct(product.id)"
                    class="btn-icon-lg bg-red-100 text-red-700">
                    <iconify-icon icon="mingcute:delete-2-line" class="fs-5"></iconify-icon>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        </div>

        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 py-3 px-3">
          <span class="text-muted small">
            
              Showing {{ pagination.from || 0 }} to {{ pagination.to || 0 }} of {{ pagination.total || 0
                            }} entries
          
          </span>
          <ul class="pagination d-flex flex-wrap align-items-center gap-2 justify-content-center mb-0">
            <li class="page-item" :class="{ disabled: table.page === 1 }">
              <a class="page-link pagination-btn" href="javascript:void(0)" @click="table.page > 1 && (table.page -= 1)">
                <iconify-icon icon="ep:d-arrow-left" class="fs-5"></iconify-icon>
              </a>
            </li>
            <li v-for="p in pagination.last_page" :key="p" class="page-item">
              <a  :class="['page-link pagination-btn',

                            p=== table.page ? 'active' : ''
              ] 
                           " @click="table.page = p" href="javascript:void(0)">
                
                {{ p }}
              
              </a>
            </li>
          
            <li class="page-item" :class="{ disabled: table.page === pagination.last_page }">
              <a class="page-link pagination-btn" href="javascript:void(0)" @click="table.page < pagination.last_page && (table.page += 1)">
                <iconify-icon icon="ep:d-arrow-right" class="fs-5"></iconify-icon>
              </a>
            </li>
          </ul>
        </div>
      </div>
    </div>



  </div>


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
                class="row mb-3 align-items-center">
                <label class="form-label mb-0 col-3">{{ spec.Product_Specification_Description_Name }}</label>
                <div class="col-9">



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
              <h5 class="modal-title">Manage Barcodes</h5>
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
            <h5 class="modal-title">Manage Product Images</h5>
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
                <div class="d-flex align-items-center justify-content-between">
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
            <div class="modal-footer">
              <button class="btn btn-primary" @click="showSummaryModal = false">OK</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </teleport>




</template>

<style scoped>
.product-description {
  min-width: 14rem;
  max-width: 24rem;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.btn-icon-lg {
  width: 40px;
  height: 40px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  cursor: pointer;
  transition: all 0.2s ease-in-out;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.12);
}

.btn-icon-lg:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 10px rgba(15, 23, 42, 0.18);
  filter: brightness(1.03);
}

.icon-field input.form-control {
  min-width: 220px;
  border-radius: 999px;
}

.activation-filter-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(180px, 1fr));
  gap: 0.75rem;
}

.category-pill {
  display: inline-flex;
  max-width: 220px;
  padding: 0.3rem 0.55rem;
  border-radius: 999px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  color: #334155;
  font-size: 0.78rem;
  line-height: 1.1rem;
  white-space: normal;
}

.table-action-group {
  gap: 0.5rem;
}

.state-pill {
  display: inline-flex;
  padding: 0.3rem 0.65rem;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 600;
  line-height: 1.1rem;
  white-space: nowrap;
}

.state-pill-active {
  background: #ecfdf5;
  border: 1px solid #bbf7d0;
  color: #047857;
}

.state-pill-inactive {
  background: #f1f5f9;
  border: 1px solid #cbd5e1;
  color: #64748b;
}

.state-pill-deleted {
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #b91c1c;
}

.pagination-btn {
  min-width: 36px;
  height: 36px;
  border-radius: 999px !important;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  background-color: #f3f4f6;
  color: #4b5563;
  font-weight: 500;
  transition: all 0.2s ease-in-out;
}

.pagination-btn.active,
.pagination-btn:hover {
  background-color: #2563eb;
  color: #ffffff;
}

@media (max-width: 991px) {
  .activation-filter-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 575px) {
  .activation-filter-grid {
    grid-template-columns: 1fr;
  }
}
</style>
