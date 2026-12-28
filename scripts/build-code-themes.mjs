// Writes code-themes.json: the colors each code theme gives the mock's code (mock-code.mjs).
// The Claude app colors code with shiki and its bundled themes, so shiki colors the mock here.
//
//   node scripts/build-code-themes.mjs <folder whose node_modules holds shiki>
//
// Run it by hand after changing mock-code.mjs. shiki is not a dependency of this repo: the site
// builds from the committed JSON. The app also offers claude-*, pierre-* and vscode-*, which shiki
// does not have; the mock paints those with the look's own colors.

import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import { MOCK_CODE, MOCK_DIFF } from './mock-code.mjs'

// The names the app offers for a look's codeTheme, minus the six above.
const NAMES = [
  'github-light', 'github-light-high-contrast', 'one-light', 'catppuccin-latte', 'solarized-light', 'vitesse-light',
  'min-light', 'rose-pine-dawn', 'slack-ochin',
  'github-dark', 'github-dark-dimmed', 'github-dark-high-contrast', 'one-dark-pro', 'dracula', 'dracula-soft',
  'catppuccin-mocha', 'nord', 'solarized-dark', 'vitesse-dark', 'min-dark', 'monokai', 'tokyo-night', 'night-owl',
  'rose-pine', 'ayu-dark', 'slack-dark',
]

const folder = process.argv[2]
if (!folder) {
  console.error('usage: node scripts/build-code-themes.mjs <folder whose node_modules holds shiki>')
  process.exit(2)
}
const { bundledThemes, codeToTokensBase } = await import(pathToFileURL(createRequire(join(resolve(folder), 'package.json')).resolve('shiki')))

const MOCK_LINES = [...MOCK_CODE, ...MOCK_DIFF.map(([, , line]) => line)]
const code = MOCK_LINES.map(line => line.map(([, text]) => text).join('')).join('\n')

// One color per character, so a token of the mock may span several of shiki's or part of one.
function colorsOf(line) {
  return line.flatMap(({ content, color, fontStyle }) => [...content].map(() => ({ color: color.toLowerCase(), ...(fontStyle & 1 ? { italic: true } : {}), ...(fontStyle & 2 ? { bold: true } : {}) })))
}

const themes = {}
for (const name of NAMES) {
  const { type, colors } = (await bundledThemes[name]()).default
  const lines = await codeToTokensBase(code, { lang: 'javascript', theme: name })
  const tokens = {}
  MOCK_LINES.forEach((line, row) => {
    const painted = colorsOf(lines[row])
    let at = 0
    for (const [kind, text] of line) {
      for (const paint of painted.slice(at, at + text.length)) {
        if (kind && JSON.stringify(tokens[kind] ??= paint) !== JSON.stringify(paint)) {
          throw new Error(`${name}: "${text}" on line ${row + 1} is ${JSON.stringify(paint)}, another ${kind} is ${JSON.stringify(tokens[kind])}`)
        }
      }
      at += text.length
    }
  })
  themes[name] = { mode: type, background: colors['editor.background'].toLowerCase(), tokens }
}

const rows = Object.entries(themes).map(([name, theme]) => `  ${JSON.stringify(name)}: ${JSON.stringify(theme)}`)
writeFileSync(new URL('code-themes.json', import.meta.url), `{\n${rows.join(',\n')}\n}\n`)
console.log(`wrote ${rows.length} themes`)
