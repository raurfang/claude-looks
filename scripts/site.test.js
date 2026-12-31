import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { buildIndex } from './build-index.mjs'
import { MOCK_CODE, MOCK_DIFF } from './mock-code.mjs'
import { CAST, CODE_THEMES, renderSite } from './render-site.mjs'
import { anchorColors } from './resolve-colors.mjs'
import { validLook, validScene } from '../checker/fixtures.js'

const repo = fileURLToPath(new URL('..', import.meta.url))
const now = new Date('2026-11-21T10:00:00Z')
const nightDrive = JSON.parse(readFileSync(join(repo, 'looks/raurfang/night-drive/look.json'), 'utf8')).version

function tempDir(t, prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function fixtureRoot(t, looks) {
  const root = tempDir(t, 'site-root-')
  for (const { look, files = { 'scenes/main.svg': validScene() } } of looks) {
    const folder = join(root, 'looks', look.author, look.id)
    mkdirSync(join(folder, 'scenes'), { recursive: true })
    writeFileSync(join(folder, 'look.json'), JSON.stringify(look, null, 2))
    for (const [file, content] of Object.entries(files)) {
      mkdirSync(join(folder, file, '..'), { recursive: true })
      writeFileSync(join(folder, file), content)
    }
  }
  return root
}

const read = (out, path) => readFileSync(join(out, path), 'utf8')
const count = (text, needle) => text.split(needle).length - 1

// Builds the real repo once for the tests that only read it.
let built
async function realSite(t) {
  if (!built) {
    const out = mkdtempSync(join(tmpdir(), 'site-out-'))
    process.on('exit', () => rmSync(out, { recursive: true, force: true }))
    built = buildIndex({ root: repo, out, now }).then(() => out)
  }
  return built
}

test('the index page holds every card in the HTML, with filter data', async t => {
  const out = await realSite(t)
  const html = read(out, 'index.html')

  // One card per look folder in the repo (looks/<author>/<id>/look.json).
  const looks = readdirSync(join(repo, 'looks')).flatMap(author =>
    readdirSync(join(repo, 'looks', author)).filter(id => existsSync(join(repo, 'looks', author, id, 'look.json'))),
  )
  assert.equal(count(html, '<li class="card"'), looks.length)
  assert.match(html, /href="look\/raurfang\/night-drive\/"/)
  assert.match(html, />Night Drive</)
  assert.match(html, /raurfang/)
  assert.match(html, /data-tags="synthwave pixel animated"/)
  assert.match(html, /data-modes="light dark"/)
  assert.match(html, /data-has-scene="true"/)
  assert.match(html, /#ff4fa3/, 'the swatch strip shows the accent')
  assert.match(html, /<div class="filters"[^>]*\bhidden\b/, 'filters stay hidden until the script runs')
  assert.match(html, /src="assets\/gallery\.js"/)
  assert.ok(existsSync(join(out, 'assets', 'gallery.css')))
  assert.ok(existsSync(join(out, 'assets', 'gallery.js')))
})

test('a look page has install, zip, source, contrast and the approximation note', async t => {
  const out = await realSite(t)
  const html = read(out, 'look/raurfang/night-drive/index.html')

  assert.match(html, /<button[^>]*data-copy="\/look install raurfang\/night-drive"/)
  assert.ok(html.includes(`href="../../../looks/raurfang/night-drive/${nightDrive}.zip"`))
  assert.match(html, /href="https:\/\/github\.com\/raurfang\/claude-looks\/tree\/main\/looks\/raurfang\/night-drive"/)
  assert.match(html, /18 pairs a few hundredths under the bar, none blocks painting/)
  assert.match(html, /This is an approximation of the app, not a screenshot\./)
  assert.doesNotMatch(html, /anchors and roles only/)
  assert.match(html, /href="\.\.\/\.\.\/\.\.\/assets\/gallery\.css"/)
})

test('the mock shows every part once per mode, with the scene behind it', async t => {
  const out = await realSite(t)
  const html = read(out, 'look/raurfang/night-drive/index.html')

  assert.equal(count(html, '<section class="mock"'), 2)
  assert.match(html, /<section class="mock" data-mode="light"/)
  assert.match(html, /<section class="mock" data-mode="dark"/)
  for (const part of ['class="prose"', 'class="code"', 'class="diff"', 'class="tool"']) {
    assert.ok(count(html, part) >= 2, `${part} in both mocks`)
  }
  for (const role of ['accent', 'danger', 'success', 'warning', 'pro']) {
    assert.equal(count(html, `class="pill pill-${role}"`), 2, role)
  }
  assert.equal(count(html, `<img class="scene" src="../../../looks/raurfang/night-drive/${nightDrive}/scenes/drive.svg"`), 2)
  assert.match(html, /--surface-0: #f0e4ef/)
  assert.match(html, /--surface-0: #140d2b/)
})

// The code block of one mode's mock.
function codeBlock(html, mode) {
  const mock = html.slice(html.indexOf(`data-mode="${mode}"`))
  const start = mock.indexOf('<pre class="code"')
  return mock.slice(start, mock.indexOf('</pre>', start))
}

// The rows of one mode's file diff.
function diffBlock(html, mode) {
  const mock = html.slice(html.indexOf(`data-mode="${mode}"`))
  const start = mock.indexOf('<pre>', mock.indexOf('class="diff"'))
  return mock.slice(start, mock.indexOf('</pre>', start))
}

test("the mock's file diff takes the theme's code colors and keeps the look's background", async t => {
  const html = read(await realSite(t), 'look/raurfang/candy-console/index.html')
  const dark = diffBlock(html, 'dark')

  assert.match(dark, /<span class="tk-keyword" style="color: #f92672">return<\/span>/, 'monokai')
  assert.doesNotMatch(dark, /background/)
  assert.equal(count(dark, 'class="row add"'), 2)
  assert.equal(count(dark, 'class="row del"'), 1)
  assert.match(dark.replace(/<[^>]*>/g, ''), /^17   const \[a, b\] = range\.split\('\.\.'\)18-  return day &gt;= a &amp;&amp; day &lt;= b18\+  if \(a &lt;= b\) return/)
})

test("the mock's code block wears the look's code theme in each mode", async t => {
  const html = read(await realSite(t), 'look/raurfang/candy-console/index.html')
  const dark = codeBlock(html, 'dark')
  const light = codeBlock(html, 'light')

  assert.match(dark, /^<pre class="code" style="background: #272822">/, 'monokai')
  assert.match(dark, /<span class="tk-call" style="color: #a6e22e">inRange<\/span>/)
  assert.match(dark, /<span class="tk-arrow" style="color: #66d9ef; font-style: italic">=&gt;<\/span>/)
  assert.match(light, /^<pre class="code" style="background: #ffffff">/, 'github-light-high-contrast')
  assert.match(light, /<span class="tk-call" style="color: #622cbc">inRange<\/span>/)
  assert.equal(dark.replace(/<[^>]*>/g, ''), light.replace(/<[^>]*>/g, ''))
})

test("a code theme the gallery cannot paint leaves the look's own colors", async t => {
  const withTheme = (id, codeTheme) => {
    const look = { ...validLook(), id }
    return { look: { ...look, palette: { ...look.palette, ...(codeTheme && { codeTheme }) } } }
  }
  const root = fixtureRoot(t, [
    withTheme('no-theme'),
    withTheme('unknown', { dark: 'no-such-theme' }),
    withTheme('inherited', { dark: 'constructor' }),
    withTheme('wrong-mode', { dark: 'github-light' }),
    withTheme('app-only', { dark: 'claude-dark' }),
  ])
  const out = tempDir(t, 'site-out-')
  await buildIndex({ root, out, now })

  const plain = codeBlock(read(out, 'look/tester/no-theme/index.html'), 'dark')
  assert.match(plain, /^<pre class="code"><code><span class="tk-call">test<\/span>/)
  assert.doesNotMatch(diffBlock(read(out, 'look/tester/no-theme/index.html'), 'dark'), /style=/)
  for (const id of ['unknown', 'inherited', 'wrong-mode', 'app-only']) {
    assert.equal(codeBlock(read(out, `look/tester/${id}/index.html`), 'dark'), plain, id)
  }
})

test('every code theme colors every kind of token in the mock', () => {
  const kinds = [...new Set([...MOCK_CODE, ...MOCK_DIFF.map(([, , line]) => line)].flat().map(([kind]) => kind).filter(Boolean))].sort()
  for (const [name, theme] of Object.entries(CODE_THEMES)) {
    assert.match(theme.mode, /^(light|dark)$/, name)
    assert.match(theme.background, /^#[0-9a-f]{3,8}$/, name)
    assert.deepEqual(Object.keys(theme.tokens).sort(), kinds, name)
    for (const [kind, { color }] of Object.entries(theme.tokens)) {
      assert.match(color, /^#[0-9a-f]{3,8}$/, `${name} ${kind}`)
    }
  }
})

test('a dark-only look has one mock and a no-scene look has no thumbnail or scene', async t => {
  const dark = { ...validLook(), id: 'dark-only' }
  const still = { ...validLook(), id: 'still', scenes: {}, backdrop: { color: '#000000' } }
  const root = fixtureRoot(t, [{ look: dark }, { look: still, files: {} }])
  const out = tempDir(t, 'site-out-')
  await buildIndex({ root, out, now })

  const darkPage = read(out, 'look/tester/dark-only/index.html')
  assert.equal(count(darkPage, '<section class="mock"'), 1)
  assert.match(darkPage, /data-mode="dark"/)
  assert.doesNotMatch(darkPage, /data-mode="light"/)

  const stillPage = read(out, 'look/tester/still/index.html')
  assert.doesNotMatch(stillPage, /class="scene"/)
  const index = read(out, 'index.html')
  const stillCard = index.slice(index.indexOf('data-ref="tester/still"'))
  assert.match(index, /<li class="card"[^>]*data-has-scene="false"[^>]*data-ref="tester\/still"/)
  assert.doesNotMatch(stillCard.slice(0, stillCard.indexOf('</li>')), /<img/)
})

test('window previews are shown as drawn, apart from screenshots', async t => {
  const root = fixtureRoot(t, [
    { look: { ...validLook(), id: 'both' }, files: { 'scenes/main.svg': validScene(), 'screenshots/preview-dark.png': 'png', 'screenshots/desk.png': 'png' } },
    { look: { ...validLook(), id: 'none' } },
  ])
  const out = tempDir(t, 'site-out-')
  await buildIndex({ root, out, now })

  const html = read(out, 'look/tester/both/index.html')
  const windows = html.slice(html.indexOf('<section class="windows"'), html.indexOf('<section class="screenshots"'))
  assert.match(windows, /<img src="preview-dark\.png" alt="Test Look in dark mode, drawn/)
  assert.match(windows, /Not screenshots of the app\./)
  assert.doesNotMatch(windows, /preview-light|desk\.png|looks mod/)
  assert.match(read(await realSite(t), 'look/raurfang/breadboard/index.html'), /comes with the looks mod's own copy, <code>\/look breadboard<\/code>/)
  assert.match(html, /<section class="screenshots"[^>]*><img src="desk\.png"/)
  assert.equal(count(html, 'Screenshot of Test Look'), 1)
  assert.ok(existsSync(join(out, 'look/tester/both/preview-dark.png')))
  assert.doesNotMatch(read(out, 'look/tester/none/index.html'), /class="windows"/)
})

test('every raurfang look has a window preview for each of its modes', async t => {
  const out = await realSite(t)
  for (const { ref, modes } of JSON.parse(read(out, 'index.json')).looks.filter(look => look.ref.startsWith('raurfang/'))) {
    for (const mode of modes) {
      assert.ok(existsSync(join(out, 'look', ref, `preview-${mode}.png`)), `${ref} ${mode}`)
    }
  }
})

test('screenshots are copied and shown above the mock', async t => {
  const shots = { ...validLook(), id: 'shots' }
  const plain = { ...validLook(), id: 'plain' }
  const root = fixtureRoot(t, [
    { look: shots, files: { 'scenes/main.svg': validScene(), 'screenshots/one.png': 'png bytes' } },
    { look: plain },
  ])
  const out = tempDir(t, 'site-out-')
  await buildIndex({ root, out, now })

  assert.equal(read(out, 'look/tester/shots/one.png'), 'png bytes')
  const html = read(out, 'look/tester/shots/index.html')
  assert.match(html, /<img[^>]*src="one\.png"/)
  assert.ok(html.indexOf('class="screenshots"') < html.indexOf('<section class="mock"'))
  assert.doesNotMatch(read(out, 'look/tester/plain/index.html'), /class="screenshots"/)
})

test('a name and description with < and & are escaped on both pages', async t => {
  const look = { ...validLook(), id: 'risky', name: 'A <b>&</b> B', description: 'Fish & <i>chips</i>' }
  const root = fixtureRoot(t, [{ look }])
  const out = tempDir(t, 'site-out-')
  await buildIndex({ root, out, now })

  for (const page of ['index.html', 'look/tester/risky/index.html']) {
    const html = read(out, page)
    assert.match(html, /A &lt;b&gt;&amp;&lt;\/b&gt; B/, page)
    assert.match(html, /Fish &amp; &lt;i&gt;chips&lt;\/i&gt;/, page)
    assert.doesNotMatch(html, /<b>&<\/b>/, page)
    assert.doesNotMatch(html, /<i>chips/, page)
  }
})

test('colors from anchors only say so on the page', async t => {
  const out = tempDir(t, 'site-out-')
  const look = validLook()
  const ref = 'tester/test-look'
  const index = {
    format: 1,
    generated: '2026-11-21T10:00:00Z',
    looks: [{ ref, name: look.name, version: look.version, description: look.description, author: look.author, license: look.license, tags: look.tags, modes: ['dark'], hasScene: true, swatches: { dark: ['#121829'] }, files: {} }],
  }
  await renderSite({ out, index, looks: { [ref]: { look, scenes: {}, colors: anchorColors(look.palette), contrastCount: 0, screenshots: [] } } })
  const html = read(out, 'look/tester/test-look/index.html')

  assert.match(html, /Colors shown from the look's anchors and roles only\./)
  assert.match(html, /No contrast lines under the bar/)
})

test("Sidekick's page shows every character on its look, with every sheet it can ask for", async t => {
  const out = await realSite(t)
  const html = read(out, 'sidekick/index.html')
  const { looks } = JSON.parse(read(out, 'index.json'))

  for (const { id, looks: ids } of CAST.characters) {
    assert.match(html, new RegExp(`data-pet="${id}"`), id)
    for (const look of ids) {
      assert.ok(looks.some(({ ref }) => ref === `raurfang/${look}`), `${look} is in the library`)
    }
  }
  for (const { ref } of looks.filter(look => look.ref.startsWith('raurfang/'))) {
    assert.equal(count(html, `href="../look/${ref}/"`), 1, `${ref} is linked once`)
  }
  for (const { model } of CAST.mushrooms) {
    assert.ok(html.includes(`<p>${model ?? 'Any other model'}</p>`), model)
  }
  const pets = [...new Set([...html.matchAll(/data-pet="([\w-]+)"/g)].map(match => match[1]))]
  const moods = [...html.matchAll(/name="mood" value="([\w-]+)" data-frames="(\d+)"/g)]
  assert.equal(moods.length, Object.keys(CAST.moods).length)
  for (const pet of pets) {
    for (const [, mood, frames] of moods) {
      // A PNG's header holds its width at byte 16 and its height at byte 20.
      const png = readFileSync(join(out, 'sidekick', `${pet}-${mood}.png`))
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [96 * frames, 128], `${pet} ${mood}`)
    }
  }
  // Read from the page's folder: in a custom property it would be read from the stylesheet's.
  for (const page of ['sidekick/index.html', 'index.html']) {
    const sheets = [...read(out, page).matchAll(/data-pet="[\w-]+" style="background-image: url\('([^']+)'\)/g)].map(match => match[1])
    assert.equal(sheets.length, count(read(out, page), 'data-pet='), page)
    for (const sheet of sheets) assert.ok(existsSync(join(out, page, '..', sheet)), `${page} ${sheet}`)
  }
  assert.equal(existsSync(join(out, 'sidekick', 'cast.json')), false)
  assert.match(read(out, 'index.html'), /<a class="sidekick-link" href="sidekick\/">/)
})

test('a library without the looks of a character leaves that character out', async t => {
  const root = fixtureRoot(t, [{ look: validLook() }])
  const out = tempDir(t, 'site-out-')
  await buildIndex({ root, out, now })
  const html = read(out, 'sidekick/index.html')

  assert.equal(count(html, 'class="cast-card"'), 0)
  assert.match(html, /Every look without a character of its own shows a mushroom\./)
})
