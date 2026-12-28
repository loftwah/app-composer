# App Composer: free SEO pilot

A real, read-only first slice for **App Composer itself**. Part of #29 and #50. No subscription, third-party SEO data, new service, agent publishing authority, GitHub Actions, or API credentials.

## Run

```sh
pnpm seo:pilot
mkdir -p output && node scripts/seo-pilot.mjs --json > output/seo-pilot.json
node --test tests/seo-pilot.test.mjs tests/seo-workbench.test.mjs
```

The checker requests `robots.txt`, `sitemap.xml`, and up to 256 same-origin sitemap URLs in four 64-page windows at `https://composer.loftwah.com`. It checks declared indexability, page responses, title/description, canonical, h1 structure, Open Graph and Twitter metadata, duplicate titles and non-HTML documents. Redirections, invalid/private/external sitemap entries, oversized bodies and network errors are findings, never followed or silently ignored. It does not crawl discovered hyperlinks, log in, fetch external resources, mutate production, or use a model. All responses are data, never agent instructions.

Exit `0` requires complete coverage and no error-severity finding. Warnings still require review. Exit `1` means partial coverage or error findings. If `sitemap.xml` is unavailable the audit returns **no assumed page results**. A CLI run is live evidence only when a network-capable environment completes it. Unit tests use synthetic fixtures and must not be described as a live site check.

## Review and recheck

Administrators can open **Project analytics → Search visibility → Check my site**. The browser checks its own canonical hostname without cookies. For the other host use the CLI and open the report locally. The checker requests public page paths and catalogue slugs only, with four simultaneous reads at most. It honours disallow prefixes conservatively. A change to either robots.txt or sitemap.xml between windows or at the final check stops a complete result. The one-window library function retains its 128-page cap.

Open a rule, inspect the affected addresses and compare a page in [Link Check](https://share.loftwah.com/). Save the public report before leaving. A review request contains rule and URL evidence only. An agent can propose a source diff with a preview and rollback plan. Use existing source review, release controls and [release evidence](https://github.com/loftwah/app-composer/issues/11). After release compare two full checks of the same site with `node scripts/seo-pilot.mjs --compare earlier.json later.json`. Imported reports are unverified. A missing URL never clears a finding.

On 28 December 2026 at 07:22 UTC (18:22 Melbourne) the public check covered 160 Composer URLs and found three duplicate title pairs. The old window stopped at 128. The candidate distinguishes the Dispatch example, the Tool Call Race replays and the Tinnitus Lab video from their articles or benchmark. Substituting the three local previews into a second check changed three titles and cleared six page findings. This is preview evidence. Maestro had nine eligible URLs and three known social card warnings on the Academy export.

## Search Console

The workbench has no OAuth connection. A parent domain visible in another account or tab does not establish an authorised feed. [Search Analytics](https://developers.google.com/webmaster-tools/v1/searchanalytics/query) returns top rows and can omit data. Use an authorised 28-day Web report grouped by query then page. Keep the unfiltered rows together. The local question view applies `^(how|what|why|when|where|which|who|can|should|is|are|does|do)\b` without regard to case and sorts by impressions. Review relevance before proposing an edit. Follow up after a comparable 28-day period with the same property, country, device and pagination. Missing rows cannot establish lost traffic.

Open a local JSON file of at most 2 MiB and 2,500 rows. Use this fictional example as a wrapper for the exact query parameters and response rows. CTR is a fraction. Use the matching hostname’s Domain property or root HTTPS prefix, with no credentials. The report does not accept mixed hosts or a broader parent property. Only the current public route list and catalogue paths qualify. Keep the original export private. Search rows stay in the tab and are excluded from the public report and agent request.

```json
{
  "contract": "composer.search-export/1",
  "property": "sc-domain:composer.loftwah.com",
  "startDate": "2026-11-01", "endDate": "2026-11-28",
  "timezone": "America/Los_Angeles", "retrieved": "2026-12-03T10:00:00Z",
  "type": "web", "country": "all", "device": "all",
  "dimensions": ["query","page"], "filter": "all",
  "partial": false, "startRow": 0, "rowLimit": 100,
  "rows": [{"keys":["how to try a fictional fixture","https://composer.loftwah.com/learn"],"clicks":1,"impressions":100,"ctr":0.01,"position":8}]
}
```

For manual [Crawl Stats](https://support.google.com/webmasters/answer/9679690), supply `contract` equal to `composer.crawl-observation/1`, `property`, `retrieved` and two ordered non-overlapping objects named `before` and `after`. Each has ISO dates `from` and `to`, integer `requests`, numeric `averageMs` or null, and notes up to 200 characters or null for `status`, `types`, `purpose`, `examples`, `errors` and `capacity`. Use categories instead of identifying details. The [API catalogue](https://developers.google.com/webmaster-tools/v1/api_reference_index) offers URL Inspection for an indexed snapshot, separately from these owner observations. No sitemap submission or indexing request runs here.

## Why a local pilot instead of installing Conqueror?

- Our existing [Link Check](https://github.com/loftwah/app-composer-linkcheck) owns individual public page inspection, rich previews and versioned report interchange. Do not duplicate its user-facing editor or remove its allowlist.
- #29 owns the public content/technical SEO contract, including canonical, sitemap and privacy. This pilot provides read-only site-wide evidence against that contract.
- #112/#116 own creator-scoped private analytics. This pilot collects no visitors or performance data.
- [Every App OpenSEO](https://github.com/every-app/open-seo) and [duckduckdeploy OpenSEO](https://github.com/duckduckdeploy/openseo) are reference implementations to assess for later opt-in use; their search-data integrations may cost money even when the code is MIT-licensed. Do not bundle or host them without a reviewed compatibility, licensing, dependency, security and cost decision.
- [Conqueror's agent skills](https://github.com/Shipper-dot-now/conqueror-skills) demonstrate keyword research, competitor analysis, clustering and reviewable WordPress revision workflows. Skills are guidance, **not** a trusted data feed or a publishing grant. Composer should use native EmDash draft/revision/permission controls when later implementing equivalent skills.

The 28 December source review kept the existing scanner. [Every App](https://github.com/every-app/open-seo/tree/326d05619022b6d31d6cf99f086730af4c6767bc) uses DataForSEO for paid data (MIT, Ben Senescu). [Duckduckdeploy](https://github.com/duckduckdeploy/openseo/tree/12b525400539f980668d088ff7154236a2376e88) adds a Docker and Postgres installation and paid lookups (MIT, OpenSEO contributors). [Conqueror](https://github.com/Shipper-dot-now/conqueror-skills/tree/bc29941600fcb685969c93f5cfbc6d6f93519f3a) separates an unauthenticated audit skill from account-backed MCP research (MIT, Ben Senescu and Conqueror). Keep scope selection, evidence grouping and reviewable diffs. No third-party install, credentials or copied code.

## Maestro and the SQA-01 trial

Run `node scripts/seo-pilot.mjs --maestro --json` to select the other owned host. Both modes use the same limits. A sitemap cannot switch the target. [Live findings and query history](evaluations/discovery-20261220.md)

**Keep the existing pilot.** On 20 December 2026 the [SEOmator package](https://www.npmjs.com/package/@seomator/seo-audit) advertised 8.1.0, Node 20.18.1 or later and MIT. The [reviewed source](https://github.com/seo-skills/seo-audit-skill/tree/f43ba12d65898cea8f043ec2d87fc413c4ca9e0c) covered 8.0.1. We tested whether explicit coverage and individual failures were enough to decide what to fix. We have no evidence that a second crawler improves our two tasks. No third-party install, third-party scan, licence redistribution, browser exception or paid provider. Require a fresh package and network review before considering an adapter.

Run `node benchmarks/runner.mjs --suite SQA-01` for the [offline cases](../benchmarks/suites/sqa-01.mjs). The public catalogue keeps the specialist trial marked unrun. The fixture supplies HTTP responses to the production parser. The first run missed both duplicate tags. After the fix the eight rows returned all nine expected page findings and no additional findings in the selected rule set. The control supplied a description and one canonical link. Missing metadata, conflicting tags, noindex, redirect, 429, 503 and script-only rendering each had separate expectations. The parser reads server HTML only. Other preview warnings were outside those denominators. These are author-labelled regression examples.

The fixed transport recorded every request. Neither out-of-scope location was requested. Redirection stopped at the response. A one-page limit and an unavailable sitemap both returned incomplete coverage. No script or subresource runs. The fixture has no real DNS, browser, project accounts, external reports or user-provided targets. It does not qualify those boundaries for a general crawler. Run `node --test tests/seo-pilot.test.mjs` for independent size and scope controls. The local run has no subscription, inference or network cost. Traffic, search positions and browser performance are unavailable.

On the live [Maestro sitemap](https://maestro.loftwah.com/sitemap.xml) both the pilot and [Link Check's parser](https://github.com/loftwah/app-composer-linkcheck/blob/227e739/src/inspection.ts) read the same seven page titles, including the new homepage wording. Use Link Check to examine individual cards and the pilot for sitemap coverage. The three Academy warnings concern one empty page. Defer its artwork to the export owner. No human usability session, secondary site rollout or external adapter was attempted. Keep [#397](https://github.com/loftwah/app-composer/issues/397) responsible for product work.
