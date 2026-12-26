import { test } from 'node:test'
import assert from 'node:assert/strict'

import { checkLook } from './look-check.js'
import { validLook, validScene, sceneReader } from './fixtures.js'

const withInner = inner => validScene().replace('</svg>', `${inner}</svg>`)

function playerWarnings(scene) {
  const result = checkLook(validLook(), sceneReader({ 'scenes/main.svg': scene }))
  return { errors: result.errors, warnings: result.warnings.filter(line => line.includes('backdrop player')) }
}

const MOVING = '<rect width="1" height="1"><animate attributeName="opacity" values="0;1" dur="1s"/></rect>'

test('a moving scene with only elements the player takes gets no player warning', () => {
  const { errors, warnings } = playerWarnings(withInner(`${MOVING}<filter id="f"><feGaussianBlur stdDeviation="1"/></filter>`))
  assert.deepEqual(errors, [])
  assert.deepEqual(warnings, [])
})

const REFUSED = [
  ['<feTile>', '<filter id="f"><feTile/></filter>'],
  ['<feDiffuseLighting>', '<filter id="f"><feDiffuseLighting><feDistantLight/></feDiffuseLighting></filter>'],
  ['<switch>', '<switch><rect width="1" height="1"/></switch>'],
  ['<animateColor>', '<rect width="1" height="1"><animateColor attributeName="fill" to="red" dur="1s"/></rect>'],
  ['attr()', '<style>rect{width:attr(x)}</style>'],
  ['@font-feature-values', '<style>@font-feature-values Foo{@swash{a:1}}</style>'],
  ['SMIL on the style attribute', '<rect width="1" height="1"><set attributeName="style" to="fill:red"/></rect>'],
  ['prefers-color-scheme outside', '<style>@media (prefers-color-scheme: no-preference){rect{fill:red}}</style>'],
]

for (const [part, inner] of REFUSED) {
  test(`a moving scene holding ${part} warns that it draws still`, () => {
    const { warnings } = playerWarnings(withInner(`${MOVING}${inner}`))
    assert.equal(warnings.length, 1, JSON.stringify(warnings))
    assert.ok(warnings[0].includes(part), warnings[0])
    assert.ok(warnings[0].includes('draws it still'), warnings[0])
  })
}

test('a still scene holding <feTile> gets no player warning, since the player never sees it', () => {
  assert.deepEqual(playerWarnings(withInner('<filter id="f"><feTile/></filter>')).warnings, [])
})

test('CSS @keyframes animation makes a scene moving', () => {
  const scene = withInner('<style>@keyframes s{to{opacity:0}}rect{animation:s 1s infinite}</style><filter id="f"><feTile/></filter>')
  assert.equal(playerWarnings(scene).warnings.length, 1)
})

test('a transition in a style attribute makes a scene moving', () => {
  const scene = withInner('<rect width="1" height="1" style="transition:opacity 1s"/><switch/>')
  assert.equal(playerWarnings(scene).warnings.length, 1)
})

test('the plain prefers-color-scheme query, transforms and local url() pass', () => {
  const scene = withInner(
    `${MOVING}<style>@media (prefers-color-scheme: dark){rect{fill:var(--x, rgb(1 2 3))}}</style>` +
      '<g transform="translate(1 2) rotate(3)" filter="url(#f)"/>',
  )
  assert.deepEqual(playerWarnings(scene).warnings, [])
})

test('a word in a comment is not read as an element', () => {
  assert.deepEqual(playerWarnings(withInner(`${MOVING}<!-- no feTile( here -->`)).warnings, [])
})

test('more than six refusals are listed as six and a count', () => {
  const inner = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(name => `<style>rect{x:${name}x(1)}</style>`).join('')
  const { warnings } = playerWarnings(withInner(`${MOVING}${inner}`))
  assert.equal(warnings.length, 1)
  assert.ok(warnings[0].includes('1 more'), warnings[0])
})

test('a moving scene whose style uses :where() gets no player warning', () => {
  assert.deepEqual(playerWarnings(withInner(`${MOVING}<style>:where(rect){fill:red}</style>`)).warnings, [])
})
