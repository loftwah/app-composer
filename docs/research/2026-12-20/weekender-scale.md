# When the market page gets busy

20 December 2026 · [Assessment #361](https://github.com/loftwah/app-composer/issues/361) · [Raw measurements](weekender-scale.json) · [Lab runner](../../../tests/weekender-scale.browser.mjs)

**Stay on WordPress.** A fictional local publisher has just been linked from a popular market listing. Readers need to find the time and open a checklist. Its editor needs late corrections to reach everyone. A warm page cache handled this short burst. Moving the public page adds a second place where the wrong opening time can survive.

First, protect the origin and confirm readers can complete the task. Compare anonymous hits with bypassed requests, read error logs, inspect PHP worker queues, opcode cache and slow SQL before buying capacity. Rate limit abusive paths without blocking readers or editors. Purge after publishing and check the page signed out. Keep login, preview, private pages, carts and personalised responses outside the public cache. If invalidation fails, bypass it and keep the source available. Ask the host about its [APO integration and purge rules](https://developers.cloudflare.com/automatic-platform-optimization/about/) before layering caches.

## What ran

[Weekender](../../../labs/wordpress/weekender/versions.json) ran locally in OrbStack. WordPress 7.1.3, PHP 8.3.35 and MariaDB 11.4.8 served four public stories, four restricted or unpublished stories, three pages and three media items. A fictional editor created a fourth page through WP-CLI 2.12.0, saved a draft and published a Buttons block. WordPress owns the text and permalink. Maestro owns the linked [public checklist](agency-handover.md). The link needs no account. Neither the trial nor the comparison replaces a store, member area, form, inbox, search, mail delivery, plugin, custom PHP or page builder. Inventory those contracts individually before offering migration.

Three paths used the same loopback HTTP listener. One fetched WordPress every time. One served the actual WordPress HTML from a 60-second anonymous memory cache. One served an Astro 7.5.1 static build containing the published heading and exact checklist link. That smaller page omits navigation, theme and other WordPress assets. All three had to return 200 with the right time and link in HTML without JavaScript. The test clicked the link in Chrome and intercepted it locally. The [separate two-width journey](companion.json) checked actual delivery, download and editing on Maestro. Load stayed on this Mac.

## Two short bursts

Each path ran a 32-request ramp at concurrency two, 128-request burst at eight and 160-request sustained phase at four, twice with reversed route order. The table shows time to response headers as a TTFB approximation. The [raw pairs](weekender-scale.json) give millisecond times to headers and completed body, with nearest-rank p50/p95/p99 summaries. All 1,920 workload checks passed. The 640 cached requests all hit after a single 59.1 ms fill. The origin was already running.

| Path | First burst p50 / p95 / p99 ms | Second burst p50 / p95 / p99 ms | Completed requests/s in each burst |
| --- | --- | --- | --- |
| WordPress uncached | 912 / 1404 / 1707 | 1099 / 1511 / 1801 | 8 / 7 |
| WordPress cached | 1.50 / 2.95 / 3.32 | 1.01 / 3.08 / 3.20 | 4,622 / 6,932 |
| Static Astro | 0.67 / 1.06 / 1.30 | 0.51 / 1.03 / 1.89 | 11,126 / 13,322 |

These rates extrapolate short local samples on a shared machine. They cannot predict sustained capacity. Ten concurrent docker stats samples showed WordPress at roughly 50–55% CPU and 100–104 MiB, MariaDB at 4–6% and 96–97 MiB. Both had 384 MiB limits. Origin work dominated misses. PHP worker queues, database saturation and the effect of hosting elsewhere remain unknown. A 390-pixel Chrome 159 run per path observed LCP of 80, 84 and 28 ms in table order, CLS zero and one 48 ms interaction each. These are synthetic observations, insufficient for field INP or device claims.

The editor added “at six” to the heading in 975 ms including CLI startup. WordPress immediately served the correction. The cache and static page both passed a deliberate check for the **old** heading. A purge and refill took 15.2 ms of request time. Building Astro again took 623 ms excluding deployment. Both then showed the correction. The first static build took 384 ms. No automatic purge or remote deployment was tested.

The fixture refused all nine preview, cookie and authorization probes with 404 and no-store. The four nonpublic source URLs also returned 404. This fail-closed test listener does not implement authenticated traffic. A production edge must pass legitimate signed-in requests through to the authorised origin. Test variants by host, language, identity and preview, and verify purge across regions. A local hit says nothing about rankings, regional crawler latency or cache propagation.

## What would change the call

- **Hybrid** earns a trial when the independent job needs its own release schedule. Keep editorial control in WordPress. Only consume published fields, remove the route on unpublish, and alert on a missed rebuild. Keep the last verified build and a switch back to WordPress. A stale cancellation notice must be withdrawn immediately. No follow-up autosync was installed.
- **Move** only after a representative restore, staff acceptance and measured operational savings. The [actual native EmDash import](../../../labs/wordpress/weekender/OBSERVATIONS.md) needed corrections for image descriptions and category hierarchy. Private and pending became drafts. A separate upgrade still contacted a retired media source. These failures block unattended migration. The successful reconciled case does not qualify this page or a hosted migration.
- **Hold hosted performance claims.** For [#1038](https://github.com/loftwah/app-composer/issues/1038), compare default and [Smart Placement](https://developers.cloudflare.com/workers/configuration/placement/) with the same regions and warmup. Trace query count, rows and time per request. Batch dependent work, verify indexes with query plans, cache public objects by publication revision, then compare [route cache](https://developers.cloudflare.com/workers/runtime-apis/cache/) misses, hits and invalidation at several locations against the static build. Reject any option that serves a draft or stale withdrawal. No Worker, APO, D1 or remote SSR timing was measured.
- Validate [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) with actual CPU, memory (128 MB), subrequest and payload distributions. The one static file fits the paid 100,000-file and 25 MiB per file limits. [D1](https://developers.cloudflare.com/d1/platform/limits/) caps each paid database at 10 GB. Benchmark primary write queues before cutover. [Sessions](https://developers.cloudflare.com/d1/best-practices/read-replication/) can use read replicas. Check read-after-write with bookmarks. No evidence here warrants changing database or asking for new infrastructure.

## Ownership costs in USD

Illustration at 20 December 2026 rates held flat. Assume one site, 100,000 monthly page views, 10 GB origin and 80 GB CDN transfer, 2 GB site files. [Kinsta](https://kinsta.com/pricing/) shows $35 monthly after promotion for one install with 20 GB server and 125 GB CDN bandwidth. Ignore discounts. Assume the host supplies caching. No separate APO purchase. Allow $15 monthly on each path for backup, logging and external services, pending actual quotes. No paid plugins in this fixture.

Use [Workers Paid](https://developers.cloudflare.com/workers/platform/pricing/) at $5/month on both alternatives, including headroom for a dynamic companion. [Static assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) alone need no paid invocation. Assume at most 100,000 dynamic requests at 10 CPU ms each, one 1 GB [D1](https://developers.cloudflare.com/d1/platform/pricing/) with 10 million rows read and 100,000 written, and 2 GB [R2 Standard](https://developers.cloudflare.com/r2/pricing/) with 5,000 writes and 100,000 reads monthly. Assume unused included allowances on this account. Reprice shared usage, builds, monitoring, overages, tax, vendor support, enterprise terms and data residency before procurement.

| Option | Setup hours | QA and cutover | Training and eventual exit | Monthly upkeep | Monthly total | 12 months | 24 months |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Stay | 5 | 3 | 4 | 2 h | $200 | $3,300 | $5,700 |
| Hybrid | 16 | 8 | 8 | 3 h | $280 | $5,760 | $9,120 |
| Move | 56 | 24 | 16 | 2 h | $170 | $9,240 | $11,280 |

Assume $75/hour for engineering including assisted work, testing, editorial time and support. Charge all one-time hours including exit once. No extra tool subscription. Moving spends $6,300 more upfront to save $30 per month, breaking even after 210 months under implausibly stable conditions. One extra hour of monthly support eliminates that saving. Hybrid costs more at every horizon here. These are planning assumptions for [#170](https://github.com/loftwah/app-composer/issues/170), not measured labour or an invoice.

## Open gates and next steps

[Migration lab #166](https://github.com/loftwah/app-composer/issues/166) and [correctness #167](https://github.com/loftwah/app-composer/issues/167) need a clean restore, exact private visibility, media and revision reconciliation, a staging preview, failed publish and rollback with concurrent writes. The publisher must agree loss and recovery targets. Time an independent restore and verify acknowledged writes before promising them. A WXR export alone cannot do that.

[Governance #359](https://github.com/loftwah/app-composer/issues/359) and the client operator must test least privilege, MFA or SSO, revocation, tenant separation, audit retention, dependency updates, vendor residency, WAF rules, abuse limits, alert delivery and on-call escalation. All remain unknown here. Ask who can withdraw a post at midnight, where backups live and which supplier answers an outage. Require review before any [cutover #1018](https://github.com/loftwah/app-composer/issues/1018).

For [#358](https://github.com/loftwah/app-composer/issues/358), [#355](https://github.com/loftwah/app-composer/issues/355), [#360](https://github.com/loftwah/app-composer/issues/360) and [#168](https://github.com/loftwah/app-composer/issues/168), offer the decision in the existing WordPress role guide. Keep the site if the cache works. Link one independent tool if useful. Rehearse a move only when a specific job still fails. Keep this as a guided report until actual clients ask for repeated assessments. No scanner or new onboarding portal. Recheck after a traffic mix, plugin, role, runtime, pricing, region or publishing change.

## Repeat

Use the supported Mac [lab setup](../../../labs/wordpress/weekender/README.md) with pinned images and project dependencies. Use a fresh ignored folder. Run the controller in one terminal and wait for the local export. Never expose this trial through a tunnel.

```sh
mkdir -p output/scale-trial
node scripts/wordpress-lab.mjs run --run "$PWD/output/scale-trial/run.json"
```

In another terminal, stop only this controller after the checks, including after failures. Inspect cleanup.json for dockerDownSucceeded and rootRemoved.

```sh
run="$PWD/output/scale-trial/run.json"
node scripts/wordpress-lab.mjs companion --run "$run"
node tests/weekender-scale.browser.mjs "$run" > output/scale-trial/trial.json
node scripts/wordpress-lab.mjs down --run "$run"
```
