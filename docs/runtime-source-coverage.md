# Runtime source and command coverage

## Strict coverage on 1 January 2027

At [d8f9e114](https://github.com/loftwah/app-composer/tree/d8f9e114fd9ae4bd037187fec20bf2bed172faa8), the compiler caught all 905 deliberate assignment errors across 903 distinct files. Two files appeared in two configurations. The 1,072 inputs included 169 outside the direct checks. The earlier breakdown below accounts for 41 generated implementations, nine site sources checked after assembly and one reviewed dependency. That leaves 118 files to check or explain. Both direct Worker imports highlighted in the earlier scan now have strict checks.

Run `node scripts/source-coverage.mjs --probe .` in a prepared checkout. The [Node configuration](../tsconfig.node-js.json) checks the project checker separately from the 114 files in the [runtime configuration](../tsconfig.runtime-js.json). Both run during `pnpm source:check`. Run `node --test tests/runtime-js.test.mjs tests/project-quality.test.mjs` to repeat the compiler and receipt tests.

The [project checker](../public/downloads/project-quality.mjs) could report a successful build for a commit that omitted the commands it ran. An ignored `package.json` left Git status clean. The checker now compares the manifest with the recorded commit before running either script and again after each one. Commit the reviewed manifest in the project root and keep the checker outside the checkout. Only use `--run` after reviewing the scripts and preparing the dependencies. A matching `--compare` result establishes the revision match alone.

A generated Community workshops project passed a frozen offline install, four tests and a build on Node 22.23.4 and pnpm 12.9.1. The same checker refused the ignored manifest before running any script. Chromium at phone width and desktop WebKit both recovered from an empty title search on the local site.

### Earlier Composer scan

At [Composer `0f161aa0`](https://github.com/loftwah/app-composer/tree/0f161aa09db2d8a4d13ad38e4c996103458dd2a0), **143 first-party files still needed a strict check or a documented exception** for [#175](https://github.com/loftwah/app-composer/issues/175). The two remaining direct Worker imports at that revision were `src/lib/builder-context.mjs` and `src/lib/prints-downloads.mjs`.

The [runtime JS program](../tsconfig.runtime-js.json) detected the deliberately invalid assignment in all **90** files, including the Access guard, subject bindings, usage counters and publisher. Run `node --test tests/runtime-js.test.mjs` to repeat the [in-memory test](../tests/runtime-js.test.mjs). These 90 are part of the 875 distinct implementations checked directly.

| Composer scope | Files | Evidence |
| --- | ---: | --- |
| Direct strict roots | 875 | All 877 probes produced TS2322 at the inserted assignment. Two probes overlapped across configurations. |
| Generated implementations | 41 | The maintained checks matched 15 content and recipe files, 14 Creator files, five sharing and performance modules, four enquiry files, two Migration Map files and the launcher. |
| Generated site authors | 9 | The assembled site matched the template sources and passed its own strict checks. Both template imports reported missing by the scanner resolved after assembly. |
| Reviewed dependency | 1 | The pinned web-vitals bundle matched the reviewed digest. |
| First-party work remaining | 143 | A separate strict trial found diagnostics in 140 files, including implicit parameters in 127. The three clean trial results still lack a maintained gate. |
| **Total** | **1,069** | **194** were outside the root lists. |

The 143 include 32 other `src/lib` files, 27 Spin modules, 23 SP16 scripts, 21 Get Ready and MCP files, 16 other public files, eight `src/scripts` files, six other `lib` files, five site tools and tests, three Astro template files and two other browser modules. Use the [checkout scan](#check-a-checkout-before-changing-its-typescript-scope) to identify paths at a later revision.

### Thirteen independent apps

Public revision links identify the checked source. Ready Example uses the [canary guide](ready-canary.md) for its private checkout. Direct counts include each strict root once. Separate checks compare distributed files with checked source or run the app’s own strict compiler command. The vendor column counts reviewed web-vitals copies.

| App | Revision | Inputs | Direct | Separate checks | Vendor |
| --- | --- | ---: | ---: | ---: | ---: |
| Dock Drop | [`65d7afb7`](https://github.com/loftwah/app-composer-dock-drop/tree/65d7afb7f31f379f58278ecabbb01688ab8ec329) | 5 | 4 | 1 | 0 |
| Here / there | [`501a25d4`](https://github.com/loftwah/app-composer-guestbook/tree/501a25d4655dcf5065ab3fbf70946e13448d5141) | 44 | 31 | 12 | 1 |
| Hello World | [`a4bb09ad`](https://github.com/loftwah/app-composer-hello/tree/a4bb09ada603f1ffca34a095f9a063b79bf33b2b) | 10 | 3 | 6 | 1 |
| Launch Kit | [`07e9ff3a`](https://github.com/loftwah/app-composer-launch-kit/tree/07e9ff3aaafec50efc1b06fa250ab55cbfeeb72a) | 17 | 16 | 1 | 0 |
| LDraw | [`c00e9c86`](https://github.com/loftwah/app-composer-ldraw/tree/c00e9c868c86c3ce9f159d2b9e328604f1101705) | 24 | 23 | 1 | 0 |
| Link Check | [`d526f4f5`](https://github.com/loftwah/app-composer-linkcheck/tree/d526f4f58e2e602c6a0c52f4d07a00396029f29d) | 28 | 15 | 12 | 1 |
| Migration Map | [`b479ec85`](https://github.com/loftwah/app-composer-migration-map/tree/b479ec85e17b1c1a39ae0a276e3cf10f8a37e89b) | 5 | 3 | 2 | 0 |
| Paperwork | [`73ac754e`](https://github.com/loftwah/app-composer-paperwork/tree/73ac754ed1b6b0c6b8ccff638edfec90a568061c) | 22 | 19 | 3 | 0 |
| Player | [`0e07248a`](https://github.com/loftwah/app-composer-player/tree/0e07248ae14b51a312e8382d5bd253a7f86fd755) | 2 | 2 | 0 | 0 |
| Questions | [`5fbc4cfb`](https://github.com/loftwah/app-composer-questions/tree/5fbc4cfbc97572fbf9d696deaf43d11e4c077cc3) | 2 | 2 | 0 | 0 |
| Ready Example | Private checkout | 6 | 3 | 2 | 1 |
| Linkarooie | [`422776a2`](https://github.com/loftwah/app-composer-showcase/tree/422776a22a53a91fdc2e75f8b88ef73c24e49852) | 70 | 46 | 23 | 1 |
| Carry / forward | [`1f2cabe5`](https://github.com/loftwah/app-composer-state/tree/1f2cabe54c8cfd72b64f746cff2ffaf9e4e0af34) | 16 | 6 | 9 | 1 |
| **Total** | | **251** | **173** | **72** | **6** |

All 178 probes returned the expected diagnostic, including five overlaps. The separate checks covered 44 local outputs, 16 Composer outputs, ten copies of the [earlier checked launcher](https://github.com/loftwah/app-composer/tree/b5695f6b35d05d3a2bbd139da07e19d98be1ebae) and Paperwork’s two edge configurations. The six vendor copies had one digest. No first-party path in this scan lacked evidence.

All 13 apps had a `check:types` command. Dock Drop, LDraw, Migration Map, Paperwork, Player and Questions lacked separate `lint` and `format:check` commands. Migration Map, Player and Questions use their own release workflows without a script named `deploy`. These source results leave command consistency, deployment and customer adoption as separate checks. Media Studio has its own [tracking issue](https://github.com/loftwah/composer-media-studio/issues/198).

## Which code did we check on 1 January 2027?

The earlier inventory below preserves its original revisions and counts, including Media Studio. Use the [later snapshot](#strict-coverage-on-1-january-2027) above for Composer and the thirteen independent apps.

[Open the per-file inventory](runtime-source-20270101.json) for the exact clean revisions, root compiler configurations, package managers, Node ranges, omitted commands and every file outside strict root lists. The inventory covers 1,634 implementation paths across Composer, 13 mini-apps and Media Studio. All 15 repos tracked their pnpm lock. None of the scanned JavaScript files produced a syntax diagnostic. We found no line-comment `@ts-nocheck` suppressions. Two unresolved relative imports in the unassembled content-site test point to model and calendar modules supplied during generation. Both resolved in the independent project.

| Owner and scope | What to run | Exceptions and checks |
| --- | --- | --- |
| Composer | `pnpm check:types`, then the tests for the affected feature | 71 JavaScript implementations now run through [strict checkJs](../tsconfig.runtime-js.json) with no emit. The new check includes Worker routing, draft recovery, inspection import and browser review. A fixture adds a wrong type to every root in memory and requires TS2322 at that assignment. |
| Hello and Carry / forward | `pnpm check` and `pnpm build` in each checkout | Their source programs checked three and six generated outputs respectively. Only fictional records are eligible for Carry / forward. |
| Guestbook, Link Check and Linkarooie | Run each repo’s `node scripts/build-source.mjs --check`, then its own tests | Nine, nine and 22 distributions matched. Source maps pair compiled JavaScript with the checked authors. Guestbook owns uploads and the photo source. Linkarooie reads that source and owns the curated profile. |
| Ready Example, Launch Kit and Dock Drop | Use their local check and build scripts | Dock Drop has no separate lint or format command. The shared launcher is a committed copy. |
| Paperwork and LDraw | Inspect each local `check` and test the rendered result | Neither has a separate `check:types` script. LDraw still has scene JavaScript outside its strict configuration. |
| Player, Questions and Migration Map | `pnpm check`, `pnpm build` and the owning browser or release recipe | Independent static packages use their own release commands. No root TypeScript configuration was found. Run-time checks alone leave their implementation types unresolved. |
| Media Studio | Use its own package checks and [tracked retrofit](https://github.com/loftwah/composer-media-studio/issues/198) | Independent release and pnpm 12.19.0. Its 69 exceptions stay visible. Composer and the 13 apps use 12.31.0 at the scanned revisions. |

After the inventory, nine more Spin modules entered the strict program. They cover pack data, questions, search ranking, local and travel destinations, tastes, display links, matching and domain routing. Run `node --test tests/runtime-js.test.mjs tests/spin-*.test.mjs` to exercise them. The Spin browser controller and audio deck remain outside this gate.

The next eight roots cover the draw protocol, order and file format, archive responses, sound imports, draw file controls, skin selection and winner artwork. The [compiler test](../tests/runtime-js.test.mjs) injects a type error into every root in memory and checks that the diagnostic points at the changed line. Run it with `node --test tests/runtime-js.test.mjs`. The original inventory above stays pinned to its recorded revisions.

Saved results in Spin now has the same check. Run `node tests/spin-kept.browser.mjs http://127.0.0.1:4321/spin` against your local server. One tab keeps focus on a result while a second tab updates the list.

### Reproduce the inventory

Run `node scripts/source-coverage.mjs /absolute/path/to/checkout` from a prepared Composer checkout. The scan runs no package hooks. It parses tracked JS in the documented source roots and checks explicit relative imports, re-exports and literal dynamic imports. Computed imports and aliases need project-specific checks. An empty list of missing scripts establishes names only. The scan treats any file outside strict root lists as an exception even if another compiler program checks an author or emits the file.

Across the 15 checkouts, 405 paths fell outside the root lists. Composer accounts for 237 of these. In two focused Node runs, 432 and 287 tests passed. The suites overlap. With `NODE_V8_COVERAGE` set to an empty temporary directory for both commands, 131 Composer exceptions appeared in a V8 result with a nonzero execution count. The inventory lists those paths separately in `composerLoadedOutside`. This measures module execution only. It cannot establish that every branch ran.

```sh
export NODE_V8_COVERAGE=$(mktemp -d)
node --test --test-concurrency=5 tests/{access-boundary,core,device-plan,device-transaction,project-direction,project-quality,benchmark-compare,benchmark-media,benchmark-suite,inspection-report,migration-*,init-*,noticeboard,provider-inventory,public-agent-search,public-pages,readiness-*,reference-*,resend-delivery,source-coverage,source-updates,studio-job-evidence,studio-motion,studio-hero-state,wordpress-reconciliation,spin-*,sp16-*,astro-website,important-links,runtime-js,prints-site,mycelium,drum-pattern}.test.mjs
node --test --test-concurrency=4 tests/{access-identity,blueprints,calendar-day,content-model,content-programmes,content-project,effect-provenance,launch-kit-archive,launch-kit-png,media-capability,media-selection,miniapp-boundaries,miniapp-contract,miniapp-reference-admin,platform-*,release-timing,postcard-journey,studio-diagnostic,tinnitus-*,seo-*,tutorial-quick-start,launchpad,opportunity-shortlist,role-handoff,important-links,delivery-*,share-source-report,public-source,share-coverage}.test.mjs
unset NODE_V8_COVERAGE
```

The remaining 106 paths include independently generated templates, static workshop examples and browser-only code such as Spin and SP-16. Use the owning project’s compiler for templates. Use the named browser journeys in `tests/spin-*.browser.mjs`, `tests/sp16*.browser.mjs`, `tests/tide-pool.browser.mjs` and `tests/migration-*.browser.mjs` for affected interaction changes. The scan verifies syntax and literal import targets only on files without a stronger result. Keep these exceptions visible when planning changes.

The five original apps carry [an earlier checked launcher](https://github.com/loftwah/app-composer/blob/b5695f6b35d05d3a2bbd139da07e19d98be1ebae/public/brand/launcher.js), Git blob `35c9905c8b710a9349278cea3804c7c345396abc`. At the time of the inventory the five page-performance, web-vitals and page-share-url copies matched Composer. Linkarooie’s page-share dispatches a local event after successful copy or native sharing. A blanket replacement would remove that event.

Composer now emits the page sharing controller and URL helper from [strict TypeScript sources](source-maintenance.md#public-sharing-theme-and-launcher-assets). An incomplete share control used to prevent later ones from opening. The browser check puts a broken control before a working one and exercises both native and clipboard paths. Committed copies in independent apps remain on their own release schedules.

### Check the actual project

A fresh Hello checkout at `0a522b7a` passed its frozen install, 68 tests, build and deployment dry run. A new Community workshops site used Node 22.23.4 and pnpm 12.9.1 independently. The [project quality command](https://composer.loftwah.com/downloads/project-quality.mjs) recorded successful check and build exits. Passing the number 5 as ContentLayout’s boolean article prop failed the project check with TS2322. Restoration returned zero errors and zero warnings. The 390 px no-JavaScript test submitted a second title search and returned to the collection.

The other four reference apps also passed fresh `pnpm install --offline --frozen-lockfile`, `pnpm check` and `pnpm build` on Node 26.13.1 and pnpm 12.31.0. Each app rejected a string assigned to a number in its Worker and again in its browser source. After each pair of probes, the restored checkout passed `pnpm check:types`.

| App | Revision | Tests passed | Browser file under `src/browser/` |
| --- | --- | ---: | --- |
| Carry / forward | `aad01bce` | 78 | `client.mts` |
| Here / there | `152db235` | 202 | `guest-postcard.ts` |
| Linkarooie | `cb3fee98` | 205 | `collection-studio.ts` |
| Link Check | `f9e39cf2` | 163 | `app.ts` |

Dev startup exposed a separate defect. EmDash generated `emdash-env.d.ts` after the clean build, expiring the quality report. New templates ignore only the generated root file. A second project stayed clean through the same browser journey. The regression requires a same-named file inside `src` and a new authored declaration to remain visible.

[The live report-import check](https://github.com/loftwah/app-composer/issues/175#issuecomment-8269426470) covers rejection of conflicting image evidence and recovery. [The measured Worker comparison](https://github.com/loftwah/app-composer/issues/11#issuecomment-8016746224) keeps the plain release checker. [The simplification trial](../benchmarks/operations/simplicity/README.md) records both the smaller Share bundle and the larger Hello result. The portfolio relationship inventory still belongs to [the blueprint review](portfolio/blueprints.md). A catalogue entry confers no release authority.

## Decision Explorer and learning notes · 27 December 2026

Astro now checks the implementations in `explorer-status.ts`,
`tutorial-progress.ts` and `stack-theme.ts`. The first replaces a separate
handwritten declaration. The tutorial accepts only known lesson and check
identifiers. Stack previews and share cards use the same palette fallback.

Run `node --test tests/explorer-save.test.mjs` and
`node tests/explorer-save.browser.mjs` with Chrome available. The second
check denies the first local write, restores storage and reopens the new
choice. Opening the page alone must leave the saved file untouched.

For a new project, use the [downloadable check](https://composer.loftwah.com/downloads/project-quality.mjs)
on your own reviewed checkout. Check its revision again after editing.
A recorded build cannot tell you whether a visitor can recover a lost save.

## Earlier inventory

Reviewed for #175 on 18 October 2026. This inventory reads each repository's
exact `main` tree, package scripts, compiler configurations, emission maps and
format lists. It does not promote a composition pin or establish a new app
build/deployment. Composer's next native bridge batch starts from `193ee41`.

| Repository | Inspected main | Runtime type/check coverage | Semantic lint and formatting scope |
| --- | --- | --- | --- |
| Composer | [`193ee41`](https://github.com/loftwah/app-composer/tree/193ee41f37d568e148340c835ffad5dd0fdb772b) | Content/recipe emission, Creator emission, launcher/QR/sharing emission, then `astro check`. This batch extends Creator to the eleven named `.mts` authors below. Legacy `.mjs` is not covered by an implicit `checkJs` policy. | Content/Creator strict unused-local/parameter checks; eighteen named Creator authors/gates/tests through Prettier. This is not whole-repository lint/format. |
| Guestbook | [`2d9921e`](https://github.com/loftwah/app-composer-guestbook/tree/2d9921e4e662d4b9e3c01b0335a356d052edabc4) | `scripts/build-source.mjs`: Worker `src/**/*.ts`/`.mts`, publisher, and browser source programs; same-path publisher and mapped browser distributions checked. | Same programs with unused-local/parameter checks; browser/publisher, selected release tests/tools/configs. Most Worker source is outside the format list. |
| Linkarooie | [`579d01e`](https://github.com/loftwah/app-composer-showcase/tree/579d01e4fefa28042cd934eb56b2d07dbd78238e) | Same three programs and explicit `scripts/source-map.json`; browser `.d.ts` outputs are deliberately not committed, while the mapped shared `.d.mts` files are checked. | Same semantic checks; browser/publisher plus `item-provider.ts`, `resource-collection.ts`, the scoped-source test and selected gates/configs. Most other Worker source is outside the format list. |
| Link Check | [`99893a3`](https://github.com/loftwah/app-composer-linkcheck/tree/99893a39cf1ce7f13233042eab3c3b047f05cf1f) | Identity generation then the three source programs. `browser-assets.mjs` is a compatibility entry to that same checker. | Same semantic checks; browser/publisher and selected release/report tests/tools/configs. Most Worker source is outside the format list. |
| Hello World | [`3286ef3`](https://github.com/loftwah/app-composer-hello/tree/3286ef3e8ab3c23d34b276f87c42b008b2b18233) | `wrangler types --include-runtime=false --strict-vars=false --check`, then checked Worker/publisher and browser programs. Wrangler compiles the checked Worker directly; publisher/navigation distributions are compared. | Same semantic checks; Worker, publisher, navigation and named source gates/configs/package metadata. |
| Carry / forward | [`cbf197b`](https://github.com/loftwah/app-composer-state/tree/cbf197b50106f82576d9eef2366978090f121a3b) | Same binding-drift check and two source programs, including client/vault `.mts` authors and their readable public distributions. | Same semantic checks; Worker/publisher, navigation/client/vault and named deploy/test/gate/config files. Fictional-only data remains required. |

All six inspected packages declare Node `>=22 <23`, `pnpm@12.8.1`, a pnpm
lockfile, and `dev`, `check:types`, `lint`, `format:check`, `test`, `check`,
`build` and guarded `deploy`. Each `check` aggregates types, semantic lint,
scoped formatting and tests. None currently declares whole-repository ESLint.
The generated content-site recipe is independently installable and deliberately
retains pnpm 12.9.1; its own check includes Astro and its maintained source.

Composer development refuses stale source distributions before Astro. The five
app `dev` commands explicitly regenerate their source distributions first.
App builds run their type/parity gate before the existing credential-free
Wrangler dry run; Guestbook/Linkarooie use `run-worker.mjs` to select their
configuration. Builds, normal checks and the guarded deployment remain distinct.
The binding drift command is present in Hello/State; the three larger apps use
their declared Worker environment interfaces and pinned Workers types instead.

## This native bridge batch

`scripts/creator-source.mjs` names these eleven authors: `app-settings`,
`stacks`, `app-configuration`, `stack-activation`, `miniapp-admin`,
`miniapp-profile-settings-fields`, `miniapp-profile-settings`,
`miniapp-achievements`, `miniapp-tag-fields`, `miniapp-tags` and `stacks-admin`.
Their `.mjs` runtime paths and exports stay compatible. The compiler owns the
corresponding `.d.mts` files; no handwritten `Promise<any>` bridge declaration
remains. The eighteen-file format list includes those authors and their named
gates/boundary tests, not all native pages.

The strict Worker-compatible program checks the dependency graph and emits real
declarations in memory. Existing `.ts` runtime imports must retain their paths
for Astro and Node 22 fixtures. After zero diagnostics, the same pinned compiler
transforms the checked program's immutable source text into readable JavaScript;
all outputs are gathered before writes. This uses TypeScript's documented
[declaration emission and compiler transform APIs](https://github.com/microsoft/TypeScript/wiki/Using-the-Compiler-API)
with the documented [type-extension import option](https://www.typescriptlang.org/tsconfig/allowImportingTsExtensions.html).
Transformation alone is not the type gate. Tests inject errors and Node globals
into every author, assert that no distribution changed, and reject stale outputs.

`stack-resources.ts` imports its stack types from the pure domain, rather than a
native UI transport. This type-only dependency correction prevents EmDash's
Node declarations from admitting Node globals to the Worker program; it changes
no runtime import, SQL or resource authority. Existing publication validation,
actor/CAS writes and immutable snapshot data retain their separate tests.

External JSON starts as `unknown`. Build identities and mutation receipts are
bounded; current optional settings/item metadata are retained after checking the
fields consumed by the editor. The existing global Guestbook export can contain
historical deleted rows, so this batch introduces no new total-history limit;
the native view still filters deleted items and presents its existing newest
200 records. Private PNG base64 uses Worker globals, without Node `Buffer`.

## Explicit exceptions and remaining work

This section records the earlier bridge batch. The [later check](#strict-coverage-on-1-january-2027) supersedes its coverage counts.

- Compiler-produced JS/declarations are distributions, not separately authored
  programs. Their owning parity gate checks their exact bytes. The five apps'
  committed `public/brand/launcher.js` copies are maintained from Composer's
  checked launcher author through the explicit shared-asset operation; those
  copies are outside the apps' source maps and normal format lists. A generated
  comment alone does not establish an app-local compiler check.
- The [Web Vitals check](source-maintenance.md#check-local-performance-files)
  compares each copy with Composer. The Apache-2.0 bundle is third-party output.
  Composer emits the shared controller from [checked TypeScript](../src/browser/page-performance.ts).
- [Page sharing](source-maintenance.md#public-sharing-theme-and-launcher-assets)
  now emits `page-share.mjs` and `page-share-url.mjs` from checked TypeScript.
  Linkarooie now uses the shared opt-in success event for its own reporting.
  Its local profile sharing and usage scripts have checked TypeScript sources.
- Composer’s theme bootstrap, the Get Ready implementation and its MCP server
  still need coverage. The Access and usage implementations joined the strict
  runtime program in the later snapshot.
- Node packaging, release, source-generation and filesystem tools, package
  configuration and JavaScript test fixtures are deliberately not this runtime
  conversion. Existing source lists and tests remain explicit. Strict source
  programs can still contain older explicit `any`; enabling `strict` does not
  prove that every older boundary has been repaired.

Actual app updates retain independent review, exact pins, build and release evidence in [#11](https://github.com/loftwah/app-composer/issues/11).

## Check a checkout before changing its TypeScript scope

Run `node scripts/source-coverage.mjs /path/to/trusted/checkout` from Composer
with dependencies installed. Start with a clean revision. Compare the returned
root tsconfig list with the commands in that project's check and build scripts.
A listed config does not prove either command runs it.

Append `--probe` after the checkout path to test each strict configuration.
Composer’s TypeScript compiler inserts one invalid assignment in memory per
tracked implementation in that configuration’s root list. `probe.detected`
counts exact TS2322 matches. Check `probe.missed` for files where the assignment
escaped detection, including files with checking disabled by a comment.
A file can belong to several configurations. Check `outside` for omitted files
and `noCheck` for configurations that skip semantic checks. Use each app’s
pinned compiler and release commands for final verification.

The report lists tracked JavaScript and TypeScript under src, lib, public,
site, worker and edge outside strict root file lists. Check generated copies
against their compiler and nested templates in their own installations.
Imported dependencies may participate indirectly. Review suppression comments
separately. Astro templates still need Astro check.

For a missing relative JavaScript import, check that the exact runtime file
exists after generation. The content template's two calendar and model imports
are supplied when the project is assembled. A declaration alone cannot satisfy
the runtime. The scan covers static and literal dynamic imports and re-exports with explicit JS
extensions. It runs no package scripts. Follow with the project's quality
recipe and exercise the affected journey on the target revision.
