// The look format v1 checker. One dependency-free ES module: library CI, the gallery build and
// (vendored) the looks mod all run this same file. It never throws and never evaluates anything
// from a look; every problem comes back as a line in `errors` or `warnings`, each starting with
// the field path it is about.

export const FORMAT = 1

export const LIMITS = Object.freeze({ scene: 131072, look: 1048576 })

export const TOP_LEVEL_KEYS = Object.freeze([
  'format',
  'id',
  'author',
  'name',
  'version',
  'description',
  'license',
  'tags',
  'palette',
  'scenes',
  'backdrop',
  'variants',
  'shader',
])

const OPTIONAL_KEYS = new Set(['backdrop'])

export const PATTERNS = Object.freeze({
  id: /^[a-z0-9-]{1,48}$/,
  author: /^[a-z0-9][a-z0-9_-]{0,38}$/,
  scene: /^[a-z0-9-]{1,32}$/,
  // Semantic Versioning 2.0.0, without the leading-zero rules.
  version: /^\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/,
  tag: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
})

const MAX_NAME = 64
const MAX_DESCRIPTION = 200
const MAX_TAGS = 8
const MAX_TAG = 32

const isRecord = value => typeof value === 'object' && value !== null && !Array.isArray(value)
const shown = value => (value === undefined ? 'undefined' : JSON.stringify(value))

export function checkLook(look, readScene, options = {}) {
  const result = { errors: [], warnings: [], colors: undefined, contrastCount: 0 }

  try {
    checkInto(result, look, readScene, isRecord(options) ? options : {})
  } catch (error) {
    result.errors.push(`checker: stopped on an unexpected error: ${error?.message ?? String(error)}`)
  }

  return result
}

function checkInto(result, look, readScene, options) {
  const { errors } = result

  if (!isRecord(look)) {
    errors.push(`look.json must be an object; got ${Array.isArray(look) ? 'an array' : shown(look)}`)
    return
  }

  if (look.format !== FORMAT) {
    errors.push(
      typeof look.format === 'number' && look.format > FORMAT
        ? `format: format ${look.format} is not known to this checker; this look needs a newer looks mod`
        : `format: must be ${FORMAT}; got ${shown(look.format)}`,
    )
    return
  }

  checkStructure(look, errors)
}

function checkStructure(look, errors) {
  for (const key of Object.keys(look)) {
    if (!TOP_LEVEL_KEYS.includes(key)) {
      errors.push(`${key}: unknown key`)
    }
  }
  for (const key of TOP_LEVEL_KEYS) {
    if (!OPTIONAL_KEYS.has(key) && !Object.hasOwn(look, key)) {
      errors.push(`${key}: required`)
    }
  }

  checkPattern(look, 'id', errors)
  checkPattern(look, 'author', errors)

  if (Object.hasOwn(look, 'name')) {
    checkText(look.name, 'name', 1, MAX_NAME, errors)
  }
  if (Object.hasOwn(look, 'version') && !(typeof look.version === 'string' && PATTERNS.version.test(look.version))) {
    errors.push(`version: must be a semantic version such as 1.0.0; got ${shown(look.version)}`)
  }
  if (Object.hasOwn(look, 'description')) {
    checkText(look.description, 'description', 0, MAX_DESCRIPTION, errors)
  }
  if (Object.hasOwn(look, 'license') && !(typeof look.license === 'string' && /^\S+$/.test(look.license))) {
    errors.push(`license: must be a license id with no spaces, such as CC-BY-4.0; got ${shown(look.license)}`)
  }
  if (Object.hasOwn(look, 'tags')) {
    checkTags(look.tags, errors)
  }
  if (Object.hasOwn(look, 'palette') && !isRecord(look.palette)) {
    errors.push(`palette: must be an object; got ${shown(look.palette)}`)
  }
  if (Object.hasOwn(look, 'scenes')) {
    checkSceneEntries(look.scenes, errors)
  }
}

function checkPattern(look, key, errors) {
  if (Object.hasOwn(look, key) && !(typeof look[key] === 'string' && PATTERNS[key].test(look[key]))) {
    errors.push(`${key}: must match ${PATTERNS[key].source}; got ${shown(look[key])}`)
  }
}

function checkText(value, path, min, max, errors) {
  if (typeof value !== 'string') {
    errors.push(`${path}: must be a string; got ${shown(value)}`)
  } else if (value.length < min || value.length > max) {
    errors.push(`${path}: must be ${min} to ${max} characters; got ${value.length}`)
  }
}

function checkTags(tags, errors) {
  if (!Array.isArray(tags)) {
    errors.push(`tags: must be a list; got ${shown(tags)}`)
    return
  }
  if (tags.length > MAX_TAGS) {
    errors.push(`tags: at most ${MAX_TAGS}; got ${tags.length}`)
    return
  }
  tags.forEach((tag, i) => {
    if (!(typeof tag === 'string' && tag.length <= MAX_TAG && PATTERNS.tag.test(tag))) {
      errors.push(`tags[${i}]: must be one lowercase word (a-z, 0-9, hyphens), at most ${MAX_TAG} characters; got ${shown(tag)}`)
    }
  })
}

const SCENE_KEYS = ['file', 'alt']

function checkSceneEntries(scenes, errors) {
  if (!isRecord(scenes)) {
    errors.push(`scenes: must be an object of scene name to { file, alt }; got ${shown(scenes)}`)
    return
  }
  for (const [name, entry] of Object.entries(scenes)) {
    const path = `scenes.${name}`

    if (!PATTERNS.scene.test(name)) {
      errors.push(`${path}: a scene name must match ${PATTERNS.scene.source}`)
      continue
    }
    if (!isRecord(entry)) {
      errors.push(`${path}: must be an object { file, alt }; got ${shown(entry)}`)
      continue
    }
    for (const key of Object.keys(entry)) {
      if (!SCENE_KEYS.includes(key)) {
        errors.push(`${path}.${key}: unknown key`)
      }
    }
    for (const key of SCENE_KEYS) {
      if (!Object.hasOwn(entry, key)) {
        errors.push(`${path}.${key}: required`)
      } else if (typeof entry[key] !== 'string' || entry[key] === '') {
        errors.push(`${path}.${key}: must be a non-empty string; got ${shown(entry[key])}`)
      }
    }
  }
}
