import { test } from 'node:test'
import assert from 'node:assert/strict'

import { checkLook, CLOCKS, TOP_LEVEL_KEYS } from './look-check.js'
import { validLook, sceneReader } from './fixtures.js'

const MARK = '/*clock*/'

// A scene with the clock mark in its <style> and an element for each given segment class.
function clockScene({ style = `${MARK} .seg { fill: #222 }`, classes = ['s0a', 's3g'], extra = '' } = {}) {
  const segments = classes.map(c => `<rect class="seg ${c}" width="1" height="1"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><style>${style}</style>${segments}${extra}</svg>`
}

function breadboard() {
  return { ...validLook(), author: 'raurfang', id: 'breadboard', clock: 'seven-segment' }
}

const check = (look, scenes = { 'scenes/main.svg': clockScene() }, options) => checkLook(look, sceneReader(scenes), options)
const sceneWarnings = result => result.warnings.filter(line => line.startsWith('scenes.'))

function assertOneError(errors, ...parts) {
  assert.equal(errors.length, 1, `expected one error, got ${JSON.stringify(errors)}`)
  for (const part of parts) {
    assert.ok(errors[0].includes(part), `"${errors[0]}" should contain "${part}"`)
  }
}

test('CLOCKS allows seven-segment for Breadboard only', () => {
  assert.deepEqual(CLOCKS, { 'seven-segment': ['raurfang/breadboard', 'breadboard'] })
})

test('clock is a known top-level key', () => {
  assert.ok(TOP_LEVEL_KEYS.includes('clock'))
})

test('a look without clock stays valid', () => {
  assert.deepEqual(checkLook(validLook(), sceneReader()).errors, [])
})

test('clock: null is valid', () => {
  assert.deepEqual(checkLook({ ...validLook(), clock: null }, sceneReader()).errors, [])
})

test('seven-segment passes for raurfang/breadboard with a marked scene', () => {
  const result = check(breadboard())
  assert.deepEqual(result.errors, [])
  assert.deepEqual(sceneWarnings(result), [])
})

test('seven-segment passes for the bundled ref breadboard', () => {
  assert.deepEqual(check({ ...breadboard(), author: 'someone' }, undefined, { ref: 'breadboard' }).errors, [])
})

test('seven-segment for another author is an error naming the clock and the ref', () => {
  assertOneError(check({ ...breadboard(), author: 'someone' }).errors, 'clock:', 'seven-segment', 'someone/breadboard')
})

test('an unknown clock is an error', () => {
  assert.deepEqual(check({ ...breadboard(), clock: 'analog' }).errors, ['clock: unknown clock analog'])
})

test('a clock that is not a string or null is an error', () => {
  assertOneError(check({ ...breadboard(), clock: 5 }).errors, 'clock:')
})

test('a backdrop scene with no clock mark is an error naming the scene', () => {
  assertOneError(check(breadboard(), { 'scenes/main.svg': clockScene({ style: '.seg { fill: #222 }' }) }).errors, 'scenes.main', MARK)
})

test('a doubled clock mark is an error naming the scene', () => {
  assertOneError(check(breadboard(), { 'scenes/main.svg': clockScene({ style: `${MARK} ${MARK}` }) }).errors, 'scenes.main', MARK)
})

test('a clock mark in a style attribute, not a <style> element, is an error', () => {
  const scene = clockScene({ style: '.seg { fill: #222 }', extra: `<rect style="${MARK} fill: #000" width="1" height="1"/>` })
  assertOneError(check(breadboard(), { 'scenes/main.svg': scene }).errors, 'scenes.main', '<style>')
})

test('a clock mark in <style> plus another in a style attribute is an error', () => {
  const scene = clockScene({ extra: `<rect style="${MARK} fill: #000" width="1" height="1"/>` })
  assertOneError(check(breadboard(), { 'scenes/main.svg': scene }).errors, 'scenes.main', MARK)
})

test('a variant scene with no clock mark is an error naming that scene', () => {
  const look = breadboard()
  look.scenes.night = { file: 'scenes/night.svg', alt: 'Night' }
  look.variants = [{ when: { hours: [22, 23] }, backdrop: { scene: 'night', glass: { blur: 0, opacity: 0 } } }]
  const scenes = { 'scenes/main.svg': clockScene(), 'scenes/night.svg': clockScene({ style: '.seg { fill: #222 }' }) }
  assertOneError(check(look, scenes).errors, 'scenes.night', MARK)
})

test('a scene no backdrop names needs no clock mark', () => {
  const look = breadboard()
  look.scenes.spare = { file: 'scenes/spare.svg', alt: 'Spare' }
  const scenes = { 'scenes/main.svg': clockScene(), 'scenes/spare.svg': clockScene({ style: '.seg { fill: #222 }' }) }
  assert.deepEqual(check(look, scenes).errors, [])
})

test('a marked scene with no segment classes is a warning, not an error', () => {
  const result = check(breadboard(), { 'scenes/main.svg': clockScene({ classes: [] }) })
  assert.deepEqual(result.errors, [])
  const warnings = sceneWarnings(result)
  assert.equal(warnings.length, 1, JSON.stringify(warnings))
  assert.ok(warnings[0].startsWith('scenes.main') && warnings[0].includes('s0a'), warnings[0])
})

test('a segment class name inside path data does not count as a segment class', () => {
  const scene = clockScene({ classes: [], extra: '<path d="M0 0s0a 1 1" class="seg"/>' })
  assert.equal(sceneWarnings(check(breadboard(), { 'scenes/main.svg': scene })).length, 1)
})

test('the clock mark passes the scene rules on a look with no clock', () => {
  assert.deepEqual(checkLook(validLook(), sceneReader({ 'scenes/main.svg': clockScene() })).errors, [])
})
