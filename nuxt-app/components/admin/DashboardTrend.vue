<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { ApexOptions } from 'apexcharts'
import type { OrderTrend } from '~/composables/useDashboard'
import { dashboardDelta as delta, dashboardNumber as format, dashboardTick } from '~/utils/dashboardDisplay'

const props = defineProps<{ trend: OrderTrend; days: number }>()
const metric = ref<'amount' | 'count'>('amount')
const amount = computed(() => metric.value === 'amount')
const label = computed(() => amount.value ? 'Order value' : 'Orders')
const values = computed(() => props.trend.chart[metric.value])
const series = computed(() => [{ name: label.value, data: values.value }])
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 })
const root = ref<HTMLElement>()
const narrow = ref(false)
let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver(entries => {
    const width = entries[0]?.contentRect.width
    if (width) narrow.value = width < 480
  })
  if (root.value) observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())

const options = computed<ApexOptions>(() => ({
  chart: {
    type: 'area', fontFamily: 'inherit', foreColor: 'var(--admin-muted)',
    toolbar: { show: false }, zoom: { enabled: false }, animations: { enabled: false },
    parentHeightOffset: 0,
  },
  colors: ['#2169f6'],
  dataLabels: { enabled: false },
  stroke: { width: 3, curve: 'smooth' },
  fill: { type: 'gradient', gradient: { opacityFrom: 0.48, opacityTo: 0.06, stops: [0, 100] } },
  grid: { borderColor: 'var(--admin-border)', strokeDashArray: 4, padding: { left: 8, right: 14 } },
  xaxis: {
    categories: props.trend.chart.categories,
    tickAmount: Math.min(props.days - 1, narrow.value ? 3 : 7),
    axisBorder: { show: false }, axisTicks: { show: false },
    labels: { rotate: 0, hideOverlappingLabels: true, trim: false, formatter: dashboardTick },
    tooltip: { enabled: false },
  },
  yaxis: {
    min: Math.min(...values.value, 0),
    tickAmount: amount.value ? 5 : Math.min(Math.max(...values.value), 5),
    max: amount.value ? undefined : Math.max(...values.value) <= 5 ? Math.max(...values.value) : Math.ceil(Math.max(...values.value) / 5) * 5,
    forceNiceScale: false,
    labels: { formatter: value => compact.format(value) },
  },
  tooltip: {
    x: { formatter: (_, { dataPointIndex }) => props.trend.chart.categories[dataPointIndex] },
    y: { formatter: value => amount.value ? 'OMR ' + format(value, true) : format(value) },
  },
}))
</script>

<template>
  <div ref="root" class="trend-content">
    <div class="chart-heading">
      <h2>Order trend</h2>
      <div class="chart-toggle" role="group" aria-label="Trend measure">
        <button :aria-pressed="amount" @click="metric = 'amount'">Order value</button>
        <button :aria-pressed="!amount" @click="metric = 'count'">Orders</button>
      </div>
    </div>
    <div class="trend-caption">
      Last {{ days }} days · All statuses ·
      <strong v-if="amount">OMR {{ format(trend.summary.current_total, true) }}</strong>
      <strong v-else>{{ format(values.reduce((sum, n) => sum + n, 0)) }} orders</strong>
      <span v-if="amount && delta(trend.summary.pct_change)" :title="'Compared with the previous ' + days + ' days'">
        ({{ delta(trend.summary.pct_change) }})
      </span>
    </div>
    <template v-if="values.some(n => n !== 0)">
      <div class="plot" aria-hidden="true">
        <apexchart :key="metric" type="area" :height="222" width="100%" :options="options" :series="series" />
      </div>
      <details>
        <summary><i aria-hidden="true" class="ri-arrow-right-s-line" /> Daily figures</summary>
        <div v-for="(date, i) in trend.chart.categories" :key="date" class="day-row">
          <span>{{ date }}</span><span>{{ amount ? 'OMR ' : '' }}{{ format(values[i], amount) }}</span>
        </div>
      </details>
    </template>
    <p v-else class="empty-chart">{{ amount ? 'No order value' : 'No orders' }} in the last {{ days }} days.</p>
  </div>
</template>

<style scoped>
.trend-content { min-width: 0; }
.chart-heading, .day-row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
h2 { font-size: 19px !important; line-height: 1.3 !important; color: var(--admin-text); font-weight: 700; letter-spacing: -.4px; margin: 0; }
.chart-toggle { border: 1px solid var(--admin-border); display: flex; padding: 2px; border-radius: 3px; }
.chart-toggle button { background: transparent; padding: 6px 14px; font-size: 13px; color: var(--admin-muted); font-weight: 600; line-height: 1.5; border-radius: 2px; }
.chart-toggle button[aria-pressed="true"] { background: #2059bf; color: white; }
.chart-toggle button:focus-visible { outline: 2px solid var(--admin-accent); outline-offset: 2px; }
.trend-caption, summary, .empty-chart { font-size: 13px; color: var(--admin-muted); margin: 6px 0 0; }
.trend-caption strong { color: var(--admin-text); font-weight: 600; }
.plot { margin: -8px -3px -8px -8px; }
/* Keep the plot within its column while the chart redraws on resize. */
.plot :deep(.apexcharts-canvas), .plot :deep(.apexcharts-svg) { max-width: 100%; }
.plot :deep(.apexcharts-tooltip) { color: #18273e; }
.empty-chart { min-height: 180px; display: grid; place-items: center; }
summary { display: flex; align-items: center; gap: 3px; list-style: none; cursor: pointer; width: fit-content; }
summary::-webkit-details-marker { display: none; }
summary i { font-size: 16px; }
details[open] summary i { transform: rotate(90deg); }
.trend-caption span { display: inline-block; margin-inline-start: 4px; }
.trend-caption strong { display: inline-block; }
.day-row { font-size: 13px; border-top: 1px solid var(--admin-line); padding: 7px 0; }
@media (max-width: 560px) {
  .chart-toggle button { padding: 8px 10px; }
  .chart-heading { row-gap: 12px; }
  .trend-caption { margin-top: 12px; }
}
</style>
