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

// The rest of the engine's refusal list for an Svg (claude-code.d.ts 2.1.326, the Backdrop render
// answer): constructs that would make a look pass the checker and then paint nothing.
const ENGINE_REFUSED = [
  ['base64', '<text>base64</text>'],
  ['feImage', '<filter id="f"><feImage/></filter>'],
  ['@font-face', '<style>@font-face { font-family: x }</style>'],
  ['@import', '<style>@import "x.css";</style>'],
  ['image-set()', '<rect style="fill:image-set(#a 1x)" width="1" height="1"/>'],
  ['src()', '<style>.a { fill: src(#a) }</style>'],
  ['cross-fade()', '<rect style="fill:cross-fade(#a, #b)" width="1" height="1"/>'],
  ['<?xml-stylesheet', '<?xml-stylesheet type="text/css"?>'],
  ['another processing instruction', '<?foo bar?>'],
  ['a backslash in <style>', '<style>.a { fill: \\66 ff }</style>'],
  ['a backslash in a tag', '<rect class="a\\b" width="1" height="1"/>'],
  ['a numeric character reference', '<text>&#114;</text>'],
  ['a named character reference other than the five', '<text>&nbsp;</text>'],
  ['a control character', '<text>\u0001</text>'],
  ['a DOCTYPE', '<!DOCTYPE x>'],
  ['an ENTITY', '<!ENTITY x "y">'],
  ['an element inside <style>', '<style>.a { fill: red }<g/></style>'],
  ['a <style> with no end tag', '<style>.a { fill: red }'],
  ['an attribute with no value', '<rect hidden width="1" height="1"/>'],
  ['an attribute value holding >', '<rect class="a>b" width="1" height="1"/>'],
  ['an attribute value holding <', '<rect class="a<b" width="1" height="1"/>'],
  ['a data- attribute with no space before it', '<rect fill="#fff"data-x="1" width="1" height="1"/>'],
  ['a comment holding --', '<!-- a -- b -->'],
  ['a comment holding <', '<!-- a < b -->'],
  ['an unclosed comment', '<!-- never closed'],
]

for (const [label, inner] of ENGINE_REFUSED) {
  test(`a scene holding ${label} is one error`, () => {
    assertOneError(checkScene(withInner(inner)).errors, 'scenes.main')
  })
}

test('an XML declaration with another encoding is one error', () => {
  assertOneError(checkScene(`<?xml version="1.0" encoding="ISO-8859-1"?>${validScene()}`).errors, 'scenes.main', 'UTF-8')
})

test('a scene that is not an <svg> document is one error', () => {
  assertOneError(checkScene('hello world').errors, 'scenes.main', '<svg')
  assertOneError(checkScene(`${validScene()}<g/>`).errors, 'scenes.main', '<svg')
})

const ENGINE_ALLOWED = [
  ['a UTF-8 XML declaration', `<?xml version="1.0" encoding="UTF-8"?>\n${validScene()}`],
  ['an XML declaration with no encoding', `<?xml version="1.0"?>${validScene()}`],
  ['the five named character references', withInner('<text>&amp;&lt;&gt;&quot;&apos;</text>')],
  ['a plain XML comment', withInner('<!-- a setting sun -->')],
  ['a closed CSS comment and a media query', withInner('<style>/* night */ @media (prefers-color-scheme: dark) { .a { fill: #000 } }</style>')],
  ['a backslash in text', withInner('<text>a\\b</text>')],
  ['single-quoted attributes and a self-closing tag', withInner("<rect width='1' height='1' fill='#000'/>")],
]

for (const [label, scene] of ENGINE_ALLOWED) {
  test(`a scene with ${label} passes`, () => {
    assert.deepEqual(checkScene(scene).errors, [])
  })
}

test('a tag with an unclosed quote is one error', () => {
  assertOneError(checkScene(withInner('<rect fill="#000 width="1"/>')).errors, 'scenes.main')
})
