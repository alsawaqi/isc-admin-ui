<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { definePageMeta, useNuxtApp } from '#imports'
import Panel from '~/components/admin/DashboardPanel.vue'
import Trend from '~/components/admin/DashboardTrend.vue'
import { useAuth } from '~/stores/auth'
import { dashboardRanges, useDashboard } from '~/composables/useDashboard'
import { adminStatusClass, adminStatusLabel as label } from '~/utils/adminAccessibility.js'
import { adminAccessTargets } from '~/utils/adminAccess'
import { dashboardShortcuts } from '~/utils/adminNavigation'
import { dashboardNumber as format, dashboardDate, dashboardDelta as delta, statusShare } from '~/utils/dashboardDisplay'

definePageMeta({ layout: 'admin', ssr: false, middleware: ['permission'], permission: 'dashboard' })
const auth = useAuth()
const { $axios } = useNuxtApp()
const mounted = ref(false)
onMounted(() => { mounted.value = true })
const allowed = computed(() => mounted.value && auth.permissions.includes('dashboard'))
const { range, days, refresh, loading, failed, summary, trend, intent, recent, products, stock } =
  useDashboard($axios, () => allowed.value)

function destination(permission: string) {
  if (auth.permissions.includes(permission)) return adminAccessTargets.find(page => page.permission === permission)?.path
}

const shortcuts = computed(() => dashboardShortcuts(auth.permissions))
const cards = computed(() => [
  { name: 'Revenue', icon: 'database-2', money: true, metric: summary.data?.cards.revenue },
  { name: 'Orders', icon: 'shopping-cart-2', money: false, metric: summary.data?.cards.orders },
  { name: 'New customers', icon: 'user-add', money: false, metric: summary.data?.cards.customers },
  { name: 'Average order', icon: 'shopping-bag-3', money: true, metric: summary.data?.cards.average_order },
])
const statusColors = ['#286bfa', '#18b8a5', '#956aff', '#ffb321', '#ed6984', '#3a9fdc', '#61778f', '#c54fa5', '#3d4bc2', '#6fa638']
const statuses = computed(() => (summary.data?.status_breakdown ?? []).map((row, index) => ({
  ...row, color: statusColors[index % statusColors.length],
})))
const total = computed(() => statuses.value.reduce((sum, row) => sum + Number(row.total), 0))
const ring = computed(() => {
  if (!total.value) return 'var(--admin-line)'
  let end = 0
  const stops = statuses.value.map(({ color, total: count }) => {
    const start = end
    end += Number(count) / total.value * 100
    return color + ' ' + start + '% ' + end + '%'
  })
  return 'conic-gradient(' + stops.join(',') + ')'
})
const vendor = computed(() => summary.data?.vendor_summary)
const activity = computed(() => [
  { name: 'Cart additions', rows: intent.data?.cart_products },
  { name: 'Favorites', rows: intent.data?.favorite_products },
])
const breakdowns = computed(() => {
  const financials = summary.data?.financials
  return [
    { title: 'Fulfillment', unit: 'Orders', money: false,
      rows: summary.data?.fulfillment_breakdown.map(row => ({ name: label(row.label), value: row.total })) ?? [] },
    { title: 'Payment amounts', unit: 'All transaction statuses · OMR', money: true,
      rows: summary.data?.payment_methods.map(row => ({ name: label(row.label), value: row.amount })) ?? [] },
    { title: 'Financial breakdown', unit: 'All orders · OMR', money: true, rows: financials ? [
      { name: 'Subtotal', value: financials.subtotal },
      { name: 'Shipping', value: financials.shipping },
      { name: 'VAT', value: financials.vat },
      { name: 'Product discounts', value: financials.product_discounts },
      { name: 'Loyalty discounts', value: financials.loyalty_discounts },
    ] : [] },
  ].map(group => ({ ...group, max: Math.max(0, ...group.rows.map(row => Math.abs(row.value))) }))
})
</script>

<template>
  <div class="overview">
    <div v-if="!mounted" role="status">Loading dashboard…</div>
    <template v-else-if="allowed">
      <div class="overview-heading">
        <h1>Dashboard</h1>
        <div class="range-actions">
          <div class="date-select">
            <i class="ri-calendar-2-line" aria-hidden="true" />
            <select v-model="range" aria-label="Dashboard date range">
              <option v-for="(name, value) in dashboardRanges" :key="value" :value="value">{{ name }}</option>
            </select>
            <i class="ri-arrow-down-s-line" aria-hidden="true" />
          </div>
          <button class="reload" aria-label="Refresh dashboard" title="Refresh dashboard" :disabled="loading" @click="refresh()">
            <i class="ri-refresh-line" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div v-if="failed" role="alert" class="dash-error">
        Some reports couldn’t load. <button :disabled="loading" @click="refresh()">Try again</button>
      </div>
      <div class="dash-grid metrics" :aria-busy="summary.loading">
        <article v-for="card in cards" :key="card.name" class="kpi">
          <div class="kpi-label">{{ card.name }} <i :class="'ri-' + card.icon + '-line'" aria-hidden="true" /></div>
          <template v-if="card.metric">
            <strong class="kpi-value" :class="{ long: format(card.metric.value, card.money).length > 10, wide: format(card.metric.value, card.money).length > 13 }">
              <small v-if="card.money">OMR</small> {{ format(card.metric.value, card.money) }}
            </strong>
            <div v-if="delta(card.metric.delta)" class="comparison">
              <b :class="{ gain: Number(card.metric.delta) > 0, loss: Number(card.metric.delta) < 0 }">
                <i v-if="card.metric.delta" :class="card.metric.delta > 0 ? 'ri-arrow-up-line' : 'ri-arrow-down-line'" aria-hidden="true" />
                {{ delta(card.metric.delta) }}
              </b>
              <span>vs previous period</span>
            </div>
            <div v-else class="comparison">Previous period {{ card.money ? 'OMR ' : '' }}{{ format(card.metric.previous, card.money) }}</div>
          </template>
          <div v-else class="comparison">{{ summary.loading ? 'Loading…' : 'Unavailable' }}</div>
        </article>
      </div>

      <nav v-if="shortcuts.length" class="shortcuts" aria-label="Quick access">
        <NuxtLink v-for="page in shortcuts" :key="page.path" :to="page.path" :prefetch="false">
          <i :class="page.icon" aria-hidden="true" />
          {{ page.label }}
          <i class="ri-arrow-right-up-line" aria-hidden="true" />
        </NuxtLink>
      </nav>

      <div class="dash-grid charts">
        <Panel title="Order trend" :source="trend" custom-heading>
          <Trend v-if="trend.data" :trend="trend.data" :days="days" />
        </Panel>
        <Panel title="Order status" :subtitle="dashboardRanges[range]" :source="summary">
          <div class="status-layout">
            <div class="donut" :style="{ background: ring }">
              <div><strong>{{ format(total) }}</strong>Total orders</div>
            </div>
            <div class="status-legend">
              <div v-for="row in statuses" :key="row.label" class="status-entry">
                <span :style="{ background: row.color }" aria-hidden="true" />
                <div>{{ label(row.label) }}</div>
                <strong>{{ format(row.total) }}</strong>
                <small v-if="total">{{ statusShare(Number(row.total), total) }}</small>
              </div>
              <div v-if="!total" class="caption">No orders in this period.</div>
            </div>
          </div>
        </Panel>
      </div>

      <div class="dash-grid operational">
        <Panel title="Recent orders" subtitle="Latest across all dates" :source="recent" :link="destination('orders placed')"
          link-label="View orders" :empty="!recent.data?.data.length ? 'No orders yet.' : ''">
          <table class="recent-list" aria-label="Recent orders">
            <thead><tr><th>Order</th><th>Items</th><th>Status</th><th>Amount</th></tr></thead>
            <tbody>
              <tr v-for="order in recent.data?.data" :key="order.id">
                <td><strong>{{ order.Order_Code }}</strong><small>{{ dashboardDate(order.created_at) }} · {{ order.customer_name }}</small></td>
                <td>{{ order.first_product_name || '—' }}<small v-if="order.items_count > 1">+{{ order.items_count - 1 }} more</small></td>
                <td><span class="tag" :class="adminStatusClass(order.Status)">{{ label(order.Status) }}</span></td>
                <td><small>OMR</small> {{ format(order.Total_Price, true) }}</td>
              </tr>
            </tbody>
          </table>
        </Panel>
        <Panel title="Stock watch" subtitle="Lowest quantities now" :source="stock" :link="destination('product stock')"
          link-label="View stock" :empty="!stock.data?.data.length ? 'No stock records.' : ''">
          <div class="list-heading"><span>Product</span><span>Quantity</span></div>
          <div v-for="product in stock.data?.data" :key="product.id" class="data-row stock-entry">
            <div>{{ product.Product_Name }}<small>OMR {{ format(product.Product_Price, true) }}</small></div>
            <div>
              <span v-if="product.Product_Stock != null && Number(product.Product_Stock) <= 10"
                class="tag" :class="Number(product.Product_Stock) <= 0 ? 'status-danger' : 'status-warning'">
                {{ Number(product.Product_Stock) <= 0 ? 'Out' : 'Low' }}
              </span>
              <strong>{{ format(product.Product_Stock) }}</strong>
            </div>
          </div>
        </Panel>
      </div>

      <div class="dash-grid breakdowns">
        <Panel v-for="group in breakdowns" :key="group.title" :title="group.title" :source="summary"
          :subtitle="group.unit + ' · ' + dashboardRanges[range]" :empty="!group.rows.length ? 'No activity in this period.' : ''">
          <div v-for="row in group.rows" :key="row.name" class="measure">
            <div class="data-row"><span>{{ row.name }}</span><strong>{{ format(row.value, group.money) }}</strong></div>
            <div class="scale"><span :style="{ width: group.max ? Math.abs(row.value) / group.max * 100 + '%' : '0%' }" /></div>
          </div>
        </Panel>
      </div>
      <div class="dash-grid pair">
        <Panel title="Top customers" :source="summary" :subtitle="'Order value · ' + dashboardRanges[range]"
          :empty="!summary.data?.top_customers.length ? 'No customer orders in this period.' : ''">
          <div v-for="(customer, index) in summary.data?.top_customers" :key="customer.customer_id ?? index" class="data-row">
            <div>{{ customer.customer_name }}<small>{{ customer.customer_code }} · {{ format(customer.total_orders) }} orders</small></div>
            <strong>OMR {{ format(customer.total_spent, true) }}</strong>
          </div>
        </Panel>
        <Panel title="Top selling products" :source="products" subtitle="All time · Current unit price"
          :link="destination('product activation')" link-label="Products" :empty="!products.data?.data.length ? 'No product sales yet.' : ''">
          <div v-for="product in products.data?.data" :key="product.id" class="data-row">
            <div>{{ product.Product_Name }}<small>{{ format(product.total_orders) }} orders · {{ format(product.sold_qty) }} sold</small></div>
            <strong>OMR {{ format(product.Product_Price, true) }}</strong>
          </div>
        </Panel>
      </div>
      <Panel title="Vendor performance" :source="summary" :subtitle="dashboardRanges[range]"
        :link="destination('vendor orders')" link-label="Vendor orders">
        <template v-if="vendor">
          <div class="vendor-overview">
            <div>Orders<strong>{{ format(vendor.orders) }}</strong></div>
            <div>Sales<strong>OMR {{ format(vendor.sales, true) }}</strong></div>
            <div>Commission<strong>OMR {{ format(vendor.commission, true) }}</strong></div>
          </div>
          <div v-for="row in vendor.top_vendors" :key="row.vendor_id ?? row.vendor_code" class="data-row">
            <div>{{ row.vendor_name }}<small>{{ row.vendor_code }} · {{ format(row.vendor_orders) }} orders</small></div>
            <strong>OMR {{ format(row.total_sales, true) }}</strong>
          </div>
        </template>
      </Panel>
      <div class="dash-grid pair">
        <Panel v-for="block in activity" :key="block.name" :title="block.name" :source="intent"
          :subtitle="dashboardRanges[range]" :empty="!block.rows?.length ? 'No activity in this period.' : ''">
          <div v-for="row in block.rows" :key="row.product_id" class="data-row">
            <div>{{ row.product_name }}<small>{{ row.product_code }}</small></div>
            <div><strong>{{ format(row.total_events) }} events</strong>
              <small>{{ format(row.active_count) }} active · {{ format(row.removed_count) }} removed</small>
            </div>
          </div>
        </Panel>
      </div>
    </template>
  </div>
</template>

<style scoped>
.overview {
  --gap: clamp(16px, 1.35vw, 24px);
  display: grid;
  gap: var(--gap);
  grid-template-columns: minmax(0, 1fr);
  width: 100%;
  margin: 0 auto;
  padding: 22px var(--admin-gutter) 36px;
  color: var(--admin-text);
  font-size: 14px;
  line-height: 1.5;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.overview-heading, .range-actions, .date-select, .kpi-label, .comparison,
.status-layout, .data-row, .list-heading, .vendor-overview {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.overview-heading { flex-wrap: wrap; margin-bottom: 3px; }
.overview h1 {
  margin: 0;
  color: var(--admin-text);
  font-family: var(--isc-face);
  font-weight: 700;
  text-transform: uppercase;
  font-size: clamp(28px, 2.3vw, 36px) !important;
  line-height: 1.18 !important;
  letter-spacing: .01em;
}
.overview-heading::after {
  content: "";
  flex: 1;
  height: 7px;
  background: var(--admin-rule);
  color: var(--admin-border);
  border-top: 1px solid currentColor;
}
.range-actions { order: 1; }
.date-select { position: relative; }
.date-select select, .reload {
  background: var(--admin-surface);
  border: 1px solid var(--admin-border);
  color: var(--admin-text);
  box-shadow: 0 1px 2px rgb(20 53 93 / 5%);
  border-radius: 3px;
  height: 44px;
  font-weight: 500;
}
.date-select select { cursor: pointer; appearance: none; display: block; line-height: 42px; padding: 0 38px 0 44px; font-size: 15px; width: 100%; }
.date-select i { position: absolute; font-size: 19px; inset-inline-start: 14px; pointer-events: none; }
.date-select i:last-child { inset-inline-start: auto; inset-inline-end: 12px; }
.reload { display: grid; place-items: center; width: 46px; font-size: 21px; }
.reload:hover, .date-select select:hover { border-color: var(--admin-accent); }
.reload:disabled { opacity: .6; }
@media (prefers-reduced-motion: no-preference) {
  .reload:disabled i { animation: turning 1s linear infinite; }
  @keyframes turning { to { transform: rotate(360deg); } }
}
.overview :is(button, select):focus-visible { outline: 2px solid var(--admin-accent); outline-offset: 2px; }
.dash-error { color: var(--admin-negative); background: var(--admin-surface); border-radius: 3px; padding: 14px; }
.dash-error button { color: inherit; font-weight: 600; text-decoration: underline; }
.shortcuts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 185px), 1fr));
  align-items: stretch;
  gap: 10px;
}
.shortcuts a {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  padding: 8px 14px;
  color: var(--admin-text);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.35;
  background: var(--admin-surface);
  border: 1px solid var(--admin-border);
  border-radius: 8px;
}
.shortcuts i { font-size: 19px; color: var(--admin-accent); line-height: 1; }
.shortcuts i:last-child { margin-inline-start: auto; font-size: 16px; color: var(--admin-muted); }
.shortcuts a:is(:hover,:focus-visible) { border-color: var(--admin-accent); background: var(--admin-tint); }
.shortcuts a:focus-visible { outline: 2px solid var(--admin-accent); outline-offset: 2px; }
@media (max-width: 850px) {
  .shortcuts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .shortcuts a { font-size: 13px; padding-inline: 10px; gap: 7px; }
  .shortcuts a:last-child:nth-child(odd) { grid-column: 1 / -1; }
  .shortcuts i:last-child { display: none; }
}
.dash-grid { display: grid; gap: var(--gap); min-width: 0; }
.metrics { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: min(var(--gap), 16px); }
.kpi {
  container-type: inline-size;
  padding: 15px clamp(14px, 1.28vw, 22px) 18px;
  background: var(--admin-surface);
  border: 1px solid var(--admin-border);
  border-radius: 10px;
  box-shadow: var(--admin-shadow);
}
.kpi-label {
  font-size: 15px;
  font-weight: 600;
  line-height: 1.3;
  gap: 5px;
}
.kpi:first-child {
  --admin-muted: #d2e4ff;
  --admin-positive: #81edd3;
  --admin-negative: #ffb1ba;
  color: white;
  background:
    repeating-radial-gradient(circle at 115% 140%, transparent 0 15px, #a7d4ff1c 16px 17px),
    linear-gradient(115deg, #0b2545 15%, #164d91);
  border-color: #144b87;
}
.kpi:first-child .kpi-label i { color: white; background: #ffffff20; }
.kpi-label i {
  display: grid; flex-shrink: 0; width: 42px; height: 42px; place-items: center;
  font-size: 23px; font-weight: 400; border-radius: 10px; color: #165ce3; background: #e6efff;
}
.kpi:nth-child(2) i[class*="cart"] { color: #008471; background: #ddf8f3; }
.kpi:nth-child(3) i[class*="user"] { color: #7040dc; background: #f0eaff; }
.kpi:nth-child(4) i[class*="bag"] { color: #a05a04; background: #fff3de; }
.kpi-value {
  display: block; font-size: clamp(21px, 11.8cqi, 32px); line-height: 1.36;
  letter-spacing: -.85px; margin: 3px 0 8px; font-weight: 700;
}
.kpi-value.long { font-size: clamp(17px, 9.1cqi, 29px); }
.kpi-value small { font-size: .68em; color: var(--admin-muted); font-weight: 600; letter-spacing: -.35px; }
.comparison { justify-content: flex-start; flex-wrap: wrap; gap: 1px 6px; color: var(--admin-muted); font-size: 13px; }
.comparison b { display: inline-flex; align-items: center; font-weight: 600; }
.comparison i { font-weight: bold; font-size: 15px; margin-right: 2px; }
.gain { color: var(--admin-positive); }
.loss { color: var(--admin-negative); }
.charts, .operational { grid-template-columns: minmax(0, 1.65fr) minmax(355px, 1fr); }
.charts > section { min-height: 315px; }
.status-layout { flex: 1; gap: 5%; container-type: inline-size; }
.donut {
  display: grid; place-items: center; width: 42%; aspect-ratio: 1; border-radius: 50%; max-width: 215px;
}
.donut div {
  width: 79%; aspect-ratio: 1; background: var(--admin-surface); display: flex; flex-direction: column;
  align-items: center; justify-content: center; border-radius: 50%; color: var(--admin-muted);
  font-size: clamp(11px, 3.2cqi, 14px); text-align: center; line-height: 1.42;
}
.donut strong { color: var(--admin-text); font-size: clamp(17px, 6cqi, 27px); letter-spacing: -.6px; max-width: 90%; }
.status-legend { flex: 1; min-width: 0; }
.status-entry {
  display: grid; align-items: center; grid-template-columns: 12px minmax(0,1fr) auto; gap: 9px;
  font-size: 14px; border-bottom: 1px solid var(--admin-line); padding: 10px 0; line-height: 1.4;
}
.status-entry span { width: 10px; height: 10px; border-radius: 50%; }
.status-entry small { grid-column: 2 / -1; font-size: 12px; color: var(--admin-muted); }
.status-entry:last-child { border-bottom: 0; }
.status-entry strong, .data-row strong, .recent-list strong { font-weight: 600; }
.caption, .data-row small, .recent-list small { display: block; font-size: 12px; margin-top: 2px; color: var(--admin-muted); }
.recent-list { width: 100%; table-layout: fixed; color: inherit; border-collapse: collapse; }
.recent-list th, .list-heading {
  text-transform: uppercase; font-size: 11.5px; letter-spacing: .65px; color: var(--admin-muted);
  padding: 7px 0; font-weight: 650; border-bottom: 1px solid var(--admin-border);
}
.recent-list td, .data-row {
  padding: 11px 0; border-bottom: 1px solid var(--admin-line); vertical-align: middle; font-size: 14px; color: var(--admin-text);
}
.recent-list tr:last-child td, .status-entry:last-child, .data-row:last-child { border: 0; }
.recent-list :is(th, td):not(:last-child) { padding-right: 12px; text-align: left; }
.recent-list :is(th, td):first-child { width: 30%; }
.recent-list :is(th, td):nth-child(3) { width: 23%; }
.recent-list :is(th, td):last-child { text-align: right; width: 22%; font-weight: 600; }
.recent-list td:last-child small { display: inline; font-weight: 500; }
.tag {
  padding: 4px 8px; background: #edf1f6; color: #4c6078; border-radius: 7px; font-size: 12px;
  line-height: 1.4; font-weight: 600; display: inline-block; max-width: 100%;
}
.tag.status-success { background: #def7ef; color: #07644f; }
.tag.status-info { background: #e8efff; color: #1e50b5; }
.tag.status-warning { background: #fff1d9; color: #8b4e07; }
.tag.status-danger { background: #ffebee; color: #a8223b; }
.data-row > :last-child { max-width: 50%; text-align: end; flex-shrink: 0; }
.stock-entry > :last-child { display: flex; align-items: center; gap: 10px; }
.stock-entry strong { min-width: 2ch; }
.pair { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.breakdowns { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.measure .data-row { border: none; padding: 8px 0 5px; }
.scale { display: flex; height: 6px; border-radius: 6px; background: var(--admin-line); }
.scale span { border-radius: inherit; background: #3779fa; }
.breakdowns > :nth-child(2) .scale span { background: #11ab98; }
.breakdowns > :nth-child(3) .scale span { background: #9366ee; }
.vendor-overview { background: var(--admin-bg); border-radius: 3px; color: var(--admin-muted); padding: 15px; flex-wrap: wrap; }
.vendor-overview div { flex: 1 1 110px; }
.vendor-overview strong { display: block; font-size: 17px; color: var(--admin-text); margin-top: 3px; }
@container (max-width: 213px) {
  .kpi-label { font-size: 14px; }
  .kpi-label i { width: 34px; height: 34px; font-size: 20px; border-radius: 3px; }
  .comparison { font-size: 12px; }
}
@media (max-width: 1220px) and (min-width: 1100px), (max-width: 950px) {
  .charts, .operational { grid-template-columns: minmax(0, 1fr) minmax(305px, .8fr); }
  .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .status-layout { flex-direction: column; justify-content: center; gap: 10px; }
  .status-legend { width: 100%; flex: 0; }
  .status-entry { padding: 6px 0; }
}
@media (max-width: 1290px) and (min-width: 1100px), (max-width: 1020px) {
  .recent-list :is(th,td):nth-child(3) { width: 28%; }
  .recent-list :is(th,td):last-child { width: 24%; }
  .recent-list td:last-child small { display: block; }
}
@media (max-width: 850px) {
  .charts, .operational, .breakdowns { grid-template-columns: minmax(0, 1fr); }
  .charts > section { min-height: auto; }
  .status-layout { flex-direction: row; gap: 6%; }
  .status-legend { flex: 1; }
  .status-entry { padding: 10px 0; }
}
@media (max-width: 640px) {
  .overview { --gap: 14px; padding-top: 18px; }
  .pair { grid-template-columns: minmax(0, 1fr); }
  .metrics { gap: 10px; }
  .kpi { padding: 12px; }
  .kpi-value { font-size: clamp(18px, 13cqi, 24px); margin: 8px 0; }
  .kpi-value.long { font-size: clamp(16px, 11cqi, 23px); }
  .kpi-value small { font-size: 12px; }
  .kpi-label { font-size: 15px; min-height: 32px; line-height: 1.25; }
  .kpi-label i { width: 30px; height: 30px; font-size: 18px; }
  .comparison { font-size: 12px; line-height: 1.4; }
  .comparison span { flex-basis: 100%; }
  .recent-list, .recent-list tbody { display: block; }
  .recent-list thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .recent-list tr {
    display: grid; align-items: center; grid-template-columns: minmax(0, 1fr) minmax(0, 40%); gap: 4px 10px;
    border-top: 1px solid var(--admin-line); padding: 11px 0;
  }
  .recent-list tr td:nth-child(n) { width: auto; border: 0; padding: 0; font-size: 13px; }
  .recent-list tr td:nth-child(3) { grid-area: 2/2; text-align: end; }
  .recent-list tr td:last-child { grid-area: 1/2; }
  .recent-list td:last-child small { display: inline; }
  .recent-list tr td:nth-child(2) { color: var(--admin-muted); font-size: 12px; }
  .recent-list td:nth-child(2) small { display: inline; }
  .data-row { font-size: 13px; }
}
@media (max-width: 525px) {
  .range-actions { width: 100%; }
  .date-select { flex: 1; }
  .overview-heading { gap: 16px; }
  .donut { width: 43%; }
  .status-entry { font-size: 13px; grid-template-columns: 10px minmax(0,1fr) auto; gap: 6px; }
  .status-entry span { width: 10px; height: 10px; }
}
.status-entry { row-gap: 1px; }
@container (min-width: 540px) {
  .status-entry { grid-template-columns: 12px minmax(0, 1fr) auto 58px; }
  .status-entry small { grid-column: 4; text-align: end; }
}
.kpi-value.wide { font-size: clamp(12px, 9.5cqi, 24px); }
.kpi-value.wide small { display: block; margin-bottom: 2px; }
@media (max-width: 380px) {
  .overview { padding-inline: 12px; }
  .status-layout { flex-direction: column; gap: 12px; }
  .donut { width: 54%; }
  .kpi-label i { width: 26px; height: 26px; font-size: 16px; }
}
@media (max-width: 525px) {
  .overview-heading::after { display: none; }
  .range-actions { gap: 8px; }
}
@media (min-width: 2220px) {
  .overview { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .overview > :not(.charts, .operational, .breakdowns) { grid-column: 1 / -1; }
  .charts, .breakdowns { grid-column: 1; }
  .operational { grid-column: 2; grid-row: span 2; }
  .breakdowns { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .metrics { gap: var(--gap); }
  .charts, .operational { align-items: stretch; }
}
</style>
