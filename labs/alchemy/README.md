# Keep Wrangler for Composer

Decision for [#317](https://github.com/loftwah/app-composer/issues/317), 28 December 2026. Starting point [4850e8ce](https://github.com/loftwah/app-composer/tree/4850e8cef60bfc64ae057337fca7026c399bf929). Qualify a separate local sample only. Leave Get Ready, Init and existing deployments on Wrangler. An adapter would need to improve the existing path without a second owner for resources, credentials or recovery.

| Decision | Current path | Question for Alchemy 2.0.0-beta.88 |
| --- | --- | --- |
| Packaging | Wrangler 4.158.0, Astro 7.5.3, EmDash 1.7.0, custom Worker and generated assets | Can the [plain Worker](https://alchemy.run/cloudflare/compute/workers/) keep its handler and typed bindings without moving the runtime to Effect 4.2.2? |
| Data | [Wrangler config](../../wrangler.jsonc) pins compatibility 2026-10-13, D1, R2, KV, services and a distinct preview | Prove D1 reads and writes. Treat secret delivery, other bindings and the complete EmDash build separately. |
| Identity | Named Workers and separately owned data | A [profile](https://alchemy.run/environments/profiles/) selects credentials. A stage names a state partition. Neither separates rows in a shared [Preview database](https://developers.cloudflare.com/workers/previews/resources/). |
| Rollout and recovery | [Deployment script](../../scripts/deploy.mjs) and existing release verification | Require a source hash, packaged artifact, provider version, traffic split, rollback target and independent data recovery. A local build only proves part of this. |
| Drift and cost | Existing resource inventory and operation journal | Local [state](https://alchemy.run/state-store/) needs its own backup. Remote bootstrap adds services, permissions and recovery obligations. Never let inspection create those resources. |

The [getting started guide](https://alchemy.run/getting-started/) calls for Node 24.11.1 or later, or Bun. Test Node 24.21.0 and Bun 1.4.3 separately from Composer's Node 26.14.0. The installed Node 24 falls below this checkout's 24.22.3 floor. Keep Composer's engine policy intact.

## What the trial changed

**Defer the adapter.** A typed Worker can use `Cloudflare.InferEnv` to catch a missing D1 binding at build time. Its plain async handler ran unchanged with Wrangler. Alchemy also produced a useful local diff. On first start it reported two creates and a binding change. On restart the queue stayed put and the Worker updated. The data survived. These benefits do not justify adding another state store and toolchain to Composer.

The direct [EmDash entry probe](emdash.ts.fixture) bundled with the same installed `@emdash-cms/cloudflare@1.7.0` entry used by [Composer](../../src/worker.ts). Its output still imported `virtual:astro:app`, `virtual:astro-cloudflare:config` and `virtual:emdash/room-engine`. Those modules need the framework build. A passing bundle command alone would have missed that. A future trial could feed a complete Astro build into Alchemy. That would still need to preserve the asset directory, PluginBridge, scheduled handlers, compatibility flags, named service entry points, version-aware secrets and release checks. None of those gained a new deployment path here.

The [locked pilot](package-lock.json) uses `alchemy` and `@alchemy.run/cloudflare` at [v2.0.0-beta.88](https://github.com/alchemy-run/alchemy/tree/2de9f7785a9089e270d93730e3172e7e50094e6c), both Effect platforms at 4.2.2 and TypeScript 6.0.3. The [upstream documentation snapshot](https://github.com/alchemy-run/alchemy/tree/2de9f7785a9089e270d93730e3172e7e50094e6c/website/src/content/docs) accompanies the live links. Seven distinct `@distilled.cloud` packages in the lock request Effect `~4.1.7` while Alchemy requires `~4.2.0`. npm warned during install. The two ranges have no overlap. The [bundler probe](bundle.mjs) also depends on a version-specific Rolldown entry point. The root manifest, lock, services and default release steps have no Alchemy dependency.

## Replay from the repository root

Use an already reviewed Composer checkout with the normal `pnpm install --frozen-lockfile` dependencies. The root manifest pins pnpm 12.25.1. The local verification used existing installed dependencies on Node 26.14.0. The shell reported pnpm 11.25.0. The separate lab requires macOS with `sandbox-exec`, Node 24.21.0 with npm 11.19.0, Bun 1.4.3 at `~/.bun/bin/bun`, and unused loopback ports 48191 and 48192. The commands below use the existing mise installation. Never run an imported stack.

```sh
node --test labs/alchemy/limits.test.mjs tests/{agent-proposals,resource-journal-model,connection-encryption,agent-grants,stacks-database,owned-resources,provider-operations,stack-resource-content}.test.mjs
"$(mise where node@24)/bin/node" labs/alchemy/replay.mjs
```

Read [the exact intent](intent.json) and [the replay](replay.mjs) first. The replay takes no arguments. It installs the lab lock from the npm registry inside a fresh temporary directory with install scripts disabled. Child tools receive a new home and an allowlist of environment variables. The build and hosted plan cannot connect out. Local servers can use loopback and local sockets. The EmDash probe links the existing package only after the local servers stop. No agent grant, login, hosted subscription, cloud write, GitHub Action or background service is required. The test removes its own directory, including both databases and local state, and checks removal. If interrupted, stop only the child processes for that run and confirm the exact temporary path and owner before removing anything.

### Local receipt

The 28 December run passed 117 Node tests, including 13 pilot tests. Both tools started a real local workerd D1 simulation with an empty queue. `PUT /queue/manuscript` returned 201 then 200. A malformed ID returned 404 and DELETE returned 405. The original queue held one draft. The preview started empty, accepted a different draft and left the first queue unchanged across restart. Alchemy recorded separate `dev:` D1 IDs, a local provider, the all-zero account sentinel and matching Worker bindings. Wrangler used separate persistence directories. Neither test establishes hosted data isolation. Bun and Node produced identical Alchemy JavaScript. The CLI, typecheck and D1 runs used Node.

| File | SHA-256 |
| --- | --- |
| Worker source | `f6492e103693a0bd22cb24aff2619a13ded282f1e66a87172576f4e701bf73bc` |
| Stack source | `89eed820b3f89d3b9ed075ce68837f7a57557887c2d6a297329428d945063149` |
| Wrangler dry-run entry | `4fddea58121117a4b0c7161c56ba69b8c49d978e91bfa4ac35e1a0814e9efbe5` |
| Alchemy entry on both runtimes | `f42a91133dc9fd021f596b7c65ae78bc7956b4cf678db9ac4ca58b94c6d61a06` |

## Where a hosted request stops

With explicit profile `no-cloud`, stage `local-test`, CI mode and `Alchemy.localState()`, the CLI loaded the stack and state, then stopped at **Computing plan** with `Missing required env: CLOUDFLARE_ACCOUNT_ID`. The lab has no approved disposable provider account, matching credential or budget. Do not substitute the installation account or a default profile. There is no provider diff, HTTPS endpoint, deployment ID, traffic shift, provider fault trial, remote rollback or hosted cleanup receipt. The local test created no hosted resources to remove.

[Local state](https://github.com/alchemy-run/alchemy/blob/2de9f7785a9089e270d93730e3172e7e50094e6c/packages/alchemy/src/State/LocalState.ts) can contain plaintext and does not provide a shared writer lock. The disposable fixture contains no secrets. With [Cloudflare state](https://alchemy.run/state-store/), a first interactive plan, dev or deploy can create an account-wide Worker, Durable Object with SQLite and Secrets Store entries for the token and encryption key. CI expects a provisioned store. A profile can persist credentials locally. Before considering that service, obtain separate owner approval for the account, scopes, ownership, spend cap, backup, retention, access rotation and tested restoration. Require independent provider reads for drift and serialize changes. There is no evidence of atomic recovery across providers.

## Review a request in EmDash

Open [Connections](https://composer.loftwah.com/_emdash/admin/plugins/composer-stacks/connections) and expand **Deployment options for a new app**. Inspect the full request and identifiers before copying it to a trusted local agent. The workspace, account and environment are installation context. They confer no permission. The local sample has no verified release, usage, cost or drift. Consult App resources for recorded ownership and Stack status for build evidence. A separate [release receipt](https://github.com/loftwah/app-composer/issues/11) identifies the deployed Composer version.

| Existing authority | When considering a new app |
| --- | --- |
| [#310](https://github.com/loftwah/app-composer/issues/310) and [agent grants](../../migrations/0016_agent_proposals.sql) | Match workspace, app, immutable environment ID and kind, provider account, approved profile, stage, store and physical resource IDs. Local and preview grants permit proposals only. Production is disabled here. A version URL changes code selection. A persistent named Worker needs its own bindings. Cloudflare Previews can share D1 rows whenever the IDs match. |
| [#219](https://github.com/loftwah/app-composer/issues/219) and [resource operations](../../migrations/0024_resource_operation_recovery.sql) | The [resource schema](../../migrations/0006_stack_resources.sql) accepts Guestbook only. It rejected DraftQueue. A future extension must bind each provider resource and Alchemy identity to the existing resource and operation, source revision and immutable release receipt. Never register a synthetic Guestbook to claim Worker ownership. |
| [Existing release guard](../../scripts/deploy.mjs) | Inspect the source and environment first. Authorise any state bootstrap separately. Review the actual provider diff against owned IDs and the exact source. Require fresh approval before apply. Verify the serving HTTPS version, binding isolation and recovery before accepting a release. A failed or unacknowledged effect stays unresolved until an independent read reconciles it. |

[Negative cases](limits.test.mjs) reject extra input, unknown profiles, other accounts, stale approval fields, imported code, adoption, destruction, remote state and existing resources before running a stack. Partial and interrupted state tests use fictional provider results. The real SQLite journal rejects a second open operation and replay of the original ID. The [resource tests](../../tests/stack-resource-content.test.mjs) exercise lost acknowledgement and exact-request recovery against a local service double. No customer code runs. [Adoption](https://alchemy.run/cli/deploy/), manager changes, [Kubernetes](https://alchemy.run/kubernetes/setup/), AWS and shared account bootstrap remain outside this trial.
