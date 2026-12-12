import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-dom'

function elements(file, name) {
  const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8')
  const root = parse(source, { parseMode: 'sfc' })
  const nodes = []
  function visit(node) {
    if (node.tag === name) nodes.push(node)
    for (const child of node.children ?? []) visit(child)
  }
  visit(root)
  return nodes
}

function attribute(node, name) {
  return node.props.find(prop => prop.name === name)?.value?.content
}

test('mobile record layouts retain each field label when the desktop header is visually hidden', () => {
  for (const file of ['customer/index', 'users/index', 'orders/ordersplaced', 'orders/ordersdispatch', 'orders/orderspacking', 'orders/orderspickup', 'orders/ordersshipment']) {
    const cells = elements('pages/admin/' + file + '.vue', 'td').filter(cell => !attribute(cell, 'colspan'))
    assert.ok(cells.length, file)
    for (const cell of cells) assert.ok(attribute(cell, 'data-label')?.trim(), file + ' at line ' + cell.loc.start.line)
  }
})

test('comparison lists can be reached and scrolled with the keyboard on narrow screens', () => {
  for (const file of ['geography/city', 'geography/country', 'geography/districts', 'geography/location', 'geography/region', 'geography/state', 'department/index', 'customer/type']) {
    const regions = elements('pages/admin/' + file + '.vue', 'div').filter(el => attribute(el, 'class')?.split(/\s+/).includes('table-responsive'))
    assert.ok(regions.length, file)
    for (const region of regions) {
      assert.equal(attribute(region, 'tabindex'), '0', file)
      assert.equal(attribute(region, 'role'), 'region', file)
      assert.ok(attribute(region, 'aria-label'), file)
    }
  }
})
