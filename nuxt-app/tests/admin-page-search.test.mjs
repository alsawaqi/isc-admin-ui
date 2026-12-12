import assert from 'node:assert/strict'
import test from 'node:test'
import { createJiti } from 'jiti'

const { searchAdminPages } = await createJiti(import.meta.url).import('../utils/adminPageSearch.ts')

const sections = [{
  label: 'Commerce',
  items: [
    { label: 'Products', children: [
      { label: 'Product Master', to: '/admin/product' },
      { label: 'Activation', children: [{ label: 'Company Products', to: '/admin/company' }] },
    ] },
    { label: 'Vendors', children: [{ label: 'Company Products', to: '/admin/vendor' }] },
  ],
}]

test('empty page search lists only permitted destinations and preserves sidebar order', () => {
  assert.deepEqual(searchAdminPages([], ''), [])
  assert.deepEqual(searchAdminPages(sections, '  ').map(item => item.to),
    ['/admin/product', '/admin/company', '/admin/vendor'])
  assert.deepEqual(searchAdminPages(sections, 'orders'), [])
})

test('page search matches nested groups and names across whitespace and case', () => {
  assert.deepEqual(searchAdminPages(sections, '  COMPANY   acti '), [{
    label: 'Company Products', to: '/admin/company', group: 'Commerce › Products › Activation',
  }])
  assert.deepEqual(searchAdminPages(sections, 'company').map(item => item.to),
    ['/admin/company', '/admin/vendor'])
})
