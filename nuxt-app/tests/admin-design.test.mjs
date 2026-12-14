import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const source = path => readFile(new URL('../' + path, import.meta.url), 'utf8')

test('the admin sign-in and sidebar keep the ISC logo and local brand assets', async () => {
  for (const path of ['pages/index.vue', 'layouts/inc/aside.vue']) {
    assert.match(await source(path), /src="\/logo\.jpg"[^>]+alt="ISC"/)
  }
  for (const path of ['logo.jpg', 'industrial-motor.webp', 'fonts/barlow-condensed-700.woff2', 'fonts/barlow-condensed-license.txt']) {
    assert.ok((await source('public/' + path)).length > 100)
  }
})

test('the category editor resets the selected file and blocks duplicate submissions', async () => {
  const editor = await source('pages/admin/categories/index.vue')
  assert.match(editor, /@reset="resetCategory"/)
  assert.match(editor, /function resetCategory\(\) \{[^}]*removeCreateImage\(\)/)
  assert.match(editor, /if \(isSubmit.value\) return;/)
  assert.match(editor, /<button type="submit"[^>]+:disabled="isSubmit"/)
  assert.doesNotMatch(editor, /:disable="/)
})

test('new product category prompts match the numeric initial selection at each level', async () => {
  const form = await source('pages/admin/product/index.vue')
  for (const name of ['Category', 'Subcategory', 'Sub-subcategory']) {
    assert.ok(form.includes(`<option disabled :value="0">Select ${name}</option>`))
  }
  assert.ok(form.includes('aria-current="steps === index + 1'))
})
