import assert from 'node:assert/strict'
import test from 'node:test'
import { createJiti } from 'jiti'

const { canReceiveOrderAlerts } =
  await createJiti(import.meta.url).import('../utils/adminOrderAlerts.ts')

test('only admins with either order grant receive alerts', () => {
  assert.equal(canReceiveOrderAlerts(['orders placed']), true)
  assert.equal(canReceiveOrderAlerts(['order delivery']), true)
  assert.equal(canReceiveOrderAlerts(['orders', 'order pickup', 'vendor orders']), false)
  assert.equal(canReceiveOrderAlerts([]), false)
})
