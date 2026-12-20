# What survived the first interface audit

A person copying a section link needs to see that it worked. On Linkarooie
the focus ring cut through the confirmation. The location was correct and
the section reopened, so checking the URL alone would have missed the defect.

These findings use the [interface guide](interface-audit.md), the
[surface inventory](https://github.com/loftwah/app-composer/issues/605),
[journey decisions](https://github.com/loftwah/app-composer/issues/623) and
[portfolio coverage](https://github.com/loftwah/app-composer/issues/1125).
[The project map](https://github.com/loftwah/app-composer/issues/2027)
tracks remaining work. Owners retain their own release and acceptance criteria.

## Copy a section and return

At [Linkarooie](https://showcase.loftwah.com/#featured) and
[its Maestro mount](https://composer.loftwah.com/showcase/#featured),
focus **Copy link to Featured section** and press Enter. On standalone
`29f3b01` the ring extended 6 CSS pixels into the status line at 320 and
390 px, and 2 pixels at 1440. The mount repeated the collision. The shared
cause was an absolutely positioned output in the app's section heading.
[Linkarooie's change](https://github.com/loftwah/app-composer-showcase/commit/8a1fb9a84e12436723d0f7a5ab2d6227279b15e9)
reserves a line in the layout. Repeating the task with that CSS left 2 px
between the ring and the status at each width. The cards stayed still. With
a simulated clipboard denial the input selected the address for manual copy.
Keep the separate section action and
the mount's return navigation. A section link should retain its own host
and path. [Delivery and retest](https://github.com/loftwah/app-composer/issues/2030).

## Browser checks on 20 December 2026

The public Composer build reported `fd622e90`. We checked signed-out pages in Chromium
at 1440 px and WebKit at 390 px. These are browser widths. No one was
asked to endorse a design and no creative work was published in this audit.

| Reader and task | Evidence and decision |
| --- | --- |
| A volunteer opens a site generated through [Init](https://composer.loftwah.com/init/website). | Save and reopen a fictional North Pier Watch brief with a Saturday tide check. Both downloads had SHA-256 prefix `0c5a5a049e39`. The [generator](https://github.com/loftwah/app-composer/blob/d11c3b46/scripts/init-astro-website.mjs) produced 22 files. A local five-page build let fresh readers open the meeting point, go back and find the volunteer description under About. Keep the site name and active Posts link on the article. The local renderer used available Astro 7.5.1 and Satteri 0.5.0. The starter’s separate 7.4.11 and 0.4.9 lockfile was not exercised. |
| A learner follows the [current Academy](https://maestro.loftwah.com/maestro-academy/) and opens the [DevRel article](https://composer.loftwah.com/articles/developer-advocate-2027). | The shell names Maestro Academy and lists no courses. Keep that boundary. On the article the 251-second video played past a 15-second seek on both engines, with one text track. This was muted playback. Historical [build 05f55e42](https://github.com/loftwah/app-composer/issues/2029#issuecomment-7449527864) showed Moss losing the event under global deduplication and recovering it with the scoped key. Retain both tenant labels if the [lesson](https://github.com/loftwah/depot-educator-lab/issues/108) returns. |
| A player wants to keep a [Tech Bingo](https://composer.loftwah.com/share/experiences/tech-bingo) win. | Mark the first row with Enter or touch, save the game, clear marks and open the file. The score went from zero to one line, back to zero, then one again on replacement. Both files matched (`43f7b8904602`). Keep the count alongside the grid and the explicit replacement step. |
| A visitor exports the [Top Nine](https://composer.loftwah.com/top-nine) example. | Both downloaded PNGs decoded at 1080 × 1350. The example shows nine programming language names and the Maestro credit. Keep Edit next to Save in the browser and out of the exported image. No social post or native share-sheet result. |
| A typist pauses [Fastfingaz 0.4.7](https://github.com/loftwah/fastfingaz/issues/10). | The released ZIP (`74975893dc21`) ran on a local, fictional composer fixture in isolated Chrome for Testing 126. Space paused the clock and Enter resumed. The 14-word receipts matched the text-free local records in light and dark modes, including 651 and 657 ms of manual pause respectively. Keep the explicit frozen-clock cue and the separate printed receipt. The live host and Store build are separate checks. |

## Earlier checks on the owning runtimes

These are versioned findings from released products. A newer release needs
its own evidence before inheriting a result.

| Owner, release and task | Decision, recovery and remaining coverage |
| --- | --- |
| An owner returns to [Inbox 9357e9c7](https://github.com/loftwah/app-composer/issues/2028#issuecomment-7451989305) and [Decisions 948bd3a9](https://github.com/loftwah/app-composer/issues/2028#issuecomment-7449575302). | Keep row focus on return and the diagram preview. The text-only choices had hidden the important difference. Undo cleared the draft. A synthetic corrected response and both prior revisions survived reload. The two checks ran separately. A continuous phone-to-desktop handoff and a real owner preference remain outside this evidence. |
| A [Studio editor on fea842db](https://github.com/loftwah/composer-media-studio/issues/761#issuecomment-7451972834) trims two clips. | Keep the limit before selection. The earlier picker offered a 22-second source that Save refused. At 390 px the revised picker offered Trim a copy. A corrected 550–3300 ms cut reopened and the resulting 14.77-second MP4 decoded. Captioned reviewer feedback remains open. |
| A [Prints Desktop 0.6.6](https://github.com/loftwah/prints-desktop/issues/4#issuecomment-7644560653) user compares two originals. | Keep separate pane names and zoom percentages. A 100% cover and 81% fitted poster were distinguishable. Cancelling returned focus to the preview, leaving the selection intact. Retry exported the exact 415,560-byte poster. The native owner retains the focus detail. |
| A [Liferaft 0.3.7](https://github.com/loftwah/liferaft/issues/30#issuecomment-7465114221) operator recovers an invoice. | Keep the changed-source warning and destination. Reindexing the fictional mailbox restored the updated result and the exported 609-byte PDF matched the source. The [public walkthrough](https://liferaft.loftwah.com/#recover-a-copy) still identifies its older 0.3.0 image. [Current native chooser and filter checks](https://github.com/loftwah/liferaft/issues/43) remain open. |
| A [SHOALSHOT player on 3454b131](https://github.com/loftwah/shoalshot/issues/781#issuecomment-7463199656) pauses after a shot. | Keep the coin counter and opaque contrast option. A two-coin miss took the seed-42 dive from 100 to 98. Both treatments resumed the same checkpoint. [The first catch and save retry](https://github.com/loftwah/shoalshot/issues/781#issuecomment-7455922229) retained one Glimmerfin and its note. Physical phone performance remains unmeasured. |
