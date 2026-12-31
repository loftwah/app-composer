# Should Launch Kit move its profile card delivery?

Keep the bundled asset. The existing deployment already serves the exact PNG without invoking a script. Splitting it out would add another release and rollback. Neither alternative offers a lower marginal delivery rate than zero. The total bill, labour savings and any division of savings between refactoring and provider choice remain unknown.

## Frozen job

On 31 December 2026 UTC the Mac client ran curl 8.7.1 on Darwin, ten separate processes in sequence from Australia against the existing public edge. See [raw rows](cases/launch-card.json) for the URL, build revision, timings and digest. The source is [Launch Kit](https://github.com/loftwah/app-composer-launch-kit/tree/5ea5c7c7257f786f7c59c083ac46dcb89875e5ea), Worker version 0a7e6414-f2af-4524-8a55-bff9b518738a, assetsDirectory dist. No query, cookies, compression, retry or client cache. Edge cache warmth and region were uncontrolled. Repeat with the same revision and compare the hash before using timings.

```sh
for i in {1..10}
do
  curl --max-time 10 -sS -H 'Accept-Encoding: identity' -o card.png -w '%{response_code} %{content_type} %{size_download} %{time_total} %{http_version}\n' https://composer-launch-kit.loftwah.workers.dev/examples/river-typography.png
  shasum -a 256 card.png
done
node benchmarks/runner.mjs --suites benchmarks/cloudflare-composition --suite CLOUD-COST-01 > card-run.json
```

Open the JSON in [Benchmarks](https://composer.loftwah.com/benchmarks/suites#local-result), keep it locally, reload and compare a second run. The runner replays the frozen data offline. Failed checks stay in the result. Ten successful reads support a functional check only. The two upper percentiles are both the slowest request.

| Requirement | Bundled, observed | AWS, modelled | Separate static Worker, modelled |
|---|---|---|---|
| Anonymous TLS, HTTP 200, exact image/png and SHA-256 under one second per sample | 10 of 10 | Unverified | Unverified |
| Only selected public bytes | Public example matched | Private S3 REST origin with CloudFront OAC, require direct origin 403 | Publish selected file only, verify directory allowlist |
| Recover prior build with no lost source | Retain source and prior build | Keep two versions and switch URL back | Republish previous asset bundle |
| Live alternative, rollback within one hour | Recovery time unknown | Blocked pending approved distribution and origin | Blocked pending separate deployment |

The release operator owns hashing, cutover, recovery and cache validation. Use revisioned URLs for alternatives, the same path-only cache key and matched TTL before timing a switch. Check both old and new URLs. No invalidation assumed. The existing URL can change across builds. No public write, tenant data, ordering, queue, database, durable acknowledgement, sampling or runtime model call belongs in this read. A future write needs idempotency, backpressure, exact delivery and restore proof before comparison. A Lambda, managed compute service or edge script would add execution to a byte lookup. CPU and I/O mix stays outside this rate. Equal 100 ms durations can conceal a 99-fold CPU difference. Analytics Engine estimates cannot confirm a single rare failure.

## December 31 list snapshot in USD

- [Static assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) include storage and matching requests on both paths. No run_worker_first. Existing account fees, entitlement, support, domain, logs and shared build costs remain unallocated. A custom domain, paid observability and extra support are outside this job.
- [CloudFront](https://aws.amazon.com/cloudfront/pricing/) Free allows one million requests and 100 GB per month for zero dollars. [Check availability](https://aws.amazon.com/cloudfront/faqs/) among three account slots. The model stops above either allowance. No overage price is inferred. Public provider hostname, TLS and CDN only. No inter-region replication. S3 to CloudFront transfer is included. Account eligibility and credits are unverified.
- [S3 us-east-1 offer](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonS3/current/us-east-1/index.json), effective December 1, version in the fixture. ZWQ6Q48CRJXX4FXE GET $0.0000004, E9YHNFENF4XQBZR6 PUT $0.000005, WP9ANXZGBYYSGJEA Standard $0.023 per binary GB-month. Use the first tier, no storage credits, no minimum commitment. Recheck before a decision. Rates are frozen as observed, with no assumption about later changes.

Assume 100,000 serial successes in a 30-day month, bursts of ten then idle. One origin GET per miss, 1% misses, 2.7426 GB payload plus a 1 KiB header allowance per request. Round misses up. Add one monthly upload and two retained copies. Divide by successes. Twelve copies multiply storage by six. Independent review raised cold misses, plan slots, headers, direct access denial and retry scope. The suite includes cold and retry cases. No alternative has passed the live checks.

Allow two to eight hours for a cutover including tests, dual serving and handback, then zero to an hour monthly for maintenance and on-call. At an illustrative $50/hour that is $100–400 once and $0–50 monthly. Extra transfer, contracts, training, future exit and incident cost are unknown. Even zero effort gives no positive payback at the tested traffic. Existing build, backup and source recovery remain necessary. No invoice, customer savings or measured AWS performance is claimed.
