# When does a team need a governed request?

20 December 2026 · [Buyer research #359](https://github.com/loftwah/app-composer/issues/359) · [October buyer analysis](../2026-10-25/359-platform-buyers.md) · [Field guide](../../platform/field-guide.md) · [Measured results](two-team.json)

A small team can issue three Guestbook commands itself. The case for a platform gets stronger when a second person needs to decide whether those commands should run, and somebody else has to prove what happened after a connection drops.

Start with one synthetic visitor book. An application developer requests it. A platform owner sets the permitted recipe. The application owner keeps the records and accepts support responsibility. A security reviewer can require separate approval. Nobody needs to move the rest of their delivery pipeline to test that arrangement.

## What happened

[The earlier demo](https://composer.loftwah.com/platform/demo) has a current, repeatable [local companion](../../../scripts/platform-demo.mjs). On the first run the resource was ready but Composer reported a failed identity check. Guestbook had added an ID to its collection heading. Composer still expected a bare heading. The [repair](https://github.com/loftwah/app-composer/commit/0689d977) requires the current heading, exact escaped title, app marker and canonical link. It preserves the existing refusal on mismatch. Rerun before retrying a write when a response is ambiguous.

The demo and Guestbook entry point returned 200 on the production build above. [The mounted app](https://composer.loftwah.com/guestbook/build.json) identified source `5021a1a6`. All mutations below used disposable SQLite databases, synthetic roles and the pinned Guestbook fetch module over loopback. The renderer was real. Login, managed cloud infrastructure and the Workers service binding were outside this trial. No production request was submitted.

```mermaid
sequenceDiagram
  participant D as Requester
  participant P as Composer policy
  participant R as Independent owner
  participant G as Guestbook
  D->>P: Request a closed fictional book
  P-->>D: Wait for review
  D->>P: Attempt self-review
  P-->>D: Refused before any app write
  R->>P: Accept this exact plan
  P->>G: Create, stage and activate
  P->>G: Read public application identity
  P-->>D: Verified stack page
```

| Situation | Result and remaining work |
| --- | --- |
| Small group with a working script | [Direct resource calls](../../../benchmarks/operations/guestbook-comparison.mjs) used the existing application client without the platform request workflow. The harness supplied approval and version checks. Two books took 21 ms to activate and read. Withdrawing the local grant stopped the next command. The team still owns the approval ledger, checks, publication and on-call support. |
| Team adopting a shared catalogue | Two governed books took 79 ms including a duplicate submission per team, a rendered stack page and verification. Replays left the operation count unchanged. Team B could neither list A’s request nor read its resource. Changing A preserved B. A sensitive-data request stopped before any new app write. |
| Larger organisation with separate roles | An editor in Beacon requested a third book. Pending and self-review attempts issued zero writes. An independent owner accepted and three writes followed. Removing the editor in the fixture directory stopped later access. The check proves a membership boundary. Directory integration, identity provisioning and upstream logout remain open. |
| Existing internal portal | Keep that portal as the request surface. The local adapter exercises a fictional destination. No configured enterprise tenant, real change ticket, procurement decision or vendor latency is represented. Require the existing portal to return the same application ID, owner, revision and refusal before choosing an adapter. |

The timers cover local machine work from the point the two teams were ready. The direct arm ran second and reused the client, source verification and service connection. It omitted stack publication and duplicate submissions. The numbers cannot establish developer time saved or compare cloud provisioning speed. No cloud resources were purchased.

```mermaid
flowchart LR
  A[Activation committed] --> B[Reply lost]
  B --> C[Read the original operation]
  C --> D{Version and digest agree?}
  D -->|Yes| E[Verify publication]
  D -->|No or unknown| F[Keep the journal and stop]
```

Both arms reconciled the lost reply without repeating the activation. Each performed ten durable writes for two books and two changes. The additional independent review was counted separately. One approved synthetic image crossed the export boundary with a verified digest. The other team could not retrieve it. This export alone does not restore an account.

## Decision checklist for a larger pilot

| Buyer question | Test or owner before extending the pilot |
| --- | --- |
| 1. Can a developer diagnose a failed request? | Repeat the heading regression and show which identity changed. [#218](https://github.com/loftwah/app-composer/issues/218) and [#221](https://github.com/loftwah/app-composer/issues/221) own the request and demo. |
| 2. Who keeps the service running? | Assign a named service owner, substitute and retirement date. Prove handover and restore after export. [#314](https://github.com/loftwah/app-composer/issues/314). |
| 3. Does removal reach every credential? | Local removal stopped access. Require directory deprovisioning and service-token expiry checks before real data. [#257](https://github.com/loftwah/app-composer/issues/257), [#352](https://github.com/loftwah/app-composer/issues/352). |
| 4. Can the delivery team reproduce a change? | Keep existing CI and separately verify source, approval, deployment target and rollback. Preview intent alone cannot isolate a service. [#254](https://github.com/loftwah/app-composer/issues/254), [#319](https://github.com/loftwah/app-composer/issues/319). |
| 5. Who responds to a broken release? | Exercise an alert, incident handoff and restore. Local reconciliation supplies no provider recovery guarantee. [#266](https://github.com/loftwah/app-composer/issues/266). |
| 6. Where can sensitive data travel? | Keep this pilot synthetic. Security and privacy need ingress, egress, retention, deletion, key custody and residency evidence. [#351](https://github.com/loftwah/app-composer/issues/351), [#10](https://github.com/loftwah/app-composer/issues/10). |
| 7. Can finance bound the bill? | Separate resource quotas from billed usage. Reconcile hosting, monitoring, model and support charges against an actual invoice. [#220](https://github.com/loftwah/app-composer/issues/220). |
| 8. Can the team leave? | The approved export passed. Restore it at a second target before promising portability. Different runtime assumptions remain with [#252](https://github.com/loftwah/app-composer/issues/252) and [#253](https://github.com/loftwah/app-composer/issues/253). |
| 9. Who accepts contractual risk? | Procurement needs licence and source rights, support coverage, incident contacts, audit terms and exit obligations. A managed service for unrelated customers remains outside the trial. [#256](https://github.com/loftwah/app-composer/issues/256). |

For [audience discovery](https://github.com/loftwah/app-composer/issues/355), lead with the failed identity check. Let the developer inspect the page, the platform engineer inspect the operation and the buyer see exactly what the two-team trial left out. Keep the direct path for teams that already have reliable approval and recovery. No replacement portal or additional permission follows from the trial.

[DORA’s guidance](https://dora.dev/capabilities/platform-engineering/) supports starting with a narrow workflow and clear feedback. [Cloudflare’s reference](https://developers.cloudflare.com/reference-architecture/diagrams/ai/enterprise-ai-vibe-coding-platform/) describes additional enterprise controls. Both were checked on 20 December. Neither establishes customer demand or compliance.

## Repeat locally

With locked dependencies and the [pinned Guestbook](https://github.com/loftwah/app-composer-guestbook/tree/5021a1a6068419ef016e0d16b3069665013ad0fd) as a clean sibling checkout, run the following from the source in [the receipt](two-team.json). Set `COMPOSER_DEMO_GUESTBOOK` to a separate clean checkout if needed. Keep full output local. The saved summary omits transient paths, actor and operation IDs.

```sh
node scripts/platform-demo.mjs --compare
node --test tests/workspace-access.test.mjs tests/member-access.test.mjs tests/stacks-route.test.mjs tests/team-hub.test.mjs
```
