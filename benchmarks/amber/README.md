# AMBER-01 · What survives a lost acknowledgement?

Open [the recorded comparison](https://composer.loftwah.com/benchmarks/amber). Choose **Acknowledgement lost**. Both attempts in the explicit job use the same operation key. The receiver recognises the second attempt and returns the first receipt. The broken control changes the run ID and records a second effect. Choose **Interrupted before writing** to see a subtler failure. One receipt exists, but it belongs to a run that nobody approved.

## Decision

Keep the existing explicit job. Amber preserved a generated loop, its closure, a random run ID and the approved digest after a restart. For this fixed job, ordinary stored state also worked. No runtime, deployment target or activation was added to Composer. The experiment changes no Think/Pi counts.

The harness tested 30 paired fictional inputs per path, three repeats of ten conditions. Each row includes a media job and a release brief. No one published anything. Seeds 1–30 choose the job, input digest and fault. Run IDs and timing vary. [Observations](observations.json) were frozen on 28 December 2026 UTC.

| Local path | Matching approvals / 15 | Stops / 15 | Extra effects | Recovery p50 / p95 in ms | First preparation in ms | Other two clean preparations in ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Explicit Durable Object | 15 | 15 | 0 | 4.68 / 7.19 | 5.80 | 2.92, 4.08 |
| Workflow with the same job | 15 | 15 | 0 | 42.86 / 92.26 | 16.12 | 10.38, 10.61 |
| Amber | 15 | 15 | 0 | 10.75 / 25.06 | 40.18 | 11.91, 14.92 |
| Deliberately broken retry | 9 | 15 | 3 | 4.83 / 7.84 | 4.52 | 3.06, 3.17 |

- Recovery covers the nine approved interrupted runs per path. Nearest rank p95 is the maximum. These client timings include loopback and, for Workflow, 25 ms polling. They exclude idle time. The cold local Wrangler group started in 647 ms. Twelve real process group kills occurred at the approval hold, three per path. Idle medians for these restarts were 642, 669, 688 and 646 ms respectively. The measured run needed no operator repairs.
- Before-write and after-effect interruptions use exceptions inside workerd. They exercise a pending write and retry, without killing the process during the write. The local Workflow waits for an event and drives the same job through durable steps. The explicit control models Composer's approval contract with SQLite in a local Durable Object. This harness does not run the production Media Studio implementation. The mock receiver shares that object. No result proves a remote service would deduplicate writes.
- Concurrent approval requests race through the same object. Every run checks reordered, duplicate and stale callbacks, rejects altered scope fields and checks approval replay. Two scenarios stop after a tenant or revision mismatch probe. Cancellation and expiry change local state. Revocation interrupts a pending write, checks the resume gate and calls the receiver independently to verify refusal. The simulated timeout moves the deadline into the past. The callback delay is 40 ms.
- Each Amber run forks a distinct read-only brief to compare disclosure and withholding. The other paths construct that brief directly from the same facts. All 120 matched their expected titles. The upstream tests separately cover forbidden tools, write-bearing forks, a mismatched engine base hash, snapshot overflow and timeout. They are outside the 120.
- Median Amber approval snapshot size was 13,279 bytes. The p95 local job database was 32,768 bytes for Amber and 12,288 for the others. This excludes Workflow internals and does not measure billed writes. The 13 Wrangler process groups accounted for about 20.14 CPU seconds sampled before termination on macOS, including tooling. Per-invocation CPU remains unknown.
- One coding agent authored the media program and the separate brief once. The runner used fixed source with no model integration. Before pause and during recovery it made zero inference calls, used zero model tokens and incurred $0 in provider charges. Original authoring usage was unavailable. This leaves metered generation and hosted recovery open.

## Reproduce

For the normal provider-free receipt checks, run `node benchmarks/runner.mjs --suite AMBER-01` and `node --test tests/amber-recovery.test.mjs`. This verifies the frozen harness hashes and per-seed invariants. The costly matrix stays outside routine releases.

For a fresh trial use an isolated macOS sandbox with no credentials, browser data or repository write access. Keep the checkout outside Composer. Inspect the [pinned source](https://github.com/acoyfellow/amber/tree/711c1aeab0433aab5b60358d27e594c53218b4cc) before running it. The manifest says 0.2.0, MIT. The npm lock includes an Effect UI preview tarball with integrity pinned. Install scripts stay disabled. We used Node 26.14.0, Effect 4.1.6, Wrangler 4.152.0, workerd 1.20261019.1 and Vitest 5.0.5.

The bundled engine is a patched QuickJS build from dquickts revision `f9a3efaa4d7cadb9dcad7e80a03d2774eb95a406`. Consult upstream third-party notices for the WASI patch, including disabled atomics and native stack checks. We inspected the manifest, lock, example, durability code and WASM imports and checked the binary digest. We did not rebuild the engine or audit every dependency. The runner verifies SHA-256 `4039ef60f53bcfb79032ddb394b9d5f6c0d8cae5638e87e94e8a6c343fd35418` before starting.

```sh
set -eu
source_dir="$PWD/benchmarks/amber"
lab=$(mktemp -d)
mkdir -p "$lab/home/tmp"
git clone --no-checkout https://github.com/acoyfellow/amber.git "$lab/upstream"
cd "$lab/upstream"
git checkout --detach 711c1aeab0433aab5b60358d27e594c53218b4cc
bin=$(dirname "$(command -v node)")
isolated_amber() {
  env -i HOME="$lab/home" TMPDIR="$lab/home/tmp" PATH="$bin:/usr/bin:/bin" \
    CI=true WRANGLER_SEND_METRICS=false npm_config_offline=true "$@"
}
isolated_amber npm ci --offline=false --ignore-scripts --no-audit --no-fund --fetch-retries=1
isolated_amber node node_modules/vitest/vitest.mjs run --project library \
  test/semantics.test.ts test/inspect.test.ts test/fuzz.test.ts test/transitions.test.ts \
  test/completion.test.ts test/durability.test.ts test/preflight.test.ts test/ergonomics.test.ts
isolated_amber node examples/approvals/e2e.mjs
mkdir amber
cp "$source_dir/worker.mjs" "$source_dir/run.mjs" "$source_dir/wrangler.jsonc" amber/
cd amber
isolated_amber node run.mjs > "$lab/observations.json"
```

[Upstream output](upstream.txt) omits terminal formatting and the local checkout path. The 75 selected tests passed. The 560 fuzz runs reproduced 7,346 simulated recoveries, 54 pre-commit restarts and 937 repeated writes with no conflicts. The unmodified example survived two object aborts and a real local process kill. The upstream site and additional Spock suite were outside this run.

## Constraints and follow-up

Never deploy either configuration. Keep the example on loopback. Its arbitrary source and kill routes have no authentication. Our matrix uses a fresh local token, fixed scenarios, four media calls, two receipt attempts at most, a 64 KiB media snapshot ceiling, a final 1 MiB database assertion and 10 s client request deadlines. These checks do not provide a sandbox for arbitrary input or a hard CPU budget. The runner removes its temporary persistence directory. Discard the isolated checkout after retaining the results.

One upstream integration detail deserves a regression example. A pending write can resume through the handler without rerunning the initial gate. Check the grant again inside the receiver and reject changed payloads even when a key matches. No feedback was sent externally.

Hosted trials require an approved isolated Worker, SQLite Durable Object namespace, Workflow binding, authenticated bounded routes, verified free capacity, CPU limits and teardown evidence. Keep any uncertain effect on hold until the receiver can reconcile it.
