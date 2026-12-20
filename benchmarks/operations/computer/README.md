# Keep the local executor for suite exports

**Defer Computer for this task.** Both routes recovered all four files of evidence across two projects. Direct local files needed less setup and took about 1–2 ms to edit and verify each report. The same warm operation in a local Computer workspace took 21–24 ms. Revisit when a project needs a durable remote workspace across devices. This run measures neither hosted latency nor remote availability.

## Reproduce #994

Run from the checkout with its frozen pnpm install. The optional comparison uses Node 26.14.0, the locked esbuild 0.28.2, Miniflare 5.20261208.1 and workerd 1.20261208.1. The installer needs registry access. The task needs no account, provider key, private source or deployment.

```sh
(
  set -eu
  scratch=$(mktemp -d)
  trap 'rm -rf -- "$scratch"' EXIT
  npm install --prefix "$scratch" --cache "$scratch/npm-cache" --ignore-scripts \
    --legacy-peer-deps --no-fund --no-audit --no-save \
    @cloudflare/computer@0.11.6 capnweb@0.12.0
  node benchmarks/operations/computer/replay.mjs "$scratch"
)
```

The handoff fixture creates two fictional owners in disposable SQLite. Each accepts a proposal to turn a repository suite into a portable list of checks with a binary checksum. The existing Composer handoff stays marked `not-performed`. The local harness runs the fixed task against copies, using the same handoff ID for both arms and rechecking the accepted proposal and current source before every operation. No admin or API backend is enabled.

## Observations on 20 December 2026 UTC

Source was `1748b8fd`. Production reported `099a7c25` during review. This is a local comparison only. Each row records one run. Times are milliseconds.

| Project | Executor   | Cold to ready | First edit and export | Warm edit and export | Reopen and export | Payload bytes |
| ------- | ---------- | ------------: | --------------------: | -------------------: | ----------------: | ------------: |
| FLOW-01 | Node files |          1.73 |                  1.86 |                 1.29 |              0.47 |        23,478 |
| FLOW-01 | Computer   |        152.84 |                 23.88 |                23.38 |            123.24 |        23,553 |
| OBS-01  | Node files |          1.18 |                  1.72 |                 1.10 |              0.45 |        18,207 |
| OBS-01  | Computer   |        128.81 |                 21.58 |                21.62 |            122.30 |        18,282 |

Cold includes creating the client and saving the suite. Each edit includes independent verification. Reopen follows client disposal, including full workerd shutdown in the Computer arm. Node stays running. Payload counts UTF-8 JSON across the task boundary for the entire trial including fault checks. The extra 75 bytes cover the Computer egress check. Headers, internal filesystem traffic and the shared proposal fixture are excluded. Computer also needed two adapter files (116 lines) and an in-memory 893,777-byte bundle built once in 27.17 ms. No hosted resources, model calls, repeated inference or billable deployments. Workers AI and signed asset delivery remain untested under this local-only authority.

Both arms matched on every revision. Fresh handoff IDs change the output hashes between runs. The harness prints full SHA-256 values for source, JSON and binary. These prefixes identify the recorded final pair for each source.

| Source  | Handoff                              | Suite        | JSON         | Binary       |
| ------- | ------------------------------------ | ------------ | ------------ | ------------ |
| FLOW-01 | 2cfbe059-9211-408a-b7c1-cb764a2a859d | 36969ff0e0bb | 84fd7e804f27 | d1f2362246e2 |
| OBS-01  | 4aca47f7-ea1f-498a-b284-904a97318087 | d549745c91b2 | a5a2ed2d5cc5 | 2b91d45d14f0 |

## What survived

- The first restart with only the old `durableObjectsPersist` option lost `/workspace/report.json`. Miniflare 5 needs an explicit persistence root. With both resource paths set to the disposable directory the new client read revision 4 after the harness dropped the acknowledgement. The harness owns retries. It reads first and never repeats the write. This recovers data only. No running execution resumed.
- Two concurrent requests for revision 2 went through a single writer. One saved and the other saw a conflict. The test provides no distributed lock or atomic multi-file commit.
- Both wrong-workspace reads and writes failed at the Composer boundary. An aborted edit stopped before dispatch. Cancelling the downstream export stream after 20 characters left an invalid fragment. A fresh export matched revision 3. In-flight write cancellation and network transfer resumption remain unproven.
- The only Worker bindings were SQLite Durable Object `LAB` and dynamic loader `LOADER` with `nodejs_compat` at 2026-10-13. Codemode has no global outbound access. Its fetch failed and the outer service denies outbound requests. Public requests get 404. Limits are four seconds by default, five maximum and eight retained executions. The trusted Node task only uses local files. Neither arm qualifies hostile code.
- The harness disposes the clients and fixture and removes each task directory in finally blocks, including on failure. No containers, images or sessions remain. If removal fails, check the exact temporary path in the exception and remove only that run's directory after the client stops.

[Computer's status table](https://github.com/cloudflare/computer/blob/3e4f9cebbb84e19a268fc6cf0088e917aee0db25/packages/computer/README.md#status) marks Workspace, SQLite files and Codemode stable. Container execution and interrupted execution recovery remain experimental. Neither Sandbox nor Containers was installed in this project. The [Sandbox migration guide](https://developers.cloudflare.com/sandbox/sdk/migrate/) moves lifecycle ownership to the application Durable Object in 1.x. This task needs no shell or extra tools to justify that lifecycle. The #772 review, #717 source choices and #597 delivery authority stay with their owners.
