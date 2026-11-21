import { test } from 'node:test'
import assert from 'node:assert/strict'

import { checkLook } from './look-check.js'
import { validLook, sceneReader } from './fixtures.js'

const check = (look, options) => checkLook(look, sceneReader(), options)

function errorsOf(mutate) {
  const look = validLook()
  mutate(look)
  return check(look).errors
}

function assertOneError(errors, ...parts) {
  assert.equal(errors.length, 1, `expected one error, got ${JSON.stringify(errors)}`)
  for (const part of parts) {
    assert.ok(errors[0].includes(part), `"${errors[0]}" should contain "${part}"`)
  }
}

test('a valid look has no errors', () => {
  assert.deepEqual(check(validLook()).errors, [])
})

for (const [label, value] of [['null', null], ['an array', []], ['a string', 'x']]) {
  test(`look.json that is ${label} gives one error and does not throw`, () => {
    assertOneError(check(value).errors, 'look.json must be an object')
  })
}

test('an unknown format names the format and a newer mod', () => {
  assertOneError(errorsOf(l => { l.format = 2 }), 'format 2', 'newer looks mod')
})

test('id must match its pattern', () => {
  assertOneError(errorsOf(l => { l.id = 'Night' }), 'id:')
})

test('author must not start with a hyphen', () => {
  assertOneError(errorsOf(l => { l.author = '-x' }), 'author:')
})

test('author must be at most 39 characters', () => {
  assertOneError(errorsOf(l => { l.author = 'a'.repeat(40) }), 'author:')
})

test('a scene name must match its pattern', () => {
  assertOneError(
    errorsOf(l => {
      l.scenes = { Main: l.scenes.main }
      l.backdrop = undefined
      delete l.backdrop
    }),
    'scenes.Main',
  )
})

test('an unknown top-level key is named', () => {
  assertOneError(errorsOf(l => { l.colour = '#fff' }), 'colour')
})

test('an unknown key inside a scene entry is an error', () => {
  assertOneError(errorsOf(l => { l.scenes.main.width = 100 }), 'scenes.main.width')
})

test('name of 65 characters is an error', () => {
  assertOneError(errorsOf(l => { l.name = 'n'.repeat(65) }), 'name:')
})

test('description of 201 characters is an error', () => {
  assertOneError(errorsOf(l => { l.description = 'd'.repeat(201) }), 'description:')
})

test('version must be semver', () => {
  assertOneError(errorsOf(l => { l.version = '1.0' }), 'version:')
})

test('at most 8 tags', () => {
  assertOneError(errorsOf(l => { l.tags = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'] }), 'tags:')
})

test('tags are lowercase', () => {
  assertOneError(errorsOf(l => { l.tags = ['Pixel'] }), 'tags[0]')
})

test('an empty license is an error', () => {
  assertOneError(errorsOf(l => { l.license = '' }), 'license:')
})

test('any non-empty license without spaces passes', () => {
  assert.deepEqual(errorsOf(l => { l.license = 'LicenseRef-my-own' }), [])
})

test('a scene missing alt is an error', () => {
  assertOneError(errorsOf(l => { delete l.scenes.main.alt }), 'scenes.main.alt: required')
})
