import assert from 'node:assert/strict'
import test from 'node:test'
import { createJiti } from 'jiti'

const { canReceiveOrderAlerts, connectOrderDevice, disconnectOrderDevice } =
  await createJiti(import.meta.url).import('../utils/adminOrderAlerts.ts')

const interest = 'admin-orders-' + 'a'.repeat(64)
const nextInterest = 'admin-orders-' + 'b'.repeat(64)

function mockBrowser(initialId = 'existing') {
  const calls = []
  let id = initialId
  const client = {
    async start() { calls.push('start'); id = 'new' },
    async getDeviceId() { calls.push('get'); return id },
    async setDeviceInterests(values) { calls.push(values) },
    async stop() { calls.push('stop'); id = null },
  }
  async function register(device) {
    calls.push('register ' + device)
    return { status: 'ok', interest }
  }
  return { client, calls, register, signal: new AbortController().signal }
}

test('only admins with either order grant receive alerts', () => {
  assert.equal(canReceiveOrderAlerts(['orders placed']), true)
  assert.equal(canReceiveOrderAlerts(['order delivery']), true)
  assert.equal(canReceiveOrderAlerts(['orders', 'order pickup', 'vendor orders']), false)
  assert.equal(canReceiveOrderAlerts([]), false)
})

test('migration replaces old interests after registration without asking for permission', async () => {
  const { client, calls, signal, register } = mockBrowser()
  await connectOrderDevice(client, 'migrate', signal, register)
  assert.deepEqual(calls, ['get', 'register existing', [interest]])
})

test('migration leaves an unregistered browser alone until the admin opts in', async () => {
  const { client, calls, signal, register } = mockBrowser(null)
  await connectOrderDevice(client, 'migrate', signal, register)
  assert.deepEqual(calls, ['get'])
  await connectOrderDevice(client, 'enable', signal, register)
  assert.deepEqual(calls, ['get', 'start', 'get', 'register new', [interest]])
})

test('registration errors and invalid interests never retain the shared subscription', async () => {
  const { client, calls, signal } = mockBrowser()
  for (const response of [{ status: 'ok', interest: 'admins' }, { status: 'failed', interest }, {}]) {
    await assert.rejects(connectOrderDevice(client, 'migrate', signal, async () => response))
  }
  await assert.rejects(connectOrderDevice(client, 'migrate', signal, async () => { throw new Error('offline') }))
  assert.deepEqual(calls, ['get', [], 'get', [], 'get', [], 'get', []])
})

test('a revoked session cannot subscribe after a late registration response', async () => {
  const { client, calls } = mockBrowser()
  const session = new AbortController()
  const connecting = connectOrderDevice(client, 'migrate', session.signal, async () => {
    session.abort()
    return { status: 'ok', interest }
  })
  const disconnecting = disconnectOrderDevice(client, async id => calls.push('disabled ' + id))
  await Promise.all([connecting, disconnecting])
  assert.deepEqual(calls, ['get', 'get', [], 'disabled existing'])
})

test('sign-out removes an in-flight subscription before the next account takes over', async () => {
  const { client, calls, signal, register } = mockBrowser()
  let finish, started
  const pendingWrite = new Promise(resolve => { started = resolve })
  const writing = new Promise(resolve => { finish = resolve })
  const original = client.setDeviceInterests
  client.setDeviceInterests = async values => {
    if (values[0] === interest) {
      started()
      await writing
    }
    await original(values)
  }
  const oldLogin = connectOrderDevice(client, 'migrate', signal, register)
  await pendingWrite
  const logout = disconnectOrderDevice(client)
  const newLogin = connectOrderDevice(client, 'migrate', signal, async () => ({ status: 'ok', interest: nextInterest }))
  finish()
  await Promise.all([oldLogin, logout, newLogin])
  assert.deepEqual(calls, ['get', 'register existing', [interest], 'get', [], 'get', [nextInterest]])
})

test('failed interest removal falls back to stopping the device and disabling the server record', async () => {
  const { client, calls } = mockBrowser()
  client.setDeviceInterests = async () => { throw new Error('unable to clear') }
  await disconnectOrderDevice(client, async id => calls.push('disabled ' + id))
  assert.deepEqual(calls, ['get', 'stop', 'disabled existing'])
})
