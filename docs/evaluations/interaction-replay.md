# Replaying two phone interactions

20 December 2026 · [Original trials and follow-up](https://github.com/loftwah/app-composer/issues/1458) · [December 2 releases](https://github.com/loftwah/app-composer/issues/11#issuecomment-7338862937) · [Pinned MIT references](https://github.com/emilkowalski/skills/tree/64eb3deb9a5fbfa041faf783e0bc3fd635872e9c)

## What survived a second session

The [Share filter](https://composer.loftwah.com/share) had grown from 28 to 215 CSS pixels wide on the original 320 px test. On 20 December the newer layout left 103 px for the selector and clipped the search prompt. At 390 px WebKit gave the native menu only 24 px of height even with a minimum height declared. [Set the height directly](https://github.com/loftwah/app-composer/commit/b04484c5) and keep the project label available to assistive technology at the smallest widths. The selector reached 154 × 44 in Chrome at 320 and 189 × 44 in WebKit at 390. At 1440 the control stayed 309 × 44. No physical phone test.

On [Activity](https://composer.loftwah.com/activity?days=7&surface=composed), the earlier 17 px readout shift made it hard to compare dates. On repeat, wait for focus scrolling to stop and measure the plot against the document. Keyboard traversal exposed seven distinct dates at all three widths. The 390 and 1440 plots held steady. One 320 observation varied by 1.56 px. Investigate that width before inferring any change in frame rate.

## A reusable QA handoff

Append the following paragraph to the [QA brief](../role-packs.md) for a change to these controls. Omit it on unrelated jobs. Keep the brief's stop conditions. Reproducing a finding grants no additional access.

> Open Share at 320 and 390. Check whether a project name fits. Reach Project by its accessible name, choose a different option and check its rendered touch area. Repeat with the desktop layout. In Activity, focus the day range, wait for scrolling to settle, press Home and advance six times. Check dates against the table. Report the selected value and geometry separately. Keep the selection legible without a transition.

This session applied the earlier correction without asking for a new brief. The [owner's Share report](https://github.com/loftwah/app-composer/issues/1459) also calls for reactions while browsing. Keep those controls available when working on search. The report remains open pending owner feedback. That preference applies to Share. It does not establish how a Spin result should move. Use [#446](https://github.com/loftwah/app-composer/issues/446) for project scope and [Decisions](https://composer.loftwah.com/_emdash/admin/plugins/composer-decisions/review) for any later choice. An explicit correction supersedes this portable note.

## Reference decisions

Each row names the product or trial that owns the next use. References stay optional. Removing this note and its link removes the handoff without changing dependencies.

| Reference | Where it helped or when to try again |
| --- | --- |
| emil-design-eng | Activity. Measure the readout before adding effects. |
| animate | Share. Revisit when a change of preview loses the viewer's place. |
| animate-expo | Native team. Defer until a compatible Expo build and test device exist. |
| review-animations | Activity. Rapid input exposed overlapping highlights. |
| improve-animations | Activity. Fix the readout and the competing transitions together. |
| find-animation-opportunities | Activity. Skip entrance motion on a frequently used table. |
| remove-animations | Activity. Keep the selected day visible without waiting for a fade. |
| choreograph | Spin. Try when changing the wheel to result sequence. |
| animation-performance | Activity. Capture a device trace if stutter recurs. No speed claim. |
| animation-vocabulary | Spin. Use when translating a specific motion correction. |
| apple-design | Spin. Focus and emulated cancellation worked. Check touch on hardware. |
| gestures | Spin. Revisit release and re-grab on hardware. Orientation recovery is unresolved. |
| pick-ui-library | Activity. Native table and slider suffice. Revisit if a task outgrows them. |
| prototype | Design studies. Use common data across consequential alternatives, as in the [postcard study](../../benchmarks/design-specialists/README.md). |
| mobile-native | Share. Repeat the narrow and native menu checks above after layout changes. |
| break-ui | Share. Repeat mixed-script, long-identity, missing-image and failed-response cases with the fictional Connections fixture. |
| learn-taste | Share. Carry the dated correction above. Never convert a test result into a personal preference. |
| ask-emil | Design review. Consult the pinned reference when current project guidance leaves a specific question open. |
| ask-sonner | Connections. Retain persistent status. Revisit only if a React workflow needs transient feedback across routes. |
| write-swift | Native tooling. Two isolated Swift 6.2.3 validation and concurrency checks passed in Xcode. Defer product use until a Swift change. |
