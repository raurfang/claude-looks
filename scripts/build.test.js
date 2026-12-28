import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { buildIndex } from './build-index.mjs'
import { swatchesFor } from './swatches.mjs'
import { validLook, validScene } from '../checker/fixtures.js'

const repo = fileURLToPath(new URL('..', import.meta.url))
const now = new Date('2026-11-21T10:00:00Z')

function tempDir(t, prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

// A repo root holding only the given looks, each written to looks/<author>/<id>.
function fixtureRoot(t, looks) {
  const root = tempDir(t, 'looks-root-')
  for (const { look, files = { 'scenes/main.svg': validScene() } } of looks) {
    const folder = join(root, 'looks', look.author, look.id)
    mkdirSync(join(folder, 'scenes'), { recursive: true })
    writeFileSync(join(folder, 'look.json'), JSON.stringify(look, null, 2))
    for (const [file, content] of Object.entries(files)) {
      writeFileSync(join(folder, file), content)
    }
  }
  return root
}

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const entry = (index, ref) => index.looks.find(look => look.ref === ref)

test('the real repo builds the four built-in looks, sorted by ref', async t => {
  const out = tempDir(t, 'looks-out-')
  const { index } = await buildIndex({ root: repo, out, now })

  assert.equal(index.format, 1)
  assert.equal(index.generated, '2026-11-21T10:00:00Z')
  const refs = index.looks.map(look => look.ref)
  for (const id of ['candy-console', 'night-drive', 'night-drive-vector', 'pixel-almanac']) {
    assert.ok(refs.includes(`raurfang/${id}`), `missing raurfang/${id}`)
  }
  assert.deepEqual(refs, [...refs].sort())
  const night = entry(index, 'raurfang/night-drive')
  assert.deepEqual(Object.keys(night), ['ref', 'name', 'version', 'description', 'author', 'license', 'tags', 'modes', 'hasScene', 'swatches', 'files'])
  assert.deepEqual(night.modes, ['light', 'dark'])
  assert.equal(night.hasScene, true)
  assert.deepEqual(Object.keys(night.files).sort(), ['look.json', 'scenes/drive.svg'])
  assert.deepEqual(JSON.parse(readFileSync(join(out, 'index.json'), 'utf8')), index)
})

test('every files hash is the SHA-256 of the published file', async t => {
  const out = tempDir(t, 'looks-out-')
  const { index } = await buildIndex({ root: repo, out, now })

  for (const look of index.looks) {
    for (const [path, hash] of Object.entries(look.files)) {
      assert.match(hash, /^[0-9a-f]{64}$/)
      const published = join(out, 'looks', look.ref, look.version, path)
      assert.equal(sha256(readFileSync(published)), hash, `${look.ref} ${path}`)
      assert.equal(sha256(readFileSync(join(repo, 'looks', look.ref, path))), hash, `${look.ref} ${path} differs from the source`)
    }
  }
})

test('the zip holds the look folder under <id>, without screenshots', async t => {
  const root = fixtureRoot(t, [])
  const source = join(repo, 'looks', 'raurfang', 'night-drive')
  const folder = join(root, 'looks', 'raurfang', 'night-drive')
  mkdirSync(join(folder, 'scenes'), { recursive: true })
  mkdirSync(join(folder, 'screenshots'))
  for (const file of ['look.json', 'scenes/drive.svg']) {
    writeFileSync(join(folder, file), readFileSync(join(source, file)))
  }
  writeFileSync(join(folder, 'screenshots', 'one.png'), 'not really a png')
  const out = tempDir(t, 'looks-out-')
  await buildIndex({ root, out, now })

  const { version } = JSON.parse(readFileSync(join(source, 'look.json'), 'utf8'))
  const zip = join(out, 'looks', 'raurfang', 'night-drive', `${version}.zip`)
  assert.ok(existsSync(zip))
  const listing = spawnSync('unzip', ['-Z1', zip], { encoding: 'utf8' })
  assert.equal(listing.status, 0, listing.stderr)
  const names = listing.stdout.split('\n').filter(Boolean)
  assert.ok(names.includes('night-drive/look.json'), names.join(', '))
  assert.ok(names.includes('night-drive/scenes/drive.svg'), names.join(', '))
  assert.ok(!names.some(name => name.includes('screenshots')), names.join(', '))
})

test('a dark-only look lists one mode and dark swatches only', async t => {
  const look = { ...validLook(), author: 'tester', id: 'dark-only' }
  const root = fixtureRoot(t, [{ look }])
  const { index } = await buildIndex({ root, out: tempDir(t, 'looks-out-'), now })
  const dark = entry(index, 'tester/dark-only')

  assert.deepEqual(dark.modes, ['dark'])
  assert.deepEqual(Object.keys(dark.swatches), ['dark'])
  assert.equal(dark.swatches.dark.length, 7)
  assert.equal(dark.swatches.dark[0], '#121829')
  assert.equal(dark.swatches.dark[1], '#f1ecdf')
  assert.equal(dark.swatches.dark[2], '#d9722b')
})

test('a look with a still ground and no scenes has hasScene false', async t => {
  const look = { ...validLook(), id: 'still', scenes: {}, backdrop: { color: '#000000' } }
  const root = fixtureRoot(t, [{ look, files: {} }])
  const { index } = await buildIndex({ root, out: tempDir(t, 'looks-out-'), now })
  const still = entry(index, 'tester/still')

  assert.equal(still.hasScene, false)
  assert.deepEqual(Object.keys(still.files), ['look.json'])
})

test('a checker error rejects the build, naming the ref and the error', async t => {
  const good = { ...validLook(), id: 'good' }
  const bad = { ...validLook(), id: 'broken', version: 'one' }
  const root = fixtureRoot(t, [{ look: good }, { look: bad }])
  const out = tempDir(t, 'looks-out-')

  await assert.rejects(buildIndex({ root, out, now }), error => {
    assert.match(error.message, /tester\/broken/)
    assert.match(error.message, /version/)
    assert.doesNotMatch(error.message, /tester\/good/)
    return true
  })
  assert.ok(!existsSync(join(out, 'index.json')), 'a failed build must not publish an index')
})

test('a scene that is not valid UTF-8 rejects the build', async t => {
  const look = { ...validLook(), id: 'bad-bytes' }
  const root = fixtureRoot(t, [{ look, files: { 'scenes/main.svg': Buffer.from([0x3c, 0xc3, 0x28, 0x3e]) } }])

  await assert.rejects(buildIndex({ root, out: tempDir(t, 'looks-out-'), now }), /tester\/bad-bytes.*not valid UTF-8/s)
})

test('a look folder whose path differs from look.json rejects the build', async t => {
  const look = { ...validLook(), id: 'named' }
  const root = fixtureRoot(t, [{ look }])
  const folder = join(root, 'looks', 'tester', 'named')
  writeFileSync(join(folder, 'look.json'), JSON.stringify({ ...look, id: 'other' }))

  await assert.rejects(buildIndex({ root, out: tempDir(t, 'looks-out-'), now }), /path:/)
})

test('a version bump publishes under the new version path', async t => {
  const look = { ...validLook(), id: 'bumped' }
  const root = fixtureRoot(t, [{ look }])
  const out = tempDir(t, 'looks-out-')
  await buildIndex({ root, out, now })
  writeFileSync(join(root, 'looks', 'tester', 'bumped', 'look.json'), JSON.stringify({ ...look, version: '1.1.0' }))
  const { index } = await buildIndex({ root, out, now })

  assert.equal(entry(index, 'tester/bumped').version, '1.1.0')
  assert.ok(existsSync(join(out, 'looks', 'tester', 'bumped', '1.1.0', 'look.json')))
  assert.ok(existsSync(join(out, 'looks', 'tester', 'bumped', '1.1.0.zip')))
  assert.deepEqual(JSON.parse(readFileSync(join(out, 'index.json'), 'utf8')).looks[0].version, '1.1.0')
})

test('the build refuses an output folder that holds the repo', async t => {
  const root = fixtureRoot(t, [{ look: validLook() }])

  await assert.rejects(buildIndex({ root, out: root, now }), /output folder/)
  assert.ok(existsSync(join(root, 'looks')))
})

test('swatchesFor gives surface-0, text-primary and the five roles per mode', () => {
  const look = JSON.parse(readFileSync(join(repo, 'looks/raurfang/night-drive/look.json'), 'utf8'))
  const swatches = swatchesFor(look)

  assert.deepEqual(swatches.light, ['#f0e4ef', '#1d1233', '#ff4fa3', '#ff5d3a', '#2fcf98', '#ffb347', '#9b6bff'])
  assert.deepEqual(swatches.dark.slice(0, 2), ['#140d2b', '#f6e9ff'])
})

test('swatchesFor reads role seeds and per-mode role overrides, always seven per mode', async t => {
  const look = { ...validLook(), id: 'roles', palette: { only: 'dark', roles: { accent: { seed: '#d9722b' } }, dark: { gray: { anchors: { 'surface-0': '#121829', 'text-primary': '#f1ecdf' } }, roles: { danger: '#3355ff' } } } }
  const root = fixtureRoot(t, [{ look }])
  const { index } = await buildIndex({ root, out: tempDir(t, 'looks-out-'), now })
  const dark = entry(index, 'tester/roles').swatches.dark

  assert.equal(dark.length, 7)
  assert.equal(dark[2], '#d9722b')
  assert.equal(dark[3], '#3355ff')
})

test('a content change that keeps the version fails against the previous index', async t => {
  const look = { ...validLook(), id: 'kept' }
  const root = fixtureRoot(t, [{ look }])
  const out = tempDir(t, 'looks-out-')
  const { index: previous } = await buildIndex({ root, out, now })
  const scene = join(root, 'looks', 'tester', 'kept', 'scenes', 'main.svg')

  // Same files, same version: fine.
  await buildIndex({ root, out, now, previous })

  writeFileSync(scene, validScene().replace('#123456', '#654321'))
  await assert.rejects(buildIndex({ root, out, now, previous }), /tester\/kept[\s\S]*version: the files changed but the version is still 1\.0\.0/)
  assert.deepEqual(JSON.parse(readFileSync(join(out, 'index.json'), 'utf8')).looks[0].files, previous.looks[0].files, 'a failed build leaves the old site')

  writeFileSync(join(root, 'looks', 'tester', 'kept', 'look.json'), JSON.stringify({ ...look, version: '1.0.1' }))
  const { index } = await buildIndex({ root, out, now, previous })
  assert.equal(index.looks[0].version, '1.0.1')
})
