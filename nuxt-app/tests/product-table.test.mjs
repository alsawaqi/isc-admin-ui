import assert from 'node:assert/strict'
import test from 'node:test'
import { createJiti } from 'jiti'
import { effectScope, nextTick } from 'vue'

const { useProductTable } = await createJiti(import.meta.url).import('../composables/useProductTable.ts')

function setup(t, owner = 'company', initial) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const scope = effectScope()
  t.after(() => scope.stop())
  const requests = []
  const errors = []
  // Deliberately deliver responses even after abort, as can happen with queued callbacks.
  const api = {
    get(path, { params, signal }) {
      return new Promise((resolve, reject) => {
        requests.push({ path, params, signal, resolve: data => resolve({ data }), reject })
      })
    },
  }
  const list = scope.run(() => useProductTable(api, owner, error => errors.push(error), initial))
  return { ...list, scope, errors, requests }
}

const page = (name, total = 1) => ({
  data: [{ name }], total, from: 1, to: 1, last_page: Math.ceil(total / 10),
})

for (const owner of ['company', 'vendor']) {
  test(owner + ' keeps the latest search and pagination when an older response arrives last', async t => {
    const { table, requests, products, pagination, loading, loadFailed } = setup(t, owner)
    table.page = 3
    await nextTick()
    table.search = 'Motor'
    await nextTick()
    assert.equal(table.page, 1)
    assert.ok(requests[0].signal.aborted)
    t.mock.timers.tick(250)
    table.search = 'Motor 550'
    await nextTick()
    assert.ok(requests[1].signal.aborted)
    t.mock.timers.tick(250)
    assert.equal(requests[2].params.owner, owner)
    assert.equal(requests[2].params.search, 'Motor 550')
    assert.equal(requests[2].params.page, 1)
    requests[2].resolve(page('Motor 550', 11))
    await nextTick()
    requests[1].resolve(page('Motor', 100))
    requests[0].reject(new Error('Outdated failure'))
    await nextTick()
    assert.deepEqual(products.value, [{ name: 'Motor 550' }])
    assert.equal(pagination.value.total, 11)
    assert.equal(pagination.value.last_page, 2)
    assert.equal(loadFailed.value, false)
    assert.equal(loading.value, false)
  })
}

test('typing waits for a pause and clearing cancels pending work immediately', async t => {
  const { table, requests, loading, products, fetchProducts } = setup(t)
  const initial = fetchProducts()
  for (const term of ['M', 'Mo', 'Mot']) {
    table.search = term
    await nextTick()
    t.mock.timers.tick(100)
  }
  requests[0].resolve(page('Old'))
  await initial
  assert.equal(loading.value, true)
  assert.deepEqual(products.value, [])
  assert.equal(requests.length, 1)
  t.mock.timers.tick(150)
  assert.equal(requests.length, 2)
  assert.equal(requests[1].params.search, 'Mot')
  table.search = 'Motor'
  await nextTick()
  table.search = ''
  await nextTick()
  assert.equal(requests[2].params.search, '')
  t.mock.timers.tick(500)
  assert.equal(requests.length, 3)
  assert.ok(requests[1].signal.aborted)
})

test('view, vendor, category and page size changes share the latest request', async t => {
  const { table, viewMode, requests, loading, loadFailed, products } = setup(t, 'vendor')
  table.search = 'Pump'
  await nextTick()
  viewMode.value = 'deleted'
  table.vendorId = 8
  table.perPage = 20
  await nextTick()
  t.mock.timers.tick(500)
  assert.equal(requests.length, 1)
  assert.equal(requests[0].params.trashed, 1)
  assert.equal(requests[0].params.vendor_id, 8)
  assert.equal(requests[0].params.per_page, 20)
  assert.equal(requests[0].params.search, 'Pump')
  table.page = 2
  await nextTick()
  assert.equal(requests[1].params.page, 2)
  table.productSubSubDepartmentId = 4
  viewMode.value = 'current'
  await nextTick()
  assert.equal(requests[2].params.page, 1)
  assert.equal(requests[2].params.product_sub_sub_department_id, 4)
  assert.equal(requests[2].params.trashed, undefined)
  requests[1].reject(new Error('Stale page'))
  await nextTick()
  assert.equal(loading.value, true)
  assert.equal(loadFailed.value, false)
  requests[2].resolve(page('New'))
  await nextTick()
  assert.equal(products.value[0].name, 'New')
})

test('late child options cannot replace the new category or repopulate cleared filters', async t => {
  const { table, requests, subDepartmentOptions, subSubDepartmentOptions, errors } = setup(t)
  table.productDepartmentId = 1
  table.productDepartmentId = 2
  await nextTick()
  requests[1].resolve({ sub_departments: [{ id: 22 }] })
  requests[0].resolve({ sub_departments: [{ id: 11 }] })
  await nextTick()
  assert.deepEqual(subDepartmentOptions.value, [{ id: 22 }])
  table.productSubDepartmentId = 22
  await nextTick()
  const child = requests.find(r => r.path === '/api/sub-sub-departments/22')
  table.productDepartmentId = ''
  child.resolve([{ id: 33 }])
  await nextTick()
  assert.equal(table.productSubDepartmentId, '')
  assert.deepEqual(subDepartmentOptions.value, [])
  assert.deepEqual(subSubDepartmentOptions.value, [])
  assert.deepEqual(errors, [])
})

test('current failure can be retried and a refresh supersedes a pending search', async t => {
  const { requests, table, fetchProducts, loadFailed, products, loading } = setup(t)
  table.search = 'Pump'
  await nextTick()
  const first = fetchProducts()
  requests[0].reject(new Error('Failure'))
  await first
  assert.equal(loadFailed.value, true)
  assert.equal(loading.value, false)
  const retry = fetchProducts()
  assert.equal(loadFailed.value, false)
  assert.equal(requests[1].params.search, 'Pump')
  requests[1].resolve(page('Pump'))
  await retry
  t.mock.timers.tick(500)
  assert.equal(requests.length, 2)
  assert.equal(products.value[0].name, 'Pump')
})

test('leaving the page cancels scheduled and active reads', async t => {
  const { requests, table, fetchProducts, scope, products } = setup(t)
  const first = fetchProducts()
  table.search = 'Pending'
  await nextTick()
  scope.stop()
  t.mock.timers.tick(500)
  requests[0].resolve(page('Old'))
  await first
  await fetchProducts()
  assert.equal(requests.length, 1)
  assert.ok(requests[0].signal.aborted)
  assert.deepEqual(products.value, [])
})

const { isActive, pageNumbers, productIdentity } = await createJiti(import.meta.url).import('../utils/activationProducts.ts')

test('page links stay bounded with a large catalogue and include the current page', () => {
  assert.deepEqual(pageNumbers(1, 1), [1])
  assert.deepEqual(pageNumbers(1, 932), [1, 2, 3, 4, 5])
  assert.deepEqual(pageNumbers(466, 932), [464, 465, 466, 467, 468])
  assert.deepEqual(pageNumbers(932, 932), [928, 929, 930, 931, 932])
})

test('seller status and confirmation distinguish two offers for one product', () => {
  const item = { id: 84, Product_Name: 'Motor', Product_Code: 'M01', Is_Active: 1 }
  assert.equal(productIdentity(item), 'Motor (M01)')
  const first = { ...item, Vendor_Offer_Id: 12, Offer_Is_Active: false, vendor: { Trade_Name: 'North' } }
  const second = { ...item, Vendor_Offer_Id: 15, Offer_Is_Active: true, vendor: { Trade_Name: 'South' } }
  assert.equal(isActive({ ...item, Is_Active: 'true' }), true)
  assert.equal(isActive({ ...item, Is_Active: 'false' }), false)
  assert.equal(isActive({ ...first, Offer_Is_Active: 'true' }), true)
  assert.equal(isActive({ ...first, Offer_Is_Active: '0' }), false)
  assert.equal(isActive(first), false)
  assert.equal(isActive(second), true)
  assert.equal(productIdentity(first, true), 'Motor (M01) · North · Offer #12')
  assert.equal(productIdentity(second, true), 'Motor (M01) · South · Offer #15')
  assert.equal(productIdentity({ id: 3, Product_Name: 'Pump' }), 'Pump (#3)')
})

for (const owner of ['company', 'vendor']) {
  test(owner + ' restores dependent filters and the edited page in a single list request', async t => {
    const initial = {
      table: {
        page: 6, perPage: 15, search: 'gear', sortBy: 'id', sortDir: 'desc', vendorId: 22,
        productDepartmentId: 3, productSubDepartmentId: 4, productSubSubDepartmentId: 5,
      },
      viewMode: 'current',
    }
    const { requests, fetchProducts, table } = setup(t, owner, initial)
    const read = fetchProducts()
    await nextTick()
    assert.deepEqual(requests.map(r => r.path), [
      '/api/sub-departments/3', '/api/sub-sub-departments/4', '/api/productmaster',
    ])
    const { params } = requests[2]
    assert.equal(params.owner, owner)
    assert.equal(params.vendor_id, owner === 'vendor' ? 22 : undefined)
    assert.equal(params.product_sub_sub_department_id, 5)
    assert.equal(params.page, 6)
    requests[2].resolve(page('Gear', 180))
    await read
    assert.equal(table.page, 6)
    table.productDepartmentId = 10
    assert.equal(table.page, 1)
    assert.equal(table.productSubDepartmentId, '')
    assert.equal(table.productSubSubDepartmentId, '')
  })
}

test('removing the last product on a page returns to the last remaining page', async t => {
  const { requests, table, products, loading } = setup(t)
  table.page = 5
  await nextTick()
  requests[0].resolve({ data: [], total: 40, last_page: 4 })
  await nextTick()
  await nextTick()
  assert.equal(requests.length, 2)
  assert.equal(requests[1].params.page, 4)
  assert.equal(loading.value, true)
  requests[1].resolve(page('Last', 40))
  await nextTick()
  assert.equal(table.page, 4)
  assert.equal(products.value[0].name, 'Last')
  assert.equal(loading.value, false)
})
