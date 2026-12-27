# Keep the site. Try one job.

20 December 2026 · [Agency research #358](https://github.com/loftwah/app-composer/issues/358) · [Browser and source evidence](companion.json) · [WordPress role](https://maestro.loftwah.com/for/wordpress) · [Check your plugins](https://maestro.loftwah.com/wordpress-plugins)

## Start with the editor

An agency client wants a Saturday market checklist beside an article. They want tomorrow’s article to stay in the same editor. Adding one button gives them the checklist without handing over their database, moving their URLs or training them on another publishing system.

We launched the [pinned Weekender source](../../../labs/wordpress/weekender/versions.json). WordPress 7.1.3, PHP 8.3.35, MariaDB 11.4.8 and WP-CLI 2.12.0 produced a 35,712-byte native export with four public articles, four nonpublic articles and three pages. Then the fictional publisher [saved an additional draft, changed its title and published a Buttons block](../../../labs/wordpress/weekender/companion.php) through WordPress APIs. The temporary installation listened only on loopback.

Two new Chromium sessions, 390 and 1440 pixels wide, opened the published local page and followed its button to the live noticeboard. Both saved a 2,144-byte HTML file, parsed it back into the expected checklist, opened the editable copy and returned to WordPress. The original link still matched. The lab removed its containers, volumes and temporary root. The earlier export excludes that extra page.

This was a code-driven walkthrough with a fictional editor. Nobody signed in to a client account or tested a person's comfort with the editor. The board travels in a public URL fragment. Only use material everyone with the link can read. The visitor can tick items privately. There is no shared completion record.

## Three decisions

| When | What to do | What remains with the client |
| --- | --- | --- |
| A page builder, store, paid membership, language workflow or plugin is indispensable | **Keep WordPress.** Use the existing block editor, theme, plugins and WP-CLI. A managed host can take on some operating work. | Keep subscriber data, transactions, consent and incident support where they already work. Compare actual hosting and plugin renewals before changing vendors. |
| The new job stands alone | **Add a companion.** Link the checklist or a separate app. For a headless frontend, use the [WordPress REST API](https://developer.wordpress.org/rest-api/) with the original visibility rules and authorised credentials for protected data. | WordPress keeps publishing and its own patches. The new app needs its own owner, support and deletion path. Removing the button reverses the link. It cannot revoke a downloaded copy. |
| An editorial team can work in a simpler content model | **Trial a section.** Astro and EmDash work directly. Composer adds a starting model, examples and an agent handoff. Compare the same owner edit with and without those conveniences before deciding. | A move changes templates, roles, media, hosting and restore procedures. Retain the original until the editor and service owner verify each one. |

A theme developer can rebuild an isolated layout. A no-code client may depend on editing it visually. A merchant needs to finish a refund. A marketing editor needs a preview, accurate search metadata and a usable mailing list. The agency owner has to price the next upgrade and handover, even on the tenth similar site.

## Evidence for a move

The [publisher walkthrough](https://maestro.loftwah.com/migration-example) shows what happened in the earlier, separate import. The editor saved two changes, checked that a draft stayed private and published deliberately. After source shutdown the reader could still open the published story. The [full observations](../../../labs/wordpress/weekender/OBSERVATIONS.md) distinguish the 1.2 to 1.3.1 upgrade, a fresh 1.3.1 import and a smaller 1.5.0 WXR test. This checkout declares and installed EmDash 1.7.0. We did not rerun those imports on 1.7.0.

The following limits come from [the importer guide](https://docs.emdashcms.com/migration/from-wordpress/), [content import](https://docs.emdashcms.com/migration/content-import/) and [plugin porting](https://docs.emdashcms.com/migration/porting-plugins/) checked 20 December. They describe upstream behaviour. Recheck the installed version before a client trial.

| Boundary | What to verify and who owns it |
| --- | --- |
| WXR or authenticated Exporter | A public URL can help inspect the site. It cannot transfer private entries. Inspect author mapping, status, redirects, dates and future publishing. Pending and private items can become drafts. Password protection needs a new plan. Compare the original permissions with signed-out reads. [#166](https://github.com/loftwah/app-composer/issues/166), [#113](https://github.com/loftwah/app-composer/issues/113). |
| Blocks and content | Gutenberg and Classic conversion needs an edit and render check. Inspect reusable sections, dynamic blocks, embeds, shortcodes and page-builder layouts. Do not count stored markup as working server logic. Keep Elementor in WordPress until rebuilding a representative page is affordable. [#167](https://github.com/loftwah/app-composer/issues/167). |
| Fields and business data | WXR analysis can suggest fields without bringing across all post metadata. Exporter can copy matching ACF values. Nested values may still reference WordPress IDs. Try a repeater, related post and attachment after changing IDs. Map Meta Box, custom post types, tables, taxonomy and search indexes individually. Keep the source when the relationships cannot be reconstructed. [#21](https://github.com/loftwah/app-composer/issues/21). |
| Publishing details | The old fixture needed category and media repairs. Check navigation, custom menu hosts, tags, authors, captions, comments, revisions, multilingual links, canonical URLs and search results. An image visible while WordPress runs proves little. [#165](https://github.com/loftwah/app-composer/issues/165). |
| Extensions | For each [plugin job](plugin-comparison.md), choose core, a reviewed package, independent app, retained WordPress service, custom work or no replacement. Drop work obsolete on static output. A sandbox needs declared capabilities. A native plugin runs with application trust. Neither route executes PHP plugins unchanged. Test a missed email, spam, denied access, consent and keyboard access before accepting a form. [#365](https://github.com/loftwah/app-composer/issues/365), [#369](https://github.com/loftwah/app-composer/issues/369). |

## Repeatable handover

1. Give each client a separate repository, billing owner, host account, domain, previews and recovery contact. Reuse templates and test cases. Keep credentials and records separate. Name who can revoke the agency’s access.
2. Ask the editor to change a paragraph, replace a picture, preview at phone width, publish, then find the old revision. Check old URLs, media and a private item signed out. Retain the WordPress reference until both agree. The earlier lab demonstrated a bounded editing path. Separate real client training and account transfer remain untested.
3. Price migration, manual repairs, editor training, staging, plugin replacements, backups, support and incident cover. Record both teams’ active minutes next time. No comparable human timing or universal savings came from this trial. [#170](https://github.com/loftwah/app-composer/issues/170).
4. Restore files and records into a clean destination. Rehearse a failed update, subscriber access and rollback with the old site still available. Reconcile writes before switching back. Keep WordPress if restore or the business workflow fails. Do not infer hosted readiness from a local export. [#9](https://github.com/loftwah/app-composer/issues/9).

## Repeat the companion trial

Use the existing [local lab](../../../labs/wordpress/weekender/README.md) on its supported Mac setup. Start a fresh run and wait for the native export. In another terminal run these commands. The extra page changes only that disposable source. Do not reuse it for the baseline import. Do not start a tunnel.

```sh
run="$PWD/output/wordpress-weekender/run.json"
node scripts/wordpress-lab.mjs companion --run "$run" > "$PWD/output/wordpress-weekender/page.json"
node tests/weekender-companion.browser.mjs "$PWD/output/wordpress-weekender/page.json"
node scripts/wordpress-lab.mjs down --run "$run"
```

Verify cleanup.json. Repeat after changes to WordPress, the public reader, board format, importer or client theme. For [#355](https://github.com/loftwah/app-composer/issues/355), [#168](https://github.com/loftwah/app-composer/issues/168) and [#297](https://github.com/loftwah/app-composer/issues/297), show the button first. The user keeps the site, controls the link and can open the file offline. The migration is a separate decision.
