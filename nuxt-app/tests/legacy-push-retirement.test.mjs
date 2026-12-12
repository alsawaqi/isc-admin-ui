import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

// Existing browsers may visit either URL with an SDK version query.
for (const path of ['service-worker.js', 'beams-sw.js']) {
  const source = readFileSync(new URL('../public/' + path, import.meta.url), 'utf8')

  async function retire(getSubscription) {
    const handlers = {}
    const actions = []
    const self = {
      addEventListener(type, listener) { handlers[type] = listener },
      async skipWaiting() { actions.push('skip waiting') },
      registration: {
        pushManager: { getSubscription: () => getSubscription(actions) },
        async unregister() { actions.push('unregister') },
      },
    }
    runInNewContext(source, { self })
    assert.deepEqual(Object.keys(handlers).sort(), ['activate', 'install'])
    for (const stage of ['install', 'activate']) {
      let task
      handlers[stage]({ waitUntil(promise) { task = promise } })
      assert.ok(task)
      await task
    }
    return actions
  }

  test(path + ' removes only its own push subscription and registration', async () => {
    const actions = await retire(async log => ({
      async unsubscribe() { log.push('unsubscribe') },
    }))
    assert.deepEqual(actions, ['skip waiting', 'unsubscribe', 'unregister'])
  })

  test(path + ' retires even when the subscription is missing or inaccessible', async () => {
    const expected = ['skip waiting', 'unregister']
    assert.deepEqual(await retire(async () => null), expected)
    assert.deepEqual(await retire(async () => { throw new Error('permission denied') }), expected)
  })
}
