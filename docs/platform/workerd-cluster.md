# Self-hosted workerd for App Composer

## The list came back. Could the whole site run here?

20 December 2026 · [Evaluation #1874](https://github.com/loftwah/app-composer/issues/1874) · [Measurements and pins](../../labs/workerd-cluster/measurements-20261220.json) · [Trial code](../../labs/workerd-cluster/journey.mjs)

**Keep managed Workers. Try workerd experimentally for a single private job.** A fictional review job collected three public opportunities, exported their IDs and imported the list twice, once through each server. After losing the first server and then the store, a fresh server recovered exactly three rows when storage returned. Starting all of Composer on [workerd v1.20261217.1](https://github.com/cloudflare/workerd/releases/tag/v1.20261217.1) stopped at the first unsupported Wrangler field, `services`. Connecting Composer to Guestbook and Showcase needs a separate configuration.

### What ran where

```mermaid
flowchart LR
  Client -->|anonymous HTTPS reads| Public[Live Composer]
  Client -->|loopback HTTP| A[Local workerd A]
  Client -->|loopback HTTP| B[Local workerd B]
  A <-->|private peer traffic| B
  A --> Bucket[Disposable RustFS bucket]
  B --> Bucket
  Fresh[Empty local directory] --> Bucket
```

The client ran the same [public directory query](https://composer.loftwah.com/opportunities/data.json?limit=3) twelve times per target. Every sorted JSON digest matched. The directory handler and data were unchanged between the measured commits. The local bundle included the actual handler and a fictional review job. Anonymous admin access on the live site returned 302. We stopped before the redirect. The local export required a temporary bearer token and denied anonymous access with 403. A malformed import returned 422 and left the restored list empty. That tests the job boundary. [Native EmDash administration](https://composer.loftwah.com/platform/demo), Access and managed writes need separate evidence.

| Client measurement | Two processes on one Apple silicon Mac | Managed site from the same Mac |
| --- | --- | --- |
| Commit | `13345f5a` | `ff69962b` |
| Median / p95 | 1.47 / 3.65 ms | 452.47 / 963.79 ms |
| Sequential reads per second | 497.55 | 2.27 |
| Resources | 49,824 and 49,248 KiB RSS, excluding RustFS | 12 directory requests, two build checks and one admin read. Server memory and CPU unknown. |
| Setup and recovery | 64.07 s for download, cached image startup, tests and teardown. Confirmed recovery after 18.41 s. | Existing deployment. No redeploy or fault injection. |

Each request opened a new connection. The managed path includes network and TLS overhead. With twelve reads, nearest-rank p95 is the slowest read. In an earlier pass the managed median was 108.42 ms. Use these numbers to budget a client journey, never to rank engines or predict capacity.

The local test used existing equipment with no new infrastructure bill. A continuously running two-node candidate needs about 1,460 node-hours per average month, plus storage operations, backups, network and on-call cover. At an illustrative US$0.05 per node-hour that starts at US$73. At [Workers Paid overage rates](https://developers.cloudflare.com/workers/platform/pricing/), fifteen billable requests above the allowance would add US$0.0000045 before CPU or other services. Neither estimate represents an invoice.

Eight clients made 16 concurrent updates across both listeners. The survivor returned all 17 acknowledged writes including the first and one alarm effect. A write made during the bucket outage returned 500. It was absent on restart. Two retries with its original ID left one stored effect. Stable IDs protect against an ambiguous response. The bucket survived this test. A lost bucket, a peer partition and a regional failure remain untested.

### What can move

| Capability | [celld v0.6.3 research](runtime-qualification.md), never run here | [workerd compatibility](https://workerd.dev/docs/cloudflare-compat/) and local test | Managed Workers baseline |
| --- | --- | --- | --- |
| Recovery and storage | Fleet or bucket durability required separate tests. | Named SQLite objects recovered. D1 and R2 remain experimental. No point-in-time restore tested. | Retain D1 Time Travel and R2 with separate [restore checks](https://github.com/loftwah/app-composer/issues/253). |
| Identity and routing | Trusted operators, external TLS, configuration translation. | Trusted peers, local token only. Service bindings require Cap’n Proto. | Keep Access, app roles and existing service bindings. Only anonymous HTTP checked here. |
| Jobs and sessions | No validated queue, session or workflow contract. | Experimental Workflows and cron. Our alarm is a different mechanism. The Wrangler cluster path excludes KV and Queues. | Preserve managed session expiry, queue retries, workflow checkpoints and scheduled triggers where used. |
| Limits | No proven shared limiter. | Per-instance counters can multiply a quota. | Retain the configured usage limit and recheck across replicas before moving. |

### Who would own a private deployment?

```mermaid
flowchart LR
  Owner -->|authenticated request| Managed[Managed Composer]
  Managed -->|approved input and job ID| Gateway[Private ingress]
  Gateway --> Job[Trusted worker]
  Job -->|approved result| Managed
  Job -->|scoped identity| Store[Regional store and independent backups]
  Job -. separate egress approval .-> AI[Workers AI]
```

On EKS, the platform team would own ingress TLS, private peer networking, workload identity scoped to a fresh bucket prefix, supervision and restore drills. The application team would own authorisation, replay keys, expiry and redaction. Never point a new cluster at celld leadership records. Restore into a fresh prefix and compare exported records before retiring anything. [#252](https://github.com/loftwah/app-composer/issues/252) owns provider qualification. [#217](https://github.com/loftwah/app-composer/issues/217) owns tenant isolation.

For an on-premises health workload keep records, logs, keys and backups inside the approved boundary. Block outbound traffic by default. Even IDs and model prompts need classification before crossing it. A managed AI call would require its own destination, retention and access review. No health data, compliance assessment, model traffic or cloud provisioning occurred here.

### Repeat the comparison

Use the prerequisites below and esbuild 0.28.2 from the existing workspace. The first command keeps the job local after fetching the pinned tools. The optional second command adds exactly fifteen anonymous production GETs on success. It fails if the build changes mid-sample or the catalogue differs. Save the emitted JSON privately for the per-request series. The linked summary excludes those series and all account data.

```sh
export ESBUILD="$PWD/node_modules/.pnpm/esbuild@0.28.2/node_modules/esbuild/bin/esbuild"
python3 -B labs/workerd-cluster/replay.py
COMPARE_PUBLIC=1 python3 -B labs/workerd-cluster/replay.py
```

For release discovery, compare [upstream releases](https://github.com/cloudflare/workerd/releases/latest) and [cluster changes](https://workerd.dev/docs/cluster/) with the pinned receipt. Recheck service routing, clustered sessions and recovery semantics after a relevant change. Update the checksums, rerun the comparison and attach the outcome to [#1874](https://github.com/loftwah/app-composer/issues/1874). The [Discovery question in Decisions](https://composer.loftwah.com/_emdash/admin/plugins/composer-decisions/review?id=workerd-private-job) asks when to run another private trial. No owner vote, migration or Share publication follows automatically.

## Previous trial

The following notes and commands describe the [4 December revision](https://github.com/loftwah/app-composer/tree/5dc8751c08c974911191b45c5dab9b73f4c371c0/labs/workerd-cluster). Use the revised commands above for the current replay.

4 December 2026 AEDT · [Evaluation #1874](https://github.com/loftwah/app-composer/issues/1874)

Keep managed Workers as Composer's supported deployment. Use workerd as the candidate for running one trusted, stateful service on private infrastructure. The new cluster can recover named Durable Objects through an object store. Composer also depends on hosted identity, sessions, media and other Workers, which each need their own compatibility and recovery proof. [Cloudflare release](https://developers.cloudflare.com/changelog/post/2026-12-03-workerd-self-hosted-durable-objects/) · [Pinned workerd release](https://github.com/cloudflare/workerd/releases/tag/v1.20261202.1)

## Fit with Composer

| Dependency | What workerd changes | What Composer still needs |
| --- | --- | --- |
| Worker bundle and routing | Direct Wrangler JSON/JSONC support can start a Worker when its keys are supported. The released binary rejected Composer's current configuration at the first unsupported field, `account_id`. | A target-specific config for the built Worker and exact service graph. Test a public route, a scoped admin action and an asset that reaches the Worker first. |
| Stateful jobs | A named SQLite Durable Object can move between peers with the bucket as the durability boundary. The main Composer Worker has no Durable Object namespace today. | Choose a job whose checkpoints and retries benefit from private compute. Keep stable operation IDs for uncertain outcomes. |
| `DB` and `MEDIA` | D1 and R2 compatibility in workerd is experimental. | Prove schema import, SQL used by EmDash and Composer, media metadata and visibility, deletion and a scoped restore. Managed Time Travel and data exit have separate acceptance in [#118](https://github.com/loftwah/app-composer/issues/118) and [#253](https://github.com/loftwah/app-composer/issues/253). |
| `SESSION`, queues and scheduled work | The launch changelog puts clustered KV and Queues behind Cap'n Proto. The directly consumed Wrangler format has a cluster restriction. Cron and Workflows are experimental. | Qualify session expiry and revocation across replicas, and missed or duplicate effects wherever jobs use a schedule. |
| Independent Worker services and `USAGE_LIMIT` | Cap'n Proto can describe multiple services. Workerd's experimental rate limits are per instance. | Wire the exact Guestbook and Showcase service versions, retain app boundaries and measure the rate limit across replicas. |
| Access, isolation and managed APIs | Operators own ingress, TLS, the peer network and the bucket. Cloudflare Access stays an external identity dependency. Workers AI and Images are unavailable in self-hosted workerd. | Prove issuer, audience, signature and app-role checks, plus denial at the origin. Approve every data flow to an external service. Give customer-authored code a separate hardened execution boundary. |

[Composer configuration at the inspected revision](https://github.com/loftwah/app-composer/blob/7a3a81fe01881353322dc50a8545df5e3d7d2f0f/wrangler.jsonc) · [Runtime compatibility](https://workerd.dev/docs/cloudflare-compat/) · [Cluster configuration](https://workerd.dev/docs/cluster/) · [Trust model](https://workerd.dev/docs/security/)

The historical celld research remains useful for its assumptions about object stores and recovery. Pin future cluster tests to workerd and start them on a fresh bucket prefix. The workerd cluster guide says its leader records use a different format from earlier versions. Treat an existing celld deployment as a migration with its own restore test. [Earlier qualification](runtime-qualification.md#cellds-concrete-configuration-and-recovery-gate) · [Cluster rollout](https://workerd.dev/docs/cluster/#roll-out-a-new-version)

## What the replay recovered

Two macOS arm64 workerd processes used a single disposable RustFS bucket on the same host. The second process read the first process's initial write. Eight clients then sent 16 concurrent writes across both listeners. After the leader was killed, the survivor returned all 17 acknowledged writes and the alarm's persisted effect in about 20 seconds.

While the object store was down, a new write returned HTTP 500. A fresh process with an empty local state directory recovered the earlier effects from the bucket. Retrying the interrupted operation twice left one persisted step. This is a local failure-and-recovery sample with a single synthetic job. [Run receipt](../../labs/workerd-cluster/receipt-20261204.json) · [Upstream durability guarantees](https://workerd.dev/docs/guarantees/)

## Replay the local check

Run this from the repository with Python 3.9+, curl, Git, AWS CLI and a local Docker engine. The runner selects a release binary for Apple silicon or Linux on arm64 or x86-64. The AWS CLI talks to the disposable RustFS container. The versioned workerd binary and RustFS image are pinned in the runner. The only data is a fictional job with named steps.

```sh
python3 labs/workerd-cluster/replay.py
```

The replay sends concurrent writes through two workerd processes, schedules an alarm, kills the first process and checks the survivor. It then stops object storage, attempts another write and starts a fresh workerd process with an empty data directory. The process must recover the earlier steps and accept a retry with the same operation ID exactly once. The runner prints a JSON receipt and removes the temporary files, processes and container.

## When to revisit the deployment decision

A private agent job is the lowest-cost next qualification when a team needs private networking, local compute or a particular data location. Keep the managed Composer control plane in that design and send only explicitly approved job inputs and results across the boundary. Invoking Workers AI through a managed endpoint would be a separate cross-boundary data flow. An on-premises or health workload needs its own data classification, egress and retention decisions.

For an EKS handoff, [#252](https://github.com/loftwah/app-composer/issues/252) owns the exported app, ingress and identity test. Compare the chosen workerd build against the same managed job, then measure rollout, alarm and retry recovery, bucket interruption, operator effort and cost against the workload's requirements. [#253](https://github.com/loftwah/app-composer/issues/253) owns the portable data export and destination restore. The local experiment establishes neither a managed baseline for those comparisons nor provider acceptance.
