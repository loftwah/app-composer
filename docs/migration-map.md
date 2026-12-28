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
