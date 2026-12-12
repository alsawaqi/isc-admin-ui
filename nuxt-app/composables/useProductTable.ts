import { computed, onScopeDispose, reactive, shallowRef, watch } from 'vue'
import type { AxiosInstance } from 'axios'

type FilterId = number | string
type Subcategory = { id: FilterId; Sub_Department_Name: string }
type SubSubcategory = { id: FilterId; Product_Sub_Sub_Department_Name: string }
type ProductPage<T> = {
  data: T[]
  total: number
  from: number | null
  to: number | null
  last_page: number
}

export function useProductTable<T>(
  api: Pick<AxiosInstance, 'get'>,
  owner: 'company' | 'vendor',
  reportError: (message: string) => void,
) {
  const table = reactive({
    page: 1,
    perPage: 10,
    search: '',
    sortBy: 'id',
    sortDir: 'desc',
    vendorId: '' as FilterId,
    productDepartmentId: '' as FilterId,
    productSubDepartmentId: '' as FilterId,
    productSubSubDepartmentId: '' as FilterId,
  })
  const viewMode = shallowRef<'current' | 'deleted'>('current')
  const products = shallowRef<T[]>([])
  const pagination = shallowRef({ total: 0, from: 0, to: 0, last_page: 1 })
  const loading = shallowRef(false)
  const loadFailed = shallowRef(false)
  const subDepartmentOptions = shallowRef<Subcategory[]>([])
  const subSubDepartmentOptions = shallowRef<SubSubcategory[]>([])

  watch(() => table.productDepartmentId, async (id, _, onCleanup) => {
    table.productSubDepartmentId = ''
    subDepartmentOptions.value = []
    if (!id) return

    const request = new AbortController()
    onCleanup(() => request.abort())
    try {
      const { data } = await api.get<{ sub_departments: Subcategory[] }>(
        '/api/sub-departments/' + id, { signal: request.signal },
      )
      if (!request.signal.aborted && Array.isArray(data?.sub_departments)) {
        subDepartmentOptions.value = data.sub_departments
      }
    } catch {
      if (!request.signal.aborted) reportError('Could not load subcategories.')
    }
  }, { flush: 'sync' })

  watch(() => table.productSubDepartmentId, async (id, _, onCleanup) => {
    table.productSubSubDepartmentId = ''
    subSubDepartmentOptions.value = []
    if (!id) return

    const request = new AbortController()
    onCleanup(() => request.abort())
    try {
      const { data } = await api.get<SubSubcategory[]>(
        '/api/sub-sub-departments/' + id, { signal: request.signal },
      )
      if (!request.signal.aborted && Array.isArray(data)) subSubDepartmentOptions.value = data
    } catch {
      if (!request.signal.aborted) reportError('Could not load sub-subcategories.')
    }
  }, { flush: 'sync' })

  const filters = computed(() => ({
    owner,
    per_page: table.perPage,
    search: table.search,
    sort_by: table.sortBy,
    sort_dir: table.sortDir,
    vendor_id: owner === 'vendor' ? table.vendorId || undefined : undefined,
    product_department_id: table.productDepartmentId || undefined,
    product_sub_department_id: table.productSubDepartmentId || undefined,
    product_sub_sub_department_id: table.productSubSubDepartmentId || undefined,
    trashed: viewMode.value === 'deleted' ? 1 : undefined,
  }))

  let active: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let disposed = false

  function cancelPending() {
    clearTimeout(timer)
    active?.abort()
  }

  async function fetchProducts() {
    if (disposed) return
    cancelPending()
    const request = new AbortController()
    active = request
    loading.value = true
    loadFailed.value = false
    try {
      const { data } = await api.get<ProductPage<T>>('/api/productmaster', {
        params: { ...filters.value, page: table.page },
        signal: request.signal,
      })
      if (request.signal.aborted) return
      products.value = data.data
      pagination.value = {
        total: data.total,
        from: data.from ?? 0,
        to: data.to ?? 0,
        last_page: data.last_page,
      }
    } catch {
      if (!request.signal.aborted) loadFailed.value = true
    } finally {
      if (!request.signal.aborted) {
        loading.value = false
        active = undefined
      }
    }
  }

  watch(filters, () => { table.page = 1 }, { flush: 'sync' })

  // Batch changes to related filters. Cancel the previous search before the typing delay.
  watch([filters, () => table.page], ([next], [previous]) => {
    if (next.search && next.search !== previous.search) {
      cancelPending()
      loading.value = true
      loadFailed.value = false
      timer = setTimeout(fetchProducts, 250)
    } else {
      void fetchProducts()
    }
  })

  onScopeDispose(() => {
    disposed = true
    cancelPending()
  })

  return {
    table, viewMode, products, pagination, loading, loadFailed, fetchProducts,
    subDepartmentOptions, subSubDepartmentOptions,
  }
}
