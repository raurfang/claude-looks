import { test } from 'node:test'
import assert from 'node:assert/strict'

import { checkLook } from './look-check.js'
import { validLook, sceneReader } from './fixtures.js'

function errorsFor(backdrop) {
  const look = validLook()
  look.backdrop = backdrop
  return checkLook(look, sceneReader()).errors
}

function variantErrorsFor(backdrop) {
  const look = validLook()
  look.variants = [{ when: { months: [1] }, backdrop }]
  return checkLook(look, sceneReader()).errors
}

function assertOneError(errors, path) {
  assert.equal(errors.length, 1, `expected one error, got ${JSON.stringify(errors)}`)
  assert.ok(errors[0].startsWith(path), `"${errors[0]}" should start with "${path}"`)
}

const fails = (label, backdrop, path) => test(`${label} is one error at ${path}`, () => assertOneError(errorsFor(backdrop), path))
const passes = (label, backdrop) => test(`${label} passes`, () => assert.deepEqual(errorsFor(backdrop), []))

// Scene backdrops and glass
fails('glass.blur 65', { scene: 'main', glass: { blur: 65 } }, 'backdrop.glass.blur')
fails('glass.opacity 1.5', { scene: 'main', glass: { opacity: 1.5 } }, 'backdrop.glass.opacity')
fails('glass.tint as a token name', { scene: 'main', glass: { tint: 'surface-0' } }, 'backdrop.glass.tint')
fails('an unknown glass key', { scene: 'main', glass: { frost: 1 } }, 'backdrop.glass.frost')
fails('glass of the wrong type', { scene: 'main', glass: true }, 'backdrop.glass')
passes('glass: false', { scene: 'main', glass: false })
passes('glass: {}', { scene: 'main', glass: {} })
passes('glass with a raw tint', { scene: 'main', glass: { blur: 64, opacity: 1, tint: 'rgba(0, 0, 0, 0.4)' } })
passes('a scene with no glass', { scene: 'main' })
fails('an unknown key on a scene backdrop', { scene: 'main', speed: 2 }, 'backdrop.speed')

// One kind at a time
fails('a scene and a color at once', { scene: 'main', color: '#000000' }, 'backdrop')
fails('a gradient and a vector at once', { gradient: { stops: ['#000', '#fff'] }, vector: { viewBox: 24, paths: ['M0 0h1v1z'], color: '#fff' } }, 'backdrop')
fails('a backdrop with none of the kinds', { glass: {} }, 'backdrop')

// Color grounds
passes('color #000000', { color: '#000000' })
passes('color transparent', { color: 'transparent' })
passes('color surface-0 (a design-system name)', { color: 'surface-0' })
passes('color hsl()', { color: 'hsl(210, 40%, 20%)' })
fails('color not-a-token', { color: 'not-a-token' }, 'backdrop.color')
fails('a ground carrying glass', { color: '#000000', glass: { blur: 0 } }, 'backdrop.glass')

// Gradients
passes('a gradient of two bare colors', { gradient: { stops: ['#000000', 'surface-2'] } })
passes('a gradient with placed stops in order', { gradient: { stops: [{ at: 0, color: '#000' }, '#888', { at: 1, color: '#fff' }], angle: -90, shape: 'radial', size: [24, 8], repeat: true } })
fails('a gradient of 1 stop', { gradient: { stops: ['#000000'] } }, 'backdrop.gradient.stops')
fails('a gradient of 17 stops', { gradient: { stops: Array(17).fill('#000000') } }, 'backdrop.gradient.stops')
fails('a stop at 1.2', { gradient: { stops: ['#000', { at: 1.2, color: '#fff' }] } }, 'backdrop.gradient.stops[1].at')
fails('stops out of order', { gradient: { stops: [{ at: 0.8, color: '#000' }, { at: 0.2, color: '#fff' }] } }, 'backdrop.gradient.stops')
fails('a bare stop out of order with placed ones', { gradient: { stops: [{ at: 0.9, color: '#000' }, '#888', '#fff'] } }, 'backdrop.gradient.stops')
fails('a stop color that is not a color', { gradient: { stops: ['#000', 'blue-ish'] } }, 'backdrop.gradient.stops[1]')
fails('angle 400', { gradient: { stops: ['#000', '#fff'], angle: 400 } }, 'backdrop.gradient.angle')
fails('shape conic', { gradient: { stops: ['#000', '#fff'], shape: 'conic' } }, 'backdrop.gradient.shape')

// Vectors
passes('a small vector', { vector: { viewBox: 24, paths: ['M0 0h24v24H0z'], color: '#ffffff' } })
passes('a vector with stroked paths and a box', { vector: { viewBox: [24, 8], paths: [{ d: 'M0 0h24', strokeWidth: 2, color: 'text-muted' }], size: [24, 8], repeat: true } })
fails('viewBox 0', { vector: { viewBox: 0, paths: ['M0 0h1v1z'], color: '#fff' } }, 'backdrop.vector.viewBox')
fails('viewBox [10, 300]', { vector: { viewBox: [10, 300], paths: ['M0 0h1v1z'], color: '#fff' } }, 'backdrop.vector.viewBox')
fails('0 paths', { vector: { viewBox: 24, paths: [], color: '#fff' } }, 'backdrop.vector.paths')
fails('65 paths', { vector: { viewBox: 24, paths: Array(65).fill('M0 0h1v1z'), color: '#fff' } }, 'backdrop.vector.paths')
fails('a d of 16,385 characters', { vector: { viewBox: 24, paths: [`M0 0${'h1'.repeat(8190)}z`], color: '#fff' } }, 'backdrop.vector.paths[0]')
fails('strokeWidth 0', { vector: { viewBox: 24, paths: [{ d: 'M0 0h1', strokeWidth: 0 }], color: '#fff' } }, 'backdrop.vector.paths[0].strokeWidth')
fails('strokeWidth 65', { vector: { viewBox: 24, paths: [{ d: 'M0 0h1', strokeWidth: 65 }], color: '#fff' } }, 'backdrop.vector.paths[0].strokeWidth')
fails('size [0, 8]', { vector: { viewBox: 24, paths: ['M0 0h1v1z'], color: '#fff', size: [0, 8] } }, 'backdrop.vector.size')
fails('repeat that is not a boolean', { vector: { viewBox: 24, paths: ['M0 0h1v1z'], color: '#fff', repeat: 'yes' } }, 'backdrop.vector.repeat')
fails('an unknown vector key', { vector: { viewBox: 24, paths: ['M0 0h1v1z'], color: '#fff', fill: '#000' } }, 'backdrop.vector.fill')

test('a d of exactly 16,384 characters passes', () => {
  const d = `M0 0 ${'h1'.repeat(8189)}z`
  assert.equal(d.length, 16384)
  assert.deepEqual(errorsFor({ vector: { viewBox: 24, paths: [d], color: '#fff' } }), [])
})

// Variant backdrops get the same checks, under their own path
test('a variant backdrop is checked under its path', () => {
  assertOneError(variantErrorsFor({ gradient: { stops: ['#000000'] } }), 'variants[0].backdrop.gradient.stops')
  assertOneError(variantErrorsFor({ scene: 'main', glass: { blur: 65 } }), 'variants[0].backdrop.glass.blur')
})

// ThemeVector: a path with no color of its own and no vector color draws nothing, and a surface
// refuses a drawing left with no path; `d` must be whole path data with no number past 1,000,000.
fails('a vector with no color on it or any path', { vector: { viewBox: 24, paths: ['M0 0h24v24H0z'] } }, 'backdrop.vector.color')
passes('a vector with a color on one path only', { vector: { viewBox: 24, paths: ['M0 0h1v1z', { d: 'M2 2h1v1z', color: '#fff' }] } })
fails('path data that is not path data', { vector: { viewBox: 24, paths: ['hello world'], color: '#fff' } }, 'backdrop.vector.paths[0]')
fails('path data that does not start with a moveto', { vector: { viewBox: 24, paths: ['L0 0h1'], color: '#fff' } }, 'backdrop.vector.paths[0]')
fails('a path number past 1,000,000', { vector: { viewBox: 24, paths: ['M0 0h2000000'], color: '#fff' } }, 'backdrop.vector.paths[0]')
fails('a path number past 1,000,000 in exponent form', { vector: { viewBox: 24, paths: ['M0 0h2e7'], color: '#fff' } }, 'backdrop.vector.paths[0]')
passes('path data with exponents, signs and arcs', { vector: { viewBox: 24, paths: ['m1e2-1.5.5 a2 2 0 0 1 4 4 c-1,1 1,1 0,0 Z'], color: '#fff' } })
