// Reads one look folder from disk for the CLI and the gallery build. Every file is read as bytes
// and decoded strictly: a plain 'utf8' read would replace bad bytes with U+FFFD and hide them,
// and a default TextDecoder would drop a leading byte-order mark.

import { readFileSync, lstatSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'

import { SCENE_FILE } from './look-check.js'

const isRecord = value => typeof value === 'object' && value !== null && !Array.isArray(value)

function isSymlink(path) {
  try {
    return lstatSync(path).isSymbolicLink()
  } catch {
    return false
  }
}

// The text of a file, or { error } when it is missing, not a plain file, or not valid UTF-8.
// A symlink is refused even when it points at a good file: git stores symlinks, a reviewer can
// miss one, and the gallery build publishes what this function returns.
function readText(path, name) {
  let stat

  try {
    stat = lstatSync(path)
  } catch {
    return { error: `${name}: missing` }
  }
  if (stat.isSymbolicLink()) {
    return { error: `${name}: is a symlink; a look holds plain files only` }
  }
  if (!stat.isFile()) {
    return { error: `${name}: is not a plain file` }
  }
  try {
    // ignoreBOM keeps a leading byte-order mark in the text, so the checker sees it and refuses
    // the file, and the text re-encodes to exactly the bytes on disk.
    return { text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(path)) }
  } catch (error) {
    return { error: error instanceof TypeError ? `${name}: not valid UTF-8` : `${name}: could not read: ${error.message}` }
  }
}

// Reads look.json and every scene it names. `files` maps each path read ('look.json',
// 'scenes/<name>.svg') to its text; `errors` holds read and decode problems only, not the
// checker's. A scene file that does not match scenes/<name>.svg is never read: the checker
// reports it, and the path cannot leave the folder.
export function readLookFolder(folder) {
  const files = {}
  const errors = []

  // The look folder and its author folder must be real folders, or every file inside looks plain.
  for (const [which, path] of [['look', resolve(folder)], ['author', dirname(resolve(folder))]]) {
    if (isSymlink(path)) {
      return { look: undefined, files, errors: [`path: the ${which} folder is a symlink; a look holds plain files only`] }
    }
  }
  const json = readText(join(folder, 'look.json'), 'look.json')

  if (json.error) {
    return { look: undefined, files, errors: [json.error] }
  }
  files['look.json'] = json.text
  if (json.text.startsWith('﻿')) {
    return { look: undefined, files, errors: ['look.json: starts with a byte-order mark; save it as UTF-8 without one'] }
  }

  let look

  try {
    look = JSON.parse(json.text)
  } catch (error) {
    return { look: undefined, files, errors: [`look.json: not valid JSON: ${error.message}`] }
  }

  const scenes = isRecord(look) && isRecord(look.scenes) ? Object.values(look.scenes) : []

  for (const entry of scenes) {
    const file = isRecord(entry) ? entry.file : undefined

    if (typeof file !== 'string' || !SCENE_FILE.test(file) || Object.hasOwn(files, file)) {
      continue
    }
    // scenes/ itself must be a real folder: a file inside a symlinked folder looks plain.
    const scene = isSymlink(join(folder, 'scenes'))
      ? { error: `${file}: is a symlink; a look holds plain files only` }
      : readText(join(folder, file), file)

    if (scene.text !== undefined) {
      files[file] = scene.text
    } else if (!scene.error.endsWith(': missing')) {
      // A missing scene is the checker's to report, with the scene's name.
      errors.push(scene.error)
    }
  }
  return { look, files, errors }
}

// A look folder must sit at looks/<author>/<id>, with author and id equal to look.json's.
// Returns the error, or undefined.
export function checkFolderPath(folder, look) {
  const parts = resolve(folder).split(sep)
  const [looks, author, id] = parts.slice(-3)

  if (looks !== 'looks') {
    return `path: a look folder must be looks/<author>/<id>; got ${folder}`
  }
  // A missing or malformed author or id is the checker's to report; compare only what is there.
  const differs = (value, part) => typeof value === 'string' && value !== part

  if (isRecord(look) && (differs(look.author, author) || differs(look.id, id))) {
    return `path: the folder is looks/${author}/${id} but look.json says ${look.author}/${look.id}`
  }
  return undefined
}
