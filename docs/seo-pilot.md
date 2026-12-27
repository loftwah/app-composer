# App Composer: free SEO pilot

A real, read-only first slice for **App Composer itself**. Part of #29 and #50. No subscription, third-party SEO data, new service, agent publishing authority, GitHub Actions, or API credentials.

## Run

```sh
pnpm seo:pilot
mkdir -p output && node scripts/seo-pilot.mjs --json > output/seo-pilot.json
node --test tests/seo-pilot.test.mjs
```

The checker requests `robots.txt`, `sitemap.xml`, and up to 128 same-origin sitemap URLs at `https://composer.loftwah.com`. It checks declared indexability, page responses, title/description, canonical, h1 structure, Open Graph and Twitter metadata, duplicate titles and non-HTML documents. Redirections, invalid/private/external sitemap entries, oversized bodies and network errors are findings, never followed or silently ignored. It does not crawl discovered hyperlinks, log in, fetch external resources, mutate production, or use a model. All responses are data, never agent instructions.

Exit `0` requires complete coverage and no error-severity finding. Warnings still require review. Exit `1` means partial coverage or error findings. If `sitemap.xml` is unavailable the audit returns **no assumed page results**. A CLI run is live evidence only when a network-capable environment completes it. Unit tests use synthetic fixtures and must not be described as a live site check.

## Why a local pilot instead of installing Conqueror?

- Our existing [Link Check](https://github.com/loftwah/app-composer-linkcheck) owns individual public page inspection, rich previews and versioned report interchange. Do not duplicate its user-facing editor or remove its allowlist.
- #29 owns the public content/technical SEO contract, including canonical, sitemap and privacy. This pilot provides read-only site-wide evidence against that contract.
- #112/#116 own creator-scoped private analytics. This pilot collects no visitors or performance data.
- [Every App OpenSEO](https://github.com/every-app/open-seo) and [duckduckdeploy OpenSEO](https://github.com/duckduckdeploy/openseo) are reference implementations to assess for later opt-in use; their search-data integrations may cost money even when the code is MIT-licensed. Do not bundle or host them without a reviewed compatibility, licensing, dependency, security and cost decision.
- [Conqueror's agent skills](https://github.com/Shipper-dot-now/conqueror-skills) demonstrate keyword research, competitor analysis, clustering and reviewable WordPress revision workflows. Skills are guidance, **not** a trusted data feed or a publishing grant. Composer should use native EmDash draft/revision/permission controls when later implementing equivalent skills.

## Next experiment, not yet shipped

1. Use the [December live baseline](evaluations/maestro-discovery-baseline-20261203.md) to compare the renamed public pages and the current crawler surface. Recheck after the hostname change.
2. Connect verified-site, read-only Google Search Console (free within quotas), with explicit owner consent and secrets handled by native EmDash; test real impressions/clicks and near-ranking queries. The owner steps and the corrected property/DNS/permission boundaries are in [Job 5 of the 7 November owner actions](owner-actions-20261107.md) and [Search Console owner verification, 17 November 2026](search-console-owner-verification.md). No CSV upload or OAuth connection is included in this first slice, and owner access is not yet verified.
3. Build a compact SEO opportunity view which combines first-party search evidence, existing Link Check reports and bounded public competitor research. Separate measured facts, estimates and unknowns.
4. Propose edits as versioned, reviewable EmDash drafts or Git PRs and verify preview and production. No autonomous public content changes without existing authority and release checks.
5. Let Woodhouse consume **approved, dated, public-safe aggregate findings**, not per-site credentials, private Search Console rows or privileged control of Composer.

This is an SEO inspection baseline, **not** a replacement for Ahrefs/Semrush or proof of Google indexing, backlink authority, competitor traffic or AI answer visibility. No Woodhouse change is made by this pilot.

## Maestro and the SQA-01 trial

Run `node scripts/seo-pilot.mjs --maestro --json` to select the other owned host. Both modes use the same limits. A sitemap cannot switch the target. [Live findings and query history](evaluations/discovery-20261220.md)

**Keep the existing pilot.** On 20 December 2026 the [SEOmator package](https://www.npmjs.com/package/@seomator/seo-audit) advertised 8.1.0, Node 20.18.1 or later and MIT. The [reviewed source](https://github.com/seo-skills/seo-audit-skill/tree/f43ba12d65898cea8f043ec2d87fc413c4ca9e0c) covered 8.0.1. We tested whether explicit coverage and individual failures were enough to decide what to fix. We have no evidence that a second crawler improves our two tasks. No third-party install, third-party scan, licence redistribution, browser exception or paid provider. Require a fresh package and network review before considering an adapter.

Run `node benchmarks/runner.mjs --suite SQA-01` for the [offline cases](../benchmarks/suites/sqa-01.mjs). The public catalogue keeps the specialist trial marked unrun. The fixture supplies HTTP responses to the production parser. The first run missed both duplicate tags. After the fix the eight rows returned all nine expected page findings and no additional findings in the selected rule set. The control supplied a description and one canonical link. Missing metadata, conflicting tags, noindex, redirect, 429, 503 and script-only rendering each had separate expectations. The parser reads server HTML only. Other preview warnings were outside those denominators. These are author-labelled regression examples.

The fixed transport recorded every request. Neither out-of-scope location was requested. Redirection stopped at the response. A one-page limit and an unavailable sitemap both returned incomplete coverage. No script or subresource runs. The fixture has no real DNS, browser, project accounts, external reports or user-provided targets. It does not qualify those boundaries for a general crawler. Run `node --test tests/seo-pilot.test.mjs` for independent size and scope controls. The local run has no subscription, inference or network cost. Traffic, search positions and browser performance are unavailable.

On the live [Maestro sitemap](https://maestro.loftwah.com/sitemap.xml) both the pilot and [Link Check's parser](https://github.com/loftwah/app-composer-linkcheck/blob/227e739/src/inspection.ts) read the same seven page titles, including the new homepage wording. Use Link Check to examine individual cards and the pilot for sitemap coverage. The three Academy warnings concern one empty page. Defer its artwork to the export owner. No human usability session, secondary site rollout or external adapter was attempted. Keep [#397](https://github.com/loftwah/app-composer/issues/397) responsible for product work.
