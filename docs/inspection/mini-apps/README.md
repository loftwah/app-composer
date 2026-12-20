# Mini-app control review · 20 December 2026

A saved card should look the same whichever controls its maker prefers. The browser checks below compare two real downloads after changing **Solid**. They also deny clipboard access so a successful copy toast cannot stand in for a usable result.

## Independent releases

[Catalogue](../../../src/lib/apps.ts) · [Composition lock](../../../composition.lock.json) · [Paired shell review](https://github.com/loftwah/app-composer/issues/2257#issuecomment-7882347874)

The product links open the standalone apps. The review links give the release, supported roles, exact controls, recovery and export checks for each product. Only Here / there and Linkarooie have mounted runtimes. Composer supplies the return path on those mounts. The app owns the title, result and editing controls. Both public shells lead to the protected owner flow. Owner checks used signed-in Chrome, with private records left alone. Tests that changed profile or contribution data used local fixtures.

| Product | Journey | Review |
| --- | --- | --- |
| [Paperwork](https://paperwork.loftwah.com/) | Fill a form, draw and save the PDF. The document stays in this browser. | [#77](https://github.com/loftwah/app-composer-paperwork/issues/77#issuecomment-7883179239) |
| [Launch Kit](https://composer-launch-kit.loftwah.workers.dev/) | The Composer landing page links to the independent editor. Try a crop, compare it and inspect the exported ZIP. | [#68](https://github.com/loftwah/app-composer-launch-kit/issues/68#issuecomment-7883018207) |
| [LDraw](https://ldraw.loftwah.com/) | The entry redirects. Move a linked shape, undo, reopen the editable drawing and inspect the PNG and SVG. | [#32](https://github.com/loftwah/app-composer-ldraw/issues/32#issuecomment-7883059331) |
| [Link Check](https://share.loftwah.com/) | Inspect a public address, resolve a failed check and read the preview. | [#60](https://github.com/loftwah/app-composer-linkcheck/issues/60#issuecomment-7882957732) |
| [Here / there](https://guestbook.loftwah.com/) | Also mounted at [/guestbook/](https://composer.loftwah.com/guestbook/). Preview a postcard and save locally before deciding whether to submit. | [#49](https://github.com/loftwah/app-composer-guestbook/issues/49#issuecomment-7883212468) |
| [Linkarooie](https://showcase.loftwah.com/) | Also mounted at [/showcase/](https://composer.loftwah.com/showcase/). Read featured links and reach the signed-in profile editor. | [#55](https://github.com/loftwah/app-composer-showcase/issues/55#issuecomment-7883210634) |
| [Hello World](https://ready.loftwah.com/) | Change a greeting, opt into remembering the draft and clear it. | [#47](https://github.com/loftwah/app-composer-hello/issues/47#issuecomment-7883115614) |
| [Carry / forward](https://ai.loftwah.com/) | Review and copy selected fictional memories only. | [#49](https://github.com/loftwah/app-composer-state/issues/49#issuecomment-7883223756) |

The reviewed mount pins are `384a1b29` and `cb57f454` respectively. Earlier Linkarooie evidence identifies the preceding pin. Media Studio has its own [product review](https://github.com/loftwah/composer-media-studio/issues/761).

## Hosted activities

[Play](https://composer.loftwah.com/play) lists 21 choices. [Spin](https://spin.loftwah.com/) has its own wheel and best-of replay. The other twenty are fourteen Share experiences, Artwork face-off and five Play workshops. Tech lore and Computer Club also run from Share. Tech Tournament is the bracket. The catalogue has no separate daily-question app. Quiz starters, result links and alternate packs reuse the same controls.

The first fourteen keep the game, answer fields and artwork clear while grouping result actions together. Face-off, Computer Club and the five Play workshops group navigation outside play. Tech lore keeps the choice with the export actions. The original mint background on the two pitch tools made the Solid label hard to read. Restricting it to the game modes kept the choice legible.

[Phone comparison](phone.jpg) · [Desktop comparison](desktop.jpg) · [Result cards](exports.jpg) · [Example download](top-nine.png)

Each comparison pairs the earlier screen on the left with the release on the right, using the same viewport. Colour and focus styling also changed in [#2281](https://github.com/loftwah/app-composer/issues/2281). The Guess the Year question can vary. The card sheet shows exported pixels, including nine fictional track names on the Top Nine card. At 1080 × 1350 the card contains all nine labels and no editing controls.

## Replay results

Anonymous browser runs used Chromium at 320 and 1440 CSS pixels and WebKit at 390. The independent driver also replayed all games and workshop controls at 1366 in Chromium and ran the five workshop journeys at the three standard sizes. The table shows **WebKit / desktop Chromium** byte counts for downloaded cards, plus median browser frame intervals in milliseconds during short scrolls in **default / Solid** order. Each sample uses the ninth of 16 sorted intervals after two warm-up frames. These measurements include browser scheduling and concurrent activity. They are a layout and responsiveness check, with no physical-device or native speech claim.

| Activity | Action | File bytes | 390 px, ms | 1440 px, ms |
| --- | --- | ---: | ---: | ---: |
| [top-nine](https://composer.loftwah.com/share/experiences/top-nine) | Fill nine tiles from a pasted list. | 70137 / 75283 | 15/15 | 17/17 |
| [pick-a-door](https://composer.loftwah.com/share/experiences/pick-a-door) | Pick a door, restart and choose an ending again. | 395668 / 407812 | 15/16 | 17/17 |
| [tech-bingo](https://composer.loftwah.com/share/experiences/tech-bingo) | Untick a tile and complete a row. | 160439 / 179214 | 16/15 | 17/17 |
| [twenty-one-questions](https://composer.loftwah.com/share/experiences/twenty-one-questions) | Finish early, resume, write a private answer and finish. | 96035 / 112469 | 15/16 | 17/17 |
| [this-or-that](https://composer.loftwah.com/share/experiences/this-or-that) | Undo the first choice and complete five pairs. | 99812 / 114965 | 16/15 | 17/17 |
| [developer-type](https://composer.loftwah.com/share/experiences/developer-type) | Go back and finish the eight choices. | 104898 / 127780 | 16/17 | 17/17 |
| [language-type](https://composer.loftwah.com/share/experiences/language-type) | Go back and finish the eight choices. | 117194 / 136620 | 16/15 | 17/17 |
| [tier-list](https://composer.loftwah.com/share/experiences/tier-list) | Load the example and save the grid. | 120583 / 134322 | 15/16 | 17/17 |
| [one-must-go](https://composer.loftwah.com/share/experiences/one-must-go) | Make a choice and move to the next round. | 87757 / 99377 | 15/16 | 17/17 |
| [wrong-answers](https://composer.loftwah.com/share/experiences/wrong-answers) | Clear a draft and write another answer. | 90276 / 105967 | 13/15 | 17/17 |
| [hot-take-factory](https://composer.loftwah.com/share/experiences/hot-take-factory) | Clear the take and rewrite it. | 85842 / 99874 | 15/16 | 17/17 |
| [red-flag-court](https://composer.loftwah.com/share/experiences/red-flag-court) | Change a red verdict to green. | 114064 / 134591 | 15/15 | 17/17 |
| [tech-tournament](https://composer.loftwah.com/share/experiences/tech-tournament) | Undo a pick, then finish the seven-match bracket. | 654565 / 688015 | 14/16 | 17/17 |
| [cursed-choices](https://composer.loftwah.com/share/experiences/cursed-choices) | Clear the choice and play again. | 120731 / 143228 | 15/15 | 17/17 |
| [tech-lore](https://composer.loftwah.com/share/tech-lore) | Empty the question, restore it, edit, recover selected text when copy fails and save the PNG. | 152922 / 202100 | 15/15 | 33/33 |
| [face-off](https://composer.loftwah.com/share/face-off) | Recover a blank invite, inspect both images, undo, finish with ties and download the ballot JSON. | 461 / 461 | 16/15 | 17/33 |
| [computer-club](https://composer.loftwah.com/share/experiences/computer-club) | Finish and replay trivia. Correct a wrong crossword. Solve Fusebox and advance. Recover all three text shares when copy fails. | See below | 15/15 | 33/17 |
| [album](https://composer.loftwah.com/play/album) | Reject invalid audio, credit a local test tone, unpack the sleeve archive and restore it. | See below | 15/16 | 17/17 |
| [guess-year](https://composer.loftwah.com/play/guess-year) | Reveal five answers, copy or recover the link, then reset. | See below | 16/15 | 33/33 |
| [arcade-wars](https://composer.loftwah.com/play/arcade-wars) | Undo, hand over, finish, save the scorecard and correct a duplicate challenge. | See below | 15/15 | 33/33 |
| [million-question](https://composer.loftwah.com/play/million-question) | Allocate a year, switch to money and carry the breakdown forward. | See below | 15/16 | 17/17 |
| [five-minute-startup](https://composer.loftwah.com/play/five-minute-startup) | Reload a draft and use history to return. Export a brief and a preview config, review in Init and export again. | See below | 16/16 | 33/33 |

All fourteen result downloads were 1080 × 1350 PNGs. For each game, within each browser, the SHA-256 digest matched before and after switching to Solid. The same check passed for the edited Tech lore PNG and the Face-off ballot. Every denied copy in the game replay recovered a nonempty manual field. Computer Club and Guess the Year share text or links. The budget game passes a decision to the brief editor.

The 320-pixel Arcade Wars card used 179,878 bytes. The project brief used 410 bytes, its preview config used 1,663 and the edited config used 1,693 on re-export. The album test saved a five-entry ZIP, including the fictional credited WAV excerpt. The exported poster measured 402,918 bytes in WebKit and 576,883 bytes in desktop Chromium. Restoring the archive preserved the sleeve, poster, credit and audio bytes. These file sizes identify this run. The browser encoders can differ.

The eight workshop pages ran together in the table above. Some desktop samples reached 33 ms in that run. Repeating each page separately gave 17 ms in both modes for all eight. No result control moved vertically when toggled on the fourteen Share pages.

The optional album teaser test cancelled one recording and saved the next. Chromium produced a 1,742,165-byte MP4. The initial WebKit run timed out at 22 seconds. With an 85-second test limit in isolation, WebKit saved a 1,942,370-byte MP4. Both exports have 1080 × 1920 H.264 picture and AAC sound. The test used a local tone and made no public upload.

## Reproduce the check

Compare [the previous build](https://github.com/loftwah/app-composer/commit/30f519a2) with [the workshop release](https://github.com/loftwah/app-composer/commit/568988c9). Use the [current lock](../../../composition.lock.json) when validating a downloaded config. The initial replay with the older Linkarooie pin correctly rejected the file. Running the suite with the matching lock verified the import and re-export. [Spin evidence](https://github.com/loftwah/app-composer/issues/2030) covers its [separate change](https://github.com/loftwah/app-composer/commit/d2985531) and follow-up.

Run against a local server with Playwright and its Chromium and WebKit browsers installed. Set `CAPTURE` to a private directory to collect screenshots and the two independent PNGs. The material scripts print one result per activity and width, including SHA-256 digests and the sampled frame intervals. The five Play activities have separate task suites. The album fixture can be a short, local 16-bit PCM test tone.

```sh
base=http://127.0.0.1:4321
for width in 320 390 1440; do
  node tests/share-material.browser.mjs "$base" "$width"
done
node tests/workshop-material.browser.mjs "$base"
node tests/web-years.browser.mjs "$base"
node tests/workshop-play.browser.mjs "$base"
node tests/album.browser.mjs "$base" ./fixture.wav
```

The panel suite also checked all eight changed routes in light and dark themes. The browser replays exercised reduced motion, keyboard operation, disabled storage on the workshops and forced colours in Chromium. The comparison covers web delivery. Device handling, spoken announcements and owner recognition remain separate programme checks under [#2027](https://github.com/loftwah/app-composer/issues/2027).
