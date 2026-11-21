// Resolved design-system colors for the gallery's mock transcript.
//
// make-colors.js keeps the resolved token values internal (literalsFor and the theme graph). The
// build reads them without editing the file: it takes the file's text, appends an export of those
// internal names, and imports the result as a data: URL. That depends on internals a new
// make-colors.js may rename, so when it fails the mock paints from the look's anchors, roles and
// git colors alone (`mode: 'anchors'`), and the page says so.

import { readFileSync } from 'node:fs'

import { modesOf, ROLES } from './swatches.mjs'

const GIT = ['added', 'removed', 'modified', 'merged', 'closed', 'conflicting', 'draft']

let internals

function loadInternals() {
  internals ??= (async () => {
    const source = readFileSync(new URL('../checker/make-colors.js', import.meta.url), 'utf8')
    const patched = `${source}\nexport { literalsFor, THEME_GRAPH, THEME_PAIR_FORMS };\n`
    return import(`data:text/javascript;base64,${Buffer.from(patched).toString('base64')}`)
  })()
  return internals
}

// Every token the app paints: the theme graph's names plus the git text and fill inputs the
// graph reads but does not rename.
function tokenNames({ THEME_GRAPH, THEME_PAIR_FORMS }) {
  const git = GIT.flatMap(name => [`text-git-${name}`, `fill-git-${name}`])
  return [...new Set([...Object.keys(THEME_GRAPH), ...Object.keys(THEME_PAIR_FORMS), ...git])]
}

const mix = (color, percent) => `color-mix(in srgb, ${color} ${percent}%, transparent)`

// The fallback: only what the look states, mapped to the token names the mock reads.
export function anchorColors(palette) {
  const colors = { mode: 'anchors' }

  for (const mode of modesOf({ palette })) {
    const anchors = palette?.[mode]?.gray?.anchors ?? {}
    const git = palette?.[mode]?.git ?? {}
    const surface = anchors['surface-0'] ?? (mode === 'dark' ? '#1a1a1a' : '#fafafa')
    const text = anchors['text-primary'] ?? (mode === 'dark' ? '#f5f5f5' : '#1a1a1a')
    const tokens = {
      'page-bg': surface,
      'surface-0': surface,
      'surface-1': anchors['surface-1'] ?? surface,
      'surface-2': anchors['surface-2'] ?? anchors['surface-1'] ?? surface,
      'text-primary': text,
      'text-secondary': anchors['text-secondary'] ?? text,
      'text-muted': anchors['text-muted'] ?? anchors['text-secondary'] ?? text,
      border: mix(text, 12),
      'bg-user-message': mix(text, 6),
    }
    for (const role of ROLES) {
      const value = palette?.roles?.[role]
      if (value) {
        Object.assign(tokens, { [`text-${role}`]: value, [`fill-${role}`]: value, [`bg-${role}`]: mix(value, 15), [`border-${role}`]: mix(value, 40) })
      }
    }
    for (const name of GIT) {
      if (git[name]) {
        Object.assign(tokens, { [`text-git-${name}`]: git[name], [`bg-git-${name}`]: mix(git[name], 20) })
      }
    }
    colors[mode] = tokens
  }
  return colors
}

// palette: look.json's palette. name: the look's name (makeColors' label).
// Returns { mode: 'resolved', light?, dark? } with every token name mapped to a CSS color, or the
// anchorColors fallback. The light/dark keys follow palette.only: literalsFor answers both modes
// even for a single-mode theme, with stock values for the missing one.
export async function resolveColors(palette, name) {
  try {
    const module = await loadInternals()
    const { theme } = module.makeColors({ ...palette, label: name })
    const literal = module.literalsFor(theme)
    const names = tokenNames(module)
    const colors = { mode: 'resolved' }

    for (const mode of modesOf({ palette })) {
      colors[mode] = Object.fromEntries(names.map(token => [token, literal(token, mode)]).filter(([, value]) => typeof value === 'string'))
    }
    return colors
  } catch {
    return anchorColors(palette)
  }
}
