# Workshop result controls

The controls sit on one surface beside the result. Choose Solid controls to remove the blur. Tier List retained that choice after reload and reset the browser-only board.

| Experience | Replay | Matched phone captures |
| --- | --- | --- |
| [Pick a Door](https://maestro.loftwah.com/share/experiences/pick-a-door) | Choose a door and open a real ending. | [Before](before-pick-a-door-390.png) · [Released](after-pick-a-door-390.png) |
| [Tech Hot-Take Bingo](https://maestro.loftwah.com/share/experiences/tech-bingo) | Mark five cells with Enter and complete one line. | [Before](before-tech-bingo-390.png) · [Released](after-tech-bingo-390.png) |
| [Tier List](https://maestro.loftwah.com/share/experiences/tier-list) | Open the Moss workshop board, add an event-key check and move it with the keyboard-accessible selector. | [Before](before-tier-list-390.png) · [Released](after-tier-list-390.png) |
| [One Must Go](https://maestro.loftwah.com/share/experiences/one-must-go) | Complete a round, then revise the result. | [Before](before-one-must-go-390.png) · [Released](after-one-must-go-390.png) |
| [Wrong Answers Only](https://maestro.loftwah.com/share/experiences/wrong-answers) | Enter an answer, advance and return to the exact text. | [Before](before-wrong-answers-390.png) · [Released](after-wrong-answers-390.png) |
| [Hot Take Factory](https://maestro.loftwah.com/share/experiences/hot-take-factory) | Enter a prompt response, advance and return to the exact text. | [Before](before-hot-take-factory-390.png) · [Released](after-hot-take-factory-390.png) |
| [Red Flag Court](https://maestro.loftwah.com/share/experiences/red-flag-court) | Replace the red verdict with green. | [Before](before-red-flag-court-390.png) · [Released](after-red-flag-court-390.png) |
| [Internet World Cup](https://maestro.loftwah.com/share/experiences/tech-tournament) | Make seven picks, undo the final and pick a different winner. | [Before](before-tech-tournament-390.png) · [Released](after-tech-tournament-390.png) |
| [Cursed Choices](https://maestro.loftwah.com/share/experiences/cursed-choices) | Clear the first consequence and choose the other. | [Before](before-cursed-choices-390.png) · [Released](after-cursed-choices-390.png) |

Each of the 18 downloads at 390 and 1440 CSS px was 1080 × 1350 and byte-identical to its matching baseline download. All nine phone control rows fit without horizontal overflow. Buttons were reachable by keyboard, Solid removed the blur, and reduced motion and forced colours used the opaque fallback. Tier List went from 110 px before the change to [187 px on the initial rollout](first-release-tier-list-390.png) and [128 px in the corrected release](after-tier-list-390.png).

Time from export action to the download event ranged from 21–182 ms before and 20–181 ms after in the same signed-out Chromium replay. [Baseline measurements](before.json) · [Released measurements](after.json)

Baseline source `13b830b944c679b9d053434be4e7f22ae5b37895`. Released source [#2095](https://github.com/loftwah/app-composer/pull/2095) `9fcb515854c98e96909786f2745b7c323e992f40`, Worker `297f9c52-76aa-4816-9b71-5c033f7bf0bc`. The exact fallback baseline is recorded in [#2094](https://github.com/loftwah/app-composer/pull/2094).
