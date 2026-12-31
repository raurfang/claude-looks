// Gallery script: the index filters (tag, mode, has scene), the moods on Sidekick's page and the
// install copy button.
// Everything else works without it: the HTML holds every card and every command.

const filters = document.querySelector('.filters')

if (filters) {
  const cards = [...document.querySelectorAll('.card')]
  const chips = [...filters.querySelectorAll('[data-tag]')]
  const count = filters.querySelector('.filter-count')
  const empty = document.querySelector('.empty')

  const apply = () => {
    const tags = chips.filter(chip => chip.getAttribute('aria-pressed') === 'true').map(chip => chip.dataset.tag)
    const mode = filters.querySelector('input[name="mode"]:checked')?.value ?? ''
    const scene = filters.querySelector('input[name="scene"]')?.checked ?? false
    let shown = 0

    for (const card of cards) {
      const cardTags = card.dataset.tags.split(' ')
      const match =
        (tags.length === 0 || tags.some(tag => cardTags.includes(tag))) &&
        (mode === '' || card.dataset.modes.split(' ').includes(mode)) &&
        (!scene || card.dataset.hasScene === 'true')
      card.hidden = !match
      shown += match ? 1 : 0
    }
    count.textContent = shown === cards.length ? `${cards.length} looks` : `${shown} of ${cards.length} looks`
    empty.hidden = shown > 0
  }

  for (const chip of chips) {
    chip.addEventListener('click', () => {
      chip.setAttribute('aria-pressed', chip.getAttribute('aria-pressed') === 'true' ? 'false' : 'true')
      apply()
    })
  }
  filters.addEventListener('change', apply)
  document.querySelector('[data-reset]')?.addEventListener('click', () => {
    for (const chip of chips) chip.setAttribute('aria-pressed', 'false')
    filters.querySelector('input[name="mode"][value=""]').checked = true
    filters.querySelector('input[name="scene"]').checked = false
    apply()
  })
  filters.hidden = false
  apply()
}

const moods = document.querySelector('.moods')

if (moods) {
  const text = moods.querySelector('.mood-text')
  const pets = [...document.querySelectorAll('[data-pet]')]
  let wanted

  moods.addEventListener('change', async event => {
    const { value: mood, dataset } = event.target
    wanted = mood
    text.textContent = dataset.text
    // Each sheet loads before its mascot changes, so none blinks away in between.
    await Promise.all(pets.map(async pet => {
      const sheet = new Image()
      sheet.src = `${pet.dataset.pet}-${mood}.png`
      await sheet.decode().catch(() => {})
      if (wanted !== mood) return
      pet.style.backgroundImage = `url('${sheet.src}')`
      pet.style.setProperty('--frames', dataset.frames)
      pet.style.setProperty('--seconds', `${dataset.seconds}s`)
    }))
  })
  // A browser may keep another choice over a reload than the one the page was drawn with.
  moods.querySelector('input[checked]').checked = true
  moods.hidden = false
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // The Clipboard API needs a secure context and permission; fall back to a selection.
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.append(area)
    area.select()
    const done = document.execCommand('copy')
    area.remove()
    return done
  }
}

for (const button of document.querySelectorAll('[data-copy]')) {
  const status = document.querySelector('.copy-status')
  let timer

  button.addEventListener('click', async () => {
    const done = await copyText(button.dataset.copy)
    button.textContent = done ? 'Copied' : 'Select and copy'
    button.dataset.state = done ? 'copied' : 'failed'
    if (status) status.textContent = done ? `Copied ${button.dataset.copy}` : 'Copy failed; select the command and copy it.'
    clearTimeout(timer)
    timer = setTimeout(() => {
      button.textContent = 'Copy'
      delete button.dataset.state
    }, 2000)
  })
  button.hidden = false
}
