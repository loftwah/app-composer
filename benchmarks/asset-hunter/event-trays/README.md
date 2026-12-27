# Does Moss get a turn?

[Four deliveries](https://maestro.loftwah.com/articles/depot-agent-feedback-loop#four-deliveries) arrive in order. Fern gets A twice, then B. Moss gets A. If you throw out every A after the first, you lose a delivery that belongs to Moss.

These fictional inputs reuse [Event trays v1](https://maestro.loftwah.com/diagrams/event-trays/recipe.json). The [editable diagram](https://maestro.loftwah.com/ldraw?scene=linkarooie-trays-v1) separates the two owners before asking which deliveries count. The recipe credits the OpenCode reference for the visual idea. No media from that reference is included.

## Two sites, one path

Import [routes.csv](routes.csv) in [Migration Map](https://composer.loftwah.com/migration-map/). The old site map and its replacement disagree about Fern’s /a page. Both rows block export. Moss also has an /a page, on a different host.

For this exercise the first Fern address is correct. Select the second row, exclude it and record the reason. Download the plan, reopen it and export the moves. Both /a addresses should survive. The CSV contains three exact moves. No rules are activated. Dropping a row by path alone would have lost Moss’s page.

Run `node benchmarks/asset-hunter/event-trays/check.mjs` in Composer with Playwright available. The test loads the deployed editor, goes offline, checks the blocked export and verifies the exact three moves after reopening.

## Two barges, one label

Open [Dock Drop in Init](https://maestro.loftwah.com/init/dock-drop). Try [the freight route](freight.json) and [the ice route](ice.json). Change the cargo label, undo it, then save your own copy. Load it again in [the standalone game](https://composer-dock-drop.loftwah.workers.dev/).

The freight route gives you time to line up the edges. The ice route changes the timing. These are playable variations on the two owners in the diagram. Landing a load tests the game controls. It cannot tell you whether a delivery service counted the right events.

[Play both routes and repeat the browser check](dock.md). The replay writes to a temporary directory by default.
