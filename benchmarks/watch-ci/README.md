# When should CI ask for help?

[Run both replays in a browser](https://composer.loftwah.com/benchmarks/watch-ci) or try the [local desk and agent tool](../../docs/workflows.md#check-a-public-github-job-from-this-computer). The reader checks public push runs. The archived Rustlings pull request exercises the incident rules separately.

## Repeat the comparison

From a prepared App Composer checkout with Node 26, run these commands.

```sh
node benchmarks/watch-ci/replay.mjs
pnpm check:fast -- tests/watch-ci*.test.mjs
```

Each pair starts with a recorded failed job. The next check sees the same failure. A pause skips one check. A control withholds ancestry proof from a passing run. The failure stays open until a passing descendant is verified. The final check stays quiet.

Each trial opens a new in-memory database. Both routes replay six active observations, read one recorded marker and save one investigation. The code-first route asks a counted fake reviewer once. The comparison asks on every active check. No model runs or tokens. The JSON output separates those requests from the handoff count, duplicate cases and misses. Elapsed time covers the local replay including database setup, with a simulated clock. Runner and scheduler cost are unknown.

The tests also exercise a lost acknowledgement, concurrent polls, changed targets, rate limits, stale results, incomplete logs and pause across separate clients. They use fictional jobs. The [Academy lesson](https://github.com/loftwah/depot-educator-lab/tree/efac0d63d93ec37edf8488b09cbe6aca2d274370/examples/linkarooie-academy/on-call) covers the separate OpenCode automation experiment.

## Check the historical evidence

```sh
node benchmarks/watch-ci/replay.mjs --refresh
```

This optional check uses an existing GitHub CLI login for the two pinned public histories. Each history takes five metadata requests and one log request. The command prints a new receipt without changing the archive or a live watch. If GitHub has expired the logs, keep the existing receipt and replay offline.

The [EmDash failure](https://github.com/emdash-cms/emdash/actions/runs/51042080482/job/157593180961) and [later pass](https://github.com/emdash-cms/emdash/actions/runs/51048699675/job/157616737174) are six commits apart. The [Rustlings failure](https://github.com/rust-lang/rustlings/actions/runs/49137856184/job/151155665604) and [later pass](https://github.com/rust-lang/rustlings/actions/runs/49138051438/job/151156287443) are one commit apart. Each tuple in the archive gives the run ID, job ID and SHA. Both attempts in each pair were first attempts. The reader verified the named step, job, source, workflow, terminal results and merge base. A passing descendant establishes recovery for the selected job. It cannot identify a root cause or certify the current branch.

## Compare ambiguous failures

At 03:49:10 UTC on 28 December 2026 we froze the public observation digest, the two request hashes and the expected rule outputs. Case 1 is EmDash. Case 2 is Rustlings. Run `node benchmarks/watch-ci/triage.mjs` to reconstruct the frozen inputs offline. The [separate answers](./triage.json) came from two Cloudflare Workers AI REST calls to [Clef Flash](https://developers.cloudflare.com/workers-ai/models/clef-flash/). Only the job and failed step names, bounded labels and counts for the two failures entered the model. No raw logs, healthy checks, repeated checks or recognised tenant assertions entered either request.

Both orders recommended inspecting both jobs. Both classified the EmDash job as generic despite its two assertion markers. That loses evidence compared with the rules. Keep the watch model-free. The two requests took 317 and 262 ms, excluding allowance checks. Together they used 1,276 input tokens and zero output tokens. At [3,455 neurons per million input tokens](https://developers.cloudflare.com/workers-ai/platform/pricing/) this is about 4.41 neurons within the free allowance. The explicit free replay checks the configured account and allowance before each request and reserves 1,000 neurons of headroom. It never runs as part of a poll or the offline tests.

## Check the hosted Academy incident

The [Academy receipt](./academy.json) covers nine manual CLI checks of a public GitHub-hosted exercise with fictional data. The [passing job](https://github.com/loftwah/depot-educator-lab/actions/runs/52219128767/job/161480651686) preceded a [failure at step three](https://github.com/loftwah/depot-educator-lab/actions/runs/52219186933/job/161480820530). The first read was inconclusive. The earlier CLI carried over the old job ID in the missing and backoff responses. The receipt labels that ID as historical. The revised CLI leaves observed IDs empty in both cases.

After backoff, the watcher read the 2,947-byte log once. Fern kept two clicks. Moss lost its only click. The local brief suggested checking whether both workspaces shared a key. A separate local check exercised 12 orders of four deliveries and 60 of five. A global key lost one click in every order. Including the workspace passed all 72.

A repeated check and the first check after the repair both observed the failed revision. Neither opened another case. With the anonymous quota nearly exhausted the operator selected GitHub CLI metadata. The next check verified the [passing descendant](https://github.com/loftwah/depot-educator-lab/actions/runs/52219824614/job/161482876831) and current attempt. The following check was quiet. A paused check used no network. The nine commands made 32 metadata requests, one log read and one local inbox entry. No model calls, agent delivery, or scheduler activation. Runner costs were unmeasured.

## Native OpenCode

[The pinned lesson](https://github.com/loftwah/depot-educator-lab/tree/292faed323e2f832514f4447e17fb849544e2aa8/examples/linkarooie-academy/on-call) supplies the read-only MCP tool and recorded rows. Compare the [previous run](https://github.com/loftwah/depot-educator-lab/issues/109#issuecomment-8114621780) with [the compatibility check](https://github.com/loftwah/app-composer/issues/2256#issuecomment-8141440607) and [the upstream record](https://github.com/loftwah/app-composer/issues/1535#issuecomment-8141441231). Check the release feed and automation contract listed in the build agent inventory. Replay both versions if scheduling, state, quiet returns, permissions or delivery change. Keep the previous receipt.

In [native.json](native.json) each Mac arm64 CLI used its own temporary profile. Fire once, restart the active host, pause and restart it again, wait through an interval, then resume. The host must be running. The timer fired every 15 seconds and the fixture advanced five minutes per step. Reads count tool calls. No GitHub calls were needed. Requests reached a local receiver that stored one case per incident before invoking Apple Foundation Models. A lost acknowledgement repeated the delivery. A missing destination left state unchanged and generated a separate pause notice. Model calls and token totals come from local usage records. The answer restated the evidence and failed the diagnosis check. Elapsed time includes the waits. We did not measure electricity or scheduler cost.

The separate 300-second comparison ran for about 55 minutes, including a 305-second pause. Both ledgers show eleven triggers and ten reads. Index 8 fell inside backoff, so the eleven-read assertion failed on both hosts. The observer captured nine tool reads on the code-first route before shutdown. Its final healthy state advanced the successful read time to the last trigger. The comparison route captured all ten. We retained the failed expectation and labelled the inference in the export. No wall-clock claim comes from the accelerated replay.
