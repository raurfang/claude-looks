// Builds the library site into an output folder (default _site/): index.json, every look's files
// under looks/<author>/<id>/<version>/, a zip per look at looks/<author>/<id>/<version>.zip, and
// the gallery pages (render-site.mjs).
// Every look is checked first; one checker error fails the whole build and nothing is written.
//
//   node scripts/build-index.mjs [--previous <url of the live index.json>]

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'

import { checkLook } from '../checker/look-check.js'
import { checkFolderPath, readLookFolder } from '../checker/read-folder.mjs'
import { renderSite } from './render-site.mjs'
import { resolveColors } from './resolve-colors.mjs'
import { modesOf, swatchesFor } from './swatches.mjs'

// screenshots/<name>.png: gallery only, never in the zip or the index.
const SCREENSHOT = /^[a-z0-9-]{1,32}\.png$/

const sha256 = text => createHash('sha256').update(Buffer.from(text, 'utf8')).digest('hex')

// ISO time without milliseconds, as the spec's example shows it.
const isoSeconds = date => date.toISOString().replace(/\.\d{3}Z$/, 'Z')

const inside = (parent, child) => {
  const path = relative(parent, child)
  return path === '' || (!path.startsWith('..') && !isAbsolute(path))
}

// Every looks/<author>/<id> folder under root, sorted. A symlink where a folder should be is an
// error: the build publishes what it reads, and a link could reach outside the repo.
function lookFolders(root) {
  const folders = []
  const errors = []
  const looks = join(root, 'looks')
  const entries = dir => readdirSync(dir, { withFileTypes: true }).filter(entry => !entry.name.startsWith('.'))

  for (const author of entries(looks)) {
    if (author.isSymbolicLink()) {
      errors.push(`looks/${author.name}: is a symlink; a look holds plain files only`)
      continue
    }
    if (!author.isDirectory()) {
      continue
    }
    for (const id of entries(join(looks, author.name))) {
      if (id.isSymbolicLink()) {
        errors.push(`looks/${author.name}/${id.name}: is a symlink; a look holds plain files only`)
      } else if (id.isDirectory()) {
        folders.push({ ref: `${author.name}/${id.name}`, folder: join(looks, author.name, id.name) })
      }
    }
  }
  folders.sort((a, b) => (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0))
  return { folders, errors }
}

function writeFile(path, text) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}

// The look folder as a zip whose top folder is <id>: look.json and scenes/ only.
function writeZip(zipPath, id, files) {
  const staging = mkdtempSync(join(tmpdir(), 'look-zip-'))

  try {
    for (const [path, text] of Object.entries(files)) {
      writeFile(join(staging, id, path), text)
    }
    mkdirSync(dirname(zipPath), { recursive: true })
    const result = spawnSync('zip', ['-r', '-X', '-q', zipPath, id], { cwd: staging, encoding: 'utf8' })
    if (result.error || result.status !== 0) {
      throw new Error(`zip failed for ${id}: ${result.error?.message ?? result.stderr}`)
    }
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}

// Reads and checks every look. Returns { entries, warnings } or throws one Error listing every
// failing look with its errors.
function checkAll(root) {
  const { folders, errors: folderErrors } = lookFolders(root)
  const failures = folderErrors.map(error => `FAIL ${error}`)
  const warnings = []
  const checked = []

  for (const { ref, folder } of folders) {
    const { look, files, errors: readErrors } = readLookFolder(folder)
    const errors = [...readErrors]

    if (look !== undefined) {
      const pathError = checkFolderPath(folder, look)
      if (pathError) {
        errors.push(pathError)
      }
      const result = checkLook(look, file => files[file])
      errors.push(...result.errors)
      warnings.push(...result.warnings.map(warning => `${ref}: ${warning}`))
      if (errors.length === 0) {
        checked.push({ ref, folder, look, files, check: result })
      }
    }
    if (errors.length > 0) {
      failures.push([`FAIL ${ref}`, ...errors.map(error => `  ${error}`)].join('\n'))
    }
  }
  if (failures.length > 0) {
    throw new Error(`The build stopped: fix these looks first.\n${failures.join('\n')}`)
  }
  return { checked, warnings }
}

// The look's screenshots as source paths, sorted. Anything else in screenshots/ (another name, a
// symlink, a folder) is skipped with a warning, never copied.
function screenshotsOf(ref, folder, warnings) {
  const dir = join(folder, 'screenshots')
  let entries

  try {
    if (!lstatSync(dir).isDirectory()) {
      warnings.push(`${ref}: screenshots is not a folder; skipped`)
      return []
    }
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return []
  }
  const paths = []
  for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (entry.isFile() && SCREENSHOT.test(entry.name)) {
      paths.push(join(dir, entry.name))
    } else if (entry.name !== '.DS_Store') {
      warnings.push(`${ref}: screenshots/${entry.name} skipped; a screenshot is a plain file named <name>.png`)
    }
  }
  return paths
}

function indexEntry({ ref, look, files, check }) {
  return {
    ref,
    name: look.name,
    version: look.version,
    description: look.description,
    author: look.author,
    license: look.license,
    tags: look.tags,
    modes: modesOf(look),
    hasScene: Object.keys(look.scenes).length > 0,
    swatches: swatchesFor(look, check.colors),
    files: Object.fromEntries(Object.entries(files).map(([path, text]) => [path, sha256(text)])),
  }
}

// A look whose files changed while its version stayed would be served at the same versioned
// paths: a CDN can keep the old bytes there (the hash check fails), and installed copies never
// update, because /look update compares versions. Returns one failure per such look.
function unbumped(index, previous) {
  const before = new Map((previous?.looks ?? []).map(entry => [entry.ref, entry]))
  const failures = []

  for (const entry of index.looks) {
    const old = before.get(entry.ref)
    if (old?.version === entry.version && JSON.stringify(sortedFiles(old.files)) !== JSON.stringify(sortedFiles(entry.files))) {
      failures.push(`FAIL ${entry.ref}\n  version: the files changed but the version is still ${entry.version}; bump it so installed copies update`)
    }
  }
  return failures
}

const sortedFiles = files => Object.entries(files ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))

// root: the repo root (holds looks/). out: the output folder, emptied first, so a rebuild keeps
// only the current version of each look. now: the time written as `generated`. previous: the
// live index.json, optional; a look whose files changed under the same version fails the build.
// Returns the index, the warnings, and per ref what the gallery was rendered from.
export async function buildIndex({ root, out, now, previous }) {
  const rootPath = resolve(root)
  const outPath = resolve(out)

  if (inside(outPath, rootPath) || inside(join(rootPath, 'looks'), outPath)) {
    throw new Error(`The output folder ${out} must not hold the repo or sit inside looks/`)
  }

  const { checked, warnings } = checkAll(rootPath)
  const index = { format: 1, generated: isoSeconds(now), looks: checked.map(indexEntry) }
  const stale = unbumped(index, previous)
  if (stale.length > 0) {
    throw new Error(`The build stopped: fix these looks first.\n${stale.join('\n')}`)
  }

  rmSync(outPath, { recursive: true, force: true })
  for (const { ref, look, files } of checked) {
    const base = join(outPath, 'looks', ref)
    for (const [path, text] of Object.entries(files)) {
      writeFile(join(base, look.version, path), text)
    }
    writeZip(join(base, `${look.version}.zip`), look.id, files)
  }
  writeFile(join(outPath, 'index.json'), `${JSON.stringify(index, null, 2)}\n`)

  const looks = {}
  for (const { ref, folder, look, files, check } of checked) {
    const scenes = Object.fromEntries(Object.entries(files).filter(([path]) => path !== 'look.json'))
    looks[ref] = {
      look,
      scenes,
      colors: await resolveColors(look.palette, look.name),
      contrastCount: check.contrastCount,
      screenshots: screenshotsOf(ref, folder, warnings),
    }
  }
  await renderSite({ out: outPath, index, looks })
  return { index, warnings, looks }
}

// The live index for the version check, or undefined with a warning when there is none yet (the
// first deploy) or it cannot be read.
async function fetchPrevious(url) {
  try {
    const response = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' })
    if (!response.ok) {
      console.log(`warning no previous index (${response.status} from ${url}); the version check is skipped`)
      return undefined
    }
    return await response.json()
  } catch (error) {
    console.log(`warning could not read the previous index at ${url} (${error.message}); the version check is skipped`)
    return undefined
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const at = process.argv.indexOf('--previous')
    const previous = at > 0 && process.argv[at + 1] ? await fetchPrevious(process.argv[at + 1]) : undefined
    const { index, warnings } = await buildIndex({ root: '.', out: '_site', now: new Date(), previous })
    for (const warning of warnings) {
      console.log(`warning ${warning}`)
    }
    console.log(`built ${index.looks.length} looks into _site`)
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }
}
