import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { TOP_LEVEL_KEYS } from './look-check.js'

const schemaPath = new URL('../spec/look.schema.json', import.meta.url)
const loadSchema = () => JSON.parse(readFileSync(schemaPath, 'utf8'))

test('the schema parses and is draft 2020-12', () => {
  assert.equal(loadSchema().$schema, 'https://json-schema.org/draft/2020-12/schema')
})

test("the schema's top-level properties are the checker's known keys", () => {
  assert.deepEqual(Object.keys(loadSchema().properties).sort(), [...TOP_LEVEL_KEYS].sort())
})

test('the schema refuses unknown top-level keys', () => {
  assert.equal(loadSchema().additionalProperties, false)
})

test('the id and author patterns match the format', () => {
  const { properties } = loadSchema()
  assert.equal(properties.id.pattern, '^[a-z0-9-]{1,48}$')
  assert.equal(properties.author.pattern, '^[a-z0-9][a-z0-9_-]{0,38}$')
})
