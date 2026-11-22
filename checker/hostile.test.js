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

// Generous for a slow CI machine: each shape checks in under 20 ms once the scan is linear; they
// took 0.3 to 30 seconds before.
const BUDGET_MS = 250

// The clock check reads <style> blocks too, so run every shape on a look with a clock as well.
const looks = { 'no clock': validLook(), 'a clock': { ...validLook(), author: 'raurfang', id: 'breadboard', clock: 'seven-segment' } }

for (const [shape, sceneText] of Object.entries(HOSTILE)) {
  for (const [kind, look] of Object.entries(looks)) {
    test(`a hostile scene (${shape}, ${kind}) checks in under ${BUDGET_MS} ms`, () => {
      assert.ok(sceneText.length <= LIMITS.scene && sceneText.length > LIMITS.scene - 16, `${sceneText.length} characters`)
      const started = performance.now()
      const { errors } = checkLook(look, () => sceneText)
      const elapsed = performance.now() - started
      assert.ok(elapsed < BUDGET_MS, `${Math.round(elapsed)} ms`)
      // The long run of attributes is a valid scene; with a clock it lacks the mark.
      assert.ok(errors.length > 0 || (shape === 'a tag with a long run of attributes' && kind === 'no clock'), 'a hostile scene should be refused')
    })
  }
}
