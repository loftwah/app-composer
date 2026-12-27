# Where a team visitor book runs

20 December 2026 · [Qualification #217](https://github.com/loftwah/app-composer/issues/217)

Use the existing ordinary Workers. Maestro owns the application request, approval and published page. Guestbook owns its entries and media. A team gets a scoped visitor book on that service. Neither a second CMS nor a new Worker is provisioned per team.

A working page alone is a poor test. We reproduced a request that created its resource and then failed twice. A saved plan carried the current local delivery profile, which the reader rejected. The public verifier still looked for “App Composer” in a page titled “Maestro”. The reader now accepts the precise local profile and older plans without it. The verifier uses the same title function as the public layout and still checks the resource link and publication revision.

## Evidence and limits

| Where | What to repeat | What it establishes |
| --- | --- | --- |
| Existing cloud installation | [Owner update](https://github.com/loftwah/app-composer/issues/11#issuecomment-6361678131), [mounted promotion](https://github.com/loftwah/app-composer/issues/11#issuecomment-7882612119), then read the three build identities | A real published visitor book changed title on the same resource. Composer, Guestbook and Linkarooie deploy independently. The owner request list refreshed on release 41ef8bb7 in a workspace with no requests. |
| Local native administration | [Run the two-team journey](native-demo.md) with exact checkouts from the selected lock | Astro output, passkeys, EmDash roles, D1, R2, KV sessions, approval and public HTTP. The local entry substitutes native auth for production Access and omits delivery of email. The lab uses fictional people. |
| Local Worker API | `node scripts/qualify-plugin-runner.mjs` | Two site contexts invoke the real sandboxed before-save hook. Each gets its own title, with no users, content or email API. A third Worker without LOADER refuses execution. A scheduled event runs the real Spin expiration job on one D1 database, leaving its live row and all three rows in the other database. |
| Local controls | `node --test tests/{platform-policy,platform-reopen,workspace-access,member-access,plugin-readiness,mounted-sources}.test.mjs` | Repeated submissions preserve one resource. A separate owner must approve exceptions. Revocation, expiry, altered target, changed policy and unexpected source stop a write. The policy tests use SQLite and a labelled app HTTP double. |
| Production declarations | `node scripts/plugin-readiness.mjs --environment production` | No registry, sandbox runner or loader configured. No entitlement or plugin installation inferred. |

Reproduce with Node 26.14.0, pnpm 12.25.1, Astro 7.5.1, @astrojs/cloudflare 15.0.0, EmDash and @emdash-cms/cloudflare 1.7.0, Wrangler 4.158.0 and its locked Miniflare 5.20261104.0-beta. The standalone hook bundle excludes unrelated Astro virtual modules. Native admin plugins run in process. The [sandbox format](https://docs.emdashcms.com/plugins/creating-plugins/choosing-a-format/) needs its own positive invocation test. The local scheduled event proves the Worker API independently of the production cron schedule.

## What to borrow from EmDash Build

[Inspected revision b73bd4d](https://github.com/emdash-cms/emdash-build/tree/b73bd4db3f268cea4d68f2649cd17b309c448f80) carries [Cloudflare’s MIT licence](https://github.com/emdash-cms/emdash-build/blob/b73bd4db3f268cea4d68f2649cd17b309c448f80/LICENSE). No upstream code, media, hostname or credentials copied. File names below refer to that revision. The referenced PLATFORM-ARCHITECTURE.md was absent from its tree.

| Source inspected | Decision for Maestro | Check |
| --- | --- | --- |
| contracts, provider-control-plane, cloudflare-wfp-provider and cloudflare-wfp-api | Adapt explicit provider identity and separate candidate health from activation. Keep the deployment credential with the operator. | Refuse a different account, DB or service pair in mounted-sources. |
| wfp-release, wfp-runtime and wfp-site-fixture tests | Adapt the site-scoped read capability. Resolve the resource from current membership on each call. Never pass a database binding to a customer script. | Repeat the fixture’s two-site idea with the native member journey, including a foreign item ID. |
| wfp-snapshot-release, content-authority and their tests | Reject static GET/HEAD snapshots for editable applications. Retain app authority until an import can be read back. | Compare public media before and after the title change and deny private reads. |
| project-auth, preview-snapshots and publication-config | Keep existing identity and separate preview from approved publication. A guest token cannot approve a workspace change. | Workspace revocation tests and the policy replay. |
| mcp-tool-guard, provisioning and their tests where present | Adapt staged changes and bounded retries to existing request keys and operation records. Keep GitHub and approved local execution. Defer Artifacts and Sandbox until a workload needs hosted persistence or execution. | Replay the same request after a lost acknowledgement and inspect the journal. |

A full per-site EmDash Worker could provide stronger separation at the cost of another deployment and resource lifecycle. A full Workers for Platforms runtime remains unqualified. The [documented limits](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/reference/limits/) affect gradual deployment, request metadata and caches. We did not test a dispatch namespace, user-Worker cron, queues, outbound policy, RPC, domains or loader entitlement there. Neither a missing design document nor a local loader result answers those questions.

Keep trusted content outside any future user Worker. Require a narrow authenticated read, freshness and continued independent editing before routing a page through it. [Provisioning #219](https://github.com/loftwah/app-composer/issues/219) retains cloud rollback, retirement and infrastructure isolation. A visibility change cannot recover deleted content. No private log access or backup certification follows from these tests.

## Two-team receipt

The 20 December native run started at 07:43:56 UTC and ended at 07:48:21 UTC. Composer [41ef8bb7](https://github.com/loftwah/app-composer/tree/41ef8bb7) ran with Guestbook [afc20988](https://github.com/loftwah/app-composer-guestbook/tree/afc20988) and Linkarooie [50758bdb](https://github.com/loftwah/app-composer-showcase/tree/50758bdb). Use the current journey selectors with those pins. They refer to “Visitor book”, “Load contributions” and “Fictional example”. Raw local receipt SHA-256 was `ae23d718897cf03e1e0de55e573968a4f82e09105fab0a8fe74aa4cd0840b9bb`. A rerun creates fresh fictional identities.

Two creators accepted editor invitations to separate workspaces. The ordinary member had no initial authority. After delegation the member requested a members-only visitor book through Get Ready and Init. Another team chose closed contributions. Cross-team read, write, resource and private media requests returned FORBIDDEN, some inside a successful transport envelope. An application role alone could neither contribute nor moderate. A sensitive-data request received no resource.

The first team submitted a 1200 × 900 postcard. Anonymous reads returned 404 pending, 200 approved, 404 hidden, then 200 after reapproval and 200 after the title update. Every public PNG had SHA-256 `d1622361bb53c8faf9fd7ee9ad5cab7e882b4483504c5258ba7b62d6cd0e9aff`. The approved export retained that digest. Team B, the app resource and the existing contribution remained intact. Light and dark captures covered 390 and 1440 CSS pixels in Chromium. The browser closed and the isolated root and pointer were removed.

[The earlier production editor check](https://github.com/loftwah/app-composer/issues/679#issuecomment-6936442824) covers native draft history and restore. This local run covered application edits, publication and media. Both use specific authorised roles. Neither grants a second person production access.

## What happens to the next edit after rollback?

Repeat the native run with `--creator-lifecycle`. On the same three source pins the creator previewed an unsaved change, saved it and published versions 11 and 13. Restoring 11 kept draft 15, both publications and the owner’s settings. The ordinary book started empty. The separate governed book still had its original postcard and configuration. Its editor directed changes through application requests. The test selects that specific region and the editor action bar because other controls share their names.

All four actor recordings completed. The local receipt had SHA-256 `e195bf5ea627d0c5054c84b71f017680256353194877dd3d00154e4f97a59d30`. The runner verified cleanup. This restored a stored publication. It did not roll back a Worker deployment or reverse a database migration.
