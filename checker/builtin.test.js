import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

import { checkLook, pickBackdrop } from './look-check.js'

const root = new URL('../looks/', import.meta.url).pathname
const decoder = new TextDecoder('utf-8', { fatal: true })
const readText = path => decoder.decode(readFileSync(path))

const folders = existsSync(root)
  ? readdirSync(root).flatMap(author => readdirSync(join(root, author)).map(id => `${author}/${id}`)).sort()
  : []

function load(ref) {
  const folder = join(root, ref)
  const look = JSON.parse(readText(join(folder, 'look.json')))
  const readScene = file => (existsSync(join(folder, file)) ? readText(join(folder, file)) : undefined)
  return { look, result: checkLook(look, readScene) }
}

// Contrast ceilings carried over from the mod's tests: tuning must not slide back.
// Measured again with the make-colors.js of Claude Code 2.1.358: the palettes are unchanged, but
// the app now derives hover fills and borders differently, so most looks count more lines.
const BUILT_IN = {
  'raurfang/pixel-almanac': { ceiling: 23, shader: null },
  'raurfang/night-drive': { ceiling: 18, shader: null },
  'raurfang/night-drive-vector': { ceiling: 18, shader: null },
  'raurfang/candy-console': { ceiling: 22, shader: 'candy-paint' },
  'raurfang/night-transit': { ceiling: 19, shader: null },
  'raurfang/factory-floor': { ceiling: 26, shader: null },
  'raurfang/datamatics': { ceiling: 16, shader: null },
  'raurfang/breadboard': { ceiling: 18, shader: null },
}

test('the built-in looks are in the library', () => {
  for (const ref of Object.keys(BUILT_IN)) {
    assert.ok(folders.includes(ref), `missing looks/${ref}`)
  }
})

for (const ref of folders) {
  test(`${ref} passes the checker`, () => {
    assert.deepEqual(load(ref).result.errors, [])
  })
}

for (const [ref, { ceiling, shader }] of Object.entries(BUILT_IN)) {
  test(`${ref} stays at or under ${ceiling} contrast lines and has shader ${shader}`, () => {
    const { look, result } = load(ref)
    assert.ok(result.contrastCount <= ceiling, `${result.contrastCount} contrast lines, ceiling ${ceiling}`)
    assert.equal(look.shader, shader)
  })
}

test('Night Drive Vector shares Night Drive palette', () => {
  assert.deepEqual(load('raurfang/night-drive-vector').look.palette, load('raurfang/night-drive').look.palette)
})

test('Pixel Almanac follows the seasons', () => {
  const { look } = load('raurfang/pixel-almanac')
  const sceneOn = (y, m, d) => pickBackdrop(look, new Date(y, m - 1, d, 12)).scene
  assert.equal(sceneOn(2026, 11, 19), 'autumn')
  assert.equal(sceneOn(2026, 2, 28), 'winter')
  assert.equal(sceneOn(2026, 3, 1), 'spring')
  assert.equal(sceneOn(2026, 6, 1), 'summer')
})
