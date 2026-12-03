# Project evidence in a two-file handoff

Four fresh agent sessions answered the same questions for two real App Composer
issues after [#1701][scope-pr] added verification scope to the project map.
The map and issue record replaced three public source files. Both agents
using the two-file handoff recovered the exact production and main revisions,
selected the right receipts and kept unfinished acceptance visible.

| Issue | Handoff | Correct checks | Files opened | Supplied bytes | Seconds between first and last tool timestamps |
| --- | --- | ---: | ---: | ---: | ---: |
| [#1575][pub-test] | Raw public sources | 8/8 | 4 | 79,974 | 9.112 |
| [#1575][pub-test] | Map and issue | 8/8 | 2 | 9,643 | 4.986 |
| [#1596][understanding] | Raw public sources | 8/8 | 4 | 83,021 | 10.507 |
| [#1596][understanding] | Map and issue | 8/8 | 2 | 12,690 | 8.222 |

The map packet saved 70,331 supplied bytes for each issue, a reduction of
87.9% for #1575 and 84.7% for #1596. The raw packet held all 46 captured
release-index comments. These percentages describe those supplied files.
Token use was unavailable. One run per condition and issue gives descriptive
timings. The [prefiltered follow-up](understanding-prefiltered-20261203.md)
compares the map with exact receipts across Composer and Media Studio.

## Why the release stages mattered

Production and `main` both reported [`82f14191`][capture-revision] at capture.
On #1575, the newest related release was also its newest production-verified
receipt. It covered copying the complete fictional Hello handoff through the
public guide. The physical iPhone and remote deployment remained open.
[Hello handoff receipt][hello-release]

On #1596, the newest receipt recorded the deployment of the scope feature with
a signed-in check still open. The earlier verified receipt covered the public
benchmark catalogue displaying five fixture results and six existing FLOW-01
results. Both the map and raw sessions cited both receipts and identified the
signed-in owner replay as outstanding. The map supplied the observed scope and
safe limits while keeping the original receipt permalink.
[Current deployment receipt][scope-release] · [Earlier verified receipt][benchmark-release]

## Reproduce the comparison

The [frozen follow-up evidence](understanding-bounded-handoff-inputs-20261203.json)
pins the public capture at `2026-12-02T20:37:44.337Z`. Command centre ran locally
against the live public build and anonymous GitHub receipt reads. The saved map
is the adapter's projection of the current build and recent receipt history.
Each agent received only its assigned packet, used the same question and model
settings, and completed one case with no subsequent network access. Sessions
reported the first and last local tool timestamps and the files opened.

Score eight items: exact live revision, exact main revision and relationship,
exact newest qualifying receipt and stage, exact newest production-verified
receipt and stage, its observed behaviour and material limit, current issue
state, an executable next action within existing authority, and primary links.
These runs exercised public evidence recovery. Signed-in EmDash, scoped external
MCP and owner comprehension remain open.

Reconstruct the shared raw release index by overlaying `newOrUpdatedComments`
by ID on the [earlier public input archive](understanding-fresh-agent-inputs-20261203.json)
and selecting `releaseCommentIds` in order. Use the supplied `updatedFiles` and
apply `issue1596Overlay` to the earlier #1596 record. Use each issue-specific
record as `issue.json`. Write UTF-8 JSON with two-space indentation and a
terminal newline. `packets` names the files for each condition and records
their exact lengths and SHA-256 values.

[pub-test]: https://github.com/loftwah/app-composer/issues/1575
[understanding]: https://github.com/loftwah/app-composer/issues/1596
[scope-pr]: https://github.com/loftwah/app-composer/pull/1701
[capture-revision]: https://github.com/loftwah/app-composer/commit/82f141910d920eb895600a760033aa3974844678
[hello-release]: https://github.com/loftwah/app-composer/issues/11#issuecomment-7357254227
[scope-release]: https://github.com/loftwah/app-composer/issues/11#issuecomment-7358019438
[benchmark-release]: https://github.com/loftwah/app-composer/issues/11#issuecomment-7357644021
