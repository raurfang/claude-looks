// Types for look-check.js, the look format v1 checker.

export type When = {
  months?: number[]
  weekdays?: number[]
  hours?: number[]
  dates?: string[]
}

export type LookJson = {
  format: 1
  id: string
  author: string
  name: string
  version: string
  description: string
  license: string
  tags: string[]
  palette: object
  scenes: Record<string, { file: string; alt: string }>
  backdrop?: object
  variants: { when: When; backdrop: object }[]
  shader: string | null
}

export type CheckResult = {
  errors: string[]
  warnings: string[]
  // The resolved theme colors from makeColors (its `theme`), or undefined when the palette failed.
  colors: object | undefined
  // How many makeColors contrast lines remain, none of which stops Desktop painting.
  contrastCount: number
}

// Checks a parsed look.json and the scenes it names. Never throws.
// `readScene` gets a scene's `file` (such as "scenes/main.svg") and returns its text, or
// undefined when the file is missing. `options.ref` defaults to `${author}/${id}`.
export function checkLook(
  look: unknown,
  readScene: (file: string) => string | undefined,
  options?: { ref?: string },
): CheckResult

// The backdrop for a moment in local time: the first variant whose `when` matches, else
// `look.backdrop`.
export function pickBackdrop(look: LookJson, now: Date): LookJson['backdrop']

// Shader name to the refs allowed to use it.
export const SHADERS: Record<string, readonly string[]>

export const LIMITS: { scene: 131072; look: 1048576 }

export const TOP_LEVEL_KEYS: readonly string[]
