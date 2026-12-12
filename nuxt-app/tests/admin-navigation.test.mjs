import assert from 'node:assert/strict'
import test from 'node:test'
import { createJiti } from 'jiti'

const jiti = createJiti(import.meta.url)
const { buildAdminNavigation, activeAdminDestination } = await jiti.import('../utils/adminNavigation.ts')
const { adminAccessTargets, getAdminLandingPath } = await jiti.import('../utils/adminAccess.ts')

function paths(items) {
  return items.flatMap(item => {
    if (item.to) return [item.to]
    assert.ok(item.children?.length, `Empty menu group: ${item.label}`)
    return paths(item.children)
  })
}

function destinations(permissions) {
  return buildAdminNavigation(permissions).flatMap(section => {
    assert.ok(section.items.length, `Empty menu section: ${section.label}`)
    return paths(section.items)
  })
}

test('group flags alone cannot show protected pages', () => {
  const groups = ['admin', 'users', 'orders', 'products', 'vendor services', 'geography', 'shippingservices']
  assert.deepEqual(buildAdminNavigation(groups), [])
  assert.deepEqual(buildAdminNavigation([]), [])
  assert.equal(getAdminLandingPath(groups), '/403')
})

test('a single grant shows its own destinations even without group flags', () => {
  assert.deepEqual(destinations(['product activation']), [
    '/admin/product/viewproducts', '/admin/product/vendor-products',
    '/admin/product/discounts', '/admin/product/reviews',
  ])
  assert.deepEqual(destinations(['vendor orders']), ['/admin/vendor-orders'])
  assert.deepEqual(destinations(['order delivery']), ['/admin/orders/completed'])
  assert.deepEqual(destinations(['dashboard']), ['/admin', '/admin/reports/operations'])
})

test('every allowed path is discoverable once and only with its own permission', () => {
  const all = new Set(adminAccessTargets.map(target => target.permission))
  const allowed = destinations([...all, 'dashboard'])
  assert.equal(new Set(allowed).size, allowed.length)
  assert.deepEqual(allowed.sort(), adminAccessTargets.map(target => target.path).sort())
  for (const key of all) {
    const expected = adminAccessTargets.filter(target => target.permission === key).map(target => target.path)
    assert.deepEqual(destinations([key]).sort(), expected.sort())
    assert.ok(expected.includes(getAdminLandingPath([key])))
  }
})

test('registration and display order receive fallback pages without changing existing priority', () => {
  const requests = 'vendor registration requests'
  assert.equal(getAdminLandingPath([requests]), '/admin/vendor/registration-requests')
  assert.equal(getAdminLandingPath(['product category']), '/admin/categories/order')
  assert.equal(getAdminLandingPath(['product category', 'product master']), '/admin/product')
  assert.equal(getAdminLandingPath([requests, 'customers']), '/admin/customer')
  assert.equal(getAdminLandingPath(['customers', 'dashboard']), '/admin')
})

test('the active entry follows both exact routes and their associated detail pages', () => {
  assert.equal(activeAdminDestination('/admin/roles/', 'define roles'), '/admin/roles')
  assert.equal(activeAdminDestination('/admin/vendor/manage/14', 'vendors'), '/admin/vendor/manage')
  assert.equal(activeAdminDestination('/admin/product/10311', 'product master'), '/admin/product')
  assert.equal(activeAdminDestination('/admin/product/undo-import', 'product master'), '/admin/product/import')
  assert.equal(activeAdminDestination('/admin/orders/packing/82', 'order packaging'), '/admin/orders/orderspacking')
  assert.equal(activeAdminDestination('/admin/reports/operations', 'dashboard'), '/admin/reports/operations')
  assert.equal(activeAdminDestination('/admin/unlisted', undefined), undefined)
})
