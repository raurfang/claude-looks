import { test } from 'node:test'
import assert from 'node:assert/strict'

import { checkLook, LIMITS } from './look-check.js'
import { validLook } from './fixtures.js'

// A scene at the size limit built from one repeated piece. Real scenes check in milliseconds;
// these shapes made the scene patterns re-scan the text from every position.
const fill = (head, piece, tail = '') => head + piece.repeat(Math.floor((LIMITS.scene - head.length - tail.length) / piece.length)) + tail

const HOSTILE = {
  'a run of <': fill('', '<'),
  'repeated <a "x': fill('', '<a "x'),
  "repeated <'": fill('', "<'"),
  'repeated unclosed <style>': fill('<svg>', '<style>'),
  'url( followed by spaces': fill('<svg>url(', ' ', '#'),
  'repeated url( with spaces': fill('<svg>', 'url(    '),
  'repeated unclosed comments': fill('<svg>', '<!--'),
  'a tag with a long run of attributes': fill('<svg ', 'a="1" ', '></svg>'),
}

// Generous for a slow CI machine; the shapes above took 3 to 30 seconds before the fix.
const BUDGET_MS = 1000

for (const [label, scene] of Object.entries(HOSTILE)) {
  test(`a hostile scene (${label}) checks in under ${BUDGET_MS} ms`, () => {
    assert.ok(scene.length <= LIMITS.scene && scene.length > LIMITS.scene - 16, `${scene.length} characters`)
    const started = performance.now()
    const { errors } = checkLook(validLook(), () => scene)
    const elapsed = performance.now() - started
    assert.ok(elapsed < BUDGET_MS, `${Math.round(elapsed)} ms`)
    assert.ok(errors.length > 0 || label === 'a tag with a long run of attributes', 'a hostile scene should be refused')
  })
}
