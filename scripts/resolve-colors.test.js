import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { resolveColors, anchorColors } from './resolve-colors.mjs'
import { validLook } from '../checker/fixtures.js'

const nightDrive = JSON.parse(readFileSync(new URL('../looks/raurfang/night-drive/look.json', import.meta.url), 'utf8'))

test('night-drive resolves every token per mode, anchors intact', async () => {
  const colors = await resolveColors(nightDrive.palette, nightDrive.name)

  assert.equal(colors.mode, 'resolved')
  for (const mode of ['light', 'dark']) {
    const tokens = colors[mode]
    const anchors = nightDrive.palette[mode].gray.anchors
    assert.ok(Object.keys(tokens).length >= 50, `${mode}: ${Object.keys(tokens).length} tokens`)
    assert.equal(tokens['surface-0'], anchors['surface-0'])
    assert.equal(tokens['text-primary'], anchors['text-primary'])
    assert.equal(typeof tokens['text-accent'], 'string')
    assert.equal(typeof tokens['bg-git-added'], 'string')
    assert.equal(typeof tokens['text-git-removed'], 'string')
  }
  assert.equal(colors.dark['text-git-added'], nightDrive.palette.dark.git.added)
})

test('a dark-only palette returns no light colors', async () => {
  const look = validLook()
  const colors = await resolveColors(look.palette, look.name)

  assert.equal(colors.mode, 'resolved')
  assert.equal(colors.light, undefined)
  assert.equal(colors.dark['surface-0'], '#121829')
})

test('a palette makeColors refuses falls back to anchors and roles', async () => {
  const palette = { ...nightDrive.palette, only: 'sepia' }
  const colors = await resolveColors(palette, 'Broken')

  assert.equal(colors.mode, 'anchors')
})

test('anchorColors maps anchors, roles and git colors to token names', () => {
  const colors = anchorColors(nightDrive.palette)

  assert.equal(colors.mode, 'anchors')
  assert.equal(colors.light['surface-0'], '#f0e4ef')
  assert.equal(colors.light['text-primary'], '#1d1233')
  assert.equal(colors.dark['text-muted'], '#ad9cc4')
  assert.equal(colors.dark['text-accent'], '#ff4fa3')
  assert.equal(colors.dark['text-git-added'], '#4fe3b0')
  assert.equal(anchorColors(validLook().palette).light, undefined)
})
