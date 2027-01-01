# Maintaining the source

Author source for review: normal indentation, readable statements and explicit component boundaries. Build tools handle minification. Keep structural cleanup separate from changes to product behaviour, data contracts or storage.

Edit the TypeScript authors listed by the [content](../scripts/content-source.mjs)
and [Creator](../scripts/creator-source.mjs) compilers. Run `pnpm source:write`
to update the distributions. Existing customer projects own their updates.

External documents, persisted snapshots and remote response JSON must be
validated before typed use. Preserve the stack store's actual SQL, actor/CAS
checks and immutable publication identity. Published app-owned resource metadata
is validated and retained; it is not a draft or a claim to own app records/media.
Compiler and boundary tests exercise invalid source, stale output, inherited-key
selectors, corrupt stored documents and unknown acknowledgments. The root lint
and format commands deliberately cover the maintained source slice recorded in
the [engineering baseline](engineering-baseline.md); remaining legacy Node tools
and Get Ready are not represented as fully converted.

## Native mini-app editor

The [editor](../src/plugins/miniapps-admin.tsx) shares [draft state](../src/plugins/miniapps/use-miniapps.ts)
across workspaces so switching apps preserves unsaved edits. Keep that state above
the workspace views. The [server bridge](../src/lib/miniapp-admin.mts) owns permissions.
See [scoped collection authority and recovery](scoped-collection.md).

## Public sharing, theme and launcher assets

Edit `src/browser/page-share.ts` and `src/lib/page-share-url.ts` for public sharing. Astro checks both files. Run `node scripts/stack-share-assets.mjs --write` to emit the browser copies and `node tests/page-share.browser.mjs` to exercise copy, native sharing, cancellation and clipboard refusal. Linkarooie owns its profile adapter and usage beacon. The adapter opts in with `data-share-events` and translates `page-share:success` into its own event. The shared controller reports only the method after success. Install the adapter before refreshing a legacy Linkarooie checkout.

To update only the two sharing modules, check the emitted files first. Use the same checkout paths for each command. Linkarooie receives only the URL helper. This leaves each app’s styles, launcher and artwork untouched.

```sh
node scripts/stack-share-assets.mjs --check
pnpm ui:assets --check --share-only /absolute/guestbook /absolute/showcase
pnpm ui:assets --write --share-only /absolute/guestbook /absolute/showcase
pnpm ui:assets --check --share-only /absolute/guestbook /absolute/showcase
```

The sharing, theme and launcher styles live in `public/brand/`. The launcher controller is authored as strict TypeScript in `src/browser/launcher.ts`; `node scripts/launcher-assets.mjs --write` type-checks and emits its readable `public/brand/launcher.js` distribution. `--check` type-checks and rejects stale generated output. Compilation emits in memory and creates no temporary project. Each independent app commits and deploys its own copy. There is no cross-origin asset fetch, Composer runtime dependency, package publication or automatic update.

Inspect existing copies with explicit checkout paths:

```sh
pnpm ui:assets --check /absolute/app-checkout /absolute/another-app-checkout
```

After reviewing the source change, copy the shared interaction files and the reviewed versioned assets into selected checkouts:

```sh
pnpm ui:assets --write /absolute/app-checkout /absolute/another-app-checkout
```

Check is read-only and exits nonzero for different bytes. Write preflights every selected app and changes only different named files. It refuses unknown packages and linked destination files/directories. It preserves unrelated branding, configuration and content. Inspect existing edits and review each resulting Git diff before committing; this explicit write command replaces local edits in the selected interaction files. A repeated write leaves matching files untouched. Updates still use each app's own review/release process and exact composition pins.

The same explicit operation distributes `space-latin-20261018.woff2`, all five `apps/*-small-20261018.webp` identities, the existing Launch Kit icon, the app-owned Paperwork SVG, the existing Media Studio discovery thumbnail, the source-bound LDraw typographic discovery tile and `composer-icon-20261022b-96.png`. Their exact reviewed SHA-256 identities are pinned in the maintainer. Run `pnpm ui:assets --source-only` to verify the launcher, source hashes and ImgBot exclusions without selecting an app. Missing versioned files use the source bytes. Hello, Carry / forward, Here / there and Linkarooie keep their reviewed image optimisations. Each exception requires the exact package, path and digest. Any other change to versioned bytes stops the operation before it writes to any checkout. Every parent directory must already exist and be unlinked. New font/pixel content requires a new filename, source hash and consumer update. The command has no default app paths and never touches owner image settings. Link Check retains its app-owned font location under `public/`; the other apps use `public/brand/`. Active CSS/preload/launcher references remain reviewed app-owned source.

Edit the shared layout in `public/brand/launcher.css`. Maestro and new
content sites load `maestro-palette.css`. The ten independent apps use the
same layout with the orange roles in `scripts/public-ui-assets.mjs`.
Several apps also use these roles for controls outside the menu. The asset
command puts their colours directly in `launcher.css` and leaves the
Maestro palette file out of the copy.

For a layout change, check the selected apps and review the differences
before writing. Run the same check after writing.

```sh
pnpm ui:assets --check --launcher-style-only /absolute/app-checkout
pnpm ui:assets --write --launcher-style-only /absolute/app-checkout
```

Use `--check --launcher-only` to include the controller, font and artwork.
Keep each shell’s local Space font face and load the controller as a classic
deferred script. Renderer-only automation pages have no launcher.

For a controller update that keeps the installed shell and app artwork, use
the narrower runtime scope. It checks the TypeScript output and distributes
only `public/brand/maestro-ink.svg` and `public/brand/launcher.js`. Check the
reported paths before writing. Run the same check afterward and exercise
the launcher in each app, including a shortcut opened in a new tab.

```sh
pnpm ui:assets --check --launcher-runtime-only /absolute/app-checkout
pnpm ui:assets --write --launcher-runtime-only /absolute/app-checkout
```

### Launcher markup and maintenance contract

Composer maintains the controller. Ten independent apps commit their own
copies under `public/brand`. They are Here / there (Guestbook), Linkarooie
(Showcase), Hello World, Ready Example, Carry / forward (State), Link Check,
Launch Kit, Paperwork, LDraw and Dock Drop. LDraw also keeps its native
editor and includes the launcher mark in its offline cache. Check it again
after clearing the HTTP cache.

Guestbook and Showcase resolve the files under their existing mount prefixes.
Verify both standalone releases and the exact pins at `/guestbook/` and
`/showcase/`. New content projects capture the controller and its sources
when generated. Media Studio maintains its own pinned copy.

The markup consists of `[data-open-apps]` (a button with `aria-haspopup="dialog"`), `dialog#app-navigation` with a labelled heading, a first `[data-close-apps]` button with `autofocus`, a labelled `input[type=search]`, `[role=status]`, and `ul > li[data-destination] > a` destinations. Optional images and `span > small` supply aligned artwork and descriptions. Each shell supplies `data-composer-home` on the dialog: Composer uses `/`, and an independent app selects the Composer instance it links to. The shared controller builds the same local branded header, Composer home link, All apps footer, app ordering, task descriptions and studio shortcuts. The logo is resolved beside that shell’s local launcher script, including mounted prefixes. The controller fills gaps in Apps from its registry and keeps those rows out of Studio shortcuts. A shell can retain its own destinations with `data-local-launcher-group="apps"` or `data-local-launcher-group="studio"`; Composer uses these for its Media Studio and Woodhouse Share entries. Original authored app destinations retain their mount prefixes; Launch Kit, Paperwork and LDraw open their standalone editors directly. Studio links resolve against the selected Composer home. Mark known current-app links with `aria-current="page"`; otherwise exact same-origin paths are detected. Missing images keep their alignment space; text-only tasks use the full row. Destinations, app access boundaries, theme storage, galleries and owner settings remain local.

Touch/click opening focuses Close without opening the keyboard. Cmd/Ctrl+K opens and focuses search, and focuses search if already open. Arrow keys, Home/End and Enter navigate the visible results; typing after arrow selection returns to search. Search matches all case/accent-normalised terms and the reviewed task aliases. IME confirmation does not activate a result. Escape closes even a nonempty search; native dialog focus and modal isolation remain in place. The fixed body lock restores page position and focus; only destination rows scroll. Geometry uses visual viewport size and offsets, safe-area padding, orientation and keyboard resize. Inputs have a computed default floor of 16px, while user zoom/text sizing remains available. This contract does not establish physical-device IME or iOS zoom acceptance.

Run `node scripts/launcher-assets.mjs --write` after editing the TypeScript.
Check each selected checkout, review the diff and run its own checks and build.
The maintainer rejects stale generated code. On the released page, select All
if the menu opens in Apps. Open Shape your content in a new tab. In the
original tab, check that Apps regains focus, the dialog closes and the page
scrolls. Reopen the menu and press Escape. Repeat on both mounted routes
after promotion.

### Launcher interaction recipe

Use this recipe when a design, prototype or agent handoff needs the Apps menu.
It reuses one maintained behaviour controller; presentation stays local to the
shell. It is not a component platform, and it adds no app operation, permission,
record or model call.

| Part | Location |
| --- | --- |
| Behaviour source | `src/browser/launcher.ts` |
| Shipped distribution | `public/brand/launcher.js`, emitted by `node scripts/launcher-assets.mjs --write` and loaded as a classic deferred script |
| Base presentation | `public/brand/launcher.css` |
| Composer markup | `src/components/AppLauncher.astro` |
| Signed-in recents selection | `src/lib/launcher-recents.ts` |
| Session-derived recents endpoint | `src/pages/api/launcher/recents.ts` |
| Runnable study | `/launcher`, authored at `src/pages/launcher.astro` |
| Contract check | `node scripts/launcher-assets.mjs --check` and `node --test tests/launcher-destinations.test.mjs tests/launcher-recents.test.mjs` |
| Focused behaviour checks | `node --test tests/launcher-destinations.test.mjs tests/launcher-recents.test.mjs` |

The rendering contract is the markup contract above. A shell may change row
density, spacing, artwork and section copy in its own CSS. It must not add a
second search, focus trap, shortcut listener or dialog controller. The
controller binds `#app-navigation` and the first `[data-open-apps]` in the
document, so mount one launcher per page. Composer's `/launcher` study omits the
shell launcher for that reason and mounts `AppLauncher` once in its study panel.
A shell may retain its own destinations with `data-local-launcher-group="apps"`
(kept under Apps), `"local"` (a visible "This app" group) or `"studio"`/`"more"`
(advanced, collapsed and searchable).

The controller is also the one destination registry. Composer's shell does not
author a second list; `src/lib/apps.ts` remains the public app library and the
registry names the catalogue id it mirrors so the focused test can reconcile
both. Every destination carries a readable task name, a plain-language outcome,
an audience (`public` or `invitation`) and one of five groups. Anonymous first
views show the three task groups (`Make something`, `Continue exploring`,
`Use a tool`), then the remaining apps and a collapsed `More shortcuts` group.
Invitation-only routes are omitted entirely for anonymous visitors and marked
`Invitation required.` or `Owner access required.` for signed-in accounts. A
route that is not working is removed, not rendered as a fake disabled row. The controller's `scoreText`
ranks a name match above an alias above descriptive copy, and search flattens
the menu into one ranked result list.

Signed-in recents are read from `GET /api/launcher/recents`, which reads the
resolved EmDash session and the account's current workspace membership. It
accepts no query parameter, returns no drafts, configuration or provider data,
and sets `Cache-Control: no-store`. The launcher shows one eligible Composer
project, its real state (`Draft` or `Published`, update date), a `Continue
editing` or `Finish this project` link to the exact native editor, an optional
immutable published page and an `All projects` return path. An empty or failed
read says so and still links to the projects list; it never invents progress.
Independent apps do not call this endpoint and default to the public audience.
A real owner session, workspace membership and tenant boundary remain live
checks; the browser contract helper mocks only the response shape.

Inputs, state and actions:

- The search field is the only text input. It filters visible rows and reports a
  live count or a no-results message.
- State is open/closed, visible rows, the active row, the expanded advanced
  group, the saved page position and the body lock. None of the project state is
  saved to storage or sent anywhere; the recents request is a same-origin,
  read-only `GET`.
- Actions are ordinary destination links. Activation navigates and search only
  filters; neither publishes, approves, persists, spends or grants access.
- App data, owner configuration, theme choice and authorisation remain outside
  this recipe. A destination's own sign-in and permissions still apply.

Focus and keyboard ownership:

- The native `<dialog>` owns modal isolation and the top layer.
- The controller owns initial focus, Escape, arrows, Home, End, Enter, Tab
  wrapping, type-after-arrow, the Cmd/Ctrl+K shortcut, focus return and page
  position restoration.
- Cmd/Ctrl+K is not taken from a form field, editor, another open dialog or a
  handler that already consumed the key. Inside the launcher it still focuses
  search.
- The shell owns the trigger's label, the marked current page and the
  destinations. It does not duplicate any of the controller's listeners.
- Presentation CSS must keep a visible focus outline and must not hide or resize
  the focusable controls below their usable size.

Empty and unavailable states:

- No matches keeps the menu open, states the result and hides the list rather
  than showing stale rows.
- A missing image keeps its alignment space and is hidden; the row remains
  usable.
- A destination that is not currently available should be omitted. Do not render
  a fake disabled row or imply access.
- A stale project row is skipped by the server selector; an unavailable recents
  response keeps the rest of the menu usable and links to the projects list.
- Without JavaScript the launcher is an enhancement: ordinary navigation and
  `/apps` remain the fallback. The study states this on the page.

The study is deterministic: it uses the maintained catalogue and ordinary public
routes, reads no owner data, calls no model and stores nothing. Run the normal
local server (`pnpm dev`) and open `/launcher`; the page offers the shipped
presentation and a compact study presentation. Only row density, artwork size and
the description clamp change; search, labels, keys, focus, Escape, body lock and
page-position restoration still come from the same controller.

Worked refinement, 14 November 2026:

1. Started from the shipped `AppLauncher`, `launcher.css` and one deferred
   `launcher.js`; the study did not copy the controller or author a second dialog.
2. The first compact pass reduced rows and artwork and clamped every description
   to one line. At 390px that truncated 5 of the 32 descriptions, so the
   refinement kept one line on wide screens and allowed two at 520px and below.
   All 32 fit at two lines, with rows between 58 and 70px; at 1440px every
   description fits one line. At 1440×900 the same 600×700 dialog showed seven
   complete destination rows in compact, against five in the shipped
   presentation.
3. The refined study keeps the close and footer 44px controls, a search field
   above 44px and the shipped focus outline. Browser checks at 1440×900 and
   390×844 exercised search, no results, arrow/Home/End movement, typing after an
   arrow, Enter, Escape with a query, focus return and the same scroll offset
   after close in both presentations. This is browser evidence only;
   physical-device IME, iOS zoom and screen-reader acceptance remain open and are
   not implied.

UI SDK decision: defer adoption. The maintained controller and its single
classic-deferred distribution already provide the proven behaviour without an
adapter, bundle or runtime dependency, and the study is a presentation change,
not a component migration. Adopting the beta UI SDK would need an exact version,
a compatible adapter, a measured benefit and a rollback path; none is justified
by this slice. Revisit that decision if a custom interaction grows beyond this
controller or needs cross-framework composition.

### Official native-behaviour check (on demand)

Before changing a maintained native UI component, a worker may optionally read
the guide below; it is guidance, not a gate. The launcher already follows native
semantics (`showModal()`, named dialog, `autofocus`, `::backdrop`, no
`role="dialog"`/`aria-modal`/focus trap). Keep the coords-based light dismiss
and the deliberate keydown Escape handler (search inputs can consume Escape)
unless a concrete defect proves otherwise; follow the guide's current
compatibility notes, not a fixed browser assumption.

```text
Read https://github.com/GoogleChrome/modern-web-guidance/blob/64a6d708f5a43f2cd3fde5d4d7db3905ba1bdf65/skills/modern-web-guidance/guides/ui-components/dialog.md as a plain GET (no install; `modern-web-guidance retrieve "dialog"` only if the CLI is already installed). Check native semantics, accessible name, initial focus, dismissal and current compatibility notes. Preserve the working controller, its search/Escape behaviour and its fallbacks unless a concrete defect proves a change is needed; if nothing applies, make no runtime edit and say why.
```

### Readable comparison table on narrow screens (on demand)

`/learn#compose` keeps one table for the three build approaches
(`.approach-compare` around `.approach-table` in `src/pages/learn.astro`). At
320px the 28% label column measured 87px against 185px, so option names wrapped
into rows 301–372px tall. The same table now stacks each existing approach label
above its own description inside a component-local CSS container query; the
desktop table, copy and navigation are unchanged, and there is no scroll wrapper
or script.

The table keeps real table, row and column-header semantics in Chromium, WebKit
and Firefox. Changing `display` on table parts drops the implicit table
semantics in Chromium and Firefox, so the existing `table`/`thead`/`tbody`/`tr`/
`th`/`td` markup carries the matching explicit roles (`table`, `rowgroup`, `row`,
`columnheader`, `rowheader`, `cell`) and names itself from its caption. The
column headers stay in the accessibility tree rather than being hidden.

[Container size queries are Baseline Widely Available](https://web-platform-dx.github.io/web-features-explorer/features/container-queries/)
as of August 2025. The stacked layout lives inside the `@container` block,
so older browsers retain the existing table layout.

Optional guide route, pinned to the reviewed release with telemetry disabled:

```sh
DISABLE_TELEMETRY=1 npx -y modern-web-guidance@1.0.1 search 'readable responsive table'
DISABLE_TELEMETRY=1 npx -y modern-web-guidance@1.0.1 retrieve responsive-table
```

Equivalent change prompt for a similar squashed comparison table:

```text
On this page's comparison table, stack each existing label above its description in narrow space with a component-local CSS container query. Keep the desktop table, all copy and navigation, and real table, row and column-header semantics for assistive technology in Chromium, WebKit and Firefox. Add no scroll wrapper, script, filler or extra copy, and check the phone and desktop result.
```

App-specific navigation/header branding, theme storage keys and bootstrap scripts remain separate. New content-site projects are also independent launcher consumers. Their finite copier captures the checked controller source, emission script/config, local distribution/styles, Space font/OFL, Composer return identity and all eight mini-app thumbnails in `composer-project.json`. Their header uses absolute external app destinations and an explicit Composer home. The same controller supplies the task list and keyboard behaviour; no Composer runtime asset fetch is introduced. `pnpm check:types` in each generated project verifies its own checked launcher and output. Existing owner projects are never silently updated.

## Check local performance files

Use `pnpm ui:assets --check --performance-only` with absolute paths to the
Guestbook, Hello, Link Check, Ready Example, Linkarooie and Carry / forward
checkouts. This read-only check compares each app’s `page-performance.mjs`,
Web Vitals bundle, licence and [review record](../public/brand/page-performance-PROVENANCE.txt)
with Composer. Edit [the controller](../src/browser/page-performance.ts) and run
`pnpm source:write` and `pnpm source:check`. After reviewing the differences,
use `pnpm ui:assets --write --performance-only` with the same paths to update
only the controller. Vendor differences stop the update before any copy changes.
Each app keeps its own CSS and release process.

The strict check uses the pinned `web-vitals` development dependency for types.
The emitted controller loads the reviewed local bundle only when a reader
requests measurements and the browser supports at least one of them. Run
`node tests/page-performance.browser.mjs` with Chromium and WebKit installed
to check both paths.

The existing `--source-only` gate checks the three vendor records against
reviewed SHA-256 values. The [npm 6.2.3 release](https://registry.npmjs.org/web-vitals/6.2.3)
lists the tarball integrity as
`sha512-Dmy+vdO1UPMqXiAtZSNayhl4f794Bxfd94W4HIj2HlYtczEQfEOon969memlcpcHrTuOKLa5baFjX7WbgmOq+A==`.
The retained Apache-2.0 licence matches `package/LICENSE`. Run
`node --test tests/page-performance.test.mjs` to restore the final source-map
comment in memory and match the original `package/dist/web-vitals.js` digest.
For a new version, review the package, licence and local measurement behaviour
together before changing the pins.

## Verification

Run `pnpm check:types` while editing and inspect the affected sharing and interface surfaces. The former presentation-focused tests were retired.

`check:fast` runs the complete type/generated-source, lint and format gates and
then only the named tests; it is an iteration command, not the release gate.

For editor changes, exercise app switching, unsaved inputs, refresh/conflict recovery and explicit saves with fictional fixtures. Check the protected live editor after release using an existing authorized administrator session. Source cleanup does not justify mutating owner content. Existing production deployment checks remain the release boundary.

The new-project copier is authored in `lib/content-model/project.mts`; the existing content-source command emits/checks its readable JavaScript and declarations. Narrow declarations describe the existing tested filesystem helpers; they do not convert or widen those helpers. Shared launcher source/script/config copies retain the source repository formatting so their bytes and provenance stay exact; this narrow Prettier exception is listed in the generated project.

## Composition workbench views

The fictional `/demo` transport keeps records and local presentation revisions
separate. `src/vendor/workbench/` contains exact MIT copies of the browser-safe
Guestbook photo and Linkarooie card view adapters, owned and used by those apps.
`sources.json` records each independent source revision, path and SHA-256. The
normal dev/types/build gates reject a pin or digest mismatch. After independently
reviewing, releasing and promoting those source commits, run:

```sh
node scripts/workbench-source.mjs --write /absolute/reviewed-guestbook-checkout /absolute/reviewed-showcase-checkout
```

Both clean source checkouts must match the selected composition pins. This copies
only the reviewed pure adapters; it never imports records, credentials, settings
or remote execution authority. Composer owns the tactile layout and sandbox
transport. App eligibility/content/destination decisions stay with their source.

### Composer palette propagation (`composer.palette/1`)

The independent apps’ local `launcher.css` carries the versioned `--composer-*` colour
contract from #214: canonical identity/action `#fc5b05`, dark action ink
`#17181b`, hover `#ff7a33`, pressed `#e85404`, text `#fc5b05` (dark) /
`#c74400` (light), text hover `#ff7a33` / `#a63a00`, and focus `#fc5b05` / `#c74400`.
Light focus uses the approved darker variant because canonical orange drops
below 3:1 on elevated ivory/violet surfaces.
The three Composer-default shells (Here / there, Hello and Link Check) alias
their defaults to those roles. Primary fills never reuse the light text accent.
Linkarooie retains its lime/purple creator overrides; Carry retains violet
actions/surfaces. Composer return links and launcher chrome use Composer roles.
Postcard canvas artwork and immutable app/social artwork are independent assets,
not UI token consumers. Owner configuration and stored themes are not migrated.

The #237 regression occurred because #214 copied the launcher while native
styles retained hardcoded peach defaults; matching launcher bytes alone was
insufficient. The former palette tests asserted both the
local contract and applicable native role aliases, including identity exceptions.
Composer and new content sites use the Maestro palette. The content generator
copies `maestro-palette.css` beside `launcher.css` so its relative import
resolves without a request to the original site. Run every app's check/build and verify
the exact independent releases before promoting composition pins.

## Public inspection report URLs

Link Check's public inspection form accepts public HTTPS sites through its own
URL, DNS and Workers public-egress boundary. Composer's `src/lib/public-inspection-url.mjs`
is an independent maintained copy of its pure URL syntax policy; the comment pins
the reviewed Link Check source. This copy makes no network request or DNS claim.
The report importer keeps its existing bounded, untrusted-data projection and
places the URL inside the serialized report in the agent prompt.

Review and copy this helper deliberately when changing the URL policy. Each
repository retains its own tests, commit and guarded deployment. Run
`node --test tests/inspection-report.test.mjs` for the consumer; an imported report
does not grant credentials, permission, network access or platform acceptance.
