# Port queue and fleet dry runs

[Port](https://github.com/acoyfellow/port/tree/37138276ba02d8eb59a52bf57aaefc6a02bd24a1) inspired these checks. This is a scheduling model with simulated time and integer credits. No inference, provider, hidden model tests, billed leases or production changes. Each seat is a synthetic job. Only the upstream check executes Port code.

## Trial rules

- Use seeds 1469, 1470 and 1471. A seed fixes the job manifest, priority, attempt duration and cost before scheduling. All jobs arrive together. The first seat out of each five needs one retry. The last seat in a ten-seat batch always fails. All other jobs pass. Failures incur charges.
- Compare 1, 2 and 10 seats at width 2 and 3 with zero or one retry. Cold starts add three ticks the first time a slot runs. Warm slots add none. Each attempt reserves ten credits against a shared cap of twenty credits per job, then settles its own cost. Also compare uncapped width and FIFO against weighted dispatch. Age a waiting job ahead of new priorities after four ticks. Break ties in submission order.
- Accept a run only if every submitted key reaches one terminal state, a second count from all attempt receipts agrees with the ledger, no lease or reservation survives, and the peak reservation plus spending never exceeds the cap. Refuse a retry that cannot reserve its full allowance. Test bad receipts, duplicate requests, cancellation, stale completions, restart and tenant mismatch separately.
- Compare successes first, then total charged credits per success, makespan and queue delay. Report nearest-rank p50 and p95 of completion times from submission. Retain every failure. With scripted outcomes this can demonstrate accounting and tradeoffs only. It cannot select a live provider or price a deployment.

## Replay with Node 26

Run from the Composer checkout. The first command compares the deterministic summary with the recorded JSON. The second prints every simulated receipt.

```sh
node --test tests/port-queue.test.mjs
node benchmarks/port/queue/index.mjs --receipts
```

With a clean local checkout of [the pinned Port revision](https://github.com/acoyfellow/port/tree/37138276ba02d8eb59a52bf57aaefc6a02bd24a1), set PORT_DIR to that directory. This separate check needs no install, provider or credentials.

```bash
set -e
nodebin=$(node -p 'process.execPath')
pin=$(cd "$PORT_DIR" && pwd -P)
test "$(git -C "$pin" rev-parse HEAD)" = 37138276ba02d8eb59a52bf57aaefc6a02bd24a1
test -z "$(git -C "$pin" status --porcelain)"
(cd "$pin" && env -i "$nodebin" --permission --allow-fs-read="$pin" --test --test-isolation=none scripts/fleet-search/{coordinator-core,pull-queue,tiered-core,tiered-pull-core,tiered-pull-isolate,tiered-pull-retry}.test.mjs)
cd benchmarks/port/queue
env -i "$nodebin" --permission --allow-fs-read="$(pwd -P)" --allow-fs-read="$pin" upstream.mjs "$pin"
```

The 19 upstream checks passed. The separate probe measured the [coordinator](https://github.com/acoyfellow/port/blob/37138276ba02d8eb59a52bf57aaefc6a02bd24a1/shapes/tiered-pull-fleet/src/tiered-pull-core.ts). Three failed attempts supplied 0.001, 0.002 and 0.008 USD. The coordinator held 0.25 through retry and settled 0.008 on terminal failure. If each input is cumulative that agrees. If each is incremental the sum is 0.011. These inputs cannot establish live billing semantics.

A new coordinator constructed from the same configuration remembered neither the active seat nor the queued one. The [Worker](https://github.com/acoyfellow/port/blob/37138276ba02d8eb59a52bf57aaefc6a02bd24a1/shapes/tiered-pull-fleet/src/index.ts) stores assignment details separately on the seat. We did not evict a live Durable Object.

In our local model one Node process committed a SQLite snapshot and exited. A second process recovered a queued retry, an active lease and its reservation. Expiry charged the full ten credits. The old completion was refused. Four attempts on two jobs settled 19 credits with zero held. This tests checkpoint recovery between single writers. It does not test a crash within a write, distributed concurrency, provider authentication or late invoices. Tenant keys model identity separation only.

Keep per-attempt settlement and a lease check for future experiments. Defer live adoption until actual cost semantics, eviction recovery and workspace writeback are verified.
