# Maestro and Academy accent comparison

[Open the private Decision](https://composer.loftwah.com/_emdash/admin/plugins/composer-decisions/review?id=maestro-academy-accent). Open a full-size pair in the Decision’s sources to see the existing Maestro Discover and empty Academy screens. The pairs show Oxblood red on the left and Ink blue on the right. Both preserve the layout, wording, approved icon geometry and original project artwork. The Discover heading uses pure white in light mode. The palette stays on the mark, actions, selection and focus. The comparison leaves the production brand and Academy shell in their current states.

Both themes were exercised on 390 and 1440 CSS px at Composer source `fd78e6f376e786e78c0dbe6ca83c97bb97f8d880`. For each option and width, open Search by keyboard, find Maestro Academy, then return through the Academy’s ordinary Maestro link. The opaque reduced-transparency mode rendered without blur. The measured focus edge reached at least 6.97:1, hover text 7.74:1 and pressed text 5.65:1 in the checked states. Control dimensions matched across the two colours. [Structured browser evidence](variant-browser-evidence.json)

[Editable palette roles](palette-roles.json) · [Preview styles](palette-preview.css) · [Browser replay](render-variants.mjs) · [Capture composer](compose-captures.py)

Run from the release Mac with the installed Chromium and ImageMagick.

```sh
capture_dir=$(mktemp -d)
node docs/evidence/maestro-academy-palette/render-variants.mjs "$capture_dir"
python3 -B docs/evidence/maestro-academy-palette/compose-captures.py "$capture_dir"
```

The renderer checks the exact live source before capturing. It applies preview roles inside an isolated browser and uses the existing Maestro mark. The owner review images are 540-pixel crops of those captures. Desktop sheets show light above dark at full captured width. The owner choice and subsequent palette integration live under [#2281](https://github.com/loftwah/app-composer/issues/2281).
