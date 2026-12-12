import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createJiti } from 'jiti'

const { transform } = createJiti(import.meta.url).options
const jiti = createJiti(import.meta.url, {
  alias: {
    '~': fileURLToPath(new URL('../', import.meta.url)),
    '#imports': fileURLToPath(new URL('./admin-client.mjs', import.meta.url)),
  },
  fsCache: false,
  // Supply the same client build flag as Nuxt.
  transform: options => transform({ ...options, source: options.source.replaceAll('import.meta.client', 'true') }),
})

const { createPinia, setActivePinia } = await jiti.import('pinia')
const { app } = await jiti.import('./admin-client.mjs')
const { useAuth } = await jiti.import('../stores/auth.ts')
const { default: session } = await jiti.import('../middleware/auth.global.ts')
const { default: permission } = await jiti.import('../middleware/permission.ts')
const page = { path: '/admin/product', fullPath: '/admin/product', meta: { permission: 'product master' } }

function setup() {
  const requests = []
  setActivePinia(createPinia())
  const auth = useAuth()
  app.auth = auth
  app.isHydrating = false
  app.preloaded = []
  app.$axios = {
    get(url, { signal }) {
      assert.equal(url, '/api/user')
      return new Promise((resolve, reject) => requests.push({
        signal, reject, reply: (...permissions) => resolve({ data: { permissions } }),
      }))
    },
  }
  auth.setAuth({ permissions: ['product master'] }, 'first')
  return { auth, requests }
}

test('overlapping navigations share a single check and the next navigation rechecks even empty permissions', async () => {
  const { requests, auth } = setup()
  const a = session(page)
  const b = session(page)
  assert.equal(requests.length, 1)
  assert.deepEqual(app.preloaded, [])
  requests[0].reply('product master')
  assert.deepEqual(await Promise.all([a, b]), [undefined, undefined])
  assert.equal(permission(page), undefined)

  const next = session(page)
  assert.equal(requests.length, 2)
  assert.deepEqual(app.preloaded, [page.path])
  requests[1].reply()
  await next
  assert.equal(auth.profileVerified, true)
  assert.deepEqual(permission(page).to, { path: '/403', query: { from: page.path } })
  assert.equal(requests.length, 2)

  const denied = session(page)
  assert.deepEqual(app.preloaded, [page.path])
  requests[2].reply()
  await denied
  assert.equal(permission(page).to.path, '/403')
})

test('session changes abort old checks and ignore late successes and failures, even with a reused token', async () => {
  for (const token of ['first', 'second']) {
    for (const result of ['success', 'failure']) {
      const { auth, requests } = setup()
      const old = session(page)
      auth.logout()
      auth.setAuth({ permissions: [] }, token)
      const current = session(page)
      assert.equal(requests.length, 2)
      assert.equal(requests[0].signal.aborted, true)
      if (result === 'success') requests[0].reply('dashboard')
      else requests[0].reject(new Error('Expired'))
      assert.equal(await old, false)
      assert.equal(auth.token, token)
      assert.deepEqual([...auth.permissions], [])
      const alsoCurrent = session(page)
      assert.equal(requests.length, 2)
      requests[1].reply('product master')
      await Promise.all([current, alsoCurrent])
      assert.equal(permission(page), undefined)
    }
  }
})

test('a failed check can be retried and an expired session during hydration leaves the protected route', async () => {
  const { auth, requests } = setup()
  const failed = auth.fetchUser()
  requests[0].reject(new Error('Unavailable'))
  await assert.rejects(failed, /Unavailable/)
  app.isHydrating = true
  const retry = session(page)
  assert.equal(requests.length, 2)
  auth.logout()
  requests[1].reject(new Error('Expired'))
  assert.deepEqual(await retry, { to: '/', options: { replace: true, external: true } })
  assert.equal(auth.profileVerified, false)
  assert.deepEqual(app.preloaded, [])
})
