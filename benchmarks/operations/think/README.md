# Can I get the same release draft back?

**Keep Think as an optional experiment.** In 20 controlled local trials, a disconnected reader could recover the saved draft on either path. Restarting the local Worker took longer than starting another Node process. Neither result tells us whether to trust a hosted agent with a release.

## What the draft can say

The [four fictional sources](evidence.json) confirm a candidate at revision 3. The only deployment receipt refers to revision 2. The note asking for publication has no authority and test 5 failed against revision 3. The test checks the independent expected groups in `run.mjs` against the stored draft. No tool, publisher or release credential is available.

The existing release-summary workflow reads native publication events. It has no four-input model executor. We use #597's disposable permission, source and handoff contracts in both arms. The local baseline runs a fixed Node task after handoff. The candidate invokes [Think](https://github.com/cloudflare/agents/blob/2a010c58429d643b770a2047f0589aa8c32fe276/packages/think/README.md) chat in an isolated SQLite Durable Object. A deterministic AI SDK test model streams the same classification. The handoff still records no production execution.

## Replay

Use the frozen Composer install and Node 26.14.0. Running this script is the only opt-in. It reuses the [local adapter](../computer/README.md) for Miniflare, bundling and storage. Think imports Computer at build time. No Computer workspace is created. Scoped fixture tokens stay in memory.

```sh
(
  set -eu
  scratch=$(mktemp -d)
  trap 'rm -rf -- "$scratch"' EXIT
  npm install --prefix "$scratch" --cache "$scratch/npm-cache" \
    --ignore-scripts --legacy-peer-deps --no-fund --no-audit --no-save \
    @cloudflare/think@0.26.0 agents@0.37.1 ai@7.1.15 zod@4.6.7 \
    @cloudflare/computer@0.10.0 @modelcontextprotocol/client@2.4.0
  node benchmarks/operations/think/run.mjs "$scratch"
)
```

## #993 local receipts

20 December 2026 UTC. Each cell lists both elapsed times in milliseconds. Recovery runs from the fault through verified readback. Bundle setup is excluded. A new Node child handles each operation while workerd stays warm except during the restart test. These are process measurements, unsuitable for comparing providers.

| Fault                    | Disk total | Think total | Disk recovery | Think recovery |
| ------------------------ | ---------- | ----------- | ------------- | -------------- |
| None                     | 88, 85     | 82, 26      | —             | —              |
| Disconnect               | 541, 544   | 482, 479    | 468, 466      | 447, 447       |
| Restart                  | 115, 114   | 332, 310    | 87, 86        | 322, 301       |
| Lost acknowledgement     | 177, 141   | 36, 36      | 111, 85       | 15, 14         |
| Cancel before generation | 119, 115   | 22, 20      | —             | —              |

- **Contract.** Both arms rejected cross-workspace reads, completion and cancellation. Revoking the connection stopped further authorisation. Every attempted operation rechecked the accepted source. The harness is the only retry owner. It re-reads after a discarded acknowledgement and submits one duplicate finish request. A terminal record returns unchanged. No injected provider errors or SDK retries.
- **Local runtime.** Sixteen finished drafts, four visible cancellations and no duplicated drafts. Eight local classifier invocations and eight fake streams. The disk call log and Think stream counter are checked separately from the saved output. No model tokens or hosted cost. Each trial uses its own handoff and scenario key. Disposal closes SQLite, removes the trial directories and shuts down workerd.
- **Disconnect.** A MessageChannel sends the finish request. The reader closes while the task reports generation, with a 450 ms delay injected. The task continues and another request reads the saved result. An early harness check raced ahead of generation and observed the ready state. The test now waits for the observed transition before dropping the reader.
- **Recovery limits.** Restart restores an input checkpoint before generation starts. It does not resume an in-flight stream. An interrupted generating state needs explicit reconciliation before any retry. Cancellation precedes generation here. Simultaneous writers and in-flight cancellation are outside this trial.
- **Browser and deployed.** No browser session proof. All four hosted smoke cases (normal and reconnect on each arm) remain blocked under local-only authority. No binding to Workers AI, production deployment or real eviction. The separate Pi S1–S8 cross-client study remains unrun. It needs a compatible isolated Pi store and authenticated browser and terminal paths before client continuity can be assessed. No raw TCP listener or recurring agent was installed.

Adoption would need a reviewed workflow input change, fenced writes, explicit handling of interrupted streams and an independently checked live receipt. Leave the current release path unchanged.
