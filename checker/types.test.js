import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import * as checker from './look-check.js'

// look-check.d.ts is vendored into the mod with look-check.js, so every runtime export needs a
// declaration and every value declaration a runtime export.
test('look-check.d.ts declares exactly the runtime exports of look-check.js', () => {
  const dts = readFileSync(new URL('./look-check.d.ts', import.meta.url), 'utf8')
  const declared = [...dts.matchAll(/^export (?:function|const) ([A-Za-z_$][\w$]*)/gm)].map(m => m[1]).sort()
  assert.deepEqual(declared, Object.keys(checker).sort())
})
