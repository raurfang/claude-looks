import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { readLookFolder } from './read-folder.mjs'
import { validLook, validScene } from './fixtures.js'

const repo = new URL('..', import.meta.url).pathname
const cli = new URL('./cli.mjs', import.meta.url).pathname

const run = (...folders) => spawnSync(process.execPath, [cli, ...folders], { cwd: repo, encoding: 'utf8' })

// A look folder at <tmp>/looks/<author>/<id>, with look.json and scene files as given.
function lookFolder(t, author, id, look, scenes = { 'scenes/main.svg': validScene() }) {
  const base = mkdtempSync(join(tmpdir(), 'look-cli-'))
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const folder = join(base, 'looks', author, id)
  mkdirSync(join(folder, 'scenes'), { recursive: true })
  writeFileSync(join(folder, 'look.json'), typeof look === 'string' || Buffer.isBuffer(look) ? look : JSON.stringify(look))
  for (const [file, content] of Object.entries(scenes)) {
    writeFileSync(join(folder, file), content)
  }
  return folder
}

const lookAs = (author, id) => ({ ...validLook(), author, id })

test('a built-in look passes the CLI', () => {
  const { status, stdout } = run('looks/raurfang/night-drive')
  assert.equal(status, 0, stdout)
  assert.match(stdout, /^ok raurfang\/night-drive \(\d+ warnings\)$/m)
})

test('a valid look in a temp looks/<author>/<id> folder passes', t => {
  const { status, stdout } = run(lookFolder(t, 'tester', 'test-look', lookAs('tester', 'test-look')))
  assert.equal(status, 0, stdout)
  assert.match(stdout, /^ok tester\/test-look/m)
})

test('a broken look fails with its errors indented', t => {
  const look = lookAs('tester', 'broken')
  look.version = '1.0'
  const { status, stdout } = run(lookFolder(t, 'tester', 'broken', look))
  assert.equal(status, 1)
  assert.match(stdout, /^FAIL tester\/broken$/m)
  assert.match(stdout, /^ {2}version: /m)
})

test('one failing folder among passing ones exits 1', t => {
  const look = lookAs('tester', 'broken')
  look.version = '1.0'
  const { status, stdout } = run('looks/raurfang/night-drive', lookFolder(t, 'tester', 'broken', look))
  assert.equal(status, 1)
  assert.match(stdout, /^ok raurfang\/night-drive/m)
  assert.match(stdout, /^FAIL tester\/broken$/m)
})

test('a folder whose id differs from look.json fails naming both', t => {
  const { status, stdout } = run(lookFolder(t, 'raurfang', 'x', lookAs('raurfang', 'y')))
  assert.equal(status, 1)
  assert.match(stdout, /FAIL/)
  assert.match(stdout, /raurfang\/x/)
  assert.match(stdout, /raurfang\/y/)
})

test('a folder not under looks/<author>/<id> fails', t => {
  const base = mkdtempSync(join(tmpdir(), 'look-cli-'))
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const folder = join(base, 'test-look')
  mkdirSync(join(folder, 'scenes'), { recursive: true })
  writeFileSync(join(folder, 'look.json'), JSON.stringify(lookAs('tester', 'test-look')))
  writeFileSync(join(folder, 'scenes/main.svg'), validScene())
  const { status, stdout } = run(folder)
  assert.equal(status, 1)
  assert.match(stdout, /looks\/<author>\/<id>/)
})

test('a scene file that is not valid UTF-8 fails', t => {
  const folder = lookFolder(t, 'tester', 'test-look', lookAs('tester', 'test-look'), {
    'scenes/main.svg': Buffer.from([0x3c, 0x73, 0x76, 0x67, 0xc3, 0x28, 0x3e]),
  })
  const { status, stdout } = run(folder)
  assert.equal(status, 1)
  assert.match(stdout, /^ {2}scenes\/main\.svg: not valid UTF-8$/m)
  assert.doesNotMatch(stdout, /missing scenes\/main\.svg/)
})

test('a look.json that is not valid UTF-8 fails', t => {
  const folder = lookFolder(t, 'tester', 'test-look', Buffer.from([0x7b, 0xc3, 0x28, 0x7d]))
  const { status, stdout } = run(folder)
  assert.equal(status, 1)
  assert.match(stdout, /^ {2}look\.json: not valid UTF-8$/m)
})

test('a look.json with no author or id does not get a path error made of undefined', t => {
  const { status, stdout } = run(lookFolder(t, 'tester', 'test-look', '{ "format": 1 }'))
  assert.equal(status, 1)
  assert.doesNotMatch(stdout, /undefined\/undefined/)
  assert.match(stdout, /^ {2}id: required$/m)
})

test('no folders prints usage and exits 2', () => {
  const { status, stderr } = run()
  assert.equal(status, 2)
  assert.match(stderr, /usage/)
})

test('readLookFolder returns look.json and every scene it names as text', () => {
  const { look, files, errors } = readLookFolder(join(repo, 'looks/raurfang/pixel-almanac'))
  assert.deepEqual(errors, [])
  assert.equal(look.id, 'pixel-almanac')
  assert.deepEqual(Object.keys(files).sort(), ['look.json', 'scenes/autumn.svg', 'scenes/spring.svg', 'scenes/summer.svg', 'scenes/winter.svg'])
  assert.equal(typeof files['scenes/winter.svg'], 'string')
})

test('readLookFolder never reads a scene path outside the look folder', t => {
  const look = lookAs('tester', 'test-look')
  look.scenes.main.file = '../../../outside.svg'
  const folder = lookFolder(t, 'tester', 'test-look', look)
  writeFileSync(join(folder, '../../../outside.svg'), validScene())
  const { files, errors } = readLookFolder(folder)
  assert.deepEqual(errors, [])
  assert.deepEqual(Object.keys(files), ['look.json'])
})

test('readLookFolder reports a missing look.json and bad JSON', t => {
  assert.deepEqual(readLookFolder(join(tmpdir(), 'no-such-look-folder-xyz')).errors, ['look.json: missing'])
  const { look, errors } = readLookFolder(lookFolder(t, 'tester', 'test-look', '{ nope'))
  assert.equal(look, undefined)
  assert.equal(errors.length, 1)
  assert.ok(errors[0].startsWith('look.json: not valid JSON'), errors[0])
})

test('readLookFolder refuses a scene that is a symlink, even to a valid scene', t => {
  const folder = lookFolder(t, 'tester', 'test-look', lookAs('tester', 'test-look'), {})
  writeFileSync(join(folder, '../../../outside.svg'), validScene())
  symlinkSync(join(folder, '../../../outside.svg'), join(folder, 'scenes/main.svg'))
  const { files, errors } = readLookFolder(folder)
  assert.deepEqual(errors, ['scenes/main.svg: is a symlink; a look holds plain files only'])
  assert.equal(files['scenes/main.svg'], undefined)
  const { status, stdout } = run(folder)
  assert.equal(status, 1)
  assert.doesNotMatch(stdout, /missing scenes\/main\.svg/)
})

test('readLookFolder refuses a look.json that is a symlink', t => {
  const folder = lookFolder(t, 'tester', 'test-look', lookAs('tester', 'test-look'))
  rmSync(join(folder, 'look.json'))
  writeFileSync(join(folder, '../../../outside.json'), JSON.stringify(lookAs('tester', 'test-look')))
  symlinkSync(join(folder, '../../../outside.json'), join(folder, 'look.json'))
  const { look, errors } = readLookFolder(folder)
  assert.equal(look, undefined)
  assert.deepEqual(errors, ['look.json: is a symlink; a look holds plain files only'])
})

test('readLookFolder refuses a scene path that is a folder', t => {
  const folder = lookFolder(t, 'tester', 'test-look', lookAs('tester', 'test-look'), {})
  mkdirSync(join(folder, 'scenes/main.svg'))
  assert.deepEqual(readLookFolder(folder).errors, ['scenes/main.svg: is not a plain file'])
})

test('readLookFolder refuses scenes read through a symlinked scenes folder', t => {
  const folder = lookFolder(t, 'tester', 'test-look', lookAs('tester', 'test-look'), {})
  const outside = join(folder, '../../../outside-scenes')
  mkdirSync(outside)
  writeFileSync(join(outside, 'main.svg'), validScene())
  rmSync(join(folder, 'scenes'), { recursive: true })
  symlinkSync(outside, join(folder, 'scenes'))
  const { files, errors } = readLookFolder(folder)
  assert.deepEqual(errors, ['scenes/main.svg: is a symlink; a look holds plain files only'])
  assert.equal(files['scenes/main.svg'], undefined)
})

test('a scene file starting with a byte-order mark fails the CLI', t => {
  const folder = lookFolder(t, 'tester', 'test-look', lookAs('tester', 'test-look'), {
    'scenes/main.svg': `﻿${validScene()}`,
  })
  const { status, stdout } = run(folder)
  assert.equal(status, 1, stdout)
  assert.match(stdout, /byte-order mark/)
})

test('a look.json starting with a byte-order mark fails the CLI', t => {
  const folder = lookFolder(t, 'tester', 'test-look', `﻿${JSON.stringify(lookAs('tester', 'test-look'))}`)
  const { status, stdout } = run(folder)
  assert.equal(status, 1, stdout)
  assert.match(stdout, /^ {2}look\.json: starts with a byte-order mark/m)
})

test('readLookFolder keeps a byte-order mark, so the text re-encodes to the bytes on disk', t => {
  const scene = `﻿${validScene()}`
  const folder = lookFolder(t, 'tester', 'test-look', lookAs('tester', 'test-look'), { 'scenes/main.svg': scene })
  assert.equal(readLookFolder(folder).files['scenes/main.svg'], scene)
})

test('a symlinked look folder fails', t => {
  const real = lookFolder(t, 'tester', 'real-look', lookAs('tester', 'test-look'))
  const link = join(real, '..', 'test-look')
  symlinkSync(real, link)
  assert.deepEqual(readLookFolder(link).errors, ['path: the look folder is a symlink; a look holds plain files only'])
  const { status, stdout } = run(link)
  assert.equal(status, 1, stdout)
  assert.match(stdout, /look folder is a symlink/)
})

test('a look inside a symlinked author folder fails', t => {
  const real = lookFolder(t, 'someone', 'test-look', lookAs('tester', 'test-look'))
  const authorLink = join(real, '..', '..', 'tester')
  symlinkSync(join(real, '..'), authorLink)
  const { errors } = readLookFolder(join(authorLink, 'test-look'))
  assert.deepEqual(errors, ['path: the author folder is a symlink; a look holds plain files only'])
})

test('a symlinked look folder fails when named with a trailing slash', t => {
  const real = lookFolder(t, 'tester', 'real-look', lookAs('tester', 'test-look'))
  const link = join(real, '..', 'test-look')
  symlinkSync(real, link)
  assert.deepEqual(readLookFolder(`${link}/`).errors, ['path: the look folder is a symlink; a look holds plain files only'])
})
