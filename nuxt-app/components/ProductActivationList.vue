<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useNuxtApp } from '#imports'
import type { useActivationProducts } from '~/composables/useActivationProducts'
import { adminActionLabel, adminStatusLabel } from '~/utils/adminAccessibility.js'
import { isActive, productIdentity, vendorLabel, type ActivationProduct } from '~/utils/activationProducts'
import ActivationPagination from './ActivationPagination.vue'

const props = defineProps<{ list: ReturnType<typeof useActivationProducts> }>()
defineEmits<{
  toggle: [product: ActivationProduct]
  remove: [product: ActivationProduct]
  restore: [product: ActivationProduct]
  commission: [product: ActivationProduct]
  specifications: [id: number]
  barcodes: [id: number]
  images: [id: number]
}>()

const {
  owner, table, products, pagination, viewMode, loading, loadFailed, fetchProducts,
  subDepartmentOptions, subSubDepartmentOptions,
} = props.list
const vendor = owner === 'vendor'
const title = vendor ? 'Vendor Products' : 'Company Products'
const { $axios } = useNuxtApp()
const departments = ref<{ id: number; Product_Department_Name: string }[]>([])
const vendors = ref<{ id: number; Vendor_Name: string; Vendor_Code?: string }[]>([])
const filtersFailed = ref(false)
const results = ref<HTMLElement>()
const selected = computed(() => [
  table.vendorId, table.productDepartmentId, table.productSubDepartmentId, table.productSubSubDepartmentId,
].filter(Boolean).length)
const filtersOpen = ref(selected.value > 0)

async function loadOptions() {
  filtersFailed.value = false
  try {
    const [categories, sellers] = await Promise.all([
      $axios.get('/api/productdepartment/all'),
      vendor ? $axios.get('/api/vendors/all') : undefined,
    ])
    departments.value = Array.isArray(categories.data) ? categories.data : []
    vendors.value = Array.isArray(sellers?.data) ? sellers.data : []
  } catch {
    filtersFailed.value = true
  }
}

function clearFilters() {
  table.vendorId = ''
  table.productDepartmentId = ''
  table.productSubDepartmentId = ''
  table.productSubSubDepartmentId = ''
  table.search = ''
  table.page = 1
}

async function goToPage(page: number) {
  if (page === table.page || page < 1 || page > pagination.value.last_page) return
  table.page = page
  await nextTick()
  results.value?.focus({ preventScroll: true })
  results.value?.scrollIntoView({ block: 'start' })
}

function label(action: string, row: ActivationProduct) {
  return adminActionLabel(action, productIdentity(row, vendor))
}

function commission(row: ActivationProduct) {
  if (!row.Commission_Type || row.Commission_Value == null) return '—'
  return row.Commission_Type === 'percent'
    ? Number(row.Commission_Value) + '%'
    : 'OMR ' + Number(row.Commission_Value).toFixed(3) + ' per unit'
}

function createdDate(value?: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Muscat',
  })
}

onMounted(() => {
  void loadOptions()
  void fetchProducts()
})
</script>

<template>
  <div class="dashboard-main-body">
    <section class="catalogue" aria-labelledby="products-title">
      <div class="heading">
        <div>
          <NuxtLink to="/admin">Dashboard</NuxtLink>
          <i class="ri-arrow-right-s-line" aria-hidden="true" />
          Product activation
        </div>
        <h1 id="products-title">{{ title }}</h1>
      </div>

      <div class="panel">
        <div class="tools">
          <div class="toolbar">
            <label class="product-search">
              <i class="ri-search-line" aria-hidden="true" />
              <input v-model="table.search" type="search" placeholder="Search name, SKU or code"
                aria-label="Search products">
            </label>
            <label>View
              <select v-model="viewMode">
                <option value="current">Current</option>
                <option value="deleted">Deleted</option>
              </select>
            </label>
            <label>Show
              <select v-model="table.perPage">
                <option v-for="size in [10, 15, 20]" :key="size" :value="size">{{ size }}</option>
              </select>
            </label>
            <button type="button" class="filter-toggle" aria-controls="filter-grid" :aria-expanded="filtersOpen"
              @click="filtersOpen = !filtersOpen">
              <i aria-hidden="true" class="ri-filter-3-line" /> Filters{{ selected ? ' (' + selected + ')' : '' }}
            </button>
          </div>

          <div id="filter-grid" class="filters" :class="{ expanded: filtersOpen }">
            <label v-if="vendor">Vendor
              <select v-model="table.vendorId">
                <option value="">All vendors</option>
                <option v-for="item in vendors" :key="item.id" :value="item.id">
                  {{ item.Vendor_Name }}{{ item.Vendor_Code ? ' (' + item.Vendor_Code + ')' : '' }}
                </option>
              </select>
            </label>
            <label>Category
              <select v-model="table.productDepartmentId">
                <option value="">All categories</option>
                <option v-for="item in departments" :key="item.id" :value="item.id">
                  {{ item.Product_Department_Name }}
                </option>
              </select>
            </label>
            <label>Subcategory
              <select v-model="table.productSubDepartmentId" :disabled="!table.productDepartmentId">
                <option value="">All subcategories</option>
                <option v-for="item in subDepartmentOptions" :key="item.id" :value="item.id">
                  {{ item.Sub_Department_Name }}
                </option>
              </select>
            </label>
            <label>Sub-subcategory
              <select v-model="table.productSubSubDepartmentId" :disabled="!table.productSubDepartmentId">
                <option value="">All sub-subcategories</option>
                <option v-for="item in subSubDepartmentOptions" :key="item.id" :value="item.id">
                  {{ item.Product_Sub_Sub_Department_Name }}
                </option>
              </select>
            </label>
            <button type="button" class="reset" @click="clearFilters">Clear filters</button>
          </div>
          <div v-if="filtersFailed" role="alert">
            Could not load filter options. <button type="button" @click="loadOptions">Retry filters</button>
          </div>
        </div>
        <div ref="results" class="results" role="region" :aria-label="title" tabindex="-1" :aria-busy="loading">
          <p v-if="loading" class="notice" role="status">Loading products…</p>
          <p v-else-if="loadFailed" role="alert" class="notice">
            Could not load products. <button type="button" @click="fetchProducts">Try again</button>
          </p>
          <p v-else-if="!products.length" class="notice" role="status">No products match the selected filters.</p>
          <table v-else :aria-label="title">
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Category</th>
                <th scope="col">Price &amp; stock</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, index) in products" :key="row.Vendor_Offer_Id ? 'offer-' + row.Vendor_Offer_Id : row.id">
                <th scope="row" class="identity">
                  <span class="sequence">{{ pagination.from + index }}</span>
                  <div>
                    <strong>{{ row.Product_Name }}</strong>
                    <div v-if="vendor" class="seller">
                      {{ vendorLabel(row) }} <span v-if="row.vendor?.Vendor_Code">{{ row.vendor.Vendor_Code }}</span>
                    </div>
                    <div class="codes">
                      <span v-if="row.Product_Sku">SKU {{ row.Product_Sku }}</span>
                      <span>{{ row.Product_Code || '#' + row.id }}</span>
                    </div>
                    <div v-if="row.Product_Description?.trim()" class="description">{{ row.Product_Description.trim() }}</div>
                  </div>
                </th>
                <td class="category">
                  <span>{{ row.department?.Product_Department_Name || 'Unassigned' }}</span>
                  <span>{{ row.subDepartment?.Sub_Department_Name || row.sub_department?.Sub_Department_Name || 'Unassigned' }}</span>
                  <span>{{ row.subSubDepartment?.Product_Sub_Sub_Department_Name || row.sub_sub_department?.Product_Sub_Sub_Department_Name || 'Unassigned' }}</span>
                  <small v-if="!vendor">Created {{ createdDate(row.created_at) }}</small>
                </td>
                <td class="price">
                  <strong>OMR {{ Number(row.Product_Price || 0).toFixed(3) }}</strong>
                  <span :class="{ depleted: row.Product_Stock != null && Number(row.Product_Stock) <= 0 }">
                    Stock {{ row.Product_Stock ?? '—' }}
                  </span>
                  <small v-if="vendor">Commission {{ commission(row) }}</small>
                </td>
                <td class="state">
                  <span v-if="viewMode === 'deleted'" class="badge-deleted">Deleted</span>
                  <span v-else-if="isActive(row)" class="badge-active">Active</span>
                  <span v-else>Inactive</span>
                  <small v-if="vendor">{{ adminStatusLabel(row.Status || 'available') }}</small>
                </td>
                <td class="actions">
                  <button v-if="viewMode === 'deleted'" class="primary" type="button"
                    :aria-label="label('Restore', row)" @click="$emit('restore', row)">Restore</button>
                  <template v-else>
                    <div>
                      <NuxtLink class="primary" :aria-label="label('Edit', row)"
                        :to="{ path: '/admin/product/' + row.id, query: vendor && row.Vendor_Offer_Id ? { vendor_offer_id: row.Vendor_Offer_Id } : {} }">
                        <i aria-hidden="true" class="ri-edit-line" /> Edit
                      </NuxtLink>
                      <button type="button" :aria-label="label(isActive(row) ? 'Deactivate' : 'Activate', row)"
                        @click="$emit('toggle', row)">{{ isActive(row) ? 'Deactivate' : 'Activate' }}</button>
                      <button type="button" class="remove" title="Delete" :aria-label="label('Delete', row)"
                        @click="$emit('remove', row)"><i aria-hidden="true" class="ri-delete-bin-line" /></button>
                    </div>
                    <div v-if="vendor">
                      <button type="button" :aria-label="label('Set commission', row)" @click="$emit('commission', row)">
                        Set commission
                      </button>
                    </div>
                    <div v-else class="extras">
                      <button type="button" :aria-label="label('Specifications', row)" @click="$emit('specifications', row.id)">Specifications</button>
                      <button type="button" :aria-label="label('Barcodes', row)" @click="$emit('barcodes', row.id)">Barcodes</button>
                      <button type="button" :aria-label="label('Images', row)" @click="$emit('images', row.id)">Images</button>
                    </div>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <ActivationPagination v-if="!loading && !loadFailed && products.length" :title="title"
          :page="table.page" :last="pagination.last_page" :from="pagination.from" :to="pagination.to"
          :total="pagination.total" @change="goToPage" />
      </div>
    </section>
  </div>
</template>

<style scoped>
.catalogue {
  --ink: #17283e;
  --muted: #506178;
  --paper: #fff;
  --line: #dce3ec;
  --accent: #184fac;
  --soft: #f6f8fc;
  container-type: inline-size;
  color: var(--ink);
  font-size: 14px;
  line-height: 1.5;
}
:global([data-theme="dark"] .catalogue) {
  --ink: #eef4ff; --muted: #bccbe0; --paper: #1b2739;
  --line: #39495e; --accent: #9ac5ff; --soft: #23334b;
}
.heading { margin-bottom: 18px; color: var(--muted); }
.heading div { display: flex; align-items: center; gap: 6px; font-size: 13px; }
.heading a { color: var(--accent); }
#products-title { font-size: clamp(23px, 3cqw, 28px) !important; line-height: 1.25; margin: 6px 0 0; color: var(--ink); }
.panel { border-radius: 14px; background: var(--paper); border: 1px solid var(--line); box-shadow: 0 3px 10px #16275006; }
.tools { padding: 18px 20px; }
.toolbar, .filters { display: flex; align-items: end; gap: 14px; }
label { display: grid; min-width: 0; gap: 5px; color: var(--muted); font-weight: 500; font-size: 13px; }
.toolbar label { display: flex; align-items: center; gap: 8px; }
.toolbar .product-search { flex: 1; position: relative; margin-right: auto; max-width: 480px; }
.product-search i { position: absolute; left: 13px; font-size: 19px; }
input, select, button, .actions a {
  border: 1px solid var(--line);
  background: var(--paper);
  padding: 0 12px;
  color: var(--ink);
  min-height: 40px;
  font-size: 14px;
  font-weight: 500;
  border-radius: 8px;
}
input, select { width: 100%; min-width: 0; font-weight: 400; }
select { height: 40px; padding-block: 9px; padding-inline-end: 6px; line-height: 20px; appearance: auto; }
.toolbar select { width: auto; }
.product-search input { padding-inline-start: 42px; }
select:disabled { background: var(--soft); color: var(--muted); opacity: .7; }
.filters { margin-top: 14px; }
.filters label { flex: 1; }
.filter-toggle { display: none; }
.reset, .notice button, [role="alert"] button { color: var(--accent); }
.results { scroll-margin-top: 90px; border-top: 1px solid var(--line); }
.notice { margin: 0; text-align: center; padding: 48px 8px; }
table { width: 100%; table-layout: fixed; border-collapse: collapse; color: inherit; }
th, td { font-size: 14px; font-weight: 400; padding: 16px 10px; text-align: start; vertical-align: top; overflow-wrap: anywhere; white-space: normal; }
thead th { font-size: 13px; background: var(--soft); color: var(--muted); padding-block: 12px; font-weight: 600; }
th:first-child { padding-inline-start: 20px; }
thead th:nth-child(2) { width: 19%; }
thead th:nth-child(3) { width: 15%; }
thead th:nth-child(4) { width: 112px; }
thead th:last-child { width: 264px; }
tr { border-bottom: 1px solid var(--line); }
tbody tr:focus-within, tbody tr:hover { background: var(--soft); }
.identity { position: relative; padding-inline-start: 54px !important; }
.sequence { position: absolute; inset-inline-start: 14px; top: 18px; font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
strong { font-size: 15px; font-weight: 600; color: var(--ink); }
.seller { color: var(--accent); font-weight: 500; }
.codes { font-size: 12px; display: flex; flex-wrap: wrap; gap: 0 10px; color: var(--muted); margin-top: 4px; }
.description { margin-top: 6px; white-space: pre-line; color: var(--muted); font-size: 13px; }
.category span, .price span, small { display: block; }
.category span + span, .price span { color: var(--muted); margin-top: 3px; font-size: 13px; }
small { color: var(--muted); margin-top: 6px; font-size: 12px; }
.price { font-variant-numeric: tabular-nums; }
.price .depleted { color: var(--admin-negative); font-weight: 600; }
.codes { font-family: ui-monospace, monospace; letter-spacing: .015em; }
.state span::before {
  content: "";
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  margin-inline-end: 6px;
  align-self: center;
}
.state span { display: inline-flex; border-radius: 20px; background: #edf1f6; color: #43526a; padding: 4px 10px; font-weight: 600; font-size: 12px; }
.state .badge-active { color: #066043; background: #dcf7ec; }
.state .badge-deleted { color: #a31f33; background: #ffe5e8; }
.actions { padding-inline-end: 18px; }
.actions div { display: flex; flex-wrap: wrap; gap: 6px; }
.actions div + div { margin-top: 6px; }
.actions button, .actions a {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  font-size: 13px;
  flex: 1 0 auto;
  min-height: 36px;
  padding: 0 8px;
}
.actions i { font-size: 16px; }
.actions .primary { background: #2059bf; color: white; border-color: #2059bf; font-weight: 600; }
.actions .primary:hover { background: #16478f; color: white; }
.actions .remove { flex: 0 0 38px; color: var(--admin-negative); }
.actions .remove:hover { background: #a51d36; border-color: #a51d36; color: white; }
.actions .extras button { font-size: 12px; padding-inline: 4px; color: var(--accent); font-weight: 500; }
button:hover, .actions a:hover { border-color: var(--accent); color: var(--accent); background: var(--soft); }
:focus-visible, .catalogue :deep(footer :focus-visible) { outline: 2px solid #4279cc; outline-offset: 2px; }
@container (max-width: 920px) {
  .filters { display: grid; grid-template-columns: 1fr 1fr; }
  .filters:not(.expanded) { display: none; }
  .filter-toggle { display: block; }
  .toolbar { flex-wrap: wrap; }
  .toolbar .product-search { flex: 1 0 100%; max-width: none; }
  .toolbar label:not(.search) { flex: 1; }
  .toolbar select { flex: 1; }
  table, tbody { display: block; }
  thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  tbody tr { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 12px; padding: 18px; }
  tbody tr + tr { border-top: 6px solid var(--soft); }
  th, td, .identity { padding: 0 !important; }
  .identity, .category, .actions { grid-column: 1 / -1; min-width: 0; }
  .sequence { display: none; }
  .price { grid-column: 1; grid-row: 2; }
  .state { grid-column: 2; grid-row: 2; text-align: end; max-width: 125px; }
  .category { grid-row: 3; font-size: 13px; color: var(--muted); }
  .category span { display: inline; }
  .category span + span::before { content: ' / '; }
  .actions { border-top: 1px solid var(--line); padding-top: 12px !important; }
  .actions button, .actions a, .filter-toggle, .reset, input, select { min-height: 44px; }
  .actions .remove { flex-basis: 44px; }
  .actions .extras button { font-size: 13px; }
}
@container (max-width: 540px) {
  .tools, tbody tr { padding: 14px; }
  .toolbar { display: grid; grid-template-columns: 1fr .72fr auto; gap: 8px; }
  .toolbar .product-search { grid-column: 1 / -1; width: 100%; }
  .toolbar label:not(.search) { display: grid; gap: 4px; }
  input, select { font-size: 16px; padding-inline: 6px; }
  .toolbar select { width: 100%; }
  .filters { grid-template-columns: 1fr; gap: 8px; }
  .filter-toggle { padding-inline: 8px; }
}
@container (max-width: 310px) {
  .toolbar { grid-template-columns: 1fr 1fr; }
  .filter-toggle { grid-column: 1 / -1; }
}
</style>
