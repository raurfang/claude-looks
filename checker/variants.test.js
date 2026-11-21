import { test } from 'node:test'
import assert from 'node:assert/strict'

import { checkLook, pickBackdrop } from './look-check.js'
import { validLook, sceneReader } from './fixtures.js'

function errorsForWhen(when) {
  const look = validLook()
  look.variants = [{ when, backdrop: { scene: 'main' } }]
  return checkLook(look, sceneReader()).errors
}

for (const [label, when, path] of [
  ['months: [13]', { months: [13] }, 'variants[0].when.months'],
  ['weekdays: [0]', { weekdays: [0] }, 'variants[0].when.weekdays'],
  ['hours: [24]', { hours: [24] }, 'variants[0].when.hours'],
  ['dates: ["2-30"]', { dates: ['2-30'] }, 'variants[0].when.dates'],
  ['dates: ["02-30"]', { dates: ['02-30'] }, 'variants[0].when.dates'],
  ['an unknown key', { seasons: ['spring'] }, 'variants[0].when.seasons'],
]) {
  test(`when with ${label} is one error`, () => {
    const errors = errorsForWhen(when)
    assert.equal(errors.length, 1, JSON.stringify(errors))
    assert.ok(errors[0].startsWith(path), errors[0])
  })
}

test('valid when keys pass', () => {
  assert.deepEqual(errorsForWhen({ months: [12, 1, 2], weekdays: [1, 7], hours: [0, 23], dates: ['02-29', '12-20..01-06'] }), [])
})

test('an unknown key on a variant is an error', () => {
  const look = validLook()
  look.variants = [{ when: {}, backdrop: { scene: 'main' }, palette: {} }]
  const { errors } = checkLook(look, sceneReader())
  assert.equal(errors.length, 1, JSON.stringify(errors))
  assert.ok(errors[0].startsWith('variants[0].palette'), errors[0])
})

const S = { scene: 'spring' }
const U = { scene: 'summer' }
const W = { scene: 'winter' }

const seasonal = () => ({
  ...validLook(),
  backdrop: W,
  variants: [
    { when: { months: [3, 4, 5] }, backdrop: S },
    { when: { months: [6, 7, 8] }, backdrop: U },
  ],
})

const local = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min)

test('pickBackdrop takes the variant for the month, else the base backdrop', () => {
  assert.equal(pickBackdrop(seasonal(), local(2026, 4, 10)), S)
  assert.equal(pickBackdrop(seasonal(), local(2026, 7, 1)), U)
  assert.equal(pickBackdrop(seasonal(), local(2026, 12, 1)), W)
})

test('pickBackdrop: the first matching variant wins', () => {
  const look = seasonal()
  look.variants.push({ when: { months: [4] }, backdrop: U })
  look.variants.unshift({ when: { months: [4] }, backdrop: U })
  assert.equal(pickBackdrop(look, local(2026, 4, 10)), U)
  look.variants.shift()
  assert.equal(pickBackdrop(look, local(2026, 4, 10)), S)
})

test('pickBackdrop: every key in one when must match', () => {
  const look = { ...validLook(), backdrop: W, variants: [{ when: { months: [4], weekdays: [1] }, backdrop: S }] }
  // 2026-04-10 is a Friday.
  assert.equal(pickBackdrop(look, local(2026, 4, 10)), W)
  // 2026-04-13 is a Monday.
  assert.equal(pickBackdrop(look, local(2026, 4, 13)), S)
})

test('pickBackdrop: a dates range may wrap the year end', () => {
  const look = { ...validLook(), backdrop: W, variants: [{ when: { dates: ['12-20..01-06'] }, backdrop: S }] }
  assert.equal(pickBackdrop(look, local(2026, 1, 3)), S)
  assert.equal(pickBackdrop(look, local(2026, 12, 25)), S)
  assert.equal(pickBackdrop(look, local(2026, 6, 1)), W)
})

test('pickBackdrop: a single date matches that day only', () => {
  const look = { ...validLook(), backdrop: W, variants: [{ when: { dates: ['10-31'] }, backdrop: S }] }
  assert.equal(pickBackdrop(look, local(2026, 10, 31)), S)
  assert.equal(pickBackdrop(look, local(2026, 11, 1)), W)
})

test('pickBackdrop: hours are local and may wrap midnight', () => {
  const look = { ...validLook(), backdrop: W, variants: [{ when: { hours: [22, 23, 0] }, backdrop: S }] }
  assert.equal(pickBackdrop(look, local(2026, 1, 1, 23, 30)), S)
  assert.equal(pickBackdrop(look, local(2026, 1, 1, 0, 15)), S)
  assert.equal(pickBackdrop(look, local(2026, 1, 1, 12, 0)), W)
})

test('pickBackdrop: weekday 7 is Sunday and 1 is Monday', () => {
  const look = { ...validLook(), backdrop: W, variants: [{ when: { weekdays: [7] }, backdrop: S }] }
  // 2026-11-22 is a Sunday, 2026-11-23 a Monday.
  assert.equal(pickBackdrop(look, local(2026, 11, 22)), S)
  assert.equal(pickBackdrop(look, local(2026, 11, 23)), W)
})
