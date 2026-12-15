import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fitWithin } from '../src/image.ts'

test('scales a landscape photo so the long edge is 1600', () => {
  assert.deepEqual(fitWithin(4000, 3000, 1600), { width: 1600, height: 1200 })
})
test('scales a portrait photo so the long edge is 1600', () => {
  assert.deepEqual(fitWithin(3000, 4000, 1600), { width: 1200, height: 1600 })
})
test('never enlarges a small photo', () => {
  assert.deepEqual(fitWithin(800, 600, 1600), { width: 800, height: 600 })
})
test('keeps a very thin image at least 1px wide', () => {
  assert.deepEqual(fitWithin(1, 10000, 1600), { width: 1, height: 1600 })
})
