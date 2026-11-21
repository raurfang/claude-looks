#!/usr/bin/env node
// Checks look folders: node checker/cli.mjs <look folder>...
// Prints `ok <author>/<id> (<n> warnings)` or `FAIL <author>/<id>` and each error indented two
// spaces, per folder. Exits 1 if any folder failed.

import { checkLook } from './look-check.js'
import { readLookFolder, checkFolderPath } from './read-folder.mjs'

const isRecord = value => typeof value === 'object' && value !== null && !Array.isArray(value)

function checkFolder(folder) {
  const { look, files, errors: readErrors } = readLookFolder(folder)
  const ref = isRecord(look) && typeof look.author === 'string' && typeof look.id === 'string' ? `${look.author}/${look.id}` : folder
  const pathError = checkFolderPath(folder, look)
  const errors = [...readErrors, ...(pathError ? [pathError] : [])]
  let warnings = []

  if (look !== undefined) {
    // A scene that failed to decode is already reported above; give the checker an empty text
    // for it so it does not report the same file again as missing.
    const unreadable = new Set(readErrors.map(line => line.slice(0, line.indexOf(':'))))
    const result = checkLook(look, file => files[file] ?? (unreadable.has(file) ? '' : undefined))

    errors.push(...result.errors)
    warnings = result.warnings
  }
  return { ref, errors, warnings }
}

const folders = process.argv.slice(2)

if (folders.length === 0) {
  process.stderr.write('usage: node checker/cli.mjs <look folder>...\n')
  process.exit(2)
}

let failed = false

for (const folder of folders) {
  const { ref, errors, warnings } = checkFolder(folder)

  if (errors.length === 0) {
    process.stdout.write(`ok ${ref} (${warnings.length} warnings)\n`)
  } else {
    failed = true
    process.stdout.write(`FAIL ${ref}\n${errors.map(line => `  ${line}\n`).join('')}`)
  }
}

process.exit(failed ? 1 : 0)
