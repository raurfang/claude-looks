# claude-looks

Looks for the `looks` mod for Claude Code. A look is a theme: a palette, optional SVG scenes drawn
behind the conversation, and rules for which scene shows when. Each look is a folder of data
(`look.json` plus `scenes/*.svg`); installing one never runs code from it. The format is described
in [spec/look-format.md](spec/look-format.md).

## Install a look

With the `looks` mod installed, paste the look's command into Claude:

```
/look install <author>/<id>
```

For example `/look install raurfang/night-drive`. The look applies at once.

## Contribute a look

Open a pull request that adds one folder, `looks/<author>/<id>/`, holding `look.json` and any
`scenes/*.svg` it names. CI runs the checker over every look the pull request touches, and Łukasz
reviews each one before merge. Run the same check locally first:

```
npm test
node checker/cli.mjs looks/<author>/<id>
```

## Build the gallery locally

`scripts/build-index.mjs` checks every look and writes the site to `_site/` (gitignored):
`index.json`, each look's files under `looks/<author>/<id>/<version>/`, a zip per look at
`looks/<author>/<id>/<version>.zip`, the gallery pages and `assets/`. One look with a checker
error stops the build, and nothing is written.

```
node scripts/build-index.mjs
python3 -m http.server -d _site 8000
```

Then open http://localhost:8000/. The look pages paint a mock transcript with the look's resolved
colors; it is an approximation of the app, not a screenshot.

A look page also shows `screenshots/preview-light.png` and `preview-dark.png`: the app's window drawn
from the look's files, labelled as drawn. For the `raurfang/*` looks, `tools/preview/build.mjs` in
`claude-mods` draws them; run it after a look, its message style or its code theme changes. They are
not part of a look, so they need no new version.

The page about Sidekick, the mascot, is `sidekick/`. Its sprites and `site/sidekick/cast.json`, which says who
stands on which look, come from the mod: `node tools/preview/sidekick.mjs` in `claude-mods` writes them. Run it
after a change to the mascot's art or to its choice of characters.

The mock's code block and file diff wear the look's `codeTheme`; the diff keeps the look's background and
row tints, as in the app. The colors come from `scripts/code-themes.json`,
which `scripts/build-code-themes.mjs` writes with shiki, the highlighter the app uses. The `claude-*`,
`pierre-*` and `vscode-*` themes are not in shiki, so a look that names one of them, or none, gets
code in the look's own colors.

## Publishing

The site is live at https://raurfang.github.io/claude-looks/, and the looks mod uses it as its
default library (`index.json` at the site root). Every push to `main` publishes it:
`.github/workflows/pages.yml` runs the tests, builds `_site/` and deploys it to GitHub Pages.

The build compares against the live `index.json` and fails when a look's files changed but its
version did not, so bump the version in `look.json` with every change to a look.

The `raurfang/*` looks come from the looks mod in `claude-mods`, which is their source. After
changing one there, copy it here with the mod's sync script, then commit and push:

```
node plugins/looks/scripts/sync-library.mjs
```

Run it from the `claude-mods` checkout. The checker goes the other way: this repo's `checker/` is
the source, and the sync script fails when the mod's vendored copy differs.

Code: MIT. Each look carries its own license in look.json.
