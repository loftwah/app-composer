# Self-hosted workerd for App Composer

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
