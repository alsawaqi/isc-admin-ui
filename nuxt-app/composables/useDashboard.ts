import { computed, onScopeDispose, shallowReactive, ref, watch } from 'vue'
import type { AxiosInstance } from 'axios'

export const dashboardRanges = {
  today: 'Today', '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days', year: 'This year',
} as const

type RangeKey = keyof typeof dashboardRanges
type Metric = { value: number; previous: number; delta: number | null }
type Breakdown = { label: string; total: number }
type Customer = {
  customer_id: number | null; customer_name: string; customer_code: string | null
  total_orders: number; total_spent: number
}
type Vendor = {
  vendor_id: number | null; vendor_name: string; vendor_code: string
  vendor_orders: number; total_sales: number
}
type Summary = {
  cards: Record<'revenue' | 'orders' | 'customers' | 'average_order', Metric>
  status_breakdown: Breakdown[]
  fulfillment_breakdown: Breakdown[]
  payment_methods: { label: string; amount: number }[]
  financials: Record<'subtotal' | 'shipping' | 'vat' | 'product_discounts' | 'loyalty_discounts', number>
  top_customers: Customer[]
  vendor_summary: { orders: number; sales: number; commission: number; top_vendors: Vendor[] }
}

export type OrderTrend = {
  chart: { categories: string[]; amount: number[]; count: number[] }
  summary: { current_total: number; pct_change: number | null }
}
type Order = {
  id: number; Order_Code: string; created_at: string; Status: string; Total_Price: string | number
  customer_name: string; first_product_name: string | null; items_count: number
}
type Product = { id: number; Product_Name: string; Product_Price: string | number }
type Intent = {
  product_id: number; product_name: string; product_code: string
  total_events: number; active_count: number; removed_count: number
}

export function useDashboard(api: Pick<AxiosInstance, 'get'>, enabled: () => boolean) {
  const range = ref<RangeKey>('30d')
  const days = computed(() => ({ today: 7, '7d': 7, '30d': 30, '90d': 60, year: 30 })[range.value])

  // Each feed owns its pending request. A late response must never overwrite a newer selection.
  function feed<T>(endpoint: string, valid: (data: T) => boolean) {
    const state = shallowReactive<{ data: T | null; loading: boolean; failed: boolean }>({
      data: null, loading: false, failed: false,
    })
    let pending: AbortController | undefined
    function clear() {
      pending?.abort()
      state.data = null
      state.loading = false
      state.failed = false
    }
    onScopeDispose(clear)

    async function load(params: Record<string, string | number>) {
      clear()
      const request = new AbortController()
      pending = request
      state.loading = true
      try {
        const { data } = await api.get<T>('/api/dashboard/' + endpoint, { params, signal: request.signal, timeout: 30000 })
        if (request.signal.aborted) return
        if (!data || !valid(data)) throw new Error('Invalid dashboard response')
        state.data = data
      } catch {
        if (!request.signal.aborted) state.failed = true
      } finally {
        if (!request.signal.aborted) state.loading = false
      }
    }
    return { state, load, clear }
  }

  const summary = feed<Summary>('operations-summary', data =>
    !!data.cards && !!data.financials && Array.isArray(data.status_breakdown)
    && Array.isArray(data.fulfillment_breakdown) && Array.isArray(data.payment_methods)
    && Array.isArray(data.top_customers) && Array.isArray(data.vendor_summary?.top_vendors))
  const trend = feed<OrderTrend>('orders-trend', data =>
    !!data.summary && Array.isArray(data.chart?.categories)
    && (['amount', 'count'] as const).every(key => {
      const points = data.chart[key]
      return Array.isArray(points) && points.length === data.chart.categories.length
    }))
  const intent = feed<{ cart_products: Intent[]; favorite_products: Intent[] }>('intent-insights',
    data => Array.isArray(data.cart_products) && Array.isArray(data.favorite_products))
  function list<T>(endpoint: string) {
    return feed<{ data: T[] }>(endpoint, result => Array.isArray(result.data))
  }
  const recent = list<Order>('recent-orders')
  const products = list<Product & { total_orders: number; sold_qty: number }>('top-products')
  const stock = list<Product & { Product_Stock: string | number | null }>('stock-report')
  const feeds = [summary, trend, intent, recent, products, stock]
  const loading = computed(() => feeds.some(item => item.state.loading))
  const failed = computed(() => feeds.some(item => item.state.failed))

  function refresh(all = true) {
    if (!enabled()) return
    void summary.load({ range: range.value })
    void intent.load({ range: range.value })
    void trend.load({ days: days.value })
    if (all) {
      void recent.load({ limit: 8 })
      void products.load({ limit: 8 })
      void stock.load({ limit: 8 })
    }
  }

  watch(enabled, allowed => {
    if (allowed) refresh()
    else feeds.forEach(item => item.clear())
  }, { immediate: true })
  watch(range, () => refresh(false))

  return {
    range, days, refresh, loading, failed,
    summary: summary.state, trend: trend.state, intent: intent.state,
    recent: recent.state, products: products.state, stock: stock.state,
  }
}
