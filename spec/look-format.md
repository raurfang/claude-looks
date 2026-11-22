# Look format v1

A look is a theme for the Claude Code `looks` mod: a palette, optional SVG scenes drawn behind the
conversation, and rules for which scene shows when. A look is data only. Installing one never runs
code from it.

The checker, [`checker/look-check.js`](../checker/look-check.js), is the authority on what a valid
look is. [`look.schema.json`](look.schema.json) describes the same shape for editors, but the
checker checks more: scene contents, palette contrast, the shader allowlist and sizes. A look that
passes the schema can still fail the checker.

## Folder layout

```
looks/<author>/<id>/
  look.json
  scenes/<name>.svg        optional, one per scene
  screenshots/<name>.png   optional, gallery only, never downloaded by the mod
```

The folder's `<author>` and `<id>` must equal the `author` and `id` in `look.json`.

## look.json

```json
{
  "format": 1,
  "id": "night-drive",
  "author": "raurfang",
  "name": "Night Drive",
  "version": "1.0.0",
  "description": "A pixel-art synthwave horizon: a striped sun setting behind mountains over a grid.",
  "license": "CC-BY-4.0",
  "tags": ["synthwave", "pixel", "animated"],
  "palette": {
    "roles": { "accent": "#ff4fa3", "danger": "#ff5d3a", "success": "#2fcf98", "warning": "#ffb347", "pro": "#9b6bff" },
    "contrast": "more",
    "light": {
      "gray": { "anchors": { "surface-0": "#f0e4ef", "surface-1": "#f6edf5", "surface-2": "#fbf6fa", "text-primary": "#1d1233", "text-secondary": "#382a52", "text-muted": "#54446e" } },
      "git": { "added": "#1f8a5f", "removed": "#c4362a", "modified": "#8a6400", "merged": "#7a3fc0", "closed": "#b03a3a", "conflicting": "#b05400", "draft": "#5d5577" }
    },
    "dark": {
      "gray": { "anchors": { "surface-0": "#140d2b", "surface-1": "#1a1236", "surface-2": "#1c143b", "surface-3": "#1e163f", "text-primary": "#f6e9ff", "text-secondary": "#d9c6ec", "text-muted": "#ad9cc4" } },
      "git": { "added": "#4fe3b0", "removed": "#ff7a6a", "modified": "#ffc970", "merged": "#c69bff", "closed": "#ff8f8f", "conflicting": "#ffad5c", "draft": "#b3a8c9" }
    }
  },
  "scenes": {
    "drive": { "file": "scenes/drive.svg", "alt": "A striped sun setting behind mountains over a moving grid" }
  },
  "backdrop": { "scene": "drive", "glass": { "blur": 0, "opacity": 0 } },
  "variants": [],
  "shader": null
}
```

Every field is required except `backdrop` and `clock`. Unknown keys are errors. A palette needs more than a
surface and a text color in practice: with too few anchors, the derived muted text can fall under
the contrast Desktop requires, and the checker refuses the look.

### Fields

- `format`: `1`. A mod refuses a format it does not know and says a newer mod is needed.
  Example: `"format": 1`.
- `id`: 1 to 48 of `a-z`, `0-9` and `-`. Example: `"id": "night-drive"`.
- `author`: a handle you pick, 1 to 39 characters: a lowercase letter or digit, then `a-z`, `0-9`,
  `_` or `-`. It does not have to be your GitHub login. The full reference to a look is
  `<author>/<id>`. Example: `"author": "raurfang"`.
- `name`: 1 to 64 characters. The mod also uses it as the palette's label.
  Example: `"name": "Night Drive"`.
- `version`: a semantic version. Raise it when you change the look, so `/look update` picks it up.
  Example: `"version": "1.2.0"`.
- `description`: up to 200 characters. Example: `"description": "A synthwave sun over a grid."`.
- `license`: an SPDX license id for the look's art and colors, with no spaces.
  Example: `"license": "CC-BY-4.0"`.
- `tags`: up to 8 lowercase words (`a-z`, `0-9`, hyphens). Example: `"tags": ["pixel", "seasons"]`.
- `palette`: exactly the input of `makeColors` from `make-colors.js`, minus `label` and `id` (the mod
  fills `label` from `name`). It takes `roles`, `contrast`, `only` (`"light"` or `"dark"` for a
  look made for one mode), `codeTheme`, `light` and `dark`. Example:
  `"palette": { "only": "dark", "roles": { "accent": "#d9722b" }, "dark": { "gray": { "anchors": { "surface-0": "#121829", "text-primary": "#f1ecdf" } } } }`.
- `scenes`: scene name (1 to 32 of `a-z`, `0-9`, `-`) to `{ file, alt }`. `file` is
  `scenes/<name>.svg` inside the look's folder; `alt` describes the scene and is required. Example:
  `"scenes": { "desk": { "file": "scenes/desk.svg", "alt": "A desk with a steaming mug" } }`.
- `backdrop`: what is drawn behind the conversation. Leave it out for the app's own. Otherwise one
  of:
  - a scene, with optional glass: `{ "scene": "desk", "glass": { "blur": 0, "opacity": 0 } }`.
    Glass is how panels frost over the scene: `blur` 0 to 64, `opacity` 0 to 1, `tint` a raw color
    (`#hex`, `rgb()`, `rgba()`, `hsl()`, `hsla()`, never a name), or `"glass": false`;
  - a flat color: `{ "color": "surface-0" }`;
  - a gradient: `{ "gradient": { "stops": ["surface-0", "surface-2"], "angle": 180 } }`, 2 to 16
    stops, each a color or `{ "at": 0.5, "color": "#123456" }` with places running in order,
    `angle` -360 to 360, `shape` `linear` or `radial`;
  - a vector drawing: `{ "vector": { "viewBox": 24, "paths": ["M0 0h24v24H0z"], "color": "border" } }`,
    `viewBox` a number or `[w, h]` from 1 to 256, 1 to 64 paths, each path data of at most 16,384
    characters or `{ "d", "strokeWidth", "color" }` with `strokeWidth` above 0 and at most 64.
    Path data starts with `M` or `m`, holds only path commands and numbers, and no number past
    1,000,000. Give the vector a `color`, or at least one path its own: a path with neither draws
    nothing.

  Gradients and vectors also take `size` (`[w, h]`, each 1 to 256) and `repeat` (true or false).
  A color in a still ground is a raw color, `transparent`, or a design-system color name such as
  `surface-0`, `text-muted` or `fill-accent`. Still grounds take no `glass`.
- `variants`: an ordered list of `{ when, backdrop }`. See below. Example: `"variants": []`.
- `shader`: `null`, or the name of a shader the mod ships and allows for this look. Example:
  `"shader": null`.
- `clock` (optional): absent or `null` for no clock, or the name of a clock the mod ships and
  allows for this look. See [Clocks](#clocks). Example: `"clock": "seven-segment"`.

## Variants

At session start, and whenever a look is applied, the first variant whose `when` matches replaces
`backdrop`. When none matches, `backdrop` stands. Variants change the backdrop only, never the
palette, so status colors keep their meaning all year.

`when` keys are all optional, and every key present must match, in the person's local time:

- `months`: 1 (January) to 12.
- `weekdays`: 1 (Monday) to 7 (Sunday).
- `hours`: 0 to 23.
- `dates`: `"MM-DD"` days or `"MM-DD..MM-DD"` ranges. A range may wrap the year end:
  `"12-20..01-06"` covers December 20 to January 6.

Example, a winter scene by default and one scene per other season:

```json
"backdrop": { "scene": "winter", "glass": { "blur": 0, "opacity": 0 } },
"variants": [
  { "when": { "months": [3, 4, 5] }, "backdrop": { "scene": "spring", "glass": { "blur": 0, "opacity": 0 } } },
  { "when": { "months": [6, 7, 8] }, "backdrop": { "scene": "summer", "glass": { "blur": 0, "opacity": 0 } } },
  { "when": { "months": [9, 10, 11] }, "backdrop": { "scene": "autumn", "glass": { "blur": 0, "opacity": 0 } } }
]
```

## Scenes

A scene is one SVG document, `<svg ...>...</svg>`, of at most 131,072 characters, saved as UTF-8
without a byte-order mark. An XML declaration in front is fine if its encoding is UTF-8 or absent.
The engine draws only pure vector art and refuses a scene that holds anything on its list (from the
engine types, claude-code.d.ts 2.1.326). The checker refuses the same things, so a look that passes
does not paint nothing:

- no `<image>`, `<feImage>`, `<script>` or `<foreignObject>`;
- no `data:` URIs, no `base64`, no `data-*` attributes;
- no `@font-face`, `@import`, `image-set()`, `src()` or `cross-fade()`;
- no `url(...)` except a local `url(#id)`, pointing at a gradient or filter in the same file;
- no DOCTYPE, ENTITY, CDATA section or `<?` processing instruction (`<?xml-stylesheet` included);
- no character reference other than `&amp;`, `&lt;`, `&gt;`, `&quot;` and `&apos;`, and no control
  characters;
- no backslash in a `<style>` block or inside a tag (a backslash in text is fine);
- no element inside `<style>`, and every `<style>` closed;
- every attribute has a quoted or bare value, and no value holds `<` or `>`;
- a comment holds no `<` and no `--`, and is closed.

The checker is stricter than the engine in one place: it refuses the word `href` anywhere,
`xlink:href` and comments included, where the engine allows an `href` to a local `#fragment`.
Draw the shape in place instead of reusing it with `<use>`. The engine reads comment words too, so
a forbidden word inside a comment is refused like one in an attribute.

Animation is allowed (SMIL or CSS `@keyframes`). Under reduced motion the animation is removed, so
the still frame must look finished on its own. An animated scene with no `viewBox` anywhere gets a
warning, because it may not scale to the window. A `viewBox` on a nested `<svg>` counts.

The desktop plays a scene that moves (a SMIL element, or `animation`, `transition` or `@keyframes`
in its CSS) through a backdrop player that takes a shorter list than the engine. One element,
at-rule or CSS function off that list sends the whole scene down the still route, where every
animation is removed: the look paints but stands still, and nothing says why. The checker warns
about this, naming what the player refuses. Common ones are `<switch>`, `<feTile>`, the lighting
filters (`<feDiffuseLighting>`, `<feSpecularLighting>` and their lights), `<animateColor>`, a CSS
function such as `attr()`, an at-rule such as `@font-feature-values`, SMIL on the `style`
attribute, and `prefers-color-scheme` in any form other than `(prefers-color-scheme: dark)` or
`(... light)`. The list was read from Claude.app 6.28899.6 and may grow in later versions, so this
is a warning, not an error.

The whole look, `look.json` plus every scene, must stay under 1 MiB (1,048,576 bytes of UTF-8).

## Palette contrast

The checker runs `makeColors` on the palette. If `makeColors` throws, or any of its lines starts
"Desktop won't paint", the look fails: Desktop would ignore the whole theme. The other contrast
lines are warnings, reported as a count. Pairs a few hundredths under the bar are common and do not
block painting.

## Shaders

A shader paints over a scene on desktop. Its code lives in the mod, so a look can only name one the
mod ships, and the checker allows each shader only for the looks it was made for. In v1 the list
is:

| Shader | Allowed for |
|---|---|
| `candy-paint` | `raurfang/candy-console` (and the bundled `candy-console`) |

`candy-paint` hard-codes Candy Console's geometry, so on another scene its steam would rise from an
empty spot. A shader open to every look may come in a later format version. Until then, use
`"shader": null`.

## Clocks

A clock shows the current local time inside a scene. Like a shader, its code lives in the mod, so a
look names one the mod ships, and the checker allows each clock only for the looks it was made for:

| Clock | Allowed for |
|---|---|
| `seven-segment` | `raurfang/breadboard` (and the bundled `breadboard`) |

With `"clock": "seven-segment"`, the mod replaces the mark `/*clock*/` in the scene with a CSS rule
that lights the segments of the current local time, HH:MM, and redraws it each minute. The scene
draws every segment and styles it unlit; the mod's rule lights the ones the time needs.

- Every scene the `backdrop` or a variant shows must hold the mark `/*clock*/` exactly once, inside
  a `<style>` element. A missing or doubled mark, or one outside `<style>`, is an error.
- Segments are elements with the class `s<position><segment>`: position `0` to `3` for the digits
  H H M M, segment `a` to `g` as on a seven-segment display (`s0a` is the top bar of the first hour
  digit). The checker does not require every class, because the mod lights only those it finds, but
  it warns when a scene has none of `s0a` to `s3g`.

```svg
<style>/*clock*/ .seg { fill: #2a2f2a }</style>
<path class="seg s0a" d="M2 0h8v2H2z"/>
```

## Check a look locally

With Node 26 or newer, from the repo root:

```
npm test
node checker/cli.mjs looks/<author>/<id>
```

The CLI prints `ok <author>/<id> (<n> warnings)`, or `FAIL <author>/<id>` followed by each error,
and exits 1 when any look fails. It reads every file as bytes and refuses a file that is not valid
UTF-8.

## Contribute

1. Fork the repo and add one folder, `looks/<author>/<id>/`, with `look.json` and its scenes.
2. Run the checks above until the CLI prints `ok`.
3. Open a pull request. CI runs the checker over every look the pull request touches.
4. Łukasz reviews each look before merge.

To publish a new version later, change the files, raise `version`, and open another pull request.
