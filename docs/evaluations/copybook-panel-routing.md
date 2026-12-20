# Why a panel check failed before Chrome opened

Field report draft for [#1354](https://github.com/loftwah/app-composer/issues/1354) and [#500](https://github.com/loftwah/app-composer/issues/500). This is the engineering trial for [Copybook #1471](https://github.com/loftwah/app-composer/issues/1471).

A developer checking one more page could type `pnpm test:panels -- /extra` and get `TypeError: Invalid URL`. The browser never opened. The same separator works in [the focused test runner](../../scripts/check-fast.mjs).

## The small difference

At [3a6c4a7e](https://github.com/loftwah/app-composer/blob/3a6c4a7e/scripts/check-panel-spacing.cjs#L28), the panel checker took the first argument as the server address. pnpm passed the separator through. The [design guide](../../DESIGN.md#spacing-inside-panels) gave a working example with an explicit origin. The shorter route-only form suggested by the project instructions had no example.

The checker now takes paths on the default server, or an explicit origin followed by paths. Both forms accept the separator. It keeps the selectors and interactions for the standard routes, skips duplicates and refuses a route that changes servers.

With a local server running on the default port, try `pnpm test:panels -- /story /guide`. For port 5000 use `pnpm test:panels http://127.0.0.1:5000 /story /guide`. A failure identifying a specific panel or width now concerns the page itself. Check the rendered phone layout separately.

## Evidence and reuse

On 20 December 2026, the first reproduction failed at line 28. One implementation and one headless Chrome replay against a temporary loopback fixture passed 20 routes at four widths in both themes. The fixture supplied the named selectors and expandable controls. Passing `/extra` twice produced one request. This exercises argument handling and browser traversal. It says nothing about the visual quality of deployed pages.

Recheck the three [regressions](../../tests/panel-targets.test.mjs) with `pnpm check:fast -- tests/panel-targets.test.mjs`. This was a tooling change with no production upload. The first edit and Chrome replay took under a minute on Node 26.14.0 and pnpm 12.25.1. There were no clarification questions or paid tool calls. Model usage and cost were unavailable. One example cannot establish a general speed improvement.

For [#615](https://github.com/loftwah/app-composer/issues/615) and [#426](https://github.com/loftwah/app-composer/issues/426), use this review when a documented command fails before it reaches its intended task. Compare the active project instruction with the detailed example and a neighbouring working command. Reproduce the failure, keep the supported path and add a regression for the smallest correction. Skip the review for unrelated requests such as writing a caption. The next integration step is to run the three tests from main. No global instruction changes are needed.

## Source and decisions

The bounded [#999](https://github.com/loftwah/app-composer/issues/999) intake uses the repository, commit and reference path as one source key. The public page and both plugin copies are the same lead. The [Copybook reference by Heyvhuang](https://github.com/Heyvhuang/copybook-skills/blob/d14da1905e245116d715bc9a4d61118561571887/plugins/copybook/skills/codebase-tips/references/outdated-claude-md-review.md) was read directly at the pinned revision. Original skill text is [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). No pack was installed and no feed or MCP access was needed.

- **01A, adapt.** Keep the comparison between instructions and implementation. Here the old example worked, so the fix belonged in argument handling and the shorter example. Reject a blanket rule that code wins every disagreement. Current owner requirements determine which behaviour to preserve.
- **01B, defer to [#1463](https://github.com/loftwah/app-composer/issues/1463).** This correction changes no product controls. Neither an accepted output revision with a scoped owner correction nor a subsequent design iteration is part of this task. Keep the eight alternatives and human review with that comparison.
- **01C, defer to [#1402](https://github.com/loftwah/app-composer/issues/1402).** The engineering brief contains no approved film segment with matched narration and music permissions. No film was rendered or assessed. A playback check of unrelated material would answer a different question.
