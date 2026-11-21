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

Code: MIT. Each look carries its own license in look.json.
