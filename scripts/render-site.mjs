// Renders the static gallery into the output folder: index.html, look/<author>/<id>/index.html,
// each look's screenshots, sidekick/ (the page about the mascot), and assets/. Every look text is escaped; nothing from a look reaches
// the page as markup. Scenes are shown through <img>, never inlined: a scene's <style> is global
// once inlined, and its prefers-color-scheme rules would follow the page instead of each mock.

import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { MOCK_CODE, MOCK_DIFF } from './mock-code.mjs'
import { ROLES } from './swatches.mjs'

const SITE = new URL('../site/', import.meta.url)
const REPO_URL = 'https://github.com/raurfang/claude-looks'
const MODS = 'raurfang/claude-mods'
// Who stands on which look. tools/preview/sidekick.mjs in claude-mods writes it with the sprites.
export const CAST = JSON.parse(readFileSync(new URL('sidekick/cast.json', SITE), 'utf8'))
// What each mood of the cast stands for, in the page's order.
const MOODS = [
  ['asleep', 'Idle', 'Claude is done, so it naps.'],
  ['drowsy', 'Low effort', 'Claude works at low effort: a slow sway, half asleep.'],
  ['hop', 'Medium effort', 'Claude works at medium effort: it hops.'],
  ['bounce', 'High effort', 'Claude works at high effort: it bounces.'],
  ['lantern', 'Extra high effort', 'Claude works at extra high or max effort: it floats with a lantern.'],
  ['cheer', 'Tests pass', 'Claude ran the tests and they passed.'],
  ['sad', 'Tests fail', 'Claude ran the tests and some failed.'],
  ['call', 'Waiting for you', 'Claude waits for your answer or a permission, so it hops and waves.'],
]
const FIRST_MOOD = 'hop'
const MODE_LABEL = { light: 'Light', dark: 'Dark' }
// The colors each code theme gives the mock's code block; build-code-themes.mjs writes it.
export const CODE_THEMES = JSON.parse(readFileSync(new URL('code-themes.json', import.meta.url), 'utf8'))
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// The tokens the mock reads, as CSS custom properties on each mock.
const MOCK_TOKENS = [
  'page-bg', 'surface-0', 'surface-1', 'surface-2', 'text-primary', 'text-secondary', 'text-muted',
  'border', 'border-strong', 'bg-user-message', 'fill-accent', 'on-accent',
  'text-git-added', 'text-git-removed', 'bg-git-added', 'bg-git-removed',
  ...ROLES.flatMap(role => [`text-${role}`, `bg-${role}`, `border-${role}`]),
]

const HEX = /^#[0-9a-f]{3,8}$/i
// A token value safe inside a style attribute: colors, color-mix() and rgba(), nothing that could
// end the declaration.
const CSS_VALUE = /^[#a-z0-9(),.%\s-]+$/i

// Every attribute the renderer writes is double-quoted, so a single quote needs no escape.
export const escapeHtml = value => String(value).replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char])

// {{name}} is replaced escaped, {{{name}}} as markup the renderer built. One pass, so a value
// that holds braces is never expanded again.
function fill(template, values) {
  return template.replace(/\{\{\{(\w+)\}\}\}|\{\{(\w+)\}\}/g, (_, raw, text) => {
    const key = raw ?? text
    if (!Object.hasOwn(values, key)) {
      throw new Error(`template placeholder ${key} has no value`)
    }
    return raw ? values[key] : escapeHtml(values[key])
  })
}

const template = name => readFileSync(new URL(name, SITE), 'utf8')

function swatchStrip(swatches) {
  const rows = Object.entries(swatches).map(([mode, colors]) => {
    const [surface, ...rest] = colors.filter(color => HEX.test(color))
    if (!surface) {
      return ''
    }
    const dots = rest.map(color => `<span class="dot" style="background: ${color}" title="${color}"></span>`).join('')
    return `<span class="swatch-row" style="background: ${surface}" title="${MODE_LABEL[mode]} ${surface}"><span class="visually-hidden">${MODE_LABEL[mode]} colors</span>${dots}</span>`
  })
  return `<div class="swatches">${rows.join('')}</div>`
}

const tagList = tags => (tags.length ? `<ul class="tags">${tags.map(tag => `<li>${escapeHtml(tag)}</li>`).join('')}</ul>` : '')

// The scene the mock shows: the look's own backdrop scene, else the first variant's, else none.
function backdropScene(look) {
  const scene = [look.backdrop, ...look.variants.map(variant => variant.backdrop)].find(backdrop => backdrop?.scene)?.scene
  return scene && look.scenes[scene] ? scene : undefined
}

const sceneSrc = (prefix, ref, look, scene) => `${prefix}looks/${ref}/${look.version}/${look.scenes[scene].file}`

// A thumbnail shows a scene in the look's dark mode when it has one, on that mode's surface.
function thumbStyle(entry) {
  const mode = entry.modes.includes('dark') ? 'dark' : 'light'
  const surface = entry.swatches[mode]?.[0] ?? 'transparent'
  return `background: ${surface}; color-scheme: ${mode}`
}

function card(entry, look) {
  const scene = backdropScene(look)
  const thumb = scene
    ? `<div class="thumb" style="${thumbStyle(entry)}"><img src="${escapeHtml(sceneSrc('', entry.ref, look, scene))}" alt="" loading="lazy"></div>`
    : `<div class="thumb thumb-still" style="${thumbStyle(entry)}"></div>`

  return `<li class="card" data-tags="${escapeHtml(entry.tags.join(' '))}" data-modes="${entry.modes.join(' ')}" data-has-scene="${entry.hasScene}" data-ref="${escapeHtml(entry.ref)}">
  <a class="card-link" href="look/${escapeHtml(entry.ref)}/">
    ${thumb}
    <h2 class="card-name">${escapeHtml(entry.name)}</h2>
  </a>
  <p class="card-by">by ${escapeHtml(entry.author)}</p>
  <p class="card-desc">${escapeHtml(entry.description)}</p>
  ${swatchStrip(entry.swatches)}
  ${tagList(entry.tags)}
</li>`
}

function filters(index) {
  const tags = [...new Set(index.looks.flatMap(look => look.tags))].sort()
  const chips = tags.map(tag => `<button type="button" class="chip" aria-pressed="false" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`).join('')
  return `<div class="filters" hidden>
  ${tags.length ? `<fieldset class="filter-group"><legend>Tags</legend><div class="chips">${chips}</div></fieldset>` : ''}
  <fieldset class="filter-group"><legend>Mode</legend><div class="chips">
    <label class="chip"><input type="radio" name="mode" value="" checked> Any</label>
    <label class="chip"><input type="radio" name="mode" value="light"> Light</label>
    <label class="chip"><input type="radio" name="mode" value="dark"> Dark</label>
  </div></fieldset>
  <fieldset class="filter-group"><legend>Backdrop</legend><div class="chips">
    <label class="chip"><input type="checkbox" name="scene"> Has a scene</label>
  </div></fieldset>
  <p class="filter-count" aria-live="polite"></p>
</div>`
}

function styleTokens(tokens) {
  return MOCK_TOKENS.filter(name => typeof tokens[name] === 'string' && CSS_VALUE.test(tokens[name]))
    .map(name => `--${name}: ${tokens[name]}`)
    .join('; ')
}

const arrow = '<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>'

// The code theme a look names for a mode. As in the app, a name it does not know, or one made for the
// other mode, changes nothing.
function codeTheme(mode, look) {
  const name = look.palette.codeTheme?.[mode]
  const known = typeof name === 'string' && Object.hasOwn(CODE_THEMES, name) ? CODE_THEMES[name] : undefined
  return known?.mode === mode ? known : undefined
}

function codeLine(line, theme) {
  const paint = ({ color, italic, bold }) => [`color: ${color}`, italic && 'font-style: italic', bold && 'font-weight: bold'].filter(Boolean).join('; ')
  return line.map(([kind, text]) => {
    if (!kind) {
      return escapeHtml(text)
    }
    return `<span class="tk-${kind}"${theme ? ` style="${paint(theme.tokens[kind])}"` : ''}>${escapeHtml(text)}</span>`
  }).join('')
}

// A named code theme brings its own background to a code block.
function codeBlock(mode, look) {
  const theme = codeTheme(mode, look)
  const lines = MOCK_CODE.map(line => codeLine(line, theme))

  return `<pre class="code"${theme ? ` style="background: ${theme.background}"` : ''}><code>${lines.join('\n')}</code></pre>`
}

// A file diff takes the theme's code colors alone: its background and row tints stay the look's.
function diffRows(mode, look) {
  const theme = codeTheme(mode, look)
  const rowClass = { ' ': 'row', '-': 'row del', '+': 'row add' }

  return MOCK_DIFF.map(([number, sign, line]) => `<span class="${rowClass[sign]}"><span class="ln">${number}</span><span class="sign">${sign}</span>${codeLine(line, theme)}</span>`).join('')
}

function mock(mode, tokens, look, ref) {
  const scene = backdropScene(look)
  const ground = look.backdrop?.color
  const style = [`color-scheme: ${mode}`, styleTokens(tokens), typeof ground === 'string' && HEX.test(ground) ? `--ground: ${ground}` : '']
    .filter(Boolean)
    .join('; ')
  const sceneImg = scene
    ? `<img class="scene" src="${escapeHtml(sceneSrc('../../../', ref, look, scene))}" alt="${escapeHtml(look.scenes[scene].alt)}">`
    : ''
  const pills = ROLES.map(role => `<span class="pill pill-${role}">${role}</span>`).join('')

  return `<figure class="mock-frame">
  <figcaption>${MODE_LABEL[mode]}</figcaption>
  <section class="mock" data-mode="${mode}" aria-label="${MODE_LABEL[mode]} mode preview" style="${style}">
    ${sceneImg}
    <div class="mock-body">
      <div class="user"><p>The holiday filter drops ranges like <code>12-24..01-02</code>. Can you fix it?</p></div>
      <div class="prose"><p>The range check compares start and end as plain strings, so a range that wraps the year end never matches. I'll split a wrapped range in two and add a test.</p></div>
      <div class="tool"><span class="tool-dot tool-ok"></span><span class="tool-name">Read</span><span class="tool-arg">src/dates.js</span><span class="tool-meta">58 lines</span></div>
      <div class="diff">
        <div class="diff-head"><span class="tool-arg">src/dates.js</span><span class="diff-add">+2</span><span class="diff-del">-1</span></div>
<pre>${diffRows(mode, look)}</pre>
      </div>
      <div class="tool"><span class="tool-dot tool-ok"></span><span class="tool-name">Bash</span><span class="tool-arg">npm test</span><span class="tool-meta tool-pass">24 passed</span></div>
      <div class="prose"><p>Fixed. A wrapped range now matches on both sides of the new year, and this test covers it:</p></div>
${codeBlock(mode, look)}
      <div class="pills" aria-label="Role colors">${pills}</div>
    </div>
    <div class="composer"><span class="composer-text">Reply to Claude</span><span class="send">${arrow}</span></div>
  </section>
</figure>`
}

function describeWhen(when) {
  const parts = []
  if (when.months) parts.push(when.months.map(month => MONTHS[month - 1]).join(', '))
  if (when.weekdays) parts.push(when.weekdays.map(day => WEEKDAYS[day - 1]).join(', '))
  if (when.hours) parts.push(`hours ${when.hours.join(', ')}`)
  if (when.dates) parts.push(when.dates.join(', '))
  return parts.join('; ')
}

function sceneList(entry, look) {
  const ref = entry.ref
  const names = Object.keys(look.scenes)
  if (names.length < 2) {
    return ''
  }
  const figures = names.map(name => {
    const uses = []
    if (look.backdrop?.scene === name) uses.push('default')
    for (const variant of look.variants) {
      if (variant.backdrop?.scene === name) uses.push(describeWhen(variant.when))
    }
    const when = uses.length ? ` <span class="scene-when">${escapeHtml(uses.join('; '))}</span>` : ''
    return `<figure class="scene-item">
  <div class="thumb" style="${thumbStyle(entry)}"><img src="${escapeHtml(sceneSrc('../../../', ref, look, name))}" alt="" loading="lazy"></div>
  <figcaption><strong>${escapeHtml(name)}</strong>${when}<span class="scene-alt">${escapeHtml(look.scenes[name].alt)}</span></figcaption>
</figure>`
  })
  return `<section class="scenes" aria-labelledby="scenes-title"><h2 id="scenes-title">Scenes</h2><div class="scene-grid">${figures.join('')}</div></section>`
}

// preview-light.png and preview-dark.png are drawn from the look's files, so the page never calls
// them screenshots.
const previewMode = name => name.match(/^preview-(light|dark)\.png$/)?.[1]

function windowPreviews(look, names) {
  const modes = ['light', 'dark'].filter(mode => names.includes(`preview-${mode}.png`))
  if (modes.length === 0) {
    return ''
  }
  const figures = modes.map(mode => `<figure>
  <a href="preview-${mode}.png"><img src="preview-${mode}.png" alt="${escapeHtml(`${look.name} in ${mode} mode, drawn: a conversation with a code block over the look's backdrop`)}" width="1800" height="1200" loading="lazy"></a>
  <figcaption>${MODE_LABEL[mode]}</figcaption>
</figure>`)
  // The mod styles messages for its bundled looks alone, by an id with no author.
  const styled = look.author === 'raurfang'
    ? ` The shape of the messages and tool rows comes with the looks mod's own copy, <code>/look ${escapeHtml(look.id)}</code>; a copy installed from this library keeps the app's.`
    : ''
  return `<section class="windows" aria-labelledby="windows-title"><h2 id="windows-title">In a window</h2>
  <p class="note">Drawn from the look's files. Not screenshots of the app.${styled}</p>
  <div class="window-grid">${figures.join('')}</div></section>`
}

function screenshotBlock(look, names) {
  if (names.length === 0) {
    return ''
  }
  const images = names.map(name => `<img src="${escapeHtml(name)}" alt="${escapeHtml(`Screenshot of ${look.name}: ${name}`)}" loading="lazy">`).join('')
  return `<section class="screenshots" aria-label="Screenshots">${images}</section>`
}

function contrastLine(count) {
  if (count === 0) {
    return 'No contrast lines under the bar'
  }
  return `${count} ${count === 1 ? 'pair' : 'pairs'} a few hundredths under the bar, none blocks painting`
}

function lookPage(entry, { look, colors, contrastCount }, screenshots) {
  const ref = entry.ref
  const mocks = entry.modes.map(mode => mock(mode, colors[mode] ?? {}, look, ref)).join('\n')
  const anchorsNote = colors.mode === 'anchors' ? " Colors shown from the look's anchors and roles only." : ''

  return fill(template('look.template.html'), {
    name: entry.name,
    author: entry.author,
    description: entry.description,
    version: entry.version,
    license: entry.license,
    modes: entry.modes.map(mode => MODE_LABEL[mode]).join(' and '),
    install: `/look install ${ref}`,
    zip: `../../../looks/${ref}/${entry.version}.zip`,
    source: `${REPO_URL}/tree/main/looks/${ref}`,
    contrast: contrastLine(contrastCount),
    note: `This is an approximation of the app, not a screenshot.${anchorsNote}`,
    tags: tagList(entry.tags),
    windows: windowPreviews(look, screenshots),
    screenshots: screenshotBlock(look, screenshots.filter(name => !previewMode(name))),
    mocks,
    scenes: sceneList(entry, look),
  })
}

const sentence = text => text.charAt(0).toUpperCase() + text.slice(1)
const withoutArticle = name => sentence(name.replace(/^an? /, ''))

// A sprite of the cast. The sheet's frames stand side by side and CSS steps through them; the script
// swaps the sheet for another mood's. Its address is no custom property: the stylesheet would read
// that from its own folder. `delay` keeps the cast out of step.
function pet(id, prefix, delay) {
  const { frames, fps } = CAST.moods[FIRST_MOOD]
  return `<span class="pet" data-pet="${id}" style="background-image: url('${prefix}${id}-${FIRST_MOOD}.png'); --frames: ${frames}; --seconds: ${(frames / fps).toFixed(3)}s; --delay: -${(delay * 0.37).toFixed(2)}s"></span>`
}

function castCard({ id, name, lookIds }, i, index, looks) {
  const entries = lookIds.map(look => index.looks.find(entry => entry.ref === `raurfang/${look}`)).filter(Boolean)
  if (entries.length === 0) {
    return ''
  }
  const [entry] = entries
  const { look } = looks[entry.ref]
  const scene = backdropScene(look)
  const links = entries.map(({ ref, name: lookName }) => `<a href="../look/${escapeHtml(ref)}/">${escapeHtml(lookName)}</a>`)

  return `<li class="cast-card">
  <div class="thumb" style="${thumbStyle(entry)}">${scene ? `<img src="${escapeHtml(sceneSrc('../', entry.ref, look, scene))}" alt="" loading="lazy">` : ''}${pet(id, '', i)}</div>
  <h3>${escapeHtml(withoutArticle(name))}</h3>
  <p>on ${links.join(' and ')}</p>
</li>`
}

function moodPicker() {
  const chips = MOODS.map(([mood, label, text]) => {
    const { frames, fps } = CAST.moods[mood]
    return `<label class="chip"><input type="radio" name="mood" value="${mood}" data-frames="${frames}" data-seconds="${(frames / fps).toFixed(3)}" data-text="${escapeHtml(text)}"${mood === FIRST_MOOD ? ' checked' : ''}> ${escapeHtml(label)}</label>`
  })
  return `<fieldset class="moods" hidden><legend>What is Claude doing?</legend><div class="chips">${chips.join('')}</div>
    <p class="mood-text" aria-live="polite">${escapeHtml(MOODS.find(([mood]) => mood === FIRST_MOOD)[2])}</p></fieldset>`
}

function sidekickPage(index, looks) {
  // A bundled look that no character is drawn for shows the mushroom, like any look from elsewhere.
  const taken = new Set(CAST.characters.flatMap(character => character.looks))
  const plain = index.looks.filter(({ ref }) => ref.startsWith('raurfang/') && !taken.has(ref.slice('raurfang/'.length)))
  const cast = [
    ...CAST.characters.map(({ id, name, looks: lookIds }) => ({ id, name, lookIds })),
    ...plain.map(({ ref }) => ({ id: 'fly-agaric', name: 'a mushroom', lookIds: [ref.slice('raurfang/'.length)] })),
  ]
  const mushrooms = CAST.mushrooms.map(({ id, name, model }, i) => `<li class="mushroom">
  ${pet(id, '', i)}
  <h3>${escapeHtml(withoutArticle(name))}</h3>
  <p>${escapeHtml(model ?? 'Any other model')}</p>
</li>`)
  const names = plain.map(({ name }) => name)

  return fill(template('sidekick.template.html'), {
    install: `/plugin install sidekick --marketplace ${MODS}`,
    installLooks: `/plugin install looks --marketplace ${MODS}`,
    mods: `https://github.com/${MODS}`,
    version: CAST.version,
    moods: moodPicker(),
    characters: cast.map((who, i) => castCard(who, i, index, looks)).join('\n'),
    mushrooms: mushrooms.join('\n'),
    mushroomNote: `${names.length ? `${names.join(' and ')} and every look` : 'Every look'} without a character of its own ${names.length ? 'show' : 'shows'} a mushroom.`,
  })
}

// The way from the index to the mascot's page.
function sidekickLink() {
  const pets = ['robot', 'cup', 'fox'].map((id, i) => pet(id, 'sidekick/', i))
  return `<a class="sidekick-link" href="sidekick/"><span class="sidekick-pets" aria-hidden="true">${pets.join('')}</span><span><strong>Meet Sidekick</strong>A pixel mascot that changes with the look.</span></a>`
}

// out: the output folder. index: the built index.json. looks: ref -> { look, scenes, colors,
// contrastCount, screenshots } where colors is resolveColors' result and screenshots the source
// paths of the look's screenshots/*.png.
export async function renderSite({ out, index, looks }) {
  cpSync(new URL('assets/', SITE), join(out, 'assets'), { recursive: true })

  const cards = index.looks.map(entry => card(entry, looks[entry.ref].look)).join('\n')
  const generated = index.generated.replace('T', ' ').replace(/:\d\dZ$/, ' UTC')
  writeFileSync(join(out, 'index.html'), fill(template('index.template.html'), {
    count: `${index.looks.length} ${index.looks.length === 1 ? 'look' : 'looks'}`,
    generated,
    repo: REPO_URL,
    filters: filters(index),
    sidekick: sidekickLink(),
    cards,
  }))

  cpSync(new URL('sidekick/', SITE), join(out, 'sidekick'), { recursive: true, filter: path => !path.endsWith('.json') })
  writeFileSync(join(out, 'sidekick', 'index.html'), sidekickPage(index, looks))

  for (const entry of index.looks) {
    const data = looks[entry.ref]
    const folder = join(out, 'look', entry.ref)
    mkdirSync(folder, { recursive: true })
    const names = data.screenshots.map(path => basename(path))
    for (const path of data.screenshots) {
      copyFileSync(path, join(folder, basename(path)))
    }
    writeFileSync(join(folder, 'index.html'), lookPage(entry, data, names))
  }
}
