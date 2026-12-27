# Local two-team programme demonstration

Reviewed 23 October 2026. This reproducible specimen exercises the governed request path against actual independent Guestbook source and real local databases/media. It is bounded evidence for #216/#219/#221/#255; production release identity remains in #11.

## Run and inspect

Reuse the installed Composer Node 22 dependencies and a clean existing Guestbook checkout at the exact current `composition.lock.json` Guestbook commit. The shared `appSettings` pin must match that lock, and the selected checkout must match both. Select its location with trusted host environment variable `COMPOSER_DEMO_GUESTBOOK`; the default is the sibling `../app-composer-guestbook` checkout. The script refuses a changed tracked checkout or a mismatched Composer source pin. It performs no installation, cloud calls, provider writes or vendor notifications.

```sh
COMPOSER_DEMO_GUESTBOOK=/absolute/existing/app-composer-guestbook node --experimental-transform-types scripts/platform-demo.mjs
```

The normal test suite skips this optional lab only when its selected source directory is absent. A present but dirty, mismatched or incomplete checkout fails. Explicit qualification must run it with the reviewed source selected and retain a passing receipt. The first command emits a bounded JSON receipt. Save it under ignored `output/` when useful. `output/platform-demo-20261023.json` records the historical initial run at Guestbook `376129c8b48d29d26e982777084aa241966569c7`; it is not qualification of a later pin. Save each fresh selected-source run under a distinct evidence filename. The original local media excerpts retain their historical sources. Runtime/source changes require a fresh receipt; a fixture is not a production acceptance result.

For browser inspection, keep the owned loopback listener alive deliberately:

```sh
COMPOSER_DEMO_GUESTBOOK=/absolute/existing/app-composer-guestbook node --experimental-transform-types scripts/platform-demo.mjs --serve
```

The ready receipt prints each team's `localPage` and `localApp`. Open those exact loopback URLs while the process is alive. They use fictional data only. Stop with Ctrl+C or SIGTERM: the script closes its own listener/databases, removes its one `composer-platform-demo-*` temporary root, verifies removal and prints the final cleanup receipt. Normal execution and failures use the same `finally` cleanup. Do not preserve the root or sweep other runs' directories.

## What actually runs

| Part | Exercised implementation | Evidence boundary |
| --- | --- | --- |
| Platform requests/policy/leases | Current `managePlatform`, workspace membership, request store, existing resource adapter and publication functions. | Actors are trusted synthetic host fixtures. Access admission, EmDash dispatch/session lifecycle and human role acceptance are not exercised. |
| Independent application | Exact pinned Guestbook default fetch module and its imported resource, public rendering, permission, portability and PNG code, called through real loopback HTTP. The receipt records entrypoint/module paths and SHA-256 hashes. | Node 22 executes only that default fetch module. If `worker.ts` exactly re-exports the default from `./app.ts`, the lab executes `app.ts`; otherwise the older direct-fetch `worker.ts` is supported. The Workers entrypoint and named member service binding are not exercised; no `WorkerEntrypoint` shim is created. This is not workerd, managed Workers or a claim that full Composer runs unchanged on Node. |
| State | Separate on-disk Composer and Guestbook SQLite databases, actual forward migrations, foreign keys and transactional D1-compatible interface. | Local adapter semantics, not hosted D1 or process/node-loss qualification. |
| Media | Owned filesystem object storage implements the required R2 methods; real app media/export paths read the stored PNG. | Filesystem fixture, not an R2 durability/network qualification. |
| Composed page | Unchanged `StackView.tsx` transpiled using existing TypeScript and rendered by `react-dom/server` from actual immutable publication data. | Labelled local HTML wrapper. Astro routing/layout/assets, CSP and browser behaviour require their normal independent proof. |
| Public verification | Fixed host-side loopback forwarding serves actual resource HTML and actual StackView output through `PLATFORM_PUBLIC_FETCH`. | Canonical identities remain `composer.loftwah.com`; those URLs do not receive network requests. The seam is not requester-selected. |

## Observed journey

1. Fictional Atlas and Beacon establish separate standing policies and submit the same maintained Guestbook recipe through the generic request API. Both reach complete after the app contract, public resource HTML and composed publication checks. The created resources and workspaces differ.
2. Repeating each exact submission retains its request/resource identities and creates no new app operation. Team B cannot list Team A's platform scope or query Team A's actual app resource using Team B's proof.
3. Atlas requests a supported name/configuration update. Its stack and resource identities remain unchanged; Beacon's actual app resource row remains byte-for-byte unchanged.
4. A second Atlas update commits real activation in the app database, then the local HTTP server deliberately closes the socket before returning the acknowledgement. Composer retains needs-attention. Explicit resumption reconciles the app-owned durable operation receipt, reaches complete and adds no duplicate app operation/resource.
5. A sensitive-data update is denied by current policy and sends no app write. Its earlier verified publication remains the actual served service; rejected request intent does not rewrite the app.
6. One labelled synthetic approved pixel postcard is inserted directly into the app fixture and its owned media store. Guest admission remains closed. Actual public media returns matching bytes; the other resource returns 404. The real approved-portable endpoint exports one item with its actual SHA-256 and exact source/configuration identity.
7. Both databases pass `foreign_key_check`. Source pin/clean tracked bytes are rechecked. All owned temporary data and handles are removed unless the operator deliberately keeps `--serve` alive for inspection.

The receipt retains authored source hashes for the uncommitted/current modules, bounded HTTP paths/status/body hashes and operation identities, team/request/stack/resource identities, durable-operation count, lost-acknowledgement operation, renderer-source hash, export hash and cleanup result. It excludes credentials and media bytes.

This proves a useful local scoped-resource journey. It does not prove fresh-person admission, isolated per-team Worker/D1 provisioning, vendor integration, external notifications, complete disaster recovery, retirement, physical-device acceptance or a production deployment. The app-owned approved export is bounded and retains the existing live-source recovery limitations described in the Guestbook contract.

## Default fetch module and invited-member release boundary

The invited-member release selects Guestbook `9515b359bf268e6c79efbf6ad3497da132973c3e`. Its `src/worker.ts` imports `cloudflare:workers`, exports the named member service and exactly re-exports the default from `./app.ts`. A Node lab cannot load that Workers entrypoint unchanged. The source selector parses the actual reviewed entrypoint, follows only its exact default re-export, and executes the unmodified `src/app.ts` default handler. Comments, renamed exports, a different target or an additional default declaration cannot authorize that selection.

This is default-fetch-module qualification with actual SQLite and media, not a Node port of the new Worker entrypoint or named service binding. The receipt explicitly records those unexercised boundaries and rechecks both module hashes after the journey. Invited-member service isolation requires its separate workerd/production proof. Select a fresh clean checkout at the actual composition pin when rerunning; an older receipt or a changed local module cannot satisfy the new release.

## Replay a release decision

A Guestbook can show the new title before the team page does. To see why that matters, use the same clean pinned Guestbook checkout as above and run this from App Composer with Node 26.

```sh
node scripts/platform-demo.mjs --policy > /tmp/guestbook-release.json
jq '.delivery | {timeout, recovery, partial, boundaries, controlAlert}' /tmp/guestbook-release.json
```

The local exercise uses two fictional teams, the existing resource adapter, the pinned Guestbook fetch handler and temporary databases. It does not contact a ticketing system or require a new account. The report contains synthetic audit details. Keep reports from real workspaces private.

1. Compare `delivery.partial` with the final request named **Fictional policy desk** in `delivery.snapshot.requests`. The provider applied the configuration. The app passed. We returned a different team page to simulate a stale response. Only the second check against the right publication completes the release. The earlier failure remains in `delivery.events`.
2. Inspect `delivery.timeout`. The lab throws a timeout after a successful activation. The trusted adapter reads the operation journal and finishes without another app write. `delivery.recovery` measures the return to the original Atlas title. A separate HTTP read finds the old title and the approved postcard. A configuration change cannot restore deleted data. Preserve the app’s backup, retention and restore process separately.
3. Inspect `delivery.boundaries` for changes to the saved artefact, plan, source, test evidence, expiry, reviewer account, membership, environment and policy. Each attempt stops before an app write. The lab also submits a title containing markup, tries to override protected controls, sends a plan back and cancels a waiting release by denying it. A duplicate decision with the old revision fails. There is no external callback endpoint in this exercise.
4. Open **Internal platform** in EmDash and expand **Release details** on a governed request to inspect the same fields. The last blocked control change appears to current workspace owners. An old waiting or interrupted plan needs a new candidate. Check any uncertain operation, revise the same request and seek a fresh decision where required. Previous publications and operation IDs stay attached.

### Read the evidence

The deployable artefact here is an immutable settings document for an existing app. The server validates the title, access and local preview recipe and scans the title for markup and hidden controls. It hashes the settings using the app’s own configuration contract. It binds the test and scan results, requester, workspace, application, target, source pin, policy, job version and fresh candidate identity into the plan. A separate owner's approval binds that plan, account and one-hour expiry. Each effect rechecks the exact saved bytes and current authority. A changed candidate needs a new decision. The title scan says nothing about vulnerabilities in Worker code.

The private event includes the reviewer account, whether it differs from the requester and invoking account, the executing adapter, the verification method and the release outcome. An account can invoke the adapter immediately upon approval. An account name alone cannot establish human involvement. The human and agent labels require a separate trusted host attestation for that review. Without one the origin remains unknown. An automatic policy decision covers only the permitted configuration.

For the inspected [Guestbook source change](https://github.com/loftwah/app-composer-guestbook/pull/65), GitHub showed the same submitting and merging account, no logged reviews and [merge commit 16871d2](https://github.com/loftwah/app-composer-guestbook/commit/16871d2bdeddeccafb879a4028a97544ab809d2e). The recorded diff digest uses `git diff --binary 16871d2^ 16871d2 | shasum -a 256` in Guestbook. Account records do not establish authorship, protection at merge or independent code review. Another source revision gets no inherited review. This lab changes no source branch or Worker deployment.

For urgent recovery, a human operator can request restoration of the previously verified settings through the same controls. Keep the reason with the exact plan, limit approval to that request and window, then compare both public pages and review the operation journal. There is no emergency bypass. For infrastructure or data changes, stop at the responsible operator. The [integration contracts](integrations.md) and [field guide](field-guide.md#8-change-management-and-servicenow) describe the separate Jenkins, Terraform, ServiceNow and Argo CD paths. No installed vendor workflow was qualified by this run.
