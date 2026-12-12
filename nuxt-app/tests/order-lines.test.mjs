import assert from 'node:assert/strict'
import test from 'node:test'
import { createJiti } from 'jiti'

const { getOrderLines } = await createJiti(import.meta.url).import('../utils/orderLines.ts')

test('order rows keep API order, amounts and vendor details, including deleted products', () => {
  const rows = [
    { id: 50, Price: '3.900', Subtotal: '7.800', Quantity: 2, product: { Vendor_Id: 8 } },
    { id: 11, Price: '2.000', Subtotal: '2.000', Quantity: 1, product: null },
  ]

  const result = getOrderLines({ orderlist: rows })
  assert.equal(result, rows)
  assert.deepEqual(result.map((row, i) => [i + 1, row.id]), [[1, 50], [2, 11]])
})

test('absent and non-list order responses never become numbered object keys', () => {
  for (const order of [undefined, null, {}, { orderlist: null }, { orderlist: { first: {} } }]) {
    assert.deepEqual(getOrderLines(order), [])
  }
})
