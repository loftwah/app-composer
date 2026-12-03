# Maestro discovery baseline before the hostname migration

On 3 December 2026, the live `composer.loftwah.com` Worker served
`19512ceca3b078f36f20ed3dc904c6344350cc24`. The intended `maestro.loftwah.com`
address timed out before returning HTTP from this host. These observations were
made after the public name change and before the hostname migration.
[Live source](https://composer.loftwah.com/build.json) · [Migration #1769](https://github.com/loftwah/app-composer/issues/1769)

## Agent discovery

The homepage named Maestro and advertised the same-origin search endpoint.
The HTML agent page said “Point your agent at Maestro,” while the Markdown
guide served “Point your agent at Composer.” The supported control query
returned sourced Markdown through all three transports: GET, text QUERY and
JSON QUERY. The existing nine protocol and boundary checks passed.
[Agent page](https://composer.loftwah.com/agent) · [Markdown guide](https://composer.loftwah.com/agent.md)

| Search input | HTTP status | Same-origin sources returned |
| --- | ---: | --- |
| Maestro | 200 | 0 |
| Maestro by Loftwah | 200 | 0 |
| App Composer | 200 | 3 |
| deploy owned Cloudflare app | 200 | 0 |

The fixed endpoint serves a public index. It currently gives agents references
for App Composer and leaves both Maestro variants unanswered. Add the public
names as aliases in the fixed index and make the Markdown guide identify the
same public product. Keep existing install and integration identifiers stable.
Then rerun the same queries on both hostnames once the new Worker route is
verified. The task query is a separate example of missed coverage and needs
its own relevance check. [Discovery issue #1776](https://github.com/loftwah/app-composer/issues/1776)

## Crawlability

The read-only SEO pilot checked 128 of 138 sitemap URLs. `robots.txt` and the
sitemap both returned 200. The sample had no error-severity findings and three
duplicate-title warnings. The pilot exited 1 because its bounded sample left
ten URLs unchecked. Search Console indexing, search rankings, click-through,
AI recommendations and actual cold-agent adoption remain unmeasured.
[Google's sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview)

## Repeat this snapshot

Run `node benchmarks/agent-search/probe.mjs output/agent-search-baseline` and
`node scripts/seo-pilot.mjs --json`. The first command records the four queries,
actual response status, same-origin citations and the two public headings.
After verifying the new hostname, pass `--origin=https://maestro.loftwah.com`
to that first command. Compare against this exact source and the
[captured summary](maestro-discovery-baseline-20261203.json).
