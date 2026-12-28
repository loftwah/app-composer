# Share feedback: eight candidate prototypes

This is the first proof pack for [every-surface design #1125](https://github.com/loftwah/app-composer/issues/1125) and [comparison integration #1463](https://github.com/loftwah/app-composer/issues/1463). [#1459](https://github.com/loftwah/app-composer/issues/1459) remains the product incident.

## Open the prototype

Open `share-feedback.html` in a browser from an authorised development checkout. It is self-contained and retains the existing public artwork and Composer mark. The top controls switch candidates, simulated account roles and feedback states. URL examples:

- `share-feedback.html?candidate=A&role=guest&state=ready`
- `share-feedback.html?candidate=C&role=admin&state=error`
- `share-feedback.html?candidate=H&role=collaborator&state=expired`

A–H cover gallery reactions, immersive stage, inspector, editorial page, contextual panel, review workbench, expanding collection and sequential lookbook. These are interaction/composition hypotheses, not ranked winners.

## Recorded delivery

[The first-wave surface record](first-wave.md) connects the ten primary surfaces to source and release evidence. The artwork detail has nine rendered designs at both widths and retained [Clef questions, results and capture hashes](share-artwork-review.json). Open [the native comparison](https://composer.loftwah.com/_emdash/admin/plugins/composer-decisions/review?id=share-artwork-design-review) as an administrator or see [the public replay](https://composer.loftwah.com/share/workflow-replay).

## Initial source-only state

- Source contains eight candidate layouts and responsive phone/desktop CSS.
- Inline JavaScript syntax is valid; the prototype has no fetch/XHR/beacon/WebSocket writes.
- The embedded original artwork matches SHA-256 `c6564804dcee3f6cbf7a66c77e09511947234da85c63207d96fcd143e4a7e2db`, from the existing public `composer-workshop-01-manifesto` catalogue item.
- Roles, sign-in and feedback are **simulations** held in this page's memory. They do not authenticate, create owner judgement, persist to the app or establish a working backend journey.
- **No screenshots or visual acceptance have been recorded for this pack.** The local Playwright browser executable is absent. A connected-browser data-URL preview was rejected by the browser URL policy; no alternate surface or bypass was attempted.
- **Clef has not evaluated this pack.** No Cloudflare inference connection or account credentials are exposed in this execution environment. Plugin discovery found no matching Cloudflare integration.
- The current production baseline has not been captured. Do not substitute a reconstructed baseline or fictional PNG.

The source census separately records 119 Composer Astro templates and 21 registered Composer admin pages at its pinned source; it is not a claim that those surfaces were visually reviewed.

## Next executable step

Use the existing authorised development runner to render all eight at identical viewports/tasks/roles and capture the actual current baseline for the same state. Inspect those renders, resolve layout defects and preserve matching source revisions and image hashes. The `brief.json` file is an explicit draft input, not a valid completed screenshot manifest.

Convert the brief into `composer.surface-design/1` with actual captures, then use [the planner and existing Clef evaluator](../../portfolio-surface-design.md#prepare-real-evidence-for-clef). Keep the content assessment before further generation/refinement. This first code-native set is provisional and must be revised if the actual Clef content assessment changes the brief.

Review the strongest candidates and baseline without claiming a globally calibrated score. Implement the selected direction through #1459, then verify its real account/feedback flow and record the actual result and owner response. Do not close the incident as satisfied because these files exist.

## Scope and timing

This is repository-only prototype/tooling work; no live runtime was changed or redeployed. The routine two-minute target was exceeded. The planner's first edit was **2026/11/28 23:26:24 AEDT / 2026/11/28 12:26:24 UTC**. A focused review found a saved-manifest integrity defect and repaired it; final integration also included the eight-variant proof pack, source census and unavailable-renderer investigation. The main integration receipt records the full elapsed time.

The HTML author's conservative first edit was **2026/11/28 23:28:12 AEDT / 2026/11/28 12:28:12 UTC**. Larger eight-design exploration remains separate from ordinary product-release prerequisites. No new global verification gate or paid provider run was added.


## Comparing all nine views together

[Open the artwork](https://composer.loftwah.com/share/artwork/composer-workshop-01-manifesto?project=app-composer) and tab forward from the private note sign-in. Source record comes next, followed by a return to the filtered collection. The original stage stays. The inspector contributed the grouping around feedback. Gallery previews retain their close and focus behaviour.

The [grouped review](share-artwork-review.json) put the immersive stage first on phone until reversing the finalists favoured the baseline. We ran the [same four desktop questions](clef-2.json) over the nine original signed-out WebP previews in Decisions. Each row below comes from a single holistic request.

| Order | Task | Content | Character | Continuity |
| --- | --- | --- | --- | --- |
| Original | C | C | Baseline | C |
| Reversed | H | H | Baseline | H |
| Shuffled | D | C | B | F |

No task choice survived all three orders. C is the artwork inspector. H is the sequential lookbook. The first position won the task twice. This is a comparison of layouts in the original desktop study. It cannot establish owner preference, functional behaviour or a model improvement over the earlier grouped method. The earlier study used separately encoded captures and a different model.

The signed-out page before this change took 18 Tab presses from the private note link just to reach the source disclosure. At 320, 390 and 1440 CSS pixels the direct source link took one after the change. The top return link and existing role checks stay in place.

Each run reported 10,102 input tokens and zero output tokens. Total list value was about USD 0.00727 within the existing free allowance. The account schema still advertised four images when the deployed endpoint accepted all nine. The original four-image planner remains unchanged. Run `node --test tests/share-design-compare.test.mjs` from the repository root to reconstruct and verify the three request hashes from the retained inputs without a provider call.

## Review the original captures

In [Decisions](https://composer.loftwah.com/_emdash/admin/plugins/composer-decisions/review?id=share-artwork-design-review), expand **Clef 2 · Inconclusive across three image orders** and select a question. Preview opens the named design beside the original. You can leave without saving, add context only or choose a design explicitly.

With the existing Decisions grant, call `composer-decisions__read` with `{"id":"share-artwork-design-review"}`. Match each `designComparison.runs[].answers[].id` to the option ID. The image position belongs to that run alone. A missing or unavailable comparison provides no recommendation. Recording feedback requires owner direction and the current brief and response revisions.

Run `node --test tests/share-design-compare.test.mjs` to check the nine image digests, request hashes and all twelve answers locally. This reads the retained evidence without calling the model.
