import test from 'node:test'
import assert from 'node:assert/strict'
import {
  clearAdminSession,
  readAdminSession,
  refreshAdminProfile,
  saveAdminSession,
} from '../utils/adminSession.js'

function makeStorage() {
  const data = new Map()
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
  }
}

function makeBrowser(t) {
  globalThis.window = { localStorage: makeStorage(), sessionStorage: makeStorage() }
  t.after(() => { delete globalThis.window })
  return window
}

test('unchecked sign-in lasts for this tab only and replaces an old remembered login', (t) => {
  const browser = makeBrowser(t)
  const { localStorage, sessionStorage } = browser
  localStorage.setItem('token', 'previous')
  localStorage.setItem('user', JSON.stringify({ permissions: ['old'] }))
  saveAdminSession('temporary', { permissions: ['new'], Password: 'excluded' })

  assert.equal(localStorage.getItem('token'), null)
  assert.equal(localStorage.getItem('user'), null)
  assert.equal(readAdminSession().token, 'temporary')
  assert.deepEqual(readAdminSession().user.permissions, ['new'])
  assert.equal('Password' in JSON.parse(sessionStorage.getItem('user')), false)

  refreshAdminProfile('temporary', { permissions: ['updated'] })
  assert.deepEqual(readAdminSession().user.permissions, ['updated'])
  assert.equal(localStorage.getItem('user'), null)
  browser.sessionStorage = makeStorage()
  assert.equal(readAdminSession(), null)
})

test('remembered and legacy sign-ins survive tab close and keep only their own profile', (t) => {
  const browser = makeBrowser(t)
  browser.localStorage.setItem('token', 'legacy')
  browser.localStorage.setItem('user', JSON.stringify({ User_Name: 'Existing' }))
  assert.equal(readAdminSession().user.User_Name, 'Existing')

  saveAdminSession('temporary', { permissions: ['temporary'] })
  saveAdminSession('remembered', { permissions: ['remembered'] }, true)
  assert.equal(browser.sessionStorage.getItem('token'), null)
  assert.equal(browser.sessionStorage.getItem('user'), null)
  browser.sessionStorage = makeStorage()
  refreshAdminProfile('temporary', { permissions: ['late'] })
  assert.equal(readAdminSession().token, 'remembered')
  assert.deepEqual(readAdminSession().user.permissions, ['remembered'])
})

test('tab credentials take precedence and logout removes both stores without clearing unrelated data', (t) => {
  const { sessionStorage, localStorage } = makeBrowser(t)
  for (const store of [localStorage, sessionStorage]) {
    store.setItem('token', store === sessionStorage ? 'tab' : 'remembered')
    store.setItem('user', JSON.stringify({ permissions: ['view'] }))
    store.setItem('language', 'en')
  }
  assert.equal(readAdminSession().token, 'tab')
  clearAdminSession()
  refreshAdminProfile('tab', { permissions: ['late'] })
  for (const store of [sessionStorage, localStorage]) {
    assert.equal(store.getItem('token'), null)
    assert.equal(store.getItem('user'), null)
    assert.equal(store.getItem('language'), 'en')
  }
})

test('invalid cached profiles never grant permissions or prevent validation of a stored token', (t) => {
  const { localStorage } = makeBrowser(t)
  localStorage.setItem('token', 'legacy')
  localStorage.setItem('user', '{')
  assert.deepEqual(readAdminSession(), { token: 'legacy', user: null })
  localStorage.setItem('user', JSON.stringify({ permissions: 'invalid' }))
  assert.deepEqual(readAdminSession().user.permissions, [])
})

test('blocked storage and partial writes cannot turn an unchecked sign-in into a remembered one', (t) => {
  const browser = makeBrowser(t)
  const { sessionStorage, localStorage } = browser
  const write = sessionStorage.setItem
  sessionStorage.setItem = (key, value) => {
    if (key === 'token') throw new Error('Storage full')
    write(key, value)
  }
  saveAdminSession('temporary', { permissions: [] })
  assert.equal(sessionStorage.getItem('user'), null)
  Object.defineProperty(browser, 'sessionStorage', { get() { throw new Error('Storage blocked') } })
  saveAdminSession('temporary', { permissions: [] })
  assert.equal(localStorage.getItem('token'), null)
  assert.equal(readAdminSession(), null)
})
