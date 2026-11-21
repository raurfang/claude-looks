import { test } from 'node:test'
import assert from 'node:assert/strict'

import { checkLook } from './look-check.js'
import { validLook, validScene, sceneReader } from './fixtures.js'

// A scene of exactly `length` characters with a root viewBox.
function sceneOfLength(length) {
  const head = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1">'
  const tail = '</svg>'
  return head + ' '.repeat(length - head.length - tail.length) + tail
}

const withInner = inner => validScene().replace('</svg>', `${inner}</svg>`)

function checkScene(scene) {
  const result = checkLook(validLook(), sceneReader({ 'scenes/main.svg': scene }))
  // The fixture palette leaves contrast warnings; these tests are about scene warnings only.
  return { ...result, warnings: result.warnings.filter(line => line.startsWith('scenes.')) }
}

function assertOneError(errors, ...parts) {
  assert.equal(errors.length, 1, `expected one error, got ${JSON.stringify(errors)}`)
  for (const part of parts) {
    assert.ok(errors[0].includes(part), `"${errors[0]}" should contain "${part}"`)
  }
}

test('a scene of 131,073 characters is an error naming the limit', () => {
  assertOneError(checkScene(sceneOfLength(131073)).errors, '131072')
})

test('a scene of exactly 131,072 characters passes', () => {
  assert.deepEqual(checkScene(sceneOfLength(131072)).errors, [])
})

const FORBIDDEN = [
  ['<image', '<image width="1" height="1"/>'],
  ['data:', '<text>data:x</text>'],
  ['a data- attribute', '<rect data-x="1" width="1" height="1"/>'],
  ['<script', '<script>1</script>'],
  ['<foreignObject', '<foreignObject width="1" height="1"></foreignObject>'],
  ['CDATA', '<style><![CDATA[ .a { fill: red } ]]></style>'],
  ['href', '<use href="#a"/>'],
  ['xlink:href', '<use xlink:href="#a"/>'],
  ['href in a comment', '<!-- see href -->'],
  ['an external url(', '<rect style="fill:url(https://example.test/a.svg#g)" width="1" height="1"/>'],
]

for (const [label, inner] of FORBIDDEN) {
  test(`a scene holding ${label} is one error`, () => {
    assertOneError(checkScene(withInner(inner)).errors, 'scenes.main')
  })
}

test('a scene with url(#grad) passes', () => {
  const inner = '<defs><linearGradient id="grad"><stop offset="0" stop-color="#000"/></linearGradient></defs><rect fill="url(#grad)" width="1" height="1"/>'
  assert.deepEqual(checkScene(withInner(inner)).errors, [])
})

test('a scene starting with a byte-order mark is an error', () => {
  assertOneError(checkScene(`﻿${validScene()}`).errors, 'byte-order mark')
})

test('a missing scene file is an error naming the file', () => {
  assert.deepEqual(checkLook(validLook(), () => undefined).errors, ['scenes.main.file: missing scenes/main.svg'])
})

for (const file of ['../x.svg', '/etc/x.svg', 'scenes/x.png']) {
  test(`scene file ${file} is an error and is never read`, () => {
    const look = validLook()
    look.scenes.main.file = file
    const asked = []
    const { errors } = checkLook(look, f => {
      asked.push(f)
      return validScene()
    })
    assertOneError(errors, 'scenes.main.file')
    assert.deepEqual(asked, [])
  })
}

test('a backdrop naming an unknown scene is an error', () => {
  const look = validLook()
  look.backdrop = { scene: 'nope' }
  assertOneError(checkLook(look, sceneReader()).errors, 'backdrop.scene', 'nope')
})

test('a variant naming an unknown scene is an error', () => {
  const look = validLook()
  look.variants = [{ when: { months: [1] }, backdrop: { scene: 'nope' } }]
  assertOneError(checkLook(look, sceneReader()).errors, 'variants[0].backdrop.scene', 'nope')
})

test('a look over 1 MiB in all is an error', () => {
  const look = validLook()
  const files = {}
  look.scenes = {}
  for (const name of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']) {
    look.scenes[name] = { file: `scenes/${name}.svg`, alt: name }
    files[`scenes/${name}.svg`] = sceneOfLength(120000)
  }
  look.backdrop = { scene: 'a' }
  assertOneError(checkLook(look, sceneReader(files)).errors, '1 MiB')
})

test('the 1 MiB limit counts UTF-8 bytes, not characters', () => {
  const look = validLook()
  const files = {}
  look.scenes = {}
  // 8 scenes of 70,000 two-byte characters: 560,000 characters, 1,120,000 bytes.
  for (const name of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) {
    look.scenes[name] = { file: `scenes/${name}.svg`, alt: name }
    files[`scenes/${name}.svg`] = `<svg viewBox="0 0 1 1"><text>${'é'.repeat(70000)}</text></svg>`
  }
  look.backdrop = { scene: 'a' }
  assertOneError(checkLook(look, sceneReader(files)).errors, '1 MiB')
})

test('an animated scene with no viewBox anywhere is a warning, not an error', () => {
  for (const motion of ['<animate attributeName="x" to="1" dur="1s"/>', '<style>@keyframes a { to { opacity: 0 } }</style>']) {
    const scene = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">${motion}</svg>`
    const { errors, warnings } = checkScene(scene)
    assert.deepEqual(errors, [])
    assert.equal(warnings.length, 1, JSON.stringify(warnings))
    assert.ok(warnings[0].includes('viewBox'))
  }
})

test('an animated scene with viewBox on a nested svg has no warning', () => {
  const scene = '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><svg viewBox="0 0 10 10"><animate attributeName="x" to="1" dur="1s"/></svg></svg>'
  const { errors, warnings } = checkScene(scene)
  assert.deepEqual(errors, [])
  assert.deepEqual(warnings, [])
})
