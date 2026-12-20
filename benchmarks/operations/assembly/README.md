# When does a reusable component earn its place?

[Benchmarks Studio](https://composer.loftwah.com/benchmarks/suites#assembly) · [Download the board](https://composer.loftwah.com/share/noticeboard-release) · [Comparison #1342](https://github.com/loftwah/app-composer/issues/1342)

A person opening a checklist should see the right board, even when the wrong one also returns HTTP 200. A team asking for a guestbook needs a way to tell whether a lost reply means it should retry. A publication date has to land on the correct local day. Each of those outcomes survives a change of tools. We kept the requirement fixed within each comparison.

| Job | Without Composer | Integrated route | Decision |
| --- | --- | --- | --- |
| Release and recover the same HTML board | Copy alone let two stray files reach review. A custom filename inventory caught both. | The kit caught both and checked file types too. All three paths passed 16 browser checks each. The kit took 272–352 ms, versus 199–209 ms with an inventory. | Keep the inventory for one known file. Use the kit when handing a release to another maintainer. Export the HTML and reopen it independently. |
| Provision separate books and reconcile a lost reply | Direct calls to the pinned Guestbook implementation took 21 ms to create the resources. Callers maintain their own permission checks. | Governed requests took 79 ms. A separate reviewer released three writes. No write happened during review. A peer read failed and a removed editor lost access. One approved item survived export. | Keep direct calls for one trusted operator. Integrate when the requester and reviewer must differ. Never automate self-approval. |
| Publish seven Melbourne calendar dates | A fixed summer offset failed three. Independent Python zoneinfo supplied the reference. | Both Intl and Temporal matched all seven. Median local conversion took 0.09523 and 0.00099 ms respectively. | Use native Temporal when available and swap to Intl on older runtimes. Maintain the seven dates, not a custom rule for daylight saving. |

[Board protocol and raw trials](../responsibility/README.md) · [Guestbook comparison and replay](../../../docs/research/2026-12-20/two-team.md) · [Clock trials](../calendar/README.md)

These were local executions with public or fictional fixtures. The board used automated Chromium, the books used a local service interface and the clock used the runtime API. No model calls, tokens, customer records or new provider charges. No person intervened during the scripted runs. Setup time, reviewer labour, machine cost and ordinary production billing remain unknown. The Guestbook comparison is a single observation. Relative times do not predict hosted performance.

The shared calendar and Guestbook verification fixes reached the production Worker. The board exports are public. None of these tests enrolled a Cloudflare customer or consumed Workers AI. No external MCP, commercial product or managed support contract was necessary for these outcomes. Buy support when a required response window exceeds the team's availability and the supplier can contract for that window at less than the cost of staffing it. No vendor quote or uptime comparison was collected. Keep subscriptions and migration decisions separate.

## Reproduce

Use Node 26 with Temporal and Python 3.9+ with Melbourne zone data. From the repository root run the following. The command checks both frozen records and recalculates the dates against Python. Follow each protocol above for fresh timing runs.

```sh
node benchmarks/operations/assembly/replay.mjs | diff - benchmarks/operations/assembly/results.json
```
