# Top Nine print check

28 December 2026 UTC, signed out on a local build. This records the manual input and print part of [SOCIAL-PLAY-01](https://github.com/loftwah/app-composer/issues/1065). The previous renderer was at Composer `50478a20`. The receipt records the candidate source hashes, fixture digests, timings and SHA-256 of each PNG.

The [old Story](nine-before-story.png) put a reader’s signature close to the reply bar. [The same textbooks now](nine-after-story.png) occupy a square grid with larger signature text inside the central portrait area. The upper 250 and lower 320 pixels are reserved. These margins are a local design choice. Platform controls can vary. At 320px, Edit also obscured linked titles. The editor now reserves separate touch areas and names each item in the [reorder controls](390-PC-games-arrange.png).

Inspect the [Gallery Story](390-PC-games-story.png), [Record sleeve square](1440-Console-games-square.png) and [Night exhibition portrait](390-Video-games-portrait.png). Each example uses lettering. Title and link metadata confer no right to export third-party artwork.

## Repeat locally

Start the Composer development server. Use a Playwright installation with Chromium and WebKit available. The optional second argument names an output directory outside the checkout.

```sh
node tests/top-nine-sets.browser.mjs http://127.0.0.1:4959 /tmp/nine-prints
node tests/top-nine-media.browser.mjs http://127.0.0.1:4959
node tests/top-nine-photos.browser.mjs http://127.0.0.1:4959
node tests/top-nine-saved-revision.browser.mjs http://127.0.0.1:4959 both
```

The test pastes nine titles, edits the heading, enables ranking, swaps slots 1 and 9, undoes that move, adds a fictional handle and changes the style. It downloads the JSON draft, reloads, reopens it and downloads the three-size ZIP. Each of the 93 bundled PNGs matched its corresponding direct download. The PC games case also checks the Story preview, unranked output without a handle, interrupted export after an edit and doubled root text. Separate tests cover approved catalogue art, byte substitution, local photos, cancellation and saved draft recovery.

| Browser | Viewport | Boards | Median paste | Median start to ZIP |
| --- | --- | ---: | ---: | ---: |
| WebKit 27.2 | 390 × 844 | 14 | 82.5 ms | 655.5 ms |
| Chromium 161.0.8219.4 | 1440 × 960 | 14 | 75 ms | 620.5 ms |
| Chromium 161.0.8219.4 | 844 × 390 | 3 | 73 ms | 555 ms |

The 14 cases were PC, console and mixed video games, TV, films, books, programming textbooks, albums, songs, foods, apps, programming languages, free text and a mixed board. Landscape covered PC games, textbooks and free text. Timings begin after loading the editor. These are scripted timings with local fixtures, no live provider search and no paid calls.

Still open are physical phones, human visual and accessibility review, a nontechnical participant, independent competitor comparison, publication, social delivery and recipient remix. The device draft is a single slot. Use one tab at a time or keep independent backups. A sharing ZIP includes printed photos. Use a private backup to carry editable artwork and links.
