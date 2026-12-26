import { test } from 'node:test'
import assert from 'node:assert/strict'

import { checkLook } from './look-check.js'
import { makeColors } from './make-colors.js'
import { validLook, sceneReader } from './fixtures.js'

const check = (look, options) => checkLook(look, sceneReader(), options)

test('colors and contrastCount come from makeColors with the look name as label', () => {
  const look = validLook()
  const { theme, problems } = makeColors({ ...look.palette, label: look.name })
  const result = check(look)

  assert.deepEqual(result.errors, [])
  assert.deepEqual(result.colors, theme)
  assert.equal(result.contrastCount, problems.length)
  assert.ok(problems.length > 0, 'the fixture palette should leave some contrast lines')
  assert.deepEqual(result.warnings, [`palette: ${problems.length} contrast lines under the bar`])
})

test('no contrast warning when makeColors leaves no lines', () => {
  const look = validLook()
  // This role alone on both stock modes leaves no contrast lines. An orange or a blue leaves two:
  // white text on the accent's hover fill.
  look.palette = { roles: { accent: '#0f766e' } }
  const result = check(look)

  assert.deepEqual(result.errors, [])
  assert.equal(result.contrastCount, 0)
  assert.deepEqual(result.warnings, [])
})

for (const key of ['label', 'id']) {
  test(`palette.${key} is an error`, () => {
    const look = validLook()
    look.palette[key] = 'x'
    const { errors } = check(look)
    assert.equal(errors.length, 1, JSON.stringify(errors))
    assert.ok(errors[0].startsWith(`palette.${key}:`), errors[0])
  })
}

test('a palette that makes makeColors throw is one error quoting the message', () => {
  const look = validLook()
  look.palette.roles.accent = 'pink'
  let thrown
  try {
    makeColors({ ...look.palette, label: look.name })
  } catch (error) {
    thrown = error.message
  }
  assert.ok(thrown, 'makeColors should throw on this palette')

  const result = check(look)
  assert.equal(result.errors.length, 1, JSON.stringify(result.errors))
  assert.ok(result.errors[0].startsWith('palette:'), result.errors[0])
  assert.ok(result.errors[0].includes(thrown), result.errors[0])
  assert.equal(result.colors, undefined)
})

test("a \"Desktop won't paint\" line is an error", () => {
  const look = validLook()
  look.palette.dark.gray.anchors['text-primary'] = '#2a3040'
  const { problems } = makeColors({ ...look.palette, label: look.name })
  const refused = problems.filter(line => line.startsWith("Desktop won't paint"))
  assert.ok(refused.length > 0, 'the palette should trigger a refusal line')

  const { errors } = check(look)
  assert.deepEqual(errors, refused.map(line => `palette: ${line}`))
})

const candy = () => {
  const look = validLook()
  look.author = 'raurfang'
  look.id = 'candy-console'
  look.shader = 'candy-paint'
  return look
}

test('candy-paint passes for raurfang/candy-console', () => {
  assert.deepEqual(check(candy()).errors, [])
})

test('candy-paint passes for the bundled ref candy-console', () => {
  const look = candy()
  look.author = 'someone'
  assert.deepEqual(check(look, { ref: 'candy-console' }).errors, [])
})

test('candy-paint for another author is an error naming the shader and the ref', () => {
  const look = candy()
  look.author = 'someone'
  const { errors } = check(look)
  assert.equal(errors.length, 1, JSON.stringify(errors))
  assert.ok(errors[0].startsWith('shader:'))
  assert.ok(errors[0].includes('candy-paint') && errors[0].includes('someone/candy-console'), errors[0])
})

test('an unknown shader is an error', () => {
  const look = validLook()
  look.shader = 'glow'
  assert.deepEqual(check(look).errors, ['shader: unknown shader glow'])
})
