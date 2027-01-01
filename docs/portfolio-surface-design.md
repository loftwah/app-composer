# Portfolio surface design

Owner direction: **2026/11/28 Australia/Melbourne (AEDT, UTC+11) / 2026/11/28 UTC**.

Every view and everything an owner or user can see or touch across App Composer and the portfolio is in scope. The delivery programme is [#1125](https://github.com/loftwah/app-composer/issues/1125); [#1463](https://github.com/loftwah/app-composer/issues/1463) owns the missing eight-candidate comparison integration. Existing [surface inventory #605](https://github.com/loftwah/app-composer/issues/605#issuecomment-6969416736), [purpose/journey worklist #623](https://github.com/loftwah/app-composer/issues/623#issuecomment-6969442045) and [portfolio ownership #600](https://github.com/loftwah/app-composer/issues/600) remain authoritative.

## Intended result

For every actual surface, explain why it exists, who uses it, what belongs in it and why, what owns it, and whether it should be kept, improved, combined, moved or retired. Use Clef to assess evidence-backed content alternatives. Generate eight materially different designs, compare their actual renders with Clef, implement the best supported direction through the owning project and retain actual results and feedback.

A justified decision to retain an existing view can be a good result. A picture, a model preference, an implemented release and owner satisfaction are separate facts. This is an ongoing delivery programme; it is not a new prerequisite for every unrelated product fix.

## Coverage and ownership

The [source census](design-evidence/surface-design-pilot/source-census.json) is a versioned seed, not an exhaustive live audit. At source `bfe978f03b10185349577f4c30060800c224fd0b`, it records 119 Astro page templates, 21 Composer admin page registrations, two additional app panels, 19 candidate project repositories and four historical dispositions. Dynamic route instances, native EmDash pages, components, states, standalone apps and native desktop experiences still require inspection. The earlier #605 census had 90 templates; the older imported portfolio snapshot omits Prints Desktop.

Current project coverage includes App Composer and its Share/admin/tools, Media Studio, Prints Desktop, Paperwork, Launch Kit, LDraw, Link Check, Here / there, Linkarooie, Hello World, Carry / forward, Bubbles, Fighter, SHOALSHOT, Protocol 11, MAX, LoftwahFM, Foilbury and Liferaft. Source/catalogue membership is not a fresh claim about live health.

Woodhouse remains historical; Pirates is paused; Plans With You and Asset Hunter are retired in the existing records. Their visible surfaces and disposition remain explicit. Do not silently relaunch a frozen product or remove data based on a model judgement.

Inventory all relevant:

- Pages, native windows, workspaces, editors, gameplay, onboarding and administration.
- Navigation, menus, tabs, panels, dialogs, forms, tables, charts, media players, cards, tooltips and material controls.
- Role and sign-in differences, empty/loading/error/denied/success/recovery/offline states.
- Desktop, phone and applicable native-platform treatments.
- Embeds, downloads, share previews, outputs and the transitions between views.

Each surface record needs a stable ID, source revision, real route/native entry point, parent and consumers, user/role/job, entry/exit, purpose, product/repository/component/data owner, implementation owner, data or capability source, current evidence, disposition/reason and status. Unknown or inaccessible records stay visible. Distinguish enumerated, explained, rendered, evaluated, selected, implemented, live-verified and owner-feedback coverage.

## Explain before generating

A reasoning agent writes a brief from the actual code, screenshots, tasks, user reports and retained preferences. It explains what can be in the view, what should be there, why the view exists, which real action it supports, what owns the data/implementation, where responsibilities overlap and what is unsupported.

Give Clef bounded questions with the same evidence. Ask whether a distinct user job is justified, what content is essential, what belongs elsewhere, what could combine, and what needs more evidence. Keep `insufficient evidence` available. Lack of usage or an empty dataset is not proof that a recovery, security or accessibility surface is obsolete. Recommendations to retire a view must identify affected routes, links, workflows and data before any implementation.

Retain the source, content alternatives, questions, model/version, result, uncertainty and the reasoning agent's explanation. Clef's probabilities are model judgements. They are not measured user success or permission to remove a capability.

## Eight alternatives and a separate baseline

Eight alternatives must represent different information hierarchy, layout, interaction, composition or character. Eight colour swaps are one premise. Use the same factual content, supported functionality, actual artwork, task and constraints across alternatives. Preserve accepted product identity and owner preferences.

Each candidate includes its required responsive/platform treatment and material states. Shared components can reuse their eight alternatives with explicit mappings and fit checks in every consuming view. This avoids duplicating identical generation work while preserving complete coverage.

Use existing Stitch projects/exports when useful and available, implementation-native HTML/component prototypes where appropriate, and image generation for original raster artwork when that is the design need. Preserve editable originals, prompts, references, methods, rendered captures, rejected work and costs. Stitch quota is not a reason to stop all useful design work or create duplicate accounts.

Judge neighbouring views together. A locally attractive design that breaks navigation, loses context or makes the product feel inconsistent is not a successful selection.

The [previous design review](design-evidence/20261128/README.md) records the material failure to avoid: better action findability came with less artwork and character, and the owner considered the overall result a regression. Task clarity and creative quality both need evidence. Follow [visual direction](visual-direction.md#portfolio-design-bar) and preserve each game's or application's own identity.

## Prepare real evidence for Clef

The no-dependency planner reuses the existing evaluator rather than introducing a new service:

```sh
node scripts/prepare-surface-design-review.mjs prepare manifest.json output/design-review
node scripts/prepare-surface-design-review.mjs verify manifest.json output/design-review/plan.json
```

The input schema is `composer.surface-design/1`:

```json
{
  "schema": "composer.surface-design/1",
  "id": "share-artwork-feedback",
  "project": "App Composer Share",
  "purpose": "Inspect artwork and leave a reaction without losing browsing context.",
  "revision": "exact-source-revision",
  "identity": "Use the existing Composer identity and preserve artwork prominence.",
  "contentExplanation": "Artwork, identity, immediate reaction and optional detail support the task.",
  "owner": {
    "repository": "loftwah/app-composer",
    "component": "src/components/ShareArtworkDetail.astro"
  },
  "evidence": ["Public-safe source or issue reference"],
  "contentAlternatives": ["Explain alternative content arrangements"],
  "states": [{
    "id": "guest-phone",
    "role": "guest",
    "task": "Find how to react to the current artwork.",
    "description": "Signed out, with contextual sign-in visible.",
    "width": 390,
    "height": 844
  }],
  "baseline": {
    "id": "current",
    "concept": "Existing view",
    "revision": "exact-baseline-revision",
    "images": {
      "guest-phone": {
        "path": "captures/current-guest-phone.png",
        "sha256": "actual-64-character-sha256"
      }
    }
  },
  "candidates": [{
    "id": "a",
    "concept": "Describe a materially different layout hypothesis",
    "revision": "exact-candidate-revision",
    "images": {
      "guest-phone": {
        "path": "captures/a-guest-phone.png",
        "sha256": "actual-64-character-sha256"
      }
    }
  }]
}
```

The example is schematic. Supply **exactly eight** candidates, a separate actual baseline, and an actual PNG/hash for every declared state in every candidate. Image dimensions must match the recorded viewport. Do not use fictional fixtures or a reconstructed design as a production baseline.

The planner checks PNG structure, chunk integrity, dimensions, size and exact supplied hashes. It requires distinct candidate concepts and image files; those checks do not prove creative diversity. It writes only a new output directory and preserves existing runs.

Outputs:

| File | Purpose |
| --- | --- |
| `plan.json` | Input revision/hash, capture hashes and neutral option-to-candidate mapping |
| `methods.json` | Text-only purpose and content questions |
| `<state-id>/visual.json` | Three image groups: baseline + 3, baseline + 3, baseline + 2 |

`verify` rechecks the source, captures, receipt integrity and generated method/visual manifests. It detects edited mappings or reordered image inputs; it does not certify a future provider response.

[Clef-flash's current official input contract](https://developers.cloudflare.com/workers-ai/models/clef-flash/) permits at most four embedded images per request, with documented size limits. The planner enforces four images, 4 MiB per image, 16 megapixels per image and 8 MiB combined decoded bytes. Keep screenshots readable. Do not compress eight full pages into an unreadable collage to bypass the limit.

On an already authorised runner with the existing Cloudflare credentials, use the current evaluator:

```sh
node --env-file=.env scripts/evaluate-decision-research.mjs --methods output/design-review/methods.json
node --env-file=.env scripts/evaluate-decision-research.mjs --visual output/design-review/guest-phone/visual.json
```

Use the runtime's established secret injection if it does not use `.env`; never copy credentials into source or issue evidence. Each state uses its own directory, preserving the existing evaluator's output filenames. Record actual calls/tokens/cost and failures under the current budget. Preparation itself performs **zero provider calls**.

The preparation CLI writes bounded review inputs. Run the existing evaluator with those inputs and retain its output beside the capture revisions. The [first-wave evidence](design-evidence/surface-design-pilot/first-wave.md) links both to the native artwork review and released attempt.

## Interpret the results and implement

Keep criterion-level task clarity, content sufficiency, character/artwork, continuity and feasible implementation separate. Use neutral IDs, the same inputs/viewports and a repeated baseline. Examine close finalists together, reversing order where that can resolve bias; preserve ties, disagreement and `none improves baseline`. Results from separate batches do not establish a globally calibrated ranking.

Keep all eight originals inspectable alongside any shortlist. Native Decisions supports a registered versioned capture for the baseline and each alternative in a nine-option review. The screenshot references resolve through the administrator image route.

A screenshot cannot prove authentication, keyboard access, persistence, focus return or recovery. Implement the selected direction in the owning codebase, exercise the affected journey and compare the actual result with the mockup. Record adaptations explicitly.

Link surface → brief/content assessment → candidates → Clef results → decision → issue/PR → deployed or packaged result → owner response. Use existing Decisions, Inbox, Share evidence and MCP, preserving permissions and revision checks. Private project information and owner feedback stay private. A positive reaction need not create an issue; actionable dissatisfaction can become or continue an owner incident.

## First proof: Share artwork and feedback

[#1459](https://github.com/loftwah/app-composer/issues/1459) owns the immediate problem: account state and feedback are not obvious while browsing. The [eight-variant prototype](design-evidence/surface-design-pilot/share-feedback.html) explores the same artwork and existing up/down/note capabilities across:

| Candidate | Hypothesis |
| --- | --- |
| A | Gallery and detail use a consistent visible reaction strip |
| B | An immersive artwork stage keeps immediate feedback in a compact dock |
| C | A large artwork view and studio inspector separate inspection from action |
| D | An editorial layout explains the project and places feedback near the title |
| E | A contextual panel preserves the collection behind the selected item |
| F | A workbench supports rapid review with a thumbnail rail |
| G | An expanded item keeps the viewer in the collection |
| H | A sequential lookbook provides a clear review rhythm |

The HTML is a prototype. Its role and save states are simulated and make no account or feedback writes. It is not a ninth production baseline, a selected winner, a Clef result or a production fix. Preserve these labels in any capture.

Prove a real baseline and the same state/content before inference. Actual implementation must show identity accurately, make reaction/note accessible, preserve gallery context, save/reopen/change permitted test feedback and handle the relevant failure states. Keep #1459 open until the owner explicitly reports satisfaction.

## Delivery and upkeep

At most two implementation units are active. Routine work retains the **120-second first-edit-to-verified-destination target**, with proportionate checks and a recorded cause/next step on overrun. Larger design exploration has its own scope and budget; it does not inflate every routine release.

Repository-only tooling/documentation finishes on main with focused checks; do not redeploy unchanged runtime code. Product changes require the owning project's real deployed/packaged proof. Do not describe an unrun model assessment, a generated mockup or an issue update as a completed redesign.

Add new or changed surfaces to the existing inventory and maintenance process. Track coverage, useful improvements, regressions, retained preferences and actual usage. Use existing entitlements and bounded batches; do not assume the owner's unrelated training budget authorises this programme's spending.


### Refresh layout coverage

Run `node scripts/layout-census.mjs > /tmp/composer-layout.json` from a clean checkout. Compare the Astro paths and creator panel registrations with the historical seed. The report also lists other plugin registrations, app owners, mounts, HTML files and generated templates. Resolve an empty list of entry candidates with a reviewed public record or an authorised fixture. Check redirects and count the destination once. Keep inaccessible states visible in the review.

For a new Astro site, generate and build the starter, then start its local preview. From the Composer checkout, run `node scripts/check-generated-layout.mjs http://127.0.0.1:4321` with the actual preview port. This checks a long filename, Enter and Back on the generated home and first post. It adds text only in the browser. Follow with a visual check of the title, article, navigation and any chosen widget. Doubled text and a narrow CSS viewport exercise reflow separately from browser zoom.

### Check independent app actions

For [#2022](https://github.com/loftwah/app-composer/issues/2022), run `node scripts/layout-census.mjs --independent-actions > /tmp/composer-actions.json` with Playwright, Chromium and WebKit installed. Use `COMPOSER_REPOS` for the directory containing the sibling repositories if they sit elsewhere. The default census stays offline.

The `independentActions` rows join Project Map owners to the historical project IDs. A missing parent means the app was absent from that seed. Each visit starts signed out and blocks writes. Check the release and mount separately. A null source list means the matching commit could not be read locally. Repeat an unstable visit after the release settles.

Use the route, width and state to find the control again. The node index follows document order within the control selector. Roles use a digest of the accessible name and an occurrence number. No field values are saved. Candidate file locations match literal IDs or labels. Review the owning handler, including delegated events and generated controls, before interpreting a match. Repeated controls across views and shared launchers describe the same underlying actions.

Only the launcher check activates controls here. It checks keyboard or touch opening, focus, empty and matching searches, clearing and Escape. Other actions start untested. Use `node tests/independent-handoffs.browser.mjs` with the sibling Launch Kit built for public download, import, proof and search checks. Use `node tests/init-pair.integration.mjs --card-order` for invited and public postcard submission, owner review, visitor reads, card order and withdrawal on disposable storage. Keep conditional states, native controls and unavailable roles open until a separate replay reads back the outcome.

Run `node tests/independent-handoffs.browser.mjs carry-forward` separately with the released test helpers in `../app-composer-state` or set `CARRY_FORWARD_ROOT` to that checkout. This checks fictional records, consent, discarding a proposal and changes from another tab. Leave `CAPTURE_CARRY` unset and keep records, passphrases and downloaded files out of the receipt.

### Check contrast and recovery

Run `node scripts/layout-census.mjs --materials` for the [#2028](https://github.com/loftwah/app-composer/issues/2028) inspection list. Join each row to the source, plugin route or app ID in the same report. The list includes direct Astro imports, native plugin components, generated pages and HTML entry points. A suggested state can be unavailable for a particular role. Record why and keep the row open until the intended role has been checked. A source count cannot tell you how many people can complete a task.

| Task | Replay and scope |
| --- | --- |
| Find an app with the keyboard | Run `node tests/header-material.browser.mjs https://composer.loftwah.com`. It checks the shared header over white, black and striped backgrounds, then opens the menu, clears a failed search, finds Spin and returns focus. Forced colours use system controls, with pixel sampling limited to the wordmark. |
| Read the credit while zooming | Run `node tests/share-focus-material.browser.mjs https://composer.loftwah.com`. Open the Spin artwork, check both control bars, zoom, close and return to the original button. Only browsers that report support for the transparency preference and have no request for a solid surface get the translucent bars. |
| Correct a private comparison | In a disposable, signed-in local EmDash fixture, run `node tests/material-decision.browser.mjs "$FIXTURE_ROOT" --fictional-write`. This **writes two fictional responses**. It checks Undo, save, correction and reload at 390 px. The registered read route behind `composer-decisions__read` must return both revisions. An external agent session requires its own authorised check. |

The shared header uses the current theme’s surface as its fallback. The filter sits on a backing layer so the phone menu keeps its viewport position. Share owns its focus controls. Keep the image and attribution intact. EmDash controls use the native admin preference. Check remixes, embedded HTML and independently released apps at their own entry points.

[Asset Hunter recipes](https://github.com/loftwah/app-composer/issues/2024#issuecomment-8113586294) have separate product receipts. Follow a reference through the host product, compare an editable copy with the original, and reopen the result. Keep the original source, licence, time and credit visible. Preserve the [retired catalogue](portfolio/capability-ownership.md) separately.

For a worked example, start with [reference intake](https://github.com/loftwah/app-composer/issues/1777#issuecomment-7449303447) and [search recovery](https://github.com/loftwah/app-composer/issues/1777#issuecomment-7452331588). Open [Four deliveries, two trays](https://composer.loftwah.com/demo/examples/event-trays). Compare the same arrivals grouped by tenant and by time. The [recipe](https://composer.loftwah.com/diagrams/event-trays/recipe.json) credits OpenCode and records the reference rights. Check the distinction in [Academy](https://maestro.loftwah.com/depot-academy/linkarooie#ci). Then follow [Two sites, one path](../benchmarks/asset-hunter/event-trays/README.md) and reopen the edited copy. Both hosts must keep their own /a. The automated map check covers the conflict and recovery step only.
