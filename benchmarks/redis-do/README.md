# What survives a restart?

Ten clients tried to claim the same key. Each also incremented a shared counter. All four local fixtures returned one successful claim and the numbers 1 through 10 exactly once. In a separate test we stopped and restarted the services. The original value survived, a second claim failed, the counter advanced from 1 to 2 and a one-second key had expired. Three scores came back in order, including a tie broken by member name.

[Raw observations](observations.json) · [Workload](workload.mjs) · [Local Worker](worker.mjs) · [Runner](run.mjs) · [Scope and outstanding work](https://github.com/loftwah/app-composer/issues/1346)

## How much did batching change?

Median milliseconds to finish SET, GET, INCR and INCR on 1 January 2027 UTC. Each cell shows individual requests followed by one batch. Each client used its own key in this part of the test.

| Local fixture | 64 B, 1 client | 64 B, 10 clients | 4096 B, 1 client | 4096 B, 10 clients |
| --- | ---: | ---: | ---: | ---: |
| SQLite DO | 6.05 → 1.36 | 19.63 → 4.98 | 4.25 → 1.84 | 20.23 → 6.16 |
| Vado | 4.29 → 1.00 | 23.30 → 5.66 | 3.52 → 0.71 | 14.21 → 4.64 |
| Radish | 2.59 → 1.15 | 17.52 → 4.92 | 2.33 → 0.79 | 14.88 → 6.39 |
| Valkey | 6.34 → 2.13 | 8.13 → 1.45 | 2.69 → 0.78 | 5.61 → 2.08 |

Batching reduced the median in all 16 pairs. Compare each fixture with itself. The three DO paths include loopback HTTP, JSON handling and a Worker RPC. Radish opens a fresh session per request. The standalone server uses persistent TCP connections through Docker. Only the latter demonstrates ioredis compatibility. The timings include client checks. We did not isolate transport cost, randomise order or measure cloud latency.

Each cell pools five trials per mode, giving 5 or 50 sequences. The raw file records elapsed milliseconds, client samples, nearest-rank p50/p95/p99 per trial and completed commands per second over the whole concurrent interval. With at most ten samples per trial p95 and p99 both select the slowest client. All 880 warm sequences passed. A wrong reply aborts the run before it can write a success file. The four cold values measure the first workload after service startup and TCP connection checks. They exclude installation and process startup.

## Reproduce

From the repository root, run `node benchmarks/runner.mjs --suite REDIS-DO-01` to check the frozen evidence offline. To collect new observations, use Node 26.15.0, npm, Git and a local Docker daemon. Run in a fresh temporary directory. Review the pinned upstream code before running it.

```sh
set -eu
lab=$(mktemp -d)
cp benchmarks/redis-do/*.mjs benchmarks/redis-do/package*.json "$lab/"
cd "$lab"
git clone https://github.com/vaishnav-mk/vado.git
git -C vado checkout --detach 275f407f6286fe325d6962f79437fd429147b41f
git clone https://github.com/dhravya/radish.git
git -C radish checkout --detach 98768e8124ca24ec3f76211daa45290392f6eefa
npm ci --prefix . --ignore-scripts --no-fund --no-audit
node run.mjs
printf 'Results and local SQLite files in %s\n' "$lab"
```

The runner checks both clean checkouts, starts authenticated loopback services with a disposable password and removes its own container and volume on exit. Keep the temporary directory for inspection. Use a fresh directory for each run. No Cloudflare credentials or deployment needed. On a second run on Apple silicon with cached packages and image, installation took 1.16 seconds and execution took 4.81 seconds. No paid services used. Earlier attempts needed workers-qb for Vado migrations, a compatible Miniflare constructor and lowercase ioredis pipeline methods.

## What ran

* [Vado by vaishnav-mk](https://github.com/vaishnav-mk/vado/tree/275f407f6286fe325d6962f79437fd429147b41f) ran its WasmHost with Valkey 9.1.1 and the SQLite-backed filesystem. No router, Redis binary or replication. See its Apache 2.0 licence and [NOTICE](https://github.com/vaishnav-mk/vado/blob/275f407f6286fe325d6962f79437fd429147b41f/NOTICE) for Valkey and Michael Kremenetsky’s valkey-wasm BSD notices.
* [Radish by Dhravya Shah](https://github.com/dhravya/radish/tree/98768e8124ca24ec3f76211daa45290392f6eefa) ran its Store and SessionExecutor with a synthetic peer and no cold bucket. Preserve the MIT copyright and permission notice when redistributing. This directory includes neither upstream implementation nor binaries.
* Both adapters handled RESP bytes inside workerd 1.20260730.1 via Miniflare 4.20260730.0, without Wrangler. The SQLite control uses transactions and SQL for the exact fixture operations. Its expiry filter only hides stale reads and its leaderboard inserts fresh members. It does not implement a Redis server.
* Standalone [Valkey](https://github.com/valkey-io/valkey) 8.1.13 used ioredis 5.11.1, append-only persistence and fsync on every write. See the image digest in the raw file. The embedded and standalone versions differ.

Keep native storage for game scores and Media Studio coordination. A reservation and a counter alone cannot prove exactly-once delivery of an external job. Defer a Redis-compatible installer until real clients can use a supported hosted transport. [Transport qualification](https://github.com/loftwah/app-composer/issues/1060) remains separate. We tested clean restarts only. Crash loss, regional reads, replication lag, APAC placement, idle cost and production limits remain unknown.
