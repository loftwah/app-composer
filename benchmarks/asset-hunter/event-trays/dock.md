# Whose load is A?

Fern has landed A. Moss has a load called A too. Which part of the label tells you where this one belongs?

[Play the freight run](https://composer-dock-drop.loftwah.workers.dev/#%7B%22version%22%3A1%2C%22app%22%3A%22dock-drop%22%2C%22settings%22%3A%7B%22title%22%3A%22Moss%20%C2%B7%20Load%20A%22%2C%22intro%22%3A%22Fern%20landed%20A.%20Now%20land%20Moss%E2%80%99s%20A%20on%20its%20own%20barge.%20Drop%20when%20the%20edges%20line%20up.%22%2C%22theme%22%3A%22sunset%22%2C%22layout%22%3A%22freight%22%2C%22pace%22%3A%22steady%22%2C%22rescue%22%3A%22three%22%2C%22sound%22%3A%22silent%22%2C%22score%22%3A%22points%22%2C%22credit%22%3A%22Maestro%20%C2%B7%20event-trays%20v1%22%7D%7D) · [Play the ice run](https://composer-dock-drop.loftwah.workers.dev/#%7B%22version%22%3A1%2C%22app%22%3A%22dock-drop%22%2C%22settings%22%3A%7B%22title%22%3A%22Moss%20%C2%B7%20Load%20A%22%2C%22intro%22%3A%22Fern%20landed%20A.%20Now%20land%20Moss%E2%80%99s%20A%20on%20its%20own%20barge.%20Drop%20when%20the%20edges%20line%20up.%22%2C%22theme%22%3A%22polar%22%2C%22layout%22%3A%22ice%22%2C%22pace%22%3A%22rush%22%2C%22rescue%22%3A%22two%22%2C%22sound%22%3A%22silent%22%2C%22score%22%3A%22points%22%2C%22credit%22%3A%22Maestro%20%C2%B7%20event-trays%20v1%22%7D%7D) · [Event trays v1](https://maestro.loftwah.com/diagrams/event-trays/recipe.json) · [Compare the two drawings](https://maestro.loftwah.com/demo/examples/event-trays)

## Teach the handoff

Show the overlapping delivery IDs in the drawing. In Dock Drop, read the name on the order before you start. Let the cargo cross the harbour and drop it when the edges meet. Save the result card. Cover the name and leave only A visible. Can anyone still tell which delivery earned the points?

Choose **freight** for the lesson. The first crossing takes 1.5 seconds, giving the reader more time to line up the drop. The ice crossing takes 1.04 seconds and gives some width back after two consecutive perfect landings. Its dark sky makes the credit easier to read. The game scores landings only. The diagram and lesson explain how duplicate events are handled.

The original brief and fictional names come from Maestro’s Event trays recipe. The OpenCode post it cites was a technique reference. All scenery and result cards are drawn by [Dock Drop’s existing renderer](https://github.com/loftwah/app-composer-dock-drop/blob/1264ce5ea8d32f41f07d98c2e246115c65ab93f3/public/art.js). No outside artwork or audio was used. Both routes are silent. The illustration on each poster is fixed. The printed result is the score from the played round.

## Make another order

Download [freight.json](freight.json) or [ice.json](ice.json). [Open the remix editor](https://maestro.loftwah.com/init/dock-drop) and choose **Open a saved route**. Change Moss’s load to B and update the instructions to match. Save the route and play it in a new tab. On the [independent game](https://composer-dock-drop.loftwah.workers.dev/), **Remix** → **Load file** lets another player reopen the saved settings.

## Repeat the check

From an installed [Dock Drop checkout](https://github.com/loftwah/app-composer-dock-drop/tree/1264ce5ea8d32f41f07d98c2e246115c65ab93f3) with Playwright 1.65.1 and Chromium available, run the following with the script beside this file.

```sh
DOCK_PROOF_DIR="$(mktemp -d)" node /path/to/replay.mjs
```

The optional positional arguments pin the expected Maestro and Dock Drop commits in that order. This replay used [Maestro bd29823d](https://github.com/loftwah/app-composer/commit/bd29823d3eb9e92f43cc3377e1afe7bd0ffa5e31) and [Dock Drop 1264ce5e](https://github.com/loftwah/app-composer-dock-drop/commit/1264ce5ea8d32f41f07d98c2e246115c65ab93f3). It reads both identities before and after the run. The approved reproduction prompt in Init has its own historical source pin. This check uses the published game.


Chromium 159.0.8154.6 used 390 × 844 touch emulation and 1366 × 830 desktop. Both treatments reached two loads, one perfect landing and 35 points at both widths. The matching 1200 × 630 PNGs were byte-identical across widths for each treatment. Both editors refused a broken route and kept the current fields. The run also exercised undo, a changed title, reset, pause and resume. Fixed browser clock steps controlled the timing of the drops. This measures repeatability and does not establish player preference.
