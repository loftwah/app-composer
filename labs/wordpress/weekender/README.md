# Macedon Weekender: genuine WordPress publisher lab

This fictional publisher is the first local vertical slice for App Composer issues 165–168. WordPress owns and exports the source. EmDash must import into an empty, independent Composer-created destination. A destination separately seeded from these story files is not migration proof.

The initial scope is four complete public articles, four non-public status cases, three pages including a nested page, three guest-author identities, a hierarchical category, tags, two theme-provided photographs, a downloadable text guide and a threaded fictional comment. The approximately 30-article/full publishing scenario, Classic Editor, synced/dynamic block coverage, scheduling parity, retry/cutover/restore and hosted deployment remain separate unproven gates. The optional ACF exercise below uses its own source. Elementor and commerce are outside this exercise.

The source uses official image digests in `versions.json` for WordPress 7.1.3 on PHP 8.3, MariaDB 11.4.8 and WP-CLI 2.12.0. The publisher reader uses the maintained content-site recipe. Its manifest, frozen lockfile, installation policy and local Cloudflare configuration must match the recorded hashes before creation. They pin EmDash and its Cloudflare adapter at 1.5.0, Astro 7.5.1, cf 1.1.0 and pnpm 12.9.1. Use Node 22.23.4 for the generated site. A recipe change needs a fresh frozen install and reader rehearsal before updating the recorded hashes.

## Check source visibility

The local inventory reads `passwordProtected` directly from WordPress for every article and page, including scheduled entries. It records only the flag. A protected item or missing flag stops the lab before a new snapshot, transport, Exporter setup or destination creation. Treat previous exports as stale after any source change. Freeze edits and review access before proceeding. Keep protected content on the source until the destination can enforce equivalent access. No password migration or scheduled publication has been verified.

## Start the isolated source

Use Node 22 and the local Docker context reviewed for this machine (`orbstack`, explicit local socket). This checkout has no provider authority. Root scripts never call Composer production deploy/compose or use production bindings.

```sh
mkdir -p output/wordpress-weekender
node scripts/wordpress-lab.mjs run --run "$PWD/output/wordpress-weekender/run.json"
```

The long-lived controller allocates exactly one registered temporary root, unique Docker Compose project/network/volumes, random local-only credentials and an available loopback port. It caps each persistent source service at 0.5 CPU / 384 MB, installs the genuine source, seeds once through WordPress APIs as the fictional administrator, then independently observes the source and invokes native `wp export`. Snapshots are read-only and never reseed or overwrite source edits. Repeated seeding is refused. The source remains running while the actual import is performed; SIGTERM/interrupt runs finally cleanup. A failed setup also cleans only this registered project. Keep the controller terminal alive.

The recorded `source-inventory.json` and `source-wordpress-export.xml` come from the live WordPress engine. The fixture JSON supplies only deterministic WordPress seeding input; it is never an EmDash content seed. Photographs are copied from the pinned official source theme assets through WordPress media APIs; inspect and retain the originating theme’s image licences/credits before publishing a public story. This does not claim the pictures depict Macedon.

Run these from another terminal using the exact same registry:

```sh
node scripts/wordpress-lab.mjs status --run /absolute/output/run.json
node scripts/wordpress-lab.mjs snapshot --run /absolute/output/run.json
node scripts/wordpress-lab.mjs transport --run /absolute/output/run.json
node scripts/wordpress-lab.mjs exporter --run /absolute/output/run.json
node scripts/wordpress-lab.mjs source-off --run /absolute/output/run.json
node scripts/wordpress-lab.mjs down --run /absolute/output/run.json
```

`destination --run /absolute/output/run.json` creates an empty, independent project through the actual Composer recipe and overlays the publisher reader. It seeds no entries or accounts. Install its frozen lockfile and run the native setup/import UI; the ordinary passkey path can be tested with a clearly labelled isolated virtual authenticator, without claiming physical or production authentication. The independent target has its own strict type/format/test/build gates; its source template is excluded from Composer’s application TS program because it is checked in the generated project.

`resume --run /absolute/output/run.json` reattaches cleanup ownership only after the recorded controller has exited; it refuses a still-live PID and preserves the exact existing fictional source.

`source-off` stops only the selected WordPress/database services and their registered temporary tunnel; it leaves an independent destination running. Close this run’s registered browser/dev server before `down`. The source controller never kills an operator’s dev server or browser; if a local consumer still refers to its owned root it retains the files and records that cleanup gate. After closing the exact consumer, run `down` again to finish recovery. `down` verifies the controller identity before signalling it, and `cleanup.json` records actual removal. Never use global Docker cleanup. The existing protected Protocol 11 image and unrelated projects remain intact. Container images are a separately inventoried cache; remove only exact newly acquired digests after checking no other container/run uses them.

## Check workshop relationships locally

Start a separate fresh Weekender run as above. Keep it on localhost and use the same registry for every command below. The first command installs the pinned free ACF archive from GitHub and creates seven fictional entries. A separate WP-CLI process reads them back through WordPress and ACF. The three post types and their fields are registered only inside those CLI processes. Use a new run if seeding fails.

```sh
run="$PWD/output/wordpress-weekender/run.json"
node scripts/wordpress-lab.mjs makers-seed --run "$run" > "${run%/*}/makers-seed.json"
node scripts/wordpress-lab.mjs makers-observe --run "$run" > "${run%/*}/makers.json"
cmp "${run%/*}/makers-seed.json" "${run%/*}/makers.json"
node scripts/wordpress-lab.mjs source-off --run "$run"
node labs/wordpress/weekender/makers.mjs "${run%/*}/makers.json"
node scripts/wordpress-lab.mjs down --run "$run"
```

The replay uses the root EmDash dependency and a fresh in-memory database. It creates drafts from the observed records, resolves each workshop’s venue and ordered hosts, then changes the first workshop and reads both back. It checks zero places, disabled walk-ins, empty notes, a retry with no changes and a rejected stale edit. Missing or unsupported fields stop the plan.

This checks the field mapping through native content handlers. It bypasses the authenticated WordPress importer and does not exercise a browser editor, public catalogue, templates or scheduled publication. Keep those acceptance checks separate.

## Actual import and acceptance boundary

EmDash’s WordPress media importer rejects private-network URLs. Use temporary HTTPS source transport, retaining these guards. `versions.json` records a pinned, checksummed cloudflared archive for this Mac; it is a local temporary tool, never a global install. A Quick Tunnel is transient and is not a durable destination or a deployment receipt. `transport` downloads only that pinned archive/binary into the registered root, starts the temporary source tunnel, updates only this fictional WordPress source’s home/site URL and source-content URLs through native WP-CLI, then exports WXR again. Existing healthy registered transport is reused. No application importer private-network guard is disabled. Stable WordPress GUIDs remain identifiers. `exporter` installs only the checksummed official EmDash Exporter 1.2.0 ZIP in that source and calls its native application-password migration-key generator. Its key stays in the private registered root, with mode 0600, and is never printed or copied to evidence. Paste it privately into the normal owner import UI. The source remains the real WordPress engine; vendor JSON responses are not hand-authored import fixtures.

Create a fresh independent project with Composer’s reviewed content-project recipe, prepare an ordinary fictional local owner, and use the native `/_emdash/admin/import/wordpress` flow: analyze WXR, prepare compatible native fields, import, copy attachments and rewrite media URLs. Current official docs are useful but actual installed 1.2.0 code and responses own the tested contract. The separate conversion-only CLI cannot stand in for this database/admin import. Do not disable authentication or seed destination content to hide an importer failure.

Before accepting a publisher result: reconcile every source ID/status/byline/taxonomy/media and URL disposition; inspect native rich-text editing; revise/imported draft/preview/publish; upload/replace an image; create a new article and find it in its public archive/search; inspect desktop and phone in both themes. Then stop WordPress and its tunnel, start a fresh empty-cache browser, and verify public routes plus owned attachment bytes with network evidence. A build, WXR file, row count or static screenshot does not establish those gates. First complete this publisher slice before extending Elementor/ACF.

Use one bounded run bundle under ignored `output/`: actual source/target versions and source digest, WXR/inventory, mapping and reconciliation, meaningful failures and actual UI captures. Keep credentials/cookies out of exported evidence. Preserve reproducible source here; remove temporary projects/databases/dependency copies after recording useful proof. Hosted release, physical/native authentication and issue 165–168 completion require their own observations.

Current implementation source commands and schema are local-lab scope. Public HTTPS transport and the native import/owner/browser run are recorded as actual run steps rather than hidden deployment automation. No claimed supported state is inferred from the scaffold.

## Reader and native owner workflow

The publisher overlay renders native Portable Text, three ordinary pages and the original dated article paths. It also supports the native `/posts/{slug}` owner view/preview addresses and new `/stories/{slug}/` links. A native page’s root slug is supported alongside its preserved nested old address. The legacy `?p=ID`/`?page_id=ID` handler checks an exact bounded mapping and native publication visibility before redirecting. It never uses a source URL as a redirect destination. Search matches title, excerpt, byline and Portable Text span text; topic filtering is a normal GET form over the bounded first 100 published stories; larger archives need the full scenario’s pagination work.

After importing, use Content Types → the posts collection to choose the ordinary publisher features: label Story/Stories, routable with `/posts/{slug}`, Preview, Search, and comments if the owner wants the imported thread visible. Select **Save** explicitly; merely changing those controls does not persist them. The reader includes the native approved-comment component and no public submission form.

In the 18 October 1.2.0 observation, the WXR path did not import comments or site settings. The official 1.2.0 exporter retry can skip existing content and reconstruct the source-ID map, adding threaded comments and site identity. The tested media import preserved bytes but left alt/caption blank, including a deduplicated exporter retry. The category names and article assignments survived, but the parent of Walks was flattened in both paths. Restore Walks → Field notes in the native Categories editor and explicitly record that manual reconciliation; automatic hierarchy fidelity remains unmet. The installed runtime retained the future article as scheduled with the same UTC instant, whereas current documentation describes a draft conversion. Execution at the future clock is untested. This remains an upstream automatic-metadata gap. For this small publisher, reconcile the exact source alt/caption in the native Media Library before accepting it. `owned-image.mts` then reads only the referenced ready image from this app’s native database, so current owner-edited metadata renders even when the importer left a rewritten local URL with an empty external ID. It neither fetches source media nor rewrites stored content. Its readable JS/declarations are checked by the independent project’s existing strict source guard.

Draft editing and publication remain separate native actions. Verify the old public version while a revision is saved, use the native Preview action, then confirm Publish now. For a new story, choose an app-owned image, save, verify its public URL still returns 404, preview through the native owner session, publish and find it in the archive/search. Native crop-copy and replacement can be tested on a new owned copy while preserving all imported originals. A virtual authenticator exercises browser WebAuthn only; it proves neither a physical passkey nor hosted recovery.

## Restore the fictional source into a second local project

Keep the original lab controller running. Use the stock local fixture without a tunnel or added plugins. Freeze edits and take a fresh snapshot. Supply a new empty directory for each recovery. The original and restored projects use separate loopback ports, volumes and networks.

```sh
source_run="$PWD/output/wordpress-weekender/run.json"
restored_run="$PWD/output/wordpress-recovery/run.json"
mkdir -m 700 "$PWD/output/wordpress-recovery"
node scripts/wordpress-lab.mjs snapshot --run "$source_run"
node scripts/wordpress-lab.mjs recover --run "$restored_run" --from "$source_run"
```

Recovery checks the original inventory before and after the copy. A late edit such as a changed market time should stop the run. Preserve the old snapshot, review the edit, snapshot again and use a fresh directory. A successful run reports that the database alone failed the attachment check. It restores the uploads and Weekender theme, rewrites only the clone’s loopback address and compares the inventories. Database and archive bytes stay in memory. Keep both registries and all raw output private.

Use a third terminal once the second controller reports ready.

```sh
source_run="$PWD/output/wordpress-weekender/run.json"
restored_run="$PWD/output/wordpress-recovery/run.json"
node scripts/wordpress-lab.mjs source-off --run "$source_run"
node scripts/wordpress-lab.mjs verify-recovery --run "$restored_run"
node scripts/wordpress-lab.mjs down --run "$restored_run"
node scripts/wordpress-lab.mjs down --run "$source_run"
```

Inspect `recovery.json` and `recovery-reader.json` next to the new registry. The reader requires the actual public titles, 404s for unpublished records and exact attachment bytes. It refuses redirects. Confirm both cleanup receipts report Docker shutdown and runtime directory removal. This exercise restores a disposable WordPress source. It cannot restore a hosted destination or preserve post-cutover writes. See the [recorded rehearsal](RECOVERY.md).

## Check every original page before switching off WordPress

The published article can look complete while its photograph still comes from WordPress. Use the original eleven-entry Weekender export on loopback, without the companion or tunnel. Keep the registry, source export and generated destination together. Start the reader on a separate localhost port. In the native import screen upload `source-wordpress-export.xml`, create the schema, leave guest writers unassigned and continue. Choose **Import Media**. Expect three blocked files on this local source. Leave the network restrictions intact. Use **Import Another File** to repeat the same export.

From the repository root, substitute the two local paths for your run. The target is the reader's origin, without a trailing slash. The check makes anonymous GET requests and refuses redirects. It uses Chrome to parse the returned HTML offline. Set `WEBKIT_PATH` to the installed WebKit launcher for that engine.

```sh
run="$PWD/output/wordpress-weekender/run.json"
reader=http://localhost:45193
node tests/weekender-crawl.browser.mjs "$run" "$reader" > output/paired.json
```

Inspect the result before stopping the registered source. A hold exits with status 1. Check the affected IDs in the source inventory. To reproduce the missing image after a blocked transfer, keep the reader running and stop just the fictional source.

```sh
node scripts/wordpress-lab.mjs source-off --run "$run"
node tests/weekender-crawl.browser.mjs "$run" "$reader" > output/reader-only.json
```

Open the first article in a fresh browser. Check the photograph and guide download. Before any wider trial, copy the files through approved transport, verify the destination bytes and repair remaining links. Repeat the source-off check. Close the browser and reader before lab cleanup.

On 1 January 2027 the empty EmDash 1.5.0 project accepted all eleven records from WordPress 7.1.3. The same export went through the native wizard a second time with three media errors again. Seven public titles and bodies matched. Four unpublished URLs returned 404. Every one of the three reads of articles 7 through 10 found a source reference. With WordPress stopped, the first photograph disappeared in Chrome and WebKit even though the article still returned 200. Hold the migration.

Each row reports elapsed milliseconds through the headers and through the decoded body, three samples per site with alternating order, and the [worksheet](https://maestro.loftwah.com/migration-example#compare) statistics. Each sample covers one HTML request. The first value approximates first-byte time. Cache state, regional response, Cloudflare costs and full media ownership require separate checks. With three samples the reported p95 is simply the maximum. A clean local result permits further investigation only.

### Recover the three files without a tunnel

Use the stopped, disposable source and its own generated reader only. The following steps worked on EmDash 1.5.0. They keep the private-network restriction in place.

1. Before `down`, compare the three entries in `source-inventory.json` with the registered source. Copy the exact two theme photographs and the fictional guide from the stopped WordPress container using `docker --context orbstack cp`. The container is the registered project name followed by `-wordpress-1`. Its upload paths start with `/var/www/html/wp-content/uploads/`. Verify the three lengths and SHA-256 digests against the inventory.
2. In the empty reader's native Media Library upload both WebP files with their original filenames, alt text and captions. Check the ready records. The library refused the text file with `INVALID_TYPE`. Keep that restriction. Copy the original 221-byte guide to `src/lib/weekender-fictional-guide.txt` in the generated reader. Copy [the recovery route](recovery/weekender-fictional-guide.txt.ts) into its `src/pages/downloads/` directory. Check for conflicts before copying. The route declares UTF-8. As a plain static file without a charset, the title displayed incorrectly in Chrome even though the downloaded source bytes matched.
3. In an isolated signed-in browser use the native editor to select the correct featured image for each of the four published stories and change the guide link to `/downloads/weekender-fictional-guide.txt`. Review each draft before publishing locally. Keep the original publication time. For automation, [planWeekenderRepair](../../../scripts/lib/weekender-media.mjs) returns the corresponding changes. Supply the source inventory, individual native GET responses for the imported posts (each containing `item` and `_rev`), the native media list's `items` and a `read(path)` function returning original file bytes from this reader only. Reject redirects. The planner checks every file before returning edits. Apply each `{data, _rev}` through the native content update for its ID. Recheck the draft, byline and link, then publish the reviewed revision with its original `publishedAt`. A draft, changed image, stale revision or conflict needs review. Never override the lock.
4. With WordPress still stopped, repeat the reader-only crawl. Run `node tests/weekender-media.browser.mjs "$run" "$reader"` with Chrome, then with `WEBKIT_PATH` set. Check each picture, caption, alt text, byline, original file digest and guide click. A repeated plan should return no changes.

The January rehearsal went from four articles with source dependencies to three after the first repair, then zero. All eight original post IDs survived. The four public bylines and publication dates stayed intact. The other four post records matched their pre-repair state. Chrome at 1360 and WebKit at 390 passed all four articles. This tests local recovery. The text guide lives in the reader source and needs its own backup alongside the database and media.
