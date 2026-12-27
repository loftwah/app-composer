# What can we verify from Port’s receipts?

Run PORT-RECEIPT-01 from the App Composer root with the project’s Node version.

```sh
node benchmarks/port/receipts/index.mjs
node --test tests/port-receipts.test.mjs
```

Both commands run offline. The first prints 23 results and exits unsuccessfully on a mismatch. The four controls change copies in memory. Each must accept the original and reject the changed pass count, missing hidden result, negative estimate or leftover resource.

To compare against a local clone containing [the pinned Port revision](https://github.com/acoyfellow/port/tree/37138276ba02d8eb59a52bf57aaefc6a02bd24a1), install Composer’s locked development dependencies first. Port needs no installation.

```sh
node benchmarks/port/receipts/import.mjs /path/to/port
```

The importer reads Git objects at the pin and parses TypeScript literals. It leaves both working trees alone. It compares the [fleet report](https://github.com/acoyfellow/port/blob/37138276ba02d8eb59a52bf57aaefc6a02bd24a1/proof/fleet-search/report.json), [tiered report](https://github.com/acoyfellow/port/blob/37138276ba02d8eb59a52bf57aaefc6a02bd24a1/proof/tiered-pull/report.json), metadata, deployment definitions and smoke evidence with [the saved import](imported.json). Each full run has a SHA-256 digest of its JSON.stringify representation. The projection omits trial output, agent identifiers and smoke logs. The same ten-seat winner appears in two reports and counts once.

## Reading the results

- The first 12 checks compare one-seat and ten-seat groups across six architectures. The next five cover the overlapping winner, task mix, commands, final state and separate Python escalation. Two more verify the shape inventory and saved input against the article data.
- [The article data](summary.json) keeps Port’s pass counts. Each seat that passes every hidden test counts towards hiddenPassed. The visiblePassed field uses the same rule for visible tests. The strictPassed field requires a reported pass and both complete sets. For pull-fleet seat 5, sku-glob passed its hidden tests and 10 of 11 visible tests. Requiring both changes that group from 9/10 to 8/10. The other groups keep their scores.
- Each shape lists Port’s stage, installation status, components, limits and proof path at the shared revision. Among 23 matching smoke files with successful steps, 22 date the smoke step before setup. Only agent-room records setup, smoke and teardown in order. The three remaining shapes have fleet records. A status of ready describes Port’s metadata. Local readiness remains untested.
- Shape cost is the ten-seat estimate in USD per upstream acceptance, or null without a measured group. The calculation includes all attempts and projected infrastructure. A group with zero passes has no per-acceptance price. The separate Python run took 93.123 container seconds and sits outside the winning group. Port recorded 281 unpriced orchestration turns. Total spend and actual billing remain unknown.

This replay incurred no provider spend. It checks imported evidence. It did not provision resources, call a model, run Port’s workloads or independently inspect teardown.

Port © 2026 Jordan Coeyman. Source metadata and receipt extracts are used under the [MIT licence](LICENSE).
