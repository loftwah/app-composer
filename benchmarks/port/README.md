# Replay the Port comparison

[Rescore the ten tasks](https://composer.loftwah.com/articles/port-fleet#rescore) or use [Benchmarks Studio](https://composer.loftwah.com/benchmarks/suites#port-fleet-01). Use Node 26 with this checkout’s locked dependencies. The Git and Python comparison uses macOS tools. Check the results for blocked steps on another host.

```sh
node benchmarks/runner.mjs --suite PORT-FLEET-01
node --test tests/port-*.test.mjs
```

- [Port receipts](receipts/README.md) cover six architectures at two sizes, one separate escalation, 26 metadata records and four controls. Compare [the import](receipts/imported.json) with [acoyfellow/port](https://github.com/acoyfellow/port/tree/37138276ba02d8eb59a52bf57aaefc6a02bd24a1). [MIT licence](receipts/LICENSE).
- [Scheduling trials](queue/README.md) use a fixed workload. The ten-job example uses seed 1469 and a cold start. The separate upstream probe needs a local checkout at the exact revision.
- [Release rehearsal](exec/README.md) uses local workerd and Node. Inspect the plan before keeping a receipt. Only the fixed, trusted task is supported.
- [Recorded run](../results/port-fleet-01.json) names the commit and prior pack state at execution. The [suite](../suites/port-fleet-01.json) now points to that run. No live fleet, customer deployment, cloud container or inference call was attempted. No approved disposable account and all-inclusive cost limit were available.

Keep independent receipt checks and per-attempt accounting. Defer adopting the hosted coordinator until restart, container changes and the meaning of retry charges can be verified on a disposable account. A new coordinator in a local process started empty. That does not establish a fault in a running service. Keep the probe reproducible here. There is no proposed upstream patch or external announcement.
