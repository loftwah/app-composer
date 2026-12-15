# What does batching cost a job that needs a receipt?

Optional follow-up for [evaluation #601](https://github.com/loftwah/app-composer/issues/601) and [storage #1357](https://github.com/loftwah/app-composer/issues/1357). No managed trial has run. Start with the [four local deliveries](../../public/articles/receipt-replay.sql) to check the expected outcomes. A retry must preserve the original receipt. A conflicting digest must produce a visible error.

## Freeze the input

Use a fresh test namespace for each run. Generate 10,000 fictional completions numbered 1 to 10,000 in order. Assign project by remainder modulo 10, job by integer division by 10 and event ID `done`. Use a 1 KiB payload padded with zeros after the decimal sequence number, its SHA-256 digest and a synthetic object key. Skip media uploads. Immediately repeat every tenth completion. After each hundredth repeat, send that same ID with a different digest. Expect 10,000 receipts, 1,000 intentional retries and 10 conflicts.

Save the input checksum, schema, indexes, consumer revision, region, service settings and price date. Send 100 original completions per second with their extra deliveries. Repeat each case three times on fresh data, rotating the order. Record any backpressure and drain time.

## Compare the same finish line

- Use individual D1 commits as the baseline. Compare [D1 batch transactions](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch) of 25 deliveries or 500 ms, whichever comes first.
- Route each project to one [SQLite-backed Durable Object](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/) with the same receipt constraint and one transaction per delivery. Report the different coordination scope.
- Feed the same D1 batch consumer via [Queues](https://developers.cloudflare.com/queues/reference/delivery-guarantees/). Keep the same batch limits. Time queue acceptance separately. Acknowledge only after commit or a recorded conflict.

Measure from first submission until an authoritative read confirms the committed result. Use the D1 primary or the owning object. After each hundredth original, check that key and read the latest ten jobs in its project. Keep durability settings fixed and record differences the service controls. Mark non-equivalent trials separately.

Repeat with an interruption after the commit containing original 5,000 and before its acknowledgement. Retry outstanding deliveries from the saved input. After draining, compare every key and digest, including the conflict log. Count unexpected duplicates, missing or changed rows and retries separately from injected cases. Measure time to catch up.

## Report the trade-off

Publish each run's committed receipts per second, p50/p95/p99 submission-to-confirmation and read latencies, peak backlog, recovery time, storage growth after draining, billable units and estimated cost per 10,000 receipts. Record unavailable figures as unknown. Billing units cannot tell you how many bytes the engine rewrote. Keep any local engine trials separate from managed results. Require an approved isolated target and spending limit before a managed trial.
