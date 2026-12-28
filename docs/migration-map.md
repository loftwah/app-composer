# Check a migration handoff

[Migration Map](https://composer.loftwah.com/migration-map/) runs locally after loading. Keep your plan, report, CSV and test observations private. A plan can include original links, reasons and source notes. Supply only public links. Never enter credentials.

## Compare two inventories

Import a source CSV or a WordPress 1.2 export. For a local WordPress export, confirm the public HTTPS origin before import. The editor retains original addresses and uses that origin with the supplied paths. Mixed origins require manual review.

Under **Compare destinations or an earlier plan**, paste or select a UTF-8 destination CSV. Use up to 200 entries and 512 KiB.

```csv
url,locale,kind
https://weekender.example/about/,,page
https://weekender.example/about/editorial-policy/,,page
https://weekender.example/weekend-guide/,,page
```

The language can be blank. Use page, asset, redirect, protected or error. Redirects, protected resources and error pages cannot stand in for final public pages. Review language, case and slash variants. Check missing entries against a second source before assuming a page disappeared.

Save a version 2 plan to retain the list. Removing the list returns to the version 1 format and removes those checks. An earlier plan is a separate comparison. The private report includes the comparison, while only decisions you explicitly copy become part of the current plan. To recover a decision, select the entry and restore its original values, or reopen the saved plan.

## Check the files offline

Download the plan, review report and, for a plan with moves, the Bulk CSV together. In a prepared Composer checkout run the independent file check.

```sh
node scripts/check-migration-export.mjs migration-plan.json migration-review.json bulk-redirects.csv
```

Omit the final argument for a plan with no moves. This checks exact file hashes, row order, fields, decisions and any supplied observations. A local match cannot prove who produced a file or that a rule is active. A failed observation remains a failed observation even when the files match.

Use **Check a separate routing receipt** to prepare the template. A tester with existing authority records exact observed addresses and statuses, the account label, release, environment and UTC time. Remove untested entries. Inspect missing entries and unexpected hops. An unrelated page or an error shell can return 200. Verify content and canonical addresses separately. Editing the plan invalidates the receipt.

Before changing any route, confirm rule precedence, old domain control, TLS renewal, rollback and the required 404 or 410 responses. The CSV covers exact moves only. The tool never installs rules, changes DNS or contacts a supplied address.

## Choose a Workers static export

Select **Workers static assets** to use a version 3 plan. It keeps the original entries, destination inventory if present, and the selected execution mode. Versions 1 and 2 still open in Bulk mode. Check the newly selected mode after opening a CSV or WordPress export.

Use one HTTPS origin and literal ASCII paths. The file pairs source paths with full HTTPS destinations so HTTP requests can reach HTTPS in one hop. The source cannot contain a query. Each target must include a fixed public query label, such as `/new/?via=archive`, to replace incoming parameters. A bare destination can forward a preview token. Use Bulk for dropping the query entirely. Give WordPress ID links, retained parameters, filters, host-specific routes and paths handled by code to the Worker or rules owner. Always resolve a previous redirect to the final equivalent page.

The export writes one move per line with an explicit status. Prefer 301 or 308 for a permanent move. The static format also supports 302, 303 and 307. An omitted status would mean 302. This editor accepts 200 entries, far below the [Workers limits](https://developers.cloudflare.com/workers/static-assets/redirects/) of 2,000 static and 100 dynamic rules. It rejects lines over 1,000 characters. It does not import arbitrary rule files or generate wildcards, placeholders or rewrites.

Save the private plan, review report and `_redirects` together. In a prepared checkout run

```sh
node scripts/check-migration-export.mjs migration-plan.json migration-review.json _redirects
```

Review the complete existing file with the site operator before any merge. The earliest matching rule matters. Static rules can mask an existing asset. Worker code may handle the route instead, and earlier zone rules can change what the browser sees. Record who will renew the old domain and TLS certificate and who will keep the redirect service running after WordPress stops. Keep a rollback version and test in a fresh browser because permanent redirects can be cached.

## Follow two different Weekender exercises

Under **Try two Weekender migrations**, inspect seven kept addresses. They are the public paths in the [fictional WordPress fixture](https://github.com/loftwah/app-composer/tree/main/labs/wordpress/weekender). The sample substitutes an example host. The [source-off observations](https://github.com/loftwah/app-composer/blob/main/labs/wordpress/weekender/OBSERVATIONS.md) cover seven public 200 responses, four nonpublic 404 responses and three media files. This is historical evidence for the independent EmDash target.

Then open the two static moves. **Compare the recorded Weekender check** reads the [standalone exercise](https://app-composer-migration-map.loftwah.workers.dev/weekender-demo/) observations from 28 December 2026, release `093226cd85a2fcc62326b1e13789f69bcf38305c`. Both old links gave one permanent response and the expected English page. The observations apply only to the matching private plan hash. Editing clears them. Following an example link opens the public host. The editor never contacts it to test an import. The recorded HTTPS moves used relative destinations. On that release HTTP requests stayed on HTTP. Export again for full HTTPS destinations. The slashless path `/weekender-demo/guide` returned 404 and the encoded `/%67uide/` variant under the same prefix required a 307 before matching. Treat both variants as unsupported. Check alternate hosts, account Bulk and custom domains separately.

## Take a summary into Init

Open [Init](https://composer.loftwah.com/init#migration-handoff) and choose the private plan, up to 2 MiB. You can select its matching review report, up to 8 MiB, at the same time. Check the file hashes, decisions, counts and blockers. Select **Attach summary to this brief** only if you want them in the current agent handoff. The original URLs, reasons and files stay out of the brief. It grants no access and activates nothing. Editing the app or clearing the plan removes the summary from the current brief. Earlier copies stay unchanged.
