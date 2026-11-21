// The swatch strip for a look, per mode: surface-0, text-primary, then the five roles.

export const ROLES = ['accent', 'danger', 'success', 'warning', 'pro']

// The gray stop makeColors places each anchor at when the look leaves it out (ANCHOR_STOPS in
// make-colors.js).
const ANCHOR_STOPS = {
  light: { 'surface-0': 20, 'text-primary': 900 },
  dark: { 'surface-0': 900, 'text-primary': 50 },
}

export function modesOf(look) {
  const only = look?.palette?.only
  return only === 'light' || only === 'dark' ? [only] : ['light', 'dark']
}

// A role is a hex string or { seed, stops, fillShade }; only a seed names one color.
const seedOf = role => (typeof role === 'string' ? role : typeof role?.seed === 'string' ? role.seed : undefined)

// `colors` is the checker's `colors` (makeColors' theme). Colors the look states win, in the
// order makeColors applies them (a mode's own role seed, then the top-level role); the theme's
// inputs fill what it leaves out, so a look that passed the checker always gets seven per mode.
export function swatchesFor(look, colors) {
  const palette = look?.palette ?? {}
  const swatches = {}

  for (const mode of modesOf(look)) {
    const anchors = palette[mode]?.gray?.anchors ?? {}
    const inputs = colors?.inputs?.[mode] ?? {}
    const anchor = name => anchors[name] ?? inputs[`gray-${ANCHOR_STOPS[mode][name]}`]
    const role = name => seedOf(palette[mode]?.roles?.[name]) ?? seedOf(palette.roles?.[name]) ?? inputs[`role-${name}-fill`]

    swatches[mode] = [anchor('surface-0'), anchor('text-primary'), ...ROLES.map(role)]
      .filter(value => typeof value === 'string')
      .map(value => value.toLowerCase())
  }
  return swatches
}
