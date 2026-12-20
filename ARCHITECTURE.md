# Architecture

For module ownership inside the native editor and maintenance of copied public UI assets, see [Maintaining the source](docs/source-maintenance.md).
## Federated project architecture

Direction confirmed 17 November 2026 from the owner's technical architecture and integration brief. The [product contract](PRODUCT.md#product-purpose) describes the creator experience.

App Composer is the control plane for creating and operating projects across independent systems. Composer owns discovery, project relationships, composition contracts and the shared view of activity and evidence. Each connected system remains authoritative for its own records, operations, permissions, credentials and releases.

[Capability ownership and the noticeboard release trial](docs/portfolio/capability-ownership.md) shows which app owns each change and what another app can safely reuse.

### Choose storage by workload

A completion receipt must survive a retry. A progress counter can usually wait. A file can be much larger than either. Keep the source system in charge of access, retention and deletion across all three. Scope keys to the authorised project and environment. Check current visibility at read time, even when a cached reference still exists.

Composer [binds](cloudflare.config.ts) D1 for relational data, R2 for media and KV as `SESSION`. The [workflow schema](migrations/0012_workflows.sql) and [consumer](src/lib/workflows.ts) scope a run to workspace, recipe, event, account and environment. [Media uploads](src/lib/media-capability-runtime.mjs) write bytes to R2.

For new workloads, consider a SQLite-backed Durable Object when one entity needs to serialise changes, Queues to batch retryable deliveries, KV for read-heavy values that can lag and an analytics service for telemetry. Keep receipts in the authoritative store. SQLite orders keys in B-tree pages. An LSM engine buffers changes and merges sorted runs later. Both can trade extra writes and space for cheaper reads. Compare durability, consistency and recovery on your workload before adding another engine.

[Storage overview](https://composer.loftwah.com/architecture#storage) · [B-trees, LSM trees and a local replay](https://composer.loftwah.com/articles/why-databases-rewrite-data) · [Optional evaluation plan](docs/evaluations/storage-receipts.md)

### The project workspace

The target workspace brings together a project's intent, source, creative work, agents, deployments and publication. Someone returning to a project should see what is live, what changed, what needs attention and what they can do with their current access. Extend the existing project, task, catalogue, Share and native admin surfaces where they already serve those jobs.

| In the project workspace | Source of truth |
| --- | --- |
| Goals, references, preferences, accepted decisions and linked resources | Composer project context, with references to their owning systems |
| Source, changes and implementation plans | Git repositories, commits and GitHub issues and PRs |
| Agent tasks, available tools and execution history | Selected agent runtime and versioned execution receipts |
| Creative originals, editable projects, jobs, variants and approvals | Media Studio and the originating asset owners |
| Reusable assets, project kits and published outputs | Composer Share for its catalogue and kits, with asset provenance and publication state resolved at the source |
| Page content, editorial state and native administration | EmDash and the connected app for its own records |
| Deployments, health, costs and recovery | Cloudflare or the selected provider, the deployed app and its release records |
| Benchmarks, usability checks and release evidence | The originating evaluation or release record tied to the tested source, environment and version |

Store the project relationships in Composer and point to authoritative resources using stable identities and exact versions where available. Resolve live status and access from the owning system. Link into the relevant workspace or expose a scoped action where the integration supports it. For example, a game's Composer project should link its GitHub changes, active Worker, approved artwork, editable Studio project and playtest evidence.

### Capability and execution boundaries

- **Discovery and composition.** Reuse the existing manifest, capability and blueprint contracts. An app, asset, component, skill and deployable recipe each have their own operations and validation. Record owner, kind, version, inputs and outputs where applicable, dependencies, permissions, provenance, licence, availability and evidence. Extract a reusable block when a real second use justifies it.
- **Agent work.** Composer supplies project context, explicit tool selection and inspectable results. Supported external agents execute authorised work against the authoritative source. Read, write, execute, deploy and publish permissions are separate. References and exports carry context only. Recheck visibility, tenancy, approvals and grants at the operation boundary and honour revocation.
- **Creative work.** Offer Media Studio actions in context and link back to the right Studio project for editing, approvals and generation history. Reference authorised assets by identity and version where possible. Carry rights, visibility, attribution, lineage and publication state through reuse. The Studio owns its Worker, D1/R2, jobs and provider integrations.
- **Upstream and infrastructure.** Cloudflare is the first production target. Keep the native EmDash and guarded deployment paths. Consume approved Oyster/Fungi capabilities through their upstream interfaces and explicit adapters. Shed and Vault are upstream directions whose availability must be established before a workflow relies on them. Customer applications remain independently usable. App Composer owns current project and portfolio context; Woodhouse is the preserved predecessor and is not an active orchestration dependency.
- **Audience and distribution boundaries.** An independently owned app can be personal, team-scoped or intentionally public. Model runtime audience, source visibility/licensing, asset publication, administrative access and callable agent operations separately; each owning system enforces its own policy. Use Cloudflare-native routing, identity and scoped resources for the selected audience; public requests must not acquire owner credentials, private data, management or deployment authority. Prefer a supported audience change on the same project and release lineage over a forced platform migration. Verify anonymous intended use, denied private operations, publication/withdrawal behaviour and appropriate cost/abuse limits when applicable. Preserve portable source and app-owned data; Composer is the control plane, not a required public visitor login or runtime proxy. See the [product distribution contract](PRODUCT.md#personal-software-is-a-starting-point-not-a-distribution-ceiling).
- **Evidence and operations.** Identify the exact source, environment and deployed version. Record what an automated check, browser interaction or playback actually established. Keep measured results, estimates, inference and unavailable data distinct, including provider costs. Reuse the relevant evidence in Projects, Benchmarks, release records and public showcases when its scope and visibility permit it.

### Delivery ownership

The connected workspace is a target. Current supported behaviour is recorded below and in [release evidence #11](https://github.com/loftwah/app-composer/issues/11). Apply the architecture through existing delivery owners and use their acceptance criteria to judge what has shipped.

- [#590](https://github.com/loftwah/app-composer/issues/590) owns the unified creator journey and workspace. [#600](https://github.com/loftwah/app-composer/issues/600) owns cross-project discovery and blueprints. [#476](https://github.com/loftwah/app-composer/issues/476) owns typed executable composition.
- [#457](https://github.com/loftwah/app-composer/issues/457) owns Media Studio integration. [#477](https://github.com/loftwah/app-composer/issues/477) owns the shared creative library. [#353](https://github.com/loftwah/app-composer/issues/353) owns Brand Studio. [#586](https://github.com/loftwah/app-composer/issues/586) owns social distribution.
- [#601](https://github.com/loftwah/app-composer/issues/601) owns evaluation. [#613](https://github.com/loftwah/app-composer/issues/613) owns public analytics and shareables. [#659](https://github.com/loftwah/app-composer/issues/659) owns game creation. [#422](https://github.com/loftwah/app-composer/issues/422) owns opt-in Oyster integration.

## Implementation boundaries

The [composition lock](composition.lock.json) pins the services Composer mounts.
Each app owns its records, deletion policy and release. Verify the deployed version
before attributing a live result to a source change.

- [Get Ready](lib/get-ready/engine.mjs) owns local operations. Its [tests](tests/readiness-engine.test.mjs) exercise the boundary between inspection and an authorised change. Local builds require trusted source.
- [Agent grants](tests/agent-grants.test.mjs) and [proposal reviews](tests/agent-proposals.test.mjs) separate proposing a change from performing it.
- [Workspace access](tests/workspace-access.test.mjs) covers membership changes during writes. Recheck access at the owning service.
- [October implementation record](https://github.com/loftwah/app-composer/blob/6b4d149184c3a5f4b7baa4f6fadecc12cd4b5e7c/ARCHITECTURE.md#implemented-foundation-and-historical-notes) preserves the original deployment, session, recovery and storage observations.
