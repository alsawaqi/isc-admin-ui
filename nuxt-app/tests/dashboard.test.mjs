import test from 'node:test'
import assert from 'node:assert/strict'
import { createJiti } from 'jiti'
import { effectScope, nextTick, ref } from 'vue'

const jiti = createJiti(import.meta.url)
const { useDashboard } = await jiti.import('../composables/useDashboard.ts')
const { dashboardNumber, dashboardDate, dashboardDelta } = await jiti.import('../utils/dashboardDisplay.ts')

function setup(t) {
  const requests = []
  const scope = effectScope()
  const enabled = ref(false)
  t.after(() => scope.stop())
  const api = {
    get(url, { params, signal }) {
      return new Promise((resolve, reject) => requests.push({
        endpoint: url.split('/').pop(), params, signal, reject,
        reply: data => resolve({ data }),
      }))
    },
  }
  const view = scope.run(() => useDashboard(api, () => enabled.value))
  const last = name => requests.filter(r => r.endpoint === name).at(-1)
  return { requests, enabled, view, last, scope }
}

function summary(value) {
  return {
    cards: { orders: { value } }, financials: {}, top_customers: [],
    vendor_summary: { top_vendors: [] }, status_breakdown: [], fulfillment_breakdown: [], payment_methods: [],
  }
}

test('dashboard waits for permission and cancels all pending reads on teardown', async t => {
  const { requests, enabled, view, scope } = setup(t)
  view.refresh()
  assert.equal(requests.length, 0)
  enabled.value = true
  await nextTick()
  assert.equal(requests.length, 6)
  scope.stop()
  assert.ok(requests.every(r => r.signal.aborted))
  assert.equal(view.loading.value, false)
})

test('range changes never replace newer totals with late results or refetch global lists', async t => {
  const { requests, enabled, view, last } = setup(t)
  enabled.value = true
  await nextTick()
  const old = last('operations-summary')
  const stock = last('stock-report')
  assert.equal(old.params.range, '30d')
  for (const [range, days] of [['today', 7], ['7d', 7], ['90d', 60], ['year', 30]]) {
    view.range.value = range
    await nextTick()
    assert.deepEqual(last('orders-trend').params, { days })
    assert.deepEqual(last('intent-insights').params, { range })
    assert.deepEqual(last('operations-summary').params, { range })
    assert.equal(view.summary.data, null)
  }
  assert.equal(requests.length, 18)
  assert.ok(old.signal.aborted)
  assert.equal(last('stock-report'), stock)
  assert.equal(stock.signal.aborted, false)
  last('operations-summary').reply(summary(7))
  await nextTick()
  old.reply(summary(99))
  await nextTick()
  assert.equal(view.summary.data.cards.orders.value, 7)
  enabled.value = false
  await nextTick()
  assert.equal(view.summary.data, null)
  assert.ok(stock.signal.aborted)
})

test('a failed feed does not hide successful results and a retry can return an empty list', async t => {
  const { enabled, view, last } = setup(t)
  enabled.value = true
  await nextTick()
  last('operations-summary').reply(summary(0))
  last('stock-report').reject(new Error('unavailable'))
  last('recent-orders').reply('<html>unexpected response</html>')
  await nextTick()
  assert.equal(view.summary.data.cards.orders.value, 0)
  assert.equal(view.stock.failed, true)
  assert.equal(view.recent.failed, true)
  assert.equal(view.failed.value, true)
  view.refresh()
  last('stock-report').reply({ data: [] })
  await nextTick()
  assert.deepEqual(view.stock.data.data, [])
  assert.equal(view.failed.value, false)
})

test('display distinguishes no prior period, zero, and unknown amounts', () => {
  assert.equal(dashboardDelta(null), '')
  assert.equal(dashboardDelta(0), '0.0%')
  assert.equal(dashboardDelta(-1.57), '-1.6%')
  assert.equal(dashboardDelta(18.1), '+18.1%')
  assert.equal(dashboardNumber(null), '—')
  assert.equal(dashboardNumber(0, true), '0.000')
  assert.equal(dashboardNumber('1200.653', true), '1,200.653')
  assert.equal(dashboardDate('invalid'), '—')
})
