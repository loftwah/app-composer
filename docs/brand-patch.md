# Try a larger workspace label in a private prototype

**ADAPT.** Keep the editable JSON return from Brand Studio. A one-file patch is useful when a designer wants a before and after view and a reviewable diff. For a name and text size alone, edit the existing return directly. Both routes produced the same source and rendered file. There is no reason to add a design service to Maestro for this change.

## Run the handoff

1. Use a checkout matching the saved preview build, with project dependencies and Node 26.14.0. Generate build identity with `node scripts/identity.mjs`. This example accepts only the default Maestro appearance on Workspace home. Use an isolated preview if the project's current appearance differs. Keep the original settings.
2. In Brand Studio, export the saved appearance and copy a Workspace home preview request. Save just its empty `returnTemplate` object as `request.json` in a private directory alongside `composer-admin-brand.json`. Leave the rest of the brief in the original project. The request must have been remembered by the browser.
3. Run the first command below for the manual route. The second command takes an optional reviewed copy of [OpenDesign’s patch-edit implementation](https://github.com/nexu-io/open-design/blob/07258801b9e4ae80553816bb1606af7aa9a63dff/apps/daemon/src/plugins/atoms/patch-edit.ts). It checks the exact source digest before running anything. An unavailable or different file stops the command. Omit that argument for a manual return.

```sh
node scripts/brand-patch.mjs "$PRIVATE/composer-admin-brand.json" "$PRIVATE/request.json"
node scripts/brand-patch.mjs "$PRIVATE/composer-admin-brand.json" "$PRIVATE/request.json" "$PATCH_EDIT"
```

4. Open `before.html` and `after.html` from the printed directory. Expand **Review the appearance** with a tap or Enter. Look for Maestro Studio above the larger copy. The footer should still say Maestro. Read `reading.diff`. The editable source is `return.json`. Further edits require a fresh review in Brand Studio. The two HTML snapshots stay as generated.
5. In the **same browser**, review the returned JSON against the saved preview. Brand Studio checks the live revision and remembered request. The offline files alone cannot confirm either. Save a private draft only after checking the two changes. If a save response disappears, reload the saved version and compare the settings and revision before doing anything else. A stale return needs a new request.

The temporary directory belongs to this run. Keep a private copy if needed. The HTML uses the approved Maestro mark from this checkout, system type and a native disclosure. Keep the mark with its project. No remote fonts, embedded scripts, login, uploads or publish operation.

## What crossed the boundary

The [plugin manifest](https://github.com/nexu-io/open-design/blob/07258801b9e4ae80553816bb1606af7aa9a63dff/plugins/_official/atoms/patch-edit/open-design.json) declares patch-edit 0.1.0 under MIT. The [source repository](https://github.com/nexu-io/open-design/tree/07258801b9e4ae80553816bb1606af7aa9a63dff) uses Apache-2.0. No plugin text or runner ships with Composer. The local command calls just the reviewed function with a fixed diff, empty environment and file permissions scoped to a fresh directory. The full OpenDesign application, CLI and daemon were unavailable here.

| Source | What survived |
| --- | --- |
| Existing Brand Studio return base | Account, app, environment, origin, build, revision, screen and viewport. The same base keys the local mapping and the saved return. |
| Approved default identity | Name changes to Maestro Studio. Large text compiles to 18 px through the existing CSS compiler. Mark, palette, spacing, footer, skin and pressure stay intact. |
| One low-risk leaf edit | One planned file, one diff, one step receipt when the runner executes. The manual route records its own transport and makes no plugin claim. |
| Design context | Omits private brief, live content and navigation. No custom marks, prompt injection, broad filesystem access, permission changes or production publishing. |

`mapping.json` records the source, identity, asset, skill, manifest and runner digests. `result.json` identifies the output source and HTML, route, runtime and elapsed generation time. Only the existing Brand Studio operation owns a save.

## Reproduce the trial

```sh
node --test tests/admin-brand-skin.test.mjs
BRAND_PATCH_ATOM="$PATCH_EDIT" node --test tests/admin-brand-skin.test.mjs
node tests/brand-patch.browser.mjs "$PRINTED_FOLDER"
```

The second run prints both prototype directories. For a separate Playwright installation set PLAYWRIGHT_MODULE to its absolute module path. The test uses the real Brand Studio handler and migration with isolated SQLite storage and a fictional preview account. No production account or live D1 write was involved.

On 20 December 2026 the preview used build `4e422257096da1bdf525ad16e304a50e71523d09`, default identity revision 1, Workspace home, Phone. Reopening revision 2 after discarding the save response reproduced the HTML exactly. Replaying revision 1 failed and the two saved versions remained. A wrong account, unapproved mark and stale build also failed. Chromium at 320 and 1440 and WebKit at 390 opened and closed the disclosure on both versions with no horizontal overflow or network request.

One local run took 8.02 ms for manual generation and 65.18 ms including the OpenDesign process. The existing return validator alone took 0.07 ms and produces no standalone preview. Both paths require one review and one private save. The patch route adds source review and one local command. These are machine timings, excluding human editing and review. User preference is unknown. No inference or hosted calls, no incremental provider spend. Subscription and labour costs were unavailable.
