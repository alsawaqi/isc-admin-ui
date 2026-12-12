import assert from 'node:assert/strict'
import test from 'node:test'
import { createJiti } from 'jiti'
import { effectScope, reactive, ref } from 'vue'

const { useAdminNotifications } = await createJiti(import.meta.url).import('../composables/useAdminNotifications.ts')

const order = id => ({ id, title: 'Order with private information', is_new_order: true, read_at: null })
const flush = () => new Promise(resolve => setImmediate(resolve))
const fire = (target, type) => target.dispatchEvent(new Event(type))

function setup(t) {
  const alerts = []
  const storage = new Map()
  const requests = []
  const timers = new Map()
  class Notification {
    static permission = 'default'
    static asks = 0
    static async requestPermission() {
      this.asks++
      return (this.permission = 'granted')
    }
    constructor(title, options) { alerts.push({ title, ...options }) }
    close() {}
  }

  globalThis.window = Object.assign(new EventTarget(), {
    navigator: { onLine: true },
    Notification,
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
  })
  globalThis.document = Object.assign(new EventTarget(), { hidden: false })
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => {
    timers.set(fn, ms)
    return fn
  })
  t.mock.method(globalThis, 'clearTimeout', fn => timers.delete(fn))

  const request = (url, body, config) => new Promise((resolve, reject) => {
    requests.push({
      url, body, config, reject,
      reply: async (...items) => { resolve({ data: { data: items } }); await flush() },
    })
  })
  const api = {
    get: (url, config) => request(url, null, config),
    post: request,
  }
  const auth = reactive({ user: { id: 7 }, token: 'test', profileVerified: true, permissions: ['orders placed'] })
  const scope = effectScope()
  const open = ref(true)
  const inbox = scope.run(() => useAdminNotifications(api, auth, () => true, () => open.value))
  const poll = () => timers.keys().next().value()
  t.after(() => {
    scope.stop()
    delete globalThis.window
    delete globalThis.document
  })
  return { inbox, scope, open, auth, requests, timers, alerts, storage, poll, Notification }
}

test('visible admin polls quietly with no overlap, cancels on hide and resumes on focus or reconnect', async t => {
  const { scope, inbox, requests, timers, poll } = setup(t)
  fire(window, 'focus')
  assert.equal(requests.length, 1)
  assert.equal(requests[0].url, '/api/notifications')
  assert.equal(requests[0].config.silent, true)
  await requests[0].reply(order('old'))
  assert.deepEqual([...timers.values()], [20000])
  poll()
  assert.equal(timers.size, 0)
  document.hidden = true
  fire(document, 'visibilitychange')
  assert.equal(requests[1].config.signal.aborted, true)
  fire(window, 'focus')
  assert.equal(requests.length, 2)
  document.hidden = false
  fire(document, 'visibilitychange')
  await requests[2].reply(order('current'))
  await requests[1].reply(order('late'))
  assert.equal(inbox.notices.value[0].id, 'current')
  fire(window, 'offline')
  assert.equal(timers.size, 0)
  fire(window, 'online')
  assert.equal(requests.length, 4)
  scope.stop()
  assert.equal(requests[3].config.signal.aborted, true)
  fire(window, 'focus')
  assert.equal(requests.length, 4)
})

test('opening the bell acknowledges only displayed unread IDs, with no writes after dismissal', async t => {
  const { inbox, open, requests, poll } = setup(t)
  inbox.openInbox()
  await requests[0].reply(order('a'), { ...order('b'), read_at: 'earlier' })
  assert.equal(requests[1].url, '/api/notifications/mark-as-read')
  assert.deepEqual(requests[1].body, { ids: ['a'] })
  fire(window, 'focus')
  assert.equal(requests.length, 2)
  await requests[1].reply()
  assert.equal(inbox.unread.value, 0)
  poll()
  await requests[2].reply(order('new'))
  assert.equal(inbox.unread.value, 1)
  inbox.openInbox()
  open.value = false
  await requests[3].reply(order('new'))
  assert.equal(requests.length, 4)
})

test('browser alerts require opt-in and never replay history or expose order data', async t => {
  const { inbox, auth, requests, alerts, poll, Notification } = setup(t)
  assert.equal(Notification.asks, 0)
  await inbox.toggleAlerts()
  assert.equal(Notification.asks, 1)
  requests[0].reject(new Error('offline'))
  await flush()
  assert.equal(inbox.loadFailed.value, true)
  poll()
  await requests[1].reply(order('history'))
  assert.equal(alerts.length, 0)
  poll()
  await requests[2].reply(order('new'), order('history'))
  poll()
  await requests[3].reply(order('new'), { id: 'general' })
  assert.equal(alerts.length, 1)
  assert.ok(!JSON.stringify(alerts[0]).includes('private information'))
  auth.user = { id: 8 }
  assert.equal(inbox.alertsEnabled.value, false)
  auth.user = { id: 7 }
  assert.equal(inbox.alertsEnabled.value, true)
  auth.permissions = []
  assert.equal(inbox.showAlerts.value, false)
  await requests.at(-1).reply(order('private'), { id: 'general' })
  assert.deepEqual(inbox.notices.value.map(item => item.id), ['general'])
  auth.permissions = ['order delivery']
  assert.equal(inbox.showAlerts.value, true)
  assert.equal(inbox.alertsEnabled.value, false)
})

test('logout aborts receipts and discards delayed permission prompts', async t => {
  const { auth, inbox, requests, Notification, storage, timers } = setup(t)
  let allow
  Notification.requestPermission = () => new Promise(resolve => { allow = resolve })
  const enabling = inbox.toggleAlerts()
  inbox.openInbox()
  await requests[0].reply(order('private'))
  auth.token = null
  assert.equal(requests[1].config.signal.aborted, true)
  allow('granted')
  await enabling
  await requests[1].reply()
  assert.equal(storage.size, 0)
  assert.equal(timers.size, 0)
  assert.equal(inbox.notices.value.length, 0)
})

test('a second visible tab shares the opt-in but suppresses the same browser alert', async t => {
  const { inbox, auth, requests, alerts, Notification } = setup(t)
  await requests[0].reply()
  await inbox.toggleAlerts()
  const other = effectScope()
  const items = []
  other.run(() => useAdminNotifications({
    get: async () => ({ data: { data: [...items] } }),
  }, auth, () => true, () => false))
  await flush()
  try {
    fire(window, 'focus')
    await requests[1].reply(order('order-notification-id'))
    fire(window, 'focus')
    await requests[2].reply(order('second'))
    items.push(order('order-notification-id'))
    fire(window, 'focus')
    await flush()
    assert.equal(Notification.asks, 1)
    assert.equal(alerts.length, 2)
    assert.ok(!JSON.stringify(alerts[0]).includes('order-notification-id'))
  } finally {
    other.stop()
  }
})

test('an offline bell retries after reconnect and updates a changed browser permission', async t => {
  const { inbox, requests, Notification } = setup(t)
  Notification.permission = 'denied'
  fire(window, 'focus')
  assert.match(inbox.alertStatus.value, /browser settings/)
  window.navigator.onLine = false
  fire(window, 'offline')
  inbox.openInbox()
  assert.equal(inbox.loadFailed.value, true)
  assert.equal(requests.length, 1)
  Notification.permission = 'granted'
  window.navigator.onLine = true
  fire(window, 'online')
  await requests[1].reply(order('reconnected'))
  assert.equal(inbox.loadFailed.value, false)
  assert.doesNotMatch(inbox.alertStatus.value, /browser settings/)
  assert.deepEqual(requests[2].body, { ids: ['reconnected'] })
  await requests[2].reply()
  assert.equal(inbox.unread.value, 0)
})

test('a reopen during a read receipt refreshes the snapshot without overlapping requests', async t => {
  const { inbox, open, requests } = setup(t)
  inbox.openInbox()
  await requests[0].reply(order('first'))
  open.value = false
  open.value = true
  inbox.openInbox()
  assert.equal(requests.length, 2)
  await requests[1].reply()
  assert.equal(requests.length, 3)
  await requests[2].reply(order('second'))
  assert.deepEqual(requests[3].body, { ids: ['second'] })
  await requests[3].reply()
  assert.equal(inbox.unread.value, 0)
})

test('Android keeps the inbox without requesting unsupported foreground notifications', async t => {
  const { inbox, requests, Notification } = setup(t)
  window.navigator.userAgent = 'Mozilla/5.0 (Linux; Android 14)'
  fire(window, 'focus')
  await inbox.toggleAlerts()
  assert.equal(Notification.asks, 0)
  assert.equal(inbox.alertsAvailable.value, false)
  assert.match(inbox.alertStatus.value, /Use the notification bell/)
  await requests[0].reply(order('new'))
  assert.equal(inbox.unread.value, 1)
})

test('an interrupted receipt refreshes before retrying and does not mark again after dismissal', async t => {
  const { inbox, open, requests } = setup(t)
  inbox.openInbox()
  await requests[0].reply(order('displayed'))
  document.hidden = true
  fire(document, 'visibilitychange')
  assert.equal(requests[1].config.signal.aborted, true)
  document.hidden = false
  fire(document, 'visibilitychange')
  await requests[2].reply(order('displayed'))
  assert.deepEqual(requests[3]?.body, { ids: ['displayed'] })
  document.hidden = true
  fire(document, 'visibilitychange')
  open.value = false
  document.hidden = false
  fire(document, 'visibilitychange')
  await requests[4].reply(order('displayed'))
  assert.equal(requests.length, 5)
  assert.equal(inbox.unread.value, 1)
})
